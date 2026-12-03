// 办公室聊天（v0.26）：办公室右侧的窄聊天栏。
//   每个办公室一份记录（表 office_chat），只有成员能看 / 发；最近 300 条保留，更早的自动删掉；一条最多 200 个字、只能一行，
//   不收控制 / 不可见字符；同一个人发得太快会被拦（每条至少间隔 0.7 秒）。文字原样存，页面上一律按纯文本显示（不解析 HTML）。
//   体验办公室没有成员也没有记录：只下发几句示例对话（按语言、按天轮换），不能发。
const db = require('./db');
const nick = require('./nick');
const err = (msg, status = 400) => Object.assign(new Error(msg), { expose: true, status });

const MAX = 200, KEEP = 300, PAGE = 60, GAP = 700;
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('zh', { granularity: 'grapheme' }) : null;
const graphemes = s => (seg ? [...seg.segment(s)].length : [...s].length);
const INVISIBLE = /[\u00AD\u115F\u1160\u3164\uFFA0\u2800\u180E\u034F\u17B4\u17B5]/u;
const BAD = /[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/u;
const EMOJI_ZWJ = /(\p{Extended_Pictographic}[\u{1F3FB}-\u{1F3FF}\uFE0F]?)\u200D(?=\p{Extended_Pictographic})/gu;

/** 校验并整理一条消息；不合法抛错；返回整理后的文字（不会是空的） */
function clean(raw) {
  if (typeof raw !== 'string') throw err('请输入要发送的文字');
  if (raw.length > MAX * 8) throw err(`一条消息最多 ${MAX} 个字`);
  if (/[\r\n]/.test(raw)) throw err('消息只能写一行');
  const s = raw.replace(/[\t\u0020\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]+/g, ' ').trim();
  if (!s) throw err('请输入要发送的文字');
  if (BAD.test(s.replace(EMOJI_ZWJ, '$1')) || INVISIBLE.test(s)) throw err('消息不能包含控制字符或不可见字符');
  if (graphemes(s) > MAX) throw err(`一条消息最多 ${MAX} 个字`);
  return s;
}
const view = r => ({ id: r.id, uid: r.user_id, name: nick.nickOf(r.user_id) || r.username || '', text: r.text, at: r.created_at });
const SEL = 'SELECT c.id, c.user_id, c.text, c.created_at, u.username FROM office_chat c JOIN users u ON u.id = c.user_id';

/** 最近的消息（旧的在前）；before = 只取 id 比它小的（翻更早的记录） */
function list(oid, { before, limit } = {}) {
  const n = Math.max(1, Math.min(PAGE, Number(limit) || PAGE)), b = Number(before) > 0 ? Number(before) : 0;
  const rows = b ? db.prepare(`${SEL} WHERE c.office_id = ? AND c.id < ? ORDER BY c.id DESC LIMIT ?`).all(oid, b, n)
    : db.prepare(`${SEL} WHERE c.office_id = ? ORDER BY c.id DESC LIMIT ?`).all(oid, n);
  return rows.reverse().map(view);
}
const last = new Map(); // `${oid}:${uid}` → 上次发送时间
function post(oid, uid, raw) {
  const text = clean(raw), k = oid + ':' + uid, now = Date.now();
  if (now - (last.get(k) || 0) < GAP) throw err('发得太快了，稍等一下再发', 429);
  if (last.size > 20000) last.clear();
  last.set(k, now);
  const id = db.prepare('INSERT INTO office_chat (office_id, user_id, text, created_at) VALUES (?,?,?,?)').run(oid, uid, text, now).lastInsertRowid;
  db.prepare('DELETE FROM office_chat WHERE office_id = ? AND id <= (SELECT id FROM office_chat WHERE office_id = ? ORDER BY id DESC LIMIT 1 OFFSET ?)').run(oid, oid, KEEP);
  return view(db.prepare(`${SEL} WHERE c.id = ?`).get(Number(id)));
}

// 体验办公室：示例同事的几句对话（按语言；时间固定在「刚才」附近，由服务器每次现算）
const SAMPLES = {
  zh: ['早呀，今天的站会十点开 ☀️', '收到～我先把方案过一遍', '茶水间新到了一批咖啡豆 ☕', '谁有空帮我看下这个设计稿？', '我来！五分钟后找你 🙌'],
  en: ['Morning! Stand-up is at 10 ☀️', 'Got it — I’ll skim the plan first', 'New coffee beans in the pantry ☕', 'Anyone free to review this design?', 'I’m in! Ping you in 5 🙌'],
};
function trialSamples(npcs, lang, now = Date.now()) {
  const L = SAMPLES[lang === 'en' ? 'en' : 'zh'], who = (npcs || []).slice(0, 3);
  if (!who.length) return [];
  return L.map((text, i) => ({ id: -(i + 1), uid: who[i % who.length].id, name: who[i % who.length].name, text, at: now - (L.length - i) * 3 * 60e3, npc: true }));
}

module.exports = { MAX, KEEP, PAGE, GAP, clean, graphemes, list, post, trialSamples };
