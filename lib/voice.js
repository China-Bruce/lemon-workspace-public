// 办公室语音：每个办公室一个语音房间（最多 8 人），WebRTC mesh 直连，只传音频。
// 服务器只做「信令转发」：offer / answer / ICE candidate 通过本办公室的 SSE 连接下发给目标连接，
// 上行走 POST /api/o/:slug/voice/signal。音频本身不经过服务器（直连失败时走 TURN 中继）。
const crypto = require('crypto');
const config = require('../config');
const live = require('./live');
const db = require('./db');

// 语音进出记录：只记录 谁 / 哪个办公室 / 加入和离开时间 / IP，绝不录音、不存储任何语音内容
const vlog = {
  open: (oid, uid, ip) => { const o = db.prepare('SELECT name FROM offices WHERE id = ?').get(oid); return Number(db.prepare('INSERT INTO voice_logs (office_id, office_name, user_id, joined_at, ip) VALUES (?,?,?,?,?)').run(oid, o ? o.name : null, uid, Date.now(), ip || null).lastInsertRowid); },
  close: (id, reason) => { if (id) db.prepare('UPDATE voice_logs SET left_at = ?, leave_reason = ? WHERE id = ? AND left_at IS NULL').run(Date.now(), reason || 'leave', id); },
};
setInterval(() => { const now = Date.now(); for (const [k, t] of cooldown) if (t < now) cooldown.delete(k); }, 60e3).unref(); // 过期的冷却记录及时清掉
setInterval(() => db.prepare('DELETE FROM voice_logs WHERE joined_at < ?').run(Date.now() - config.voiceLogDays * 86400000), 3600 * 1000).unref();
const cooldown = new Map(); // `${oid}:${uid}` -> 到期时间（被管理员踢出语音后短时间内不能重进）

const MAX = config.voiceMax || 8;
const rooms = new Map(); // officeId -> Map<uid, { cid, muted, speaking, joinedAt }>
const err = (msg, status = 400) => Object.assign(new Error(msg), { status, expose: true });
const room = oid => { let r = rooms.get(oid); if (!r) { r = new Map(); rooms.set(oid, r); } return r; };

function members(oid) {
  const r = rooms.get(oid); if (!r) return [];
  return [...r.entries()].map(([uid, m]) => ({ uid, muted: m.muted, speaking: m.speaking, joinedAt: m.joinedAt }));
}
// 成员列表版本号：HTTP 回包和 SSE 广播走不同的连接，先后顺序可能颠倒；客户端只接受更新的版本。从当前时间起算，重启后也只增不减
let REV = Date.now();
function broadcastState(oid) { live.broadcast(oid, { type: 'voice', members: members(oid), rev: ++REV }); }

/** 下发给客户端的 ICE 服务器：公共 STUN + 可选 TURN（推荐 coturn use-auth-secret 临时凭证） */
function iceServers(uid) {
  const list = [];
  if (config.stunUrls.length) list.push({ urls: config.stunUrls });
  if (config.turnUrls.length) {
    if (config.turnSecret) {
      const username = `${Math.floor(Date.now() / 1000) + config.turnTtl}:u${uid}`;
      const credential = crypto.createHmac('sha1', config.turnSecret).update(username).digest('base64');
      list.push({ urls: config.turnUrls, username, credential });
    } else if (config.turnUser) list.push({ urls: config.turnUrls, username: config.turnUser, credential: config.turnPass });
  }
  return list;
}

function join(oid, uid, cid, ip) {
  const c = live.connOf(oid, cid);
  if (!c || c.uid !== uid || !c.member) throw err('实时连接已断开，请刷新页面后重试');
  const cd = cooldown.get(`${oid}:${uid}`);
  if (cd && cd > Date.now()) throw err(`你刚被管理员移出语音，${Math.ceil((cd - Date.now()) / 1000)} 秒后才能重新加入`, 403);
  const r = room(oid), cur = r.get(uid);
  // 硬上限：每个办公室同时在语音里最多 MAX（8）人，和布局 / 工位数无关（12 人办公室也一样）；有人离开就空出名额
  if (!cur && r.size >= MAX) throw Object.assign(err(`语音已满 ${MAX} 人，有人离开后就能加入`, 409), { code: 'voice_full' });
  if (cur && cur.cid !== cid) live.sendToCid(oid, cur.cid, { type: 'voice-kicked', reason: '你在另一个页面加入了语音' });
  r.set(uid, { cid, muted: true, speaking: false, joinedAt: cur && cur.cid === cid ? cur.joinedAt : Date.now(), logId: cur ? cur.logId : vlog.open(oid, uid, ip) });
  broadcastState(oid);
  return { members: members(oid), rev: REV, iceServers: iceServers(uid), max: MAX };
}
function leave(oid, uid, cid, reason = 'leave') {
  const r = rooms.get(oid); if (!r) return false;
  const cur = r.get(uid);
  if (!cur || (cid && cur.cid !== cid)) return false;
  r.delete(uid);
  vlog.close(cur.logId, reason);
  if (!r.size) rooms.delete(oid);
  broadcastState(oid);
  return true;
}
/** 转发信令：双方都必须在「同一办公室的语音房间」里，只下发给对方加入语音时用的那条连接 */
function signal(oid, from, to, data) {
  const r = rooms.get(oid);
  const a = r && r.get(from), b = r && r.get(Number(to));
  if (!a) throw err('你还没有加入语音', 403);
  if (!b) throw err('对方不在语音房间里', 404);
  if (!data || typeof data !== 'object') throw err('信令格式错误');
  const ok = live.sendToCid(oid, b.cid, { type: 'rtc', from, data });
  if (!ok) throw err('对方连接已断开', 410);
}
function setState(oid, uid, { muted, speaking }) {
  const r = rooms.get(oid), m = r && r.get(uid);
  if (!m) throw err('你还没有加入语音', 403);
  let changed = false;
  if (typeof muted === 'boolean' && muted !== m.muted) { m.muted = muted; changed = true; if (muted) m.speaking = false; }
  if (typeof speaking === 'boolean' && speaking !== m.speaking && !(speaking && m.muted)) { m.speaking = speaking; changed = true; }
  if (changed) live.broadcast(oid, { type: 'vstate', uid, muted: m.muted, speaking: m.speaking });
  return { muted: m.muted, speaking: m.speaking };
}

// 实时连接断开（关页面 / 断网）：如果这条连接正在语音里，延迟一点再移出（给刷新 / 重连留时间）
live.onDisconnect((oid, c) => {
  const r = rooms.get(oid), m = r && c.uid && r.get(c.uid);
  if (!m || m.cid !== c.cid) return;
  setTimeout(() => { const now = rooms.get(oid) && rooms.get(oid).get(c.uid); if (now && now.cid === c.cid) leave(oid, c.uid, c.cid, 'disconnect'); }, 2500).unref();
});

/**
 * 把某人踢出语音：先通知他那条连接立即断开所有 WebRTC 连接，再从房间移除（其他人收到新的成员列表后也会关掉和他的连接）
 * reason: kicked（管理员踢出语音） / removed（被移出办公室） / banned（全站封号） / frozen / dissolved
 */
function kick(oid, uid, reason = 'removed', message) {
  const r = rooms.get(oid), cur = r && r.get(uid);
  if (!cur) return false;
  live.sendToCid(oid, cur.cid, { type: 'voice-kicked', reason: message || '你已离开语音', by: reason });
  if (reason === 'kicked') cooldown.set(`${oid}:${uid}`, Date.now() + config.voiceKickCooldownSec * 1000);
  return leave(oid, uid, null, reason);
}
/** 全站封号：踢出所有办公室的语音 */
function kickEverywhere(uid, reason, message) { for (const oid of [...rooms.keys()]) kick(oid, uid, reason, message); }
/** 冻结 / 解散办公室：所有人离开语音 */
function closeRoom(oid, reason, message) { const r = rooms.get(oid); if (r) for (const uid of [...r.keys()]) kick(oid, uid, reason, message); }
const inRoom = (oid, uid) => !!(rooms.get(oid) && rooms.get(oid).get(uid));

module.exports = { join, leave, signal, setState, members, iceServers, kick, kickEverywhere, closeRoom, inRoom, MAX };
