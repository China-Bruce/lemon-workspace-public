// 桌上足球「同事对战」（v0.10）：邀请 → 接受（双方各押 1 积分）→ 实时对战 → 服务器结算（胜者拿回自己的 1 分 + 赢对方 1 分）。
// - 单人练习（打电脑）完全在浏览器里，不经过这里，不涉及任何积分。
// - 实时通道：复用办公室的 SSE（下行）+ POST /foos/relay（上行），服务器只转发给对手那一条连接。
//   发起方是「主机」：在浏览器里跑物理，每秒约 20 次把局面快照发给对手；对手每秒约 20 次上报自己的摇杆输入。
// - 结算：双方各自上报最终比分，一致且通过合理性检查才结算；不一致 → 作废退款；只有一方上报 → 等 15 秒后按它结算。
//   主动认输 / 断线超过 8 秒 → 判对方胜。服务重启时还在进行中的对局一律作废退款。
// - 所有积分变动都在一个数据库事务里完成，并用 status = 'playing' 做条件更新，保证同一局只会结算一次。
const config = require('../config');
const db = require('./db');
const live = require('./live');
const points = require('./points');
const office = require('./office');
const { today } = require('./time');

const RULES = { goals: 5, timeSec: 120, otSec: 30, stake: 1, inviteSec: 30, reportWaitSec: 15, dropSec: 8 };
const MAX_MS = (RULES.timeSec + RULES.otSec) * 1000 + 25000; // 超过这个时间还没结束 → 超时处理
const err = (msg, status = 400) => Object.assign(new Error(msg), { status, expose: true });

const matches = new Map(); // id -> match（邀请中 / 进行中）；邀请的 id 是负数（还没写库），开赛后换成数据库 id
let inviteSeq = 0;
const byUser = new Map(); // `${oid}:${uid}` -> match（每人同时只能有一局：邀请或对战）
const lastChallenge = new Map();
const buckets = new Map(); // 转发限流：`${uid}` -> { t, n }

// 重启：上次没结算的对局全部作废、退还押注
(function recover() {
  const rows = db.prepare("SELECT * FROM game_matches WHERE status = 'playing'").all();
  if (!rows.length) return;
  db.transaction(() => {
    for (const m of rows) {
      if (db.prepare("UPDATE game_matches SET status = 'void', reason = 'restart', ended_at = ? WHERE id = ? AND status = 'playing'").run(Date.now(), m.id).changes !== 1) continue;
      for (const uid of [m.a_id, m.b_id]) { try { points.change(uid, m.stake, 'game', '桌上足球对战中断（服务重启），退回押注', m.id); } catch (e) { console.error('[foos] refund', e.message); } }
    }
  })();
})();

const key = (oid, uid) => oid + ':' + uid;
const usedToday = uid => db.prepare("SELECT COUNT(*) AS n FROM game_matches WHERE (a_id = ? OR b_id = ?) AND day = ? AND status <> 'void'").get(uid, uid, today()).n;
const pointsOf = uid => { const u = db.prepare('SELECT points FROM users WHERE id = ?').get(uid); return u ? u.points : 0; };
const nameOf = uid => { const u = db.prepare('SELECT username, nickname FROM users WHERE id = ?').get(uid); return u ? (u.nickname || u.username) : '?'; };
const pub = m => m && ({ id: m.id, status: m.status, a: m.a.uid, b: m.b.uid, host: m.a.uid, startedAt: m.startedAt || null, expires: m.expires || null, rules: RULES });
const other = (m, uid) => (m.a.uid === uid ? m.b : m.a);
const tell = (m, side, msg) => side.cid && live.sendToCid(m.oid, side.cid, { type: 'foos', id: m.id, ...msg });
function drop(m) {
  matches.delete(m.id);
  for (const s of [m.a, m.b]) if (byUser.get(key(m.oid, s.uid)) === m) byUser.delete(key(m.oid, s.uid));
  for (const t of Object.values(m.timers || {})) clearTimeout(t);
}
function timer(m, name, ms, fn) { m.timers = m.timers || {}; clearTimeout(m.timers[name]); m.timers[name] = setTimeout(fn, ms); m.timers[name].unref && m.timers[name].unref(); }

function checkCap(uid, who) {
  const cap = config.foosDailyCap;
  if (cap > 0 && usedToday(uid) >= cap) throw err(who === 'me' ? `今天的对战已经打满 ${cap} 局了，明天再来（单人练习不限）` : `对方今天的对战已经打满 ${cap} 局了`, 429);
}
function checkBasics(oid, uid) {
  if (!office.hasFacility(oid, 'foosball')) throw err('办公室还没有桌上足球机，可以去商店「公共设施」里添置', 403);
  if (!office.role(oid, uid)) throw err('只有办公室成员才能对战', 403);
}

/** 发起挑战 */
function challenge(oid, uid, cid, to) {
  to = Number(to);
  checkBasics(oid, uid);
  const c = live.connOf(oid, String(cid || ''));
  if (!c || c.uid !== uid || !c.member) throw err('实时连接已断开，请刷新页面后重试');
  if (!to || to === uid) throw err('请选择一位同事');
  if (!office.role(oid, to)) throw err('对方不是这个办公室的成员', 404);
  if (!live.onlineIds(oid).includes(to)) throw err('对方现在不在线', 409);
  if (byUser.has(key(oid, uid))) throw err('你已经在一局对战里了', 409);
  if (byUser.has(key(oid, to))) throw err('对方正在对战中，稍后再试', 409);
  const now = Date.now();
  if (now - (lastChallenge.get(uid) || 0) < 3000) throw err('慢一点～', 429);
  lastChallenge.set(uid, now);
  if (pointsOf(uid) < RULES.stake) throw err(`对战需要押 ${RULES.stake} 积分，你的积分不够`, 402);
  if (pointsOf(to) < RULES.stake) throw err('对方积分不足，无法对战', 402);
  checkCap(uid, 'me'); checkCap(to, 'them');
  const m = { id: -(++inviteSeq), oid, status: 'invite', a: { uid, cid: c.cid }, b: { uid: to, cid: null }, expires: now + RULES.inviteSec * 1000, timers: {} };
  matches.set(m.id, m); byUser.set(key(oid, uid), m); byUser.set(key(oid, to), m);
  if (!live.sendToUser(oid, to, { type: 'foos', ev: 'invite', id: m.id, from: uid, fromName: nameOf(uid), expires: m.expires, stake: RULES.stake })) { drop(m); throw err('对方现在不在线', 409); }
  timer(m, 'invite', RULES.inviteSec * 1000, () => { if (matches.get(m.id) !== m || m.status !== 'invite') return; drop(m); tell(m, m.a, { ev: 'declined', reason: 'expired' }); live.sendToUser(oid, to, { type: 'foos', ev: 'cancelled', id: m.id }); });
  return { match: pub(m) };
}
function invite(oid, uid, id) { const m = matches.get(Number(id)); if (!m || m.oid !== oid || m.status !== 'invite' || m.b.uid !== uid) throw err('邀请已失效', 410); return m; }
/** 接受：双方各扣 1 分押注，写库，开赛 */
function accept(oid, uid, cid, id) {
  const m = invite(oid, uid, id);
  checkBasics(oid, uid);
  const c = live.connOf(oid, String(cid || ''));
  if (!c || c.uid !== uid || !c.member) throw err('实时连接已断开，请刷新页面后重试');
  if (!live.connOf(oid, m.a.cid)) { drop(m); throw err('对方已经离开了', 410); }
  checkCap(uid, 'me'); checkCap(m.a.uid, 'them');
  const now = Date.now();
  let dbId;
  try {
    db.transaction(() => {
      dbId = Number(db.prepare('INSERT INTO game_matches (office_id, a_id, b_id, stake, day, started_at) VALUES (?,?,?,?,?,?)').run(oid, m.a.uid, uid, RULES.stake, today(), now).lastInsertRowid);
      points.change(m.a.uid, -RULES.stake, 'game', `桌上足球对战押注（对手 ${nameOf(uid)}）`, dbId);
      points.change(uid, -RULES.stake, 'game', `桌上足球对战押注（对手 ${nameOf(m.a.uid)}）`, dbId);
    })();
  } catch (e) {
    if (e instanceof points.PointsError) { drop(m); tell(m, m.a, { ev: 'declined', reason: 'points' }); throw err('有一方积分不足，无法开赛', 402); }
    throw e;
  }
  clearTimeout(m.timers.invite);
  matches.delete(m.id);
  const inviteId = m.id;
  Object.assign(m, { id: dbId, status: 'playing', startedAt: now, reports: {} });
  m.b.cid = c.cid;
  matches.set(m.id, m);
  const start = { ev: 'start', match: pub(m), names: { [m.a.uid]: nameOf(m.a.uid), [m.b.uid]: nameOf(m.b.uid) } };
  tell(m, m.a, start); tell(m, m.b, start);
  live.sendToUser(oid, uid, { type: 'foos', ev: 'cancelled', id: inviteId, accepted: true }); // 他开着的其他页面收起邀请
  timer(m, 'max', MAX_MS, () => timeout(m));
  return start;
}
function decline(oid, uid, id) {
  const m = invite(oid, uid, id);
  drop(m); tell(m, m.a, { ev: 'declined', reason: 'declined' });
  live.sendToUser(oid, uid, { type: 'foos', ev: 'cancelled', id: m.id });
  return { ok: true };
}
function cancel(oid, uid, id) {
  const m = matches.get(Number(id));
  if (!m || m.oid !== oid || m.status !== 'invite' || m.a.uid !== uid) return { ok: false };
  drop(m); live.sendToUser(oid, m.b.uid, { type: 'foos', ev: 'cancelled', id: m.id });
  return { ok: true };
}
function playing(oid, uid, id) {
  const m = matches.get(Number(id));
  if (!m || m.oid !== oid || m.status !== 'playing' || (m.a.uid !== uid && m.b.uid !== uid)) throw err('对局已结束', 410);
  return m;
}
/** 实时转发：主机发局面快照，对手发摇杆输入；只转给对手那一条连接 */
function relay(oid, uid, id, data) {
  const m = playing(oid, uid, id);
  const now = Date.now(), b = buckets.get(uid) || { t: now, n: 0 };
  b.n = Math.max(0, b.n - (now - b.t) * 0.06); b.t = now; // 每秒回补 60 条，最多攒 90 条
  if (b.n >= 90) throw err('太快了', 429);
  b.n++; buckets.set(uid, b);
  const s = JSON.stringify(data);
  if (!data || typeof data !== 'object' || s.length > 1500) throw err('数据格式错误');
  const to = other(m, uid);
  live.sendToCid(oid, to.cid, { type: 'foos', ev: 'relay', id: m.id, data });
  return { ok: true };
}
/** 换了连接（网络抖动后 SSE 重连）：把对局绑到新连接 */
function rejoin(oid, uid, cid, id) {
  const m = playing(oid, uid, id), c = live.connOf(oid, String(cid || ''));
  if (!c || c.uid !== uid) throw err('实时连接已断开');
  const me = m.a.uid === uid ? m.a : m.b;
  const was = me.cid; me.cid = c.cid; clearTimeout((m.timers || {})['drop' + uid]);
  if (was !== c.cid) tell(m, other(m, uid), { ev: 'peer-back', uid });
  return { match: pub(m), elapsed: Date.now() - m.startedAt };
}

/**
 * 比分合理性检查（用服务器自己记的开赛时间，不信客户端的计时）
 * 返回 { winner: 'a'|'b'|null(平局) } 或抛错
 */
function judge(m, sa, sb, now = Date.now()) {
  if (!Number.isInteger(sa) || !Number.isInteger(sb) || sa < 0 || sb < 0 || sa > RULES.goals || sb > RULES.goals) throw err('比分不合理');
  if (sa === RULES.goals && sb === RULES.goals) throw err('比分不合理');
  const el = now - m.startedAt, G = RULES.goals;
  if (el > MAX_MS) throw err('对局已超时');
  if (sa === G || sb === G) {
    if (el < Math.max(15000, (sa + sb) * 2000)) throw err('比赛结束得太快了，比分不合理');
    return { winner: sa === G ? 'a' : 'b' };
  }
  if (el < RULES.timeSec * 1000 - 3000) throw err('还没到时间，也没人进满 5 球');
  if (sa === sb) { if (el < (RULES.timeSec + RULES.otSec) * 1000 - 3000) throw err('平局要打完金球加时'); return { winner: null }; }
  return { winner: sa > sb ? 'a' : 'b' };
}

/** 结算：winner = 'a' | 'b' | null（作废退款） */
function settle(m, winner, sa, sb, reason) {
  if (matches.get(m.id) !== m) return null;
  const wid = winner ? m[winner].uid : null, now = Date.now();
  let ok = false;
  db.transaction(() => {
    const st = winner ? 'settled' : 'void';
    if (db.prepare('UPDATE game_matches SET status = ?, score_a = ?, score_b = ?, winner_id = ?, reason = ?, ended_at = ? WHERE id = ? AND status = \'playing\'').run(st, sa == null ? null : sa, sb == null ? null : sb, wid, reason, now, m.id).changes !== 1) return;
    ok = true;
    if (winner) points.change(wid, RULES.stake * 2, 'game', `桌上足球对战获胜（对手 ${nameOf(other(m, wid).uid)}，退回押注 + 赢 ${RULES.stake} 分）`, m.id);
    else for (const s of [m.a, m.b]) points.change(s.uid, RULES.stake, 'game', '桌上足球对战作废，退回押注', m.id);
  })();
  drop(m);
  if (!ok) return null;
  const delta = { [m.a.uid]: winner ? (winner === 'a' ? RULES.stake : -RULES.stake) : 0, [m.b.uid]: winner ? (winner === 'b' ? RULES.stake : -RULES.stake) : 0 };
  const res = { ev: 'end', winner: wid, score: [sa, sb], reason, delta, balance: { [m.a.uid]: pointsOf(m.a.uid), [m.b.uid]: pointsOf(m.b.uid) } };
  tell(m, m.a, res); tell(m, m.b, res);
  return res;
}
/** 上报最终比分 [主机得分, 对手得分]（a = 发起方） */
function report(oid, uid, id, score) {
  const m = playing(oid, uid, id);
  const [sa, sb] = Array.isArray(score) ? score.map(Number) : [NaN, NaN];
  const j = judge(m, sa, sb);
  if (m.reports[uid]) throw err('已经上报过了', 409);
  m.reports[uid] = [sa, sb];
  const o = other(m, uid), theirs = m.reports[o.uid];
  if (theirs) {
    if (theirs[0] !== sa || theirs[1] !== sb) return settle(m, null, null, null, 'mismatch');
    return settle(m, j.winner, sa, sb, j.winner ? 'agree' : 'draw');
  }
  timer(m, 'report', RULES.reportWaitSec * 1000, () => { if (matches.get(m.id) === m) { let w; try { w = judge(m, sa, sb, m.startedAt + Math.min(Date.now() - m.startedAt, MAX_MS)).winner; } catch { w = null; } settle(m, w, sa, sb, w ? 'single' : 'draw'); } });
  return { waiting: true };
}
/** 认输 / 断线：判对方胜 */
function forfeit(oid, uid, id, reason = 'forfeit') {
  const m = playing(oid, uid, id);
  return settle(m, m.a.uid === uid ? 'b' : 'a', null, null, reason);
}
function timeout(m) {
  if (matches.get(m.id) !== m) return;
  const rs = Object.values(m.reports || {});
  if (rs.length === 1) { let w = null; try { w = judge(m, rs[0][0], rs[0][1], m.startedAt + MAX_MS).winner; } catch {} return settle(m, w, rs[0][0], rs[0][1], w ? 'single' : 'timeout'); }
  return settle(m, null, null, null, 'timeout');
}

live.onDisconnect((oid, c) => {
  const m = byUser.get(key(oid, c.uid));
  if (!m) return;
  if (m.status === 'invite') { if (m.a.cid === c.cid) { drop(m); live.sendToUser(oid, m.b.uid, { type: 'foos', ev: 'cancelled', id: m.id }); } return; }
  const me = m.a.uid === c.uid ? m.a : m.b;
  if (me.cid !== c.cid) return;
  tell(m, other(m, c.uid), { ev: 'peer-drop', uid: c.uid, sec: RULES.dropSec });
  timer(m, 'drop' + c.uid, RULES.dropSec * 1000, () => { if (matches.get(m.id) === m && me.cid === c.cid) { try { forfeit(oid, c.uid, m.id, 'disconnect'); } catch {} } });
});
setInterval(() => { const now = Date.now(); for (const [k, t] of lastChallenge) if (now - t > 60e3) lastChallenge.delete(k); for (const [k, b] of buckets) if (now - b.t > 60e3) buckets.delete(k); }, 60e3).unref();

/** GET /foos：桌子在不在、今天打了几局、我当前的对局 / 收到的邀请 */
function state(oid, uid) {
  const m = byUser.get(key(oid, uid));
  const peers = live.onlineIds(oid).filter(id => id !== uid && /^(admin|member)$/.test(office.role(oid, id) || '')).map(id => ({ id, name: nameOf(id), busy: byUser.has(key(oid, id)) }));
  return { table: office.hasFacility(oid, 'foosball'), rules: RULES, cap: config.foosDailyCap, used: usedToday(uid), points: pointsOf(uid), peers,
    match: m && m.status === 'playing' ? pub(m) : null,
    invite: m && m.status === 'invite' ? (m.b.uid === uid ? { id: m.id, from: m.a.uid, fromName: nameOf(m.a.uid), expires: m.expires, stake: RULES.stake } : { id: m.id, to: m.b.uid, mine: true, expires: m.expires }) : null };
}
module.exports = { RULES, challenge, accept, decline, cancel, relay, rejoin, report, forfeit, state, judge, _matches: matches };
