// 实时通道（SSE）+ 人物活动 / 状态 / 在线状态 + 语音信令下发
// - 每个办公室一个独立的「频道」(hub)：事件只在本办公室内广播，彼此完全隔离
// - SSE 只是一条长连接的 HTTP 响应，Nginx 只需关闭缓冲即可转发（见 README / deploy/nginx-lemonworkspace.conf）
// - 单进程内存广播：PM2 请保持 fork 单实例（ecosystem.config.js 已如此）
const crypto = require('crypto');
const db = require('./db');

// 活动类型：auto = 做完自动回工位；stay = 一直停着直到「回到工位」
const ACTIVITIES = { coffee: 'auto', water: 'auto', read: 'auto', wander: 'auto', window: 'stay', sofa: 'stay', meet: 'stay', return: 'return' };
const STATUSES = { '': '', focus: '专注中', rest: '休息中', meeting: '开会中' };
const SPOTS = ['coffee', 'water', 'read', 'window', 'sofa', 'meet'];
const err = (msg, status = 400) => Object.assign(new Error(msg), { status, expose: true });

const hubs = new Map(); // officeId -> { clients:Set<{res,uid,cid,member}>, online:Map<uid,n>, offlineTimers, extra:Set, presenceT, officeT }
function hub(oid) {
  let h = hubs.get(oid);
  if (!h) { h = { clients: new Set(), online: new Map(), offlineTimers: new Map(), extra: new Set(), presenceT: 0, officeT: 0 }; hubs.set(oid, h); }
  return h;
}
const listeners = { disconnect: [] }; // 语音模块订阅：某条连接断开

function send(res, msg) { res.write(`data: ${JSON.stringify(msg)}\n\n`); }
/** 只发给某个办公室里的连接 */
function broadcast(oid, msg) { msg.now = Date.now(); const h = hubs.get(oid); if (!h) return; for (const c of h.clients) { try { send(c.res, msg); } catch {} } }
/** 只发给本办公室的成员连接（旁观者、未登录的不发）：聊天用 */
function broadcastMembers(oid, msg) { msg.now = Date.now(); const h = hubs.get(oid); if (!h) return; for (const c of h.clients) { if (!c.member) continue; try { send(c.res, msg); } catch {} } }
/** 只发给某一条连接（语音信令用） */
function sendToCid(oid, cid, msg) {
  const h = hubs.get(oid); if (!h) return false;
  for (const c of h.clients) if (c.cid === cid) { try { send(c.res, { ...msg, now: Date.now() }); return true; } catch { return false; } }
  return false;
}
/** 发给某个人在这个办公室里的所有成员连接（对战邀请用） */
function sendToUser(oid, uid, msg) {
  const h = hubs.get(oid); if (!h) return 0; let n = 0;
  for (const c of h.clients) if (c.uid === uid && c.member) { try { send(c.res, { ...msg, now: Date.now() }); n++; } catch {} }
  return n;
}
function connOf(oid, cid) { const h = hubs.get(oid); if (!h) return null; for (const c of h.clients) if (c.cid === cid) return c; return null; }

function onlineIds(oid) { const h = hub(oid); return [...new Set([...h.online.keys(), ...h.extra])].sort((a, b) => a - b); }
function presenceChanged(oid) { const h = hub(oid); clearTimeout(h.presenceT); h.presenceT = setTimeout(() => broadcast(oid, { type: 'presence', online: onlineIds(oid) }), 150); }
const extraOnline = oid => hub(oid).extra;

// 全站在线：所有办公室（含体验办公室）里打开着页面的登录用户（同一个人开多个页面/多个办公室只算一次）。
// 只下发一个数字，不带任何人的身份；人数变化时合并 1 秒再推送，没变化就不推
const site = { conns: new Map(), offT: new Map(), sent: -1, t: 0 };
const siteOnline = () => site.conns.size; // 宽限期里的人（计数为 0）也还算在线
function siteChanged() {
  if (site.t) return;
  site.t = setTimeout(() => {
    site.t = 0; const n = siteOnline(); if (n === site.sent) return;
    site.sent = n; const msg = { type: 'site', online: n, now: Date.now() };
    for (const h of hubs.values()) for (const c of h.clients) { try { send(c.res, msg); } catch {} }
  }, 1000);
  site.t.unref && site.t.unref();
}
function siteAdd(uid) {
  clearTimeout(site.offT.get(uid)); site.offT.delete(uid);
  const n = site.conns.get(uid) || 0; site.conns.set(uid, n + 1); if (!n) siteChanged();
}
function siteDel(uid) {
  const n = (site.conns.get(uid) || 1) - 1;
  if (n > 0) return site.conns.set(uid, n);
  // 和办公室在线一样留 4 秒：刷新页面、切换办公室不会让人数闪一下
  site.offT.set(uid, setTimeout(() => { site.offT.delete(uid); if (site.conns.get(uid) === 0) { site.conns.delete(uid); siteChanged(); } }, 4000));
  site.conns.set(uid, 0);
}

function rowToActivity(r) {
  if (!r || !r.type) return null;
  let from = 'seat';
  try { from = JSON.parse(r.from_json || '"seat"'); } catch {}
  return { type: r.type, from, arg: r.arg, startedAt: r.started_at };
}
function snapshot(oid) {
  const rows = db.prepare('SELECT a.* FROM office_activities a JOIN office_desks d ON d.office_id = a.office_id AND d.user_id = a.user_id WHERE a.office_id = ?').all(oid);
  const activities = {}, statuses = {};
  for (const r of rows) {
    const a = rowToActivity(r);
    // 已经结束很久的自动活动不再下发（客户端也能算出来，这里只是减小体积）
    if (a && !(ACTIVITIES[a.type] !== 'stay' && Date.now() - a.startedAt > 10 * 60 * 1000)) activities[r.user_id] = a;
    if (r.status) statuses[r.user_id] = r.status;
  }
  return { now: Date.now(), activities, statuses, online: onlineIds(oid), site: siteOnline() };
}

function ensureRow(oid, uid) { db.prepare('INSERT OR IGNORE INTO office_activities (office_id, user_id) VALUES (?,?)').run(oid, uid); }
function getRow(oid, uid) { return db.prepare('SELECT * FROM office_activities WHERE office_id = ? AND user_id = ?').get(oid, uid); }
function currentActivity(oid, uid) { return rowToActivity(getRow(oid, uid)); }

/** 规范化「出发位置」：'seat' | {spot} | {x,y} */
function normFrom(from, prev) {
  if (from === 'seat') return 'seat';
  if (from && typeof from === 'object') {
    if (SPOTS.includes(from.spot)) return { spot: from.spot };
    const x = Number(from.x), y = Number(from.y);
    if (Number.isFinite(x) && Number.isFinite(y)) return { x: Math.max(0, Math.min(40, +x.toFixed(2))), y: Math.max(0, Math.min(40, +y.toFixed(2))) };
  }
  // 未指定：如果上一个活动是「停留型」，从那个地点出发，否则从工位出发
  if (prev && ACTIVITIES[prev.type] === 'stay') return { spot: prev.type };
  return 'seat';
}

const lastAct = new Map();
function setActivity(oid, uid, type, from) {
  if (!(type in ACTIVITIES)) throw err('不支持的活动');
  const now = Date.now(), k = oid + ':' + uid;
  if (now - (lastAct.get(k) || 0) < 600) throw err('慢一点～', 429);
  lastAct.set(k, now);
  ensureRow(oid, uid);
  const prev = rowToActivity(getRow(oid, uid));
  const f = normFrom(from, prev);
  const arg = type === 'wander' ? Math.floor(Math.random() * 1e6) : 0;
  db.prepare('UPDATE office_activities SET type = ?, from_json = ?, arg = ?, started_at = ? WHERE office_id = ? AND user_id = ?').run(type, JSON.stringify(f), arg, now, oid, uid);
  const activity = { type, from: f, arg, startedAt: now };
  broadcast(oid, { type: 'activity', uid, activity });
  return activity;
}
function clearActivity(oid, uid) {
  const r = getRow(oid, uid);
  if (r && r.type) {
    db.prepare('UPDATE office_activities SET type = NULL, from_json = NULL, started_at = 0 WHERE office_id = ? AND user_id = ?').run(oid, uid);
    broadcast(oid, { type: 'activity', uid, activity: null });
  }
}
function setStatus(oid, uid, status) {
  if (!(status in STATUSES)) throw err('不支持的状态');
  ensureRow(oid, uid);
  db.prepare('UPDATE office_activities SET status = ?, status_at = ? WHERE office_id = ? AND user_id = ?').run(status, Date.now(), oid, uid);
  broadcast(oid, { type: 'status', uid, status });
  return status;
}
const lastWave = new Map();
// 限流用的时间戳只需要保留几秒：每分钟清一次，避免长期运行时 Map 无限增长
setInterval(() => { const now = Date.now(); for (const [k, t] of lastAct) if (now - t > 60e3) lastAct.delete(k); for (const [k, t] of lastWave) if (now - t > 60e3) lastWave.delete(k); }, 60e3).unref();
function wave(oid, from, to) {
  const k = oid + ':' + from + ':' + to, now = Date.now();
  if (now - (lastWave.get(k) || 0) < 2500) throw err('刚刚打过招呼啦', 429);
  lastWave.set(k, now);
  broadcast(oid, { type: 'wave', from, to });
}

/**
 * GET /api/o/:slug/events —— SSE
 * member=false 表示平台管理员以「旁观」身份查看，不计入在线、不能进语音
 */
function handleEvents(req, res, user, oid, { member = true, extra = {} } = {}) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',          // 告诉 Nginx 不要缓冲
  });
  res.write('retry: 3000\n\n');
  const h = hub(oid);
  const c = { res, uid: user ? user.id : 0, cid: crypto.randomBytes(9).toString('base64url'), member };
  h.clients.add(c);
  if (c.uid && member) {
    clearTimeout(h.offlineTimers.get(c.uid));
    const n = h.online.get(c.uid) || 0;
    h.online.set(c.uid, n + 1);
    if (!n) presenceChanged(oid);
  }
  if (c.uid) siteAdd(c.uid);
  send(res, { type: 'hello', cid: c.cid, ...snapshot(oid), ...(typeof extra === 'function' ? extra() : extra) });
  const ping = setInterval(() => { try { res.write(`: ping ${Date.now()}\n\n`); } catch {} }, 20000);
  req.on('close', () => {
    clearInterval(ping);
    h.clients.delete(c);
    for (const fn of listeners.disconnect) { try { fn(oid, c); } catch (e) { console.error(e); } }
    if (c.uid) siteDel(c.uid);
    if (!c.uid || !member) return;
    const n = (h.online.get(c.uid) || 1) - 1;
    if (n > 0) { h.online.set(c.uid, n); return; }
    h.online.delete(c.uid);
    // 刷新页面会断开再连上，延迟几秒再判定离线，避免闪烁
    h.offlineTimers.set(c.uid, setTimeout(() => { h.offlineTimers.delete(c.uid); if (!h.online.has(c.uid)) presenceChanged(oid); }, 4000));
  });
}
// 体验办公室（/o/trial）：不是真办公室，没有成员 / 活动 / 语音，只连一条「在场」通道——
// 只为了让坐在里面的真人计入全站在线人数（同一个人在别处也开着页面只算一次；示例同事不算），
// 并收到人数变化；只下发这个数字（和全站开关 / 封号），不带任何办公室数据或别人的身份。
// 关页面 / 断网：连接断开后和普通办公室一样留 4 秒宽限再减人数
const TRIAL_HUB = 'trial';
const trialHere = new Map(); // uid -> { n: 连接数, since: 最早进来的时间 }
function handleTrialEvents(req, res, user) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 3000\n\n');
  const h = hub(TRIAL_HUB), c = { res, uid: user.id, cid: '', member: false, trial: true };
  h.clients.add(c); siteAdd(c.uid);
  const t = trialHere.get(c.uid); trialHere.set(c.uid, { n: (t ? t.n : 0) + 1, since: t ? t.since : Date.now() });
  send(res, { type: 'hello', trial: true, now: Date.now(), site: siteOnline() });
  const ping = setInterval(() => { try { res.write(`: ping ${Date.now()}\n\n`); } catch {} }, 20000);
  req.on('close', () => {
    clearInterval(ping); h.clients.delete(c); siteDel(c.uid);
    const x = trialHere.get(c.uid); if (!x) return;
    if (x.n > 1) x.n--; else trialHere.delete(c.uid);
  });
}
/** 现在坐在体验办公室里的真人（网站管理员后台看）：[{ uid, since }]，先进来的在前 */
const trialOnline = () => [...trialHere].map(([uid, x]) => ({ uid, since: x.since })).sort((a, b) => a.since - b.since);

/** 把某人从办公室踢出（被移除成员时）：关闭他在该办公室的所有实时连接 */
function kickUser(oid, uid, msg = { type: 'removed' }) {
  const h = hubs.get(oid); if (!h) return;
  for (const c of [...h.clients]) if (c.uid === uid) { try { send(c.res, { ...msg, now: Date.now() }); c.res.end(); } catch {} }
}
/** 全站封号：关闭此人在所有办公室的实时连接 */
function kickEverywhere(uid, msg) { for (const oid of hubs.keys()) kickUser(oid, uid, msg); }
/** 办公室被解散：关闭所有人的实时连接 */
function closeOffice(oid, msg) { const h = hubs.get(oid); if (!h) return; for (const c of [...h.clients]) { try { send(c.res, { ...msg, now: Date.now() }); c.res.end(); } catch {} } }

/** 工位 / 装饰 / 任务有变化：通知本办公室所有人刷新（合并 300ms 内的多次变化） */
function officeChanged(oid) { const h = hub(oid); clearTimeout(h.officeT); h.officeT = setTimeout(() => broadcast(oid, { type: 'office' }), 300); }
/** 用户本人的东西（头像 / 装饰）变了：通知他所在的每个办公室 */
function userChanged(uid) { for (const r of db.prepare('SELECT office_id FROM office_members WHERE user_id = ?').all(uid)) officeChanged(r.office_id); }

/** 全站所有实时连接都发一条（如网站管理员切换了功能开关） */
function broadcastAll(msg) { msg.now = Date.now(); for (const h of hubs.values()) for (const c of h.clients) { try { send(c.res, msg); } catch {} } }

const clientCount = oid => (oid == null ? [...hubs.values()].reduce((s, h) => s + h.clients.size, 0) : (hubs.get(oid) ? hubs.get(oid).clients.size : 0));
const onDisconnect = fn => listeners.disconnect.push(fn);

module.exports = { ACTIVITIES, STATUSES, snapshot, currentActivity, setActivity, clearActivity, setStatus, wave, handleEvents, kickUser, kickEverywhere, closeOffice, officeChanged, userChanged, extraOnline, presenceChanged, broadcast, broadcastMembers, broadcastAll, sendToCid, sendToUser, connOf, onlineIds, onDisconnect, clientCount, siteOnline, handleTrialEvents, trialOnline };
