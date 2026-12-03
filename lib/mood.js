// 今日状态：办公室左墙顶上那一行「昵称：内容」的滚动条。
//   每人在每个办公室各有一条（同一个人在不同办公室可以写不同的），只在写下它的那天（config.timezone，默认 Asia/Shanghai）有效，
//   过了零点自动作废（不用定时任务：读的时候只取 day = 今天的）。
//   clean(raw) → 校验后的文本（'' = 清除），不合法时抛错；list(oid) → 今天的 [{ uid, name, text, at }]
const db = require('./db');
const nick = require('./nick');
const { today } = require('./time');
const err = (msg, status = 400) => Object.assign(new Error(msg), { expose: true, status });

const MAX = 20; // 最多 20 个字（按「看起来的字」算：一个 emoji 算一个）
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('zh', { granularity: 'grapheme' }) : null;
const graphemes = s => (seg ? [...seg.segment(s)].length : [...s].length);
// 不可见 / 占位字符：韩文填充符、盲文空白、蒙古文元音分隔符、软连字符等（看起来是空的，可以用来刷空白条）
const INVISIBLE = /[\u00AD\u115F\u1160\u3164\uFFA0\u2800\u180E\u034F\u17B4\u17B5]/u;
// 控制 / 格式 / 私用 / 未分配字符、行分隔符一律不收；唯一的例外是夹在两个 emoji 之间的零宽连接符（👨‍💻 这种组合 emoji 要用到）
const BAD = /[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/u;
const EMOJI_ZWJ = /(\p{Extended_Pictographic}[\u{1F3FB}-\u{1F3FF}\uFE0F]?)\u200D(?=\p{Extended_Pictographic})/gu;

function clean(raw) {
  if (raw == null) return '';
  if (typeof raw !== 'string') throw err('今日状态需要是一行文字');
  if (raw.length > 200) throw err(`今日状态最多 ${MAX} 个字`);
  if (/[\r\n]/.test(raw)) throw err('今日状态只能写一行');
  const s = raw.replace(/[\t\u0020\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]+/g, ' ').trim();
  if (!s) return '';
  if (BAD.test(s.replace(EMOJI_ZWJ, '$1')) || INVISIBLE.test(s)) throw err('今日状态不能包含控制字符或不可见字符');
  if (graphemes(s) > MAX || [...s].length > MAX * 4) throw err(`今日状态最多 ${MAX} 个字`);
  return s;
}

const enabled = oid => { const r = db.prepare('SELECT show_moods FROM offices WHERE id = ?').get(oid); return !!r && r.show_moods !== 0; };
// 今天写过、而且现在还是成员的人（被移出的人那条已经删掉；这里再按成员表过滤一次，防止残留）
function list(oid) {
  return db.prepare(`SELECT m.user_id AS uid, m.text, m.updated_at AS at, u.username FROM office_moods m JOIN users u ON u.id = m.user_id
    JOIN office_members om ON om.office_id = m.office_id AND om.user_id = m.user_id WHERE m.office_id = ? AND m.day = ? ORDER BY m.updated_at, m.user_id`).all(oid, today())
    .map(r => ({ uid: r.uid, name: nick.nickOf(r.uid) || r.username, text: r.text, at: r.at }));
}
const last = new Map(); // `${oid}:${uid}` → 上次修改的时间；改得太勤会刷屏（每次都会推给办公室里所有人）
const GAP = 1000;
function set(oid, uid, raw) {
  const text = clean(raw), k = oid + ':' + uid, now = Date.now();
  if (now - (last.get(k) || 0) < GAP) throw err('改得太快了，稍等一下再试', 429);
  if (last.size > 20000) last.clear();
  last.set(k, now);
  if (!text) db.prepare('DELETE FROM office_moods WHERE office_id = ? AND user_id = ?').run(oid, uid);
  else db.prepare(`INSERT INTO office_moods (office_id, user_id, day, text, updated_at) VALUES (?,?,?,?,?)
    ON CONFLICT(office_id, user_id) DO UPDATE SET day = excluded.day, text = excluded.text, updated_at = excluded.updated_at`).run(oid, uid, today(), text, Date.now());
  return text;
}

// 体验办公室：示例同事有示例状态（按语言、按天轮换）；新人自己的那条只存在内存里（体验办公室不是真的办公室，重启后清空）
const SAMPLES = {
  zh: ['今天也要元气满满 ☀️', '咖啡续命中 ☕', '专注写方案，晚点回消息', '下午有空，随时找我 🙌', '周五啦 🎉', '在调一个奇怪的 bug 🐛', '新的一周，冲！', '今天适合摸鱼 🐟', '刚开完会，脑子有点满', '阳光很好，心情也好 🌤️', '求推荐好听的歌 🎧'],
  en: ['Full of energy today ☀️', 'Running on coffee ☕', 'Deep work, replies later', 'Free this afternoon 🙌', 'Happy Friday 🎉', 'Chasing a weird bug 🐛', 'New week, let’s go!', 'Slow day, slow pace 🐟', 'Just out of a meeting', 'Lovely sunshine today 🌤️', 'Any music tips? 🎧'],
};
const trialMine = new Map(); // uid → { day, text, at }
function trialList(npcs, me, lang) {
  const L = SAMPLES[lang === 'en' ? 'en' : 'zh'], d = today(), k = Number(d.replace(/-/g, '')) % L.length;
  const out = npcs.filter((p, i) => i % 3 !== 2).map((p, i) => ({ uid: p.id, name: p.name, text: L[(i + k) % L.length], at: 0, npc: true }));
  const m = trialMine.get(me.id);
  if (m && m.day === d) out.push({ uid: me.id, name: nick.nickOf(me.id) || me.username, text: m.text, at: m.at });
  return out;
}
function trialSet(uid, raw) {
  const text = clean(raw);
  if (!text) trialMine.delete(uid);
  else { if (trialMine.size > 5000) trialMine.clear(); trialMine.set(uid, { day: today(), text, at: Date.now() }); }
  return text;
}

module.exports = { MAX, clean, graphemes, enabled, list, set, trialList, trialSet };
