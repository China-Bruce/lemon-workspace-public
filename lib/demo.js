// 演示数据（仅本地体验用）：DEMO_DATA=1 时生成两个示例办公室和几位示例同事；DEMO_DATA=0 时删除之前生成的示例数据。
// 未设置 DEMO_DATA（服务器默认）时什么都不做。不会创建管理员账号。
const bcrypt = require('bcryptjs');
const db = require('./db');
const points = require('./points');
const office = require('./office');
const { today } = require('./time');

const DEMO_PASSWORD = 'demo123';
// 示例办公室：[名称, 工位数, 场景, 公共设施 slug]
const OFFICES = [
  ['柠檬设计部', 8, 'n8-studio', ['f_water', 'f_sofa', 'f_meeting', 'f_bookshelf', 'f_plant', 'f_whiteboard']],
  ['增长小组', 5, 'n5-green', ['f_water', 'f_meeting', 'f_plant']],
];
// [用户名, 头像, 装饰 slug 列表, { 办公室序号: 工位 }, 今日任务 [标题, 开始, 结束, 颜色, 加班, 办公室序号]]
const PEOPLE = [
  ['小林', 'a2', ['monstera', 'latte', 'lamp'], { 0: 1, 1: 2 }, [['需求评审', '09:00', '10:30', 'sky', 0, 0], ['首页改版设计', '10:30', '12:00', 'sage', 0, 0], ['增长周会', '14:00', '15:00', 'rose', 0, 1], ['设计走查', '15:00', '17:30', 'lilac', 0, 0]]],
  ['阿青', 'a5', ['tulip', 'matcha', 'whitenoise'], { 0: 2 }, [['接口联调', '09:30', '12:00', 'sand', 0, 0], ['修复登录 Bug', '13:30', '15:00', 'rose', 0, 0], ['写周报', '16:00', '18:00', 'slate', 0, 0]]],
  ['周周', 'a3', ['cactus', 'frame'], { 0: 4 }, [['客户电话', '10:00', '11:00', 'rose', 0, 0], ['整理用户反馈', '11:00', '12:00', 'sage', 0, 0], ['版本发布', '17:00', '20:00', 'sky', 1, 0]]],
  ['Mia', 'a8', ['sunflower', 'mushroom', 'rain'], { 0: 6 }, [['晨会', '09:00', '09:30', 'slate', 0, 0], ['数据分析', '09:30', '12:00', 'sky', 0, 0], ['竞品调研', '14:00', '18:00', 'sand', 0, 0]]],
  ['老K', 'a6', ['olive', 'cafe'], { 0: 7 }, [['代码 Review', '08:30', '10:00', 'lilac', 0, 0], ['架构方案', '10:00', '12:00', 'sage', 0, 0], ['带新人', '15:00', '17:00', 'sand', 0, 0]]],
  ['Ada', 'a9', ['monstera', 'lamp'], { 1: 1 }, [['投放复盘', '09:30', '11:00', 'sky', 0, 1], ['A/B 实验设计', '11:00', '12:00', 'sage', 0, 1], ['渠道沟通', '14:00', '16:30', 'sand', 0, 1]]],
  ['阿杰', 'a4', ['cactus', 'latte'], { 1: 3 }, [['SEO 优化', '09:00', '12:00', 'lilac', 0, 1], ['数据看板', '13:30', '17:00', 'sky', 0, 1]]],
  ['Nina', 'a10', ['tulip', 'frame'], { 1: 5 }, [['用户访谈', '10:00', '11:30', 'rose', 0, 1], ['活动策划', '14:00', '18:00', 'sage', 0, 1]]],
];

const toMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const getMeta = k => { const r = db.prepare('SELECT value FROM meta WHERE key = ?').get(k); return r ? r.value : null; };
const setMeta = (k, v) => db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, String(v));
const parse = k => { try { return JSON.parse(getMeta(k) || '[]'); } catch { return []; } };
const demoIds = () => parse('demo_user_ids');
const demoOffices = () => parse('demo_office_ids').filter(id => office.byId(id));

function addTodayTasks(ids, oids) {
  const d = today();
  const has = db.prepare('SELECT 1 FROM tasks WHERE user_id = ? AND date = ? LIMIT 1');
  const ins = db.prepare('INSERT INTO tasks (user_id, date, title, start_min, end_min, overtime, color, office_id) VALUES (?,?,?,?,?,?,?,?)');
  PEOPLE.forEach((p, i) => {
    const id = ids[i];
    if (!id || has.get(id, d)) return;
    for (const [title, s, e, color, ot, oi] of p[4]) ins.run(id, d, title, toMin(s), toMin(e), ot ? 1 : 0, color, oids[oi] || null);
  });
}

/** 生成示例办公室 + 同事（已存在则只补上「今天」的示例任务；用户名被占用的跳过） */
const seed = db.transaction(() => {
  const alive = demoIds().filter(id => db.prepare('SELECT 1 FROM users WHERE id = ?').get(id));
  if (alive.length && demoOffices().length) { addTodayTasks(demoIds(), parse('demo_office_ids')); return { created: 0 }; }
  const hash = bcrypt.hashSync(DEMO_PASSWORD, 8);
  const insUser = db.prepare('INSERT INTO users (username, password_hash, avatar) VALUES (?,?,?)');
  const nameTaken = db.prepare('SELECT 1 FROM users WHERE username = ?');
  const itemId = db.prepare('SELECT id FROM items WHERE slug = ?');
  const insInv = db.prepare('INSERT OR IGNORE INTO inventory (user_id, item_id, equipped) VALUES (?,?,1)');
  const ids = [];
  for (const [name, avatar, decor] of PEOPLE) {
    if (nameTaken.get(name)) { ids.push(0); continue; }
    const id = Number(insUser.run(name, hash, avatar).lastInsertRowid);
    ids.push(id);
    points.change(id, 300, 'signup', '演示账号初始积分');
    for (const slug of decor) { const it = itemId.get(slug); if (it) insInv.run(id, it.id); }
  }
  const owner = ids.find(Boolean);
  const oids = [];
  if (owner) OFFICES.forEach(([name, n, scene, fac], oi) => {
    // 第二个办公室由 Ada 创建，小林是普通成员（演示「一个人加入多个办公室、不同角色」）
    const own = oi === 1 && ids[5] ? ids[5] : owner;
    const o = office.create({ name, deskCount: n, sceneId: scene, ownerId: own, skipLimit: true, autoSuffix: true });
    oids.push(o.id);
    PEOPLE.forEach((p, i) => {
      const uid = ids[i]; if (!uid || !(oi in p[3])) return;
      office.join(o.id, uid);
      db.prepare('UPDATE office_desks SET user_id = ?, claimed_at = datetime(\'now\') WHERE office_id = ? AND idx = ? AND user_id IS NULL').run(uid, o.id, p[3][oi]);
    });
    const by = ids.filter((uid, i) => uid && oi in PEOPLE[i][3]);
    fac.forEach((slug, k) => { const it = itemId.get(slug); if (it) db.prepare('INSERT OR IGNORE INTO office_facilities (office_id, key, item_id, user_id) VALUES (?,?,?,?)').run(o.id, office.FAC_BY_SLUG[slug], it.id, by[k % by.length]); });
  });
  setMeta('demo_user_ids', JSON.stringify(ids));
  setMeta('demo_office_ids', JSON.stringify(oids));
  addTodayTasks(ids, oids);
  return { created: ids.filter(Boolean).length, offices: oids.length };
});

/** 删除示例同事和示例办公室（级联删除其工位、装饰、任务、积分流水） */
const clear = db.transaction(() => {
  let removed = 0;
  for (const id of demoIds().filter(Boolean)) removed += Number(db.prepare('DELETE FROM users WHERE id = ?').run(id).changes);
  for (const id of parse('demo_office_ids')) db.prepare('DELETE FROM offices WHERE id = ?').run(id);
  setMeta('demo_user_ids', '[]'); setMeta('demo_office_ids', '[]');
  return { removed };
});

function apply(flag = process.env.DEMO_DATA) {
  if (flag === '1' || flag === 'true') return { mode: 'on', ...seed(), password: DEMO_PASSWORD, names: PEOPLE.map(p => p[0]) };
  if (flag === '0' || flag === 'false') return { mode: 'off', ...clear() };
  return { mode: 'none' };
}

/** 示例同事偶尔起身走动（只在 DEMO_DATA=1 时由启动代码调用）；每个示例办公室各自独立 */
let botTimer = null;
function startBot({ minGap = 9000, maxGap = 20000 } = {}) {
  if (botTimer) return;
  const live = require('./live');
  const Geo = require('../public/js/geo.js');
  const busyUntil = new Map();
  const seated = oid => { const o = office.byId(oid); return o ? demoIds().filter(id => id && db.prepare('SELECT 1 FROM office_desks WHERE office_id = ? AND user_id = ? AND idx <= ?').get(oid, id, office.deskCount(o))) : []; };
  const oids = demoOffices();
  oids.forEach(oid => { seated(oid).forEach(id => live.extraOnline(oid).add(id)); live.presenceChanged(oid); });
  // 给几位同事一个初始状态，让头顶标签有点内容
  const ids = demoIds();
  const st = db.prepare('SELECT status FROM office_activities WHERE office_id = ? AND user_id = ?');
  [[oids[0], ids[1], 'focus'], [oids[0], ids[4], 'meeting'], [oids[1], ids[6], 'focus']].forEach(([oid, id, s]) => { if (oid && id && !(st.get(oid, id) || {}).status) live.setStatus(oid, id, s); });
  const ALL = [['coffee', 0], ['water', 0], ['wander', 0], ['coffee', 0], ['read', 0], ['window', 16000], ['sofa', 20000], ['meet', 18000]];
  const tick = () => {
    botTimer = setTimeout(tick, minGap + Math.random() * (maxGap - minGap));
    const now = Date.now();
    const oid = oids[Math.floor(Math.random() * oids.length)];
    if (!oid || !office.byId(oid)) return;
    const free = seated(oid).filter(id => (busyUntil.get(oid + ':' + id) || 0) < now);
    if (!free.length) return;
    const id = free[Math.floor(Math.random() * free.length)];
    const PLAN = ALL.filter(([t]) => !Geo.NEEDS[t] || office.hasFacility(oid, Geo.NEEDS[t]));
    const [type, stay] = PLAN[Math.floor(Math.random() * PLAN.length)];
    try {
      live.setActivity(oid, id, type, 'seat');
      if (stay) {
        busyUntil.set(oid + ':' + id, now + stay + 30000);
        setTimeout(() => { try { live.setActivity(oid, id, 'return', { spot: type }); } catch {} }, stay + 8000).unref();
      } else busyUntil.set(oid + ':' + id, now + 40000);
    } catch { /* 太频繁等，忽略 */ }
  };
  botTimer = setTimeout(tick, 2500);
  botTimer.unref();
}

module.exports = { apply, startBot, DEMO_PASSWORD, demoOffices };
