// 办公室背景音乐（全办公室同步）
// - 服务器只存每个办公室的 { 哪首、这首第 0 秒对应的服务器时间、暂停在第几秒、播放方式、随机种子 }，变化时通过 SSE 广播一次；
//   每个人的浏览器按服务器时间算出现在该放到哪一秒，自己下载音频文件（/music/*.webm|m4a，带哈希、可长期缓存）。
//   音频不经过服务器转发，也不走 WebRTC；没人收听时不产生任何音频流量。
// - 谁可以切歌 / 暂停：办公室的任何成员（旁观者不行）；办公室管理员可以设为「仅管理员可切换」。
// - 网站管理员可以在 /admin「功能开关」里整站关闭（settings.music_enabled，默认开启），实时生效，不用重启。
const crypto = require('crypto');
const db = require('./db');
const nick = require('./nick');
const TRACKS = require('./music-tracks');
const Seq = require('../public/js/music.js');

const err = (msg, status = 400, code) => Object.assign(new Error(msg), { status, expose: true, code });
const MODES = ['list', 'one', 'shuffle'];
const enabled = () => db.getSetting('music_enabled', '1') !== '0';
const DISABLED = () => err('音乐功能已关闭', 403, 'music_disabled');
const trackIds = new Set(TRACKS.map(t => t.id));
// 曲目表只下发播放需要的字段（标题、作者、授权、来源都在里面，面板的「音乐来源」直接用）
const publicTracks = () => TRACKS.map(t => ({ id: t.id, kind: t.kind, title: t.title, author: t.author, license: t.license, source: t.source, duration: t.duration, webm: t.webm, m4a: t.m4a }));

function row(oid) { return db.prepare('SELECT * FROM office_music WHERE office_id = ?').get(oid); }
/** 没有记录 = 从第一首开始的「电台」：顺序播放、一直在放（startedAt = 0），谁打开收听都能马上听到 */
function state(oid) {
  const r = row(oid);
  if (!r || !trackIds.has(r.track)) return { track: TRACKS[0].id, mode: 'list', seed: 1, startedAt: 0, pausedPos: null, adminOnly: !!(r && r.admin_only), by: null, at: 0 };
  return { track: r.track, mode: MODES.includes(r.mode) ? r.mode : 'list', seed: r.seed, startedAt: r.started_at, pausedPos: r.paused_pos, adminOnly: !!r.admin_only, by: r.by_user ? (nick.nickOf(r.by_user) || (db.prepare('SELECT username FROM users WHERE id = ?').get(r.by_user) || {}).username || null) : null, at: r.updated_at };
}
function save(oid, st, uid) {
  db.prepare(`INSERT INTO office_music (office_id, track, mode, seed, started_at, paused_pos, admin_only, by_user, updated_at) VALUES (?,?,?,?,?,?,?,?,?)
    ON CONFLICT(office_id) DO UPDATE SET track = excluded.track, mode = excluded.mode, seed = excluded.seed, started_at = excluded.started_at, paused_pos = excluded.paused_pos,
    admin_only = excluded.admin_only, by_user = excluded.by_user, updated_at = excluded.updated_at`)
    .run(oid, st.track, st.mode, st.seed, Math.round(st.startedAt), st.pausedPos == null ? null : +Number(st.pausedPos).toFixed(2), st.adminOnly ? 1 : 0, uid || null, Date.now());
}

const last = new Map();
setInterval(() => { const now = Date.now(); for (const [k, t] of last) if (now - t > 60e3) last.delete(k); }, 60e3).unref();

/**
 * 切歌 / 暂停 / 播放方式 / 锁定。返回新的状态（调用方负责广播）
 * body.action：play | pause | next | prev | pick（body.track）| mode（body.mode）| lock（body.adminOnly，仅办公室管理员）
 */
function act(oid, user, role, body = {}) {
  if (!enabled()) throw DISABLED();
  if (!role) throw err('旁观模式只能收听', 403);
  const a = String(body.action || '');
  const cur = state(oid), now = Date.now();
  if (a === 'lock') { if (role !== 'admin') throw err('需要办公室管理员权限', 403); }
  else if (cur.adminOnly && role !== 'admin') throw err('本办公室的音乐只有管理员可以切换', 403);
  const k = oid + ':' + user.id;
  if (now - (last.get(k) || 0) < 300) throw err('慢一点～', 429);
  last.set(k, now);
  const pos = Seq.at(TRACKS, cur, now);
  const paused = cur.pausedPos != null;
  // 以「现在在放的那首」为新起点重新记录，之后的顺序不变（同一个种子、同一个列表）
  const at = (track, offset, pause) => Object.assign(cur, { track, pausedPos: pause ? offset : null, startedAt: pause ? 0 : now - offset * 1000 });
  if (a === 'play') { if (paused) at(cur.track, cur.pausedPos, false); }
  else if (a === 'pause') { if (!paused) at(pos.id, pos.offset, true); }
  else if (a === 'next') at(Seq.step(TRACKS, cur, pos, 1), 0, false);
  else if (a === 'prev') at(pos.offset > 3 ? pos.id : Seq.step(TRACKS, cur, pos, -1), 0, false);
  else if (a === 'pick') { if (!trackIds.has(body.track)) throw err('没有这首曲子'); at(body.track, 0, false); }
  else if (a === 'mode') {
    if (!MODES.includes(body.mode)) throw err('不支持的播放方式');
    at(pos.id, pos.offset, paused); cur.mode = body.mode;
    if (body.mode === 'shuffle') cur.seed = crypto.randomInt(1, 2 ** 31);
  } else if (a === 'lock') cur.adminOnly = !!body.adminOnly;
  else throw err('不支持的操作');
  save(oid, cur, user.id);
  return state(oid);
}
const setEnabled = on => db.setSetting('music_enabled', on ? '1' : '0');

module.exports = { TRACKS, publicTracks, state, act, enabled, setEnabled, DISABLED };
