// 体验办公室：新注册、还没有任何办公室的人，先坐进一间「体验办公室」看看。
// 它不是真的办公室（不在 offices 表里，不出现在任何列表 / 在线人数 / 旁观里）：
// 布置来自网站管理员在后台设置的模板（存在 meta 表 trial_template，内存缓存），同事是示例角色（id 为负数）。
// 新人自己的工位是真的：在这里兑换的装饰记在自己账号上，以后进任何办公室都跟着走。
const db = require('./db');
const Scenes = require('../public/js/scenes.js');

const SLUG = 'trial'; // 正式办公室的 slug 字符集里没有 l，永远不会和它撞
const KEY = 'trial_template';
const FAC_SLUGS = ['f_coffee_pro', 'f_water', 'f_sofa', 'f_meeting', 'f_plant', 'f_bookshelf', 'f_whiteboard', 'f_floorlamp', 'f_purifier', 'f_foosball'];
const SEAT_OPTIONS = [...new Set(Scenes.SCENES.map(s => s.seats))].sort((a, b) => a - b);
// 示例同事：[名字, 头像, 状态]；最多 11 位（12 人布局留一个给新人）
const ROSTER = [['Leo', 'a2', ''], ['Mia', 'a8', 'focus'], ['阿青', 'a5', ''], ['Sam', 'a6', 'meeting'], ['Yuki', 'a9', ''], ['小林', 'a3', ''],
  ['Nora', 'a10', 'focus'], ['Kai', 'a7', ''], ['Nina', 'a1', 'rest'], ['周周', 'a4', ''], ['Ben', 'a6', '']];
// 示例同事今天的计划（甘特图里看得到），按语言给
const TASKS = {
  zh: [['需求评审', '首页改版设计'], ['接口联调', '写周报'], ['客户电话', '整理用户反馈'], ['数据分析', '竞品调研'], ['代码 Review', '架构方案'], ['投放复盘', '渠道沟通']],
  en: [['Spec review', 'Homepage redesign'], ['API integration', 'Weekly report'], ['Customer call', 'Sort user feedback'], ['Data analysis', 'Competitor research'], ['Code review', 'Architecture plan'], ['Campaign retro', 'Partner sync']],
};
const SLOTS = [[540, 690], [780, 1020]]; // 09:00–11:30、13:00–17:00
const COLORS = ['sky', 'sage', 'sand', 'rose', 'lilac', 'slate'];

const DEFAULT = {
  enabled: true,
  seats: 8,
  sceneId: 'n8-studio',
  skin: '',
  coworkers: null, // null = 自动（约六成工位有人）
  facilities: ['f_water', 'f_sofa', 'f_meeting', 'f_bookshelf', 'f_plant', 'f_whiteboard'],
  items: ['monstera', 'latte', 'lamp', 'tulip', 'matcha', 'cactus', 'frame', 'sunflower'],
  name: { zh: '体验办公室', en: 'Trial Office' },
  joinCard: true, // v0.13：显示「可以加入的办公室」卡片（官方 + 公开办公室）
  welcome: { zh: '欢迎！这是一间体验办公室，里面的同事都是示例角色。你的工位是真的：在商店里兑换的装饰会一直跟着你。准备好了就创建自己的办公室，或者用邀请码加入同事的办公室；也可以在「可以加入的办公室」里直接加入一间。',
    en: 'Welcome! This is a trial office and everyone here is a demo character. Your desk is real: anything you get in the shop stays with you. When you are ready, create your own office or join your team with an invite code. You can also join one right away from "Offices you can join".' },
};
const err = (msg, status = 400) => Object.assign(new Error(msg), { expose: true, status });
const autoCount = seats => Math.max(0, Math.min(seats - 1, Math.round(seats * 0.6)));

let cache = null;
function get() {
  if (cache) return cache;
  let t = null;
  try { const r = db.prepare('SELECT value FROM meta WHERE key = ?').get(KEY); t = r ? JSON.parse(r.value) : null; } catch { t = null; }
  cache = normalize(t || DEFAULT, true);
  return cache;
}
const enabled = () => get().enabled;
// 首次启动（或升级）时写入默认模板；已经有的不动
function migrate() { db.prepare('INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)').run(KEY, JSON.stringify(DEFAULT)); cache = null; }

const personalItems = () => db.prepare("SELECT slug, name, category FROM items WHERE active = 1 AND category NOT IN ('facility', 'music') ORDER BY sort").all();
const facilityItems = () => db.prepare("SELECT slug, name FROM items WHERE active = 1 AND category = 'facility' ORDER BY sort").all();
const text = (v, max, fb) => { const s = String(v == null ? '' : v).replace(/\r\n?/g, '\n').trim().slice(0, max); return s || fb; };

/** 校验并规范化模板。lenient = 读库时用：不合法的字段回退默认值而不是报错 */
function normalize(b, lenient = false) {
  b = b || {};
  const fail = (m, fb) => { if (lenient) return fb; throw err(m); };
  let seats = Number(b.seats);
  if (!SEAT_OPTIONS.includes(seats)) seats = fail(`人数需为 ${SEAT_OPTIONS.join(' / ')}`, DEFAULT.seats);
  let sc = Scenes.byId[String(b.sceneId || '')];
  if (!sc || sc.seats !== seats) sc = b.sceneId && !lenient ? fail('场景和人数不匹配') : Scenes.defaultFor(seats);
  let skin = String(b.skin || '');
  if (skin && !Scenes.SKINS.includes(skin)) skin = fail('不支持的皮肤', '');
  let coworkers = b.coworkers == null || b.coworkers === '' ? null : Number(b.coworkers);
  if (coworkers != null && !(Number.isInteger(coworkers) && coworkers >= 0 && coworkers <= seats - 1)) coworkers = fail(`示例同事需为 0–${seats - 1} 位`, null);
  const known = new Set(personalItems().map(i => i.slug));
  const items = [...new Set((Array.isArray(b.items) ? b.items : []).map(String))];
  if (!lenient && items.some(s => !known.has(s))) throw err('物品不存在');
  const facilities = [...new Set((Array.isArray(b.facilities) ? b.facilities : []).map(String))];
  if (!lenient && facilities.some(s => !FAC_SLUGS.includes(s))) throw err('设施不存在');
  const nm = b.name || {}, wc = b.welcome || {};
  return {
    enabled: b.enabled !== false, joinCard: b.joinCard !== false, seats, sceneId: sc.id, skin, coworkers,
    items: items.filter(s => known.has(s)).slice(0, 40), facilities: facilities.filter(s => FAC_SLUGS.includes(s)),
    name: { zh: text(nm.zh, 24, DEFAULT.name.zh), en: text(nm.en, 40, DEFAULT.name.en) },
    welcome: { zh: text(wc.zh, 300, ''), en: text(wc.en, 500, '') },
  };
}
function save(b) {
  const t = normalize(b);
  db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(KEY, JSON.stringify(t));
  cache = t;
  return t;
}

// 后台用的选项：人数、各人数下的场景、皮肤、可选物品和设施
function options() {
  return {
    seats: SEAT_OPTIONS,
    scenes: Scenes.SCENES.map(s => ({ id: s.id, name: s.name, seats: s.seats, view: s.view || 'iso', theme: s.theme, style: s.style, styleName: Scenes.THEMES[s.style].name, wide: Scenes.isWide(s) })),
    skins: Scenes.SKINS.map(k => { const T = Scenes.THEMES[k]; return { key: k, name: T.name, a: T.wallB[0], b: T.floor[1] }; }),
    items: personalItems(), facilities: facilityItems(), maxCoworkers: ROSTER.length, auto: Object.fromEntries(SEAT_OPTIONS.map(n => [n, autoCount(n)])),
  };
}

/** 按模板「摆」出这间办公室：示例同事坐 2 号起的工位，新人坐 1 号 */
function build(t = get()) {
  const n = Math.min(ROSTER.length, t.coworkers == null ? autoCount(t.seats) : t.coworkers);
  const cat = {};
  const cats = [];
  const all = personalItems();
  for (const slug of t.items) { const it = all.find(i => i.slug === slug); if (!it) continue; if (!cat[it.category]) { cat[it.category] = []; cats.push(it.category); } cat[it.category].push(it); }
  const npcs = ROSTER.slice(0, n).map(([name, avatar, status], i) => {
    // 每位同事最多摆 3 件（每类一件），不同人轮流用不同的物品
    const decor = [];
    for (let k = 0; k < Math.min(3, cats.length); k++) { const c = cats[(i + k) % cats.length], list = cat[c], it = list[i % list.length]; decor.push({ slug: it.slug, category: it.category }); }
    return { id: -(i + 1), desk: i + 2, name, avatar, status, decor };
  });
  const facilities = Object.fromEntries(t.facilities.map(s => [s.replace(/^f_/, ''), { by: null, byNick: null, byId: null, at: null }]));
  return { seats: t.seats, sceneId: t.sceneId, skin: t.skin, npcs, facilities, myDesk: 1 };
}
function npcTasks(npcs, lang) {
  const L = TASKS[lang === 'en' ? 'en' : 'zh'];
  return npcs.map((p, i) => ({ uid: p.id, tasks: SLOTS.map(([s, e], k) => ({ id: -(i * 10 + k + 1), user_id: p.id, title: L[i % L.length][k], start_min: s + (i % 3) * 30, end_min: e - (i % 2) * 30, overtime: 0, color: COLORS[(i + k) % COLORS.length], private: false })) }));
}

module.exports = { SLUG, KEY, DEFAULT, get, enabled, migrate, save, normalize, options, build, npcTasks, autoCount, ROSTER, _reset: () => { cache = null; } };
