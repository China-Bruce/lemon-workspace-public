const { open } = require('./sqlite');
const fs = require('fs');
const path = require('path');
const config = require('../config');

fs.mkdirSync(path.dirname(config.dbFile), { recursive: true });
const db = open(config.dbFile);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  avatar TEXT NOT NULL DEFAULT 'a1',
  points INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  last_checkin TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price INTEGER NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS inventory (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id INTEGER NOT NULL REFERENCES items(id),
  equipped INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, item_id)
);
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  title TEXT NOT NULL,
  start_min INTEGER NOT NULL,
  end_min INTEGER NOT NULL,
  overtime INTEGER NOT NULL DEFAULT 0,
  color TEXT NOT NULL DEFAULT 'sage',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_tasks_date ON tasks(date);
CREATE TABLE IF NOT EXISTS point_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  delta INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  type TEXT NOT NULL,            -- signup / checkin / purchase / recharge / admin / game（桌上足球对战押注 / 结算）
  note TEXT NOT NULL DEFAULT '',
  ref_id INTEGER,
  operator TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_logs_user ON point_logs(user_id, id);
CREATE TABLE IF NOT EXISTS recharge_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_yuan REAL NOT NULL,
  points INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  channel TEXT NOT NULL DEFAULT 'manual_qrcode',
  status TEXT NOT NULL DEFAULT 'pending', -- pending / approved / rejected
  external_trade_no TEXT,
  handled_by TEXT,
  handled_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

db.exec(`
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
-- 办公室背景音乐（全办公室同步）：只存「放哪首、从什么时候开始放、暂停在哪、播放方式」，音频本身由每个人的浏览器直接下载
CREATE TABLE IF NOT EXISTS office_music (
  office_id INTEGER PRIMARY KEY REFERENCES offices(id) ON DELETE CASCADE,
  track TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'list',      -- list 顺序 / one 单曲循环 / shuffle 随机
  seed INTEGER NOT NULL DEFAULT 1,        -- 随机顺序的种子（同一个种子 = 全办公室同一个顺序）
  started_at INTEGER NOT NULL DEFAULT 0,  -- 正在播放：这首歌第 0 秒对应的服务器时间（毫秒）
  paused_pos REAL,                        -- 暂停：停在这首歌的第几秒；NULL = 正在播放
  admin_only INTEGER NOT NULL DEFAULT 0,  -- 1 = 只有办公室管理员可以切歌 / 暂停
  by_user INTEGER,
  updated_at INTEGER NOT NULL DEFAULT 0
);
`);
const getSetting = (k, def = null) => { const r = db.prepare('SELECT value FROM settings WHERE key = ?').get(k); return r ? r.value : def; };
const setSetting = (k, v) => db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, String(v));

// 商品种子数据（slug 对应前端图标）
const ITEMS = [
  ['monstera', '龟背竹', 'plant', 40, '放在工位旁的大叶绿植'],
  ['cactus', '小仙人掌', 'plant', 25, '耐旱、陪你熬夜'],
  ['olive', '橄榄树', 'plant', 60, '地中海的松弛感'],
  ['succulent', '多肉拼盆', 'plant', 30, '三株多肉挤在一只浅盆里'],
  ['pothos', '绿萝', 'plant', 35, '垂下来的心形叶，好养不挑'],
  ['snake', '虎皮兰', 'plant', 45, '挺拔的剑叶，夜里也在净化空气'],
  ['terrarium', '苔藓微景观', 'plant', 55, '玻璃罩里的一小片森林'],
  ['bonsai', '松树盆景', 'plant', 70, '一棵慢慢长的小松树，适合发呆'],
  ['tulip', '郁金香', 'flower', 30, '一束柔粉郁金香'],
  ['sunflower', '向日葵', 'flower', 35, '永远朝向光'],
  ['daisy', '雏菊', 'flower', 28, '玻璃罐里的一把小雏菊'],
  ['babysbreath', '满天星', 'flower', 32, '细碎的白色小花，像一小片星空'],
  ['lavender', '薰衣草', 'flower', 35, '淡淡的香气，帮你慢下来'],
  ['rose', '玫瑰', 'flower', 40, '三朵玫瑰，送给认真工作的自己'],
  ['hydrangea', '绣球', 'flower', 45, '一大团蓝紫色的绣球花'],
  ['cherry', '樱花枝', 'flower', 50, '一枝早樱，桌上就是春天'],
  ['lamp', '北欧台灯', 'lamp', 45, '暖白光，专注时刻'],
  ['mushroom', '蘑菇氛围灯', 'lamp', 55, '柔和的暖橘色光晕'],
  ['lemonlamp', '柠檬小夜灯', 'lamp', 40, 'Lemon 家的招牌小夜灯'],
  ['lantern', '和纸灯', 'lamp', 45, '木框和纸，透出柔和的光'],
  ['saltlamp', '盐晶灯', 'lamp', 50, '暖橘色的岩盐晶体'],
  ['cloudlamp', '云朵灯', 'lamp', 55, '一朵发光的小云'],
  ['moonlamp', '月球灯', 'lamp', 65, '把月亮摆在桌上'],
  ['banker', '绿罩台灯', 'lamp', 75, '黄铜灯座配墨绿玻璃灯罩'],
  ['frame', '风景相框', 'frame', 30, '远山与湖'],
  ['polaroid', '拍立得', 'frame', 25, '一张海边日落的拍立得'],
  ['pcat', '猫咪照片', 'frame', 30, '橘猫的标准坐姿照'],
  ['stars', '夜空', 'frame', 35, '弯月、星星和远山'],
  ['wave', '浪花', 'frame', 35, '一道卷起的浪花'],
  ['abstract', '色块小画', 'frame', 40, '柔和的几何色块'],
  ['herbarium', '植物标本', 'frame', 40, '压平的蕨叶标本'],
  ['calli', '圆相', 'frame', 45, '一笔画成的禅意圆'],
  ['latte', '拿铁', 'cup', 15, '一杯热拿铁'],
  ['matcha', '抹茶', 'cup', 20, '清爽回甘'],
  ['americano', '冰美式', 'cup', 15, '加冰，提神'],
  ['soda', '青柠气泡水', 'cup', 16, '冒泡的青柠和薄荷'],
  ['lemontea', '柠檬茶', 'cup', 18, '冰红茶配一片柠檬'],
  ['cocoa', '热可可', 'cup', 18, '上面漂着棉花糖'],
  ['boba', '珍珠奶茶', 'cup', 22, '下午三点的快乐'],
  ['gaiwan', '盖碗茶', 'cup', 25, '青瓷盖碗，慢慢喝'],
  ['whitenoise', '白噪音', 'music', 50, '屏蔽杂音的柔和白噪音'],
  ['rain', '雨声', 'music', 60, '窗外细雨'],
  ['cafe', '深夜咖啡馆', 'music', 80, '低沉温暖的环境底噪'],
  ['stream', '溪流', 'music', 60, '石头间流过的清水'],
  ['crickets', '夏夜虫鸣', 'music', 60, '窗外草丛里的蟋蟀'],
  ['chimes', '风铃', 'music', 65, '微风吹过风铃'],
  ['waves', '海浪', 'music', 70, '一阵一阵涌上沙滩'],
  ['forest', '林间鸟鸣', 'music', 70, '树林里的风声和鸟叫'],
  ['fireplace', '壁炉', 'music', 80, '木柴噼啪作响'],
  // 宠物（category = pet）：个人物品；放出来后在办公室公共区域里溜达，所有人都看得到
  ['pet_hamster', '仓鼠', 'pet', 90, '圆滚滚的小仓鼠，腮帮子里永远藏着瓜子'],
  ['pet_turtle', '小乌龟', 'pet', 90, '慢慢爬，不着急'],
  ['pet_rabbit', '垂耳兔', 'pet', 110, '雪白的小兔子，走两步就停下来嗅一嗅'],
  ['pet_cat', '橘猫', 'pet', 120, '橘色条纹，喜欢在你脚边打转'],
  ['pet_dog', '小金毛', 'pet', 120, '戴着红项圈，见谁都摇尾巴'],
  ['pet_parrot', '金刚鹦鹉', 'pet', 120, '红绿相间，会在办公室上空飞一阵、停一阵'],
  ['pet_shiba', '柴犬', 'pet', 140, '卷尾巴、白脸颊，自带微笑'],
  ['pet_corgi', '柯基', 'pet', 150, '短腿大耳朵，屁股一扭一扭'],
  // v0.28：新增 4 只（追加在末尾，老商品的 id 不变）
  ['pet_fox', '小狐狸', 'pet', 130, '橙红的大尾巴，尖耳朵，走路轻手轻脚'],
  ['pet_hedgehog', '小刺猬', 'pet', 100, '背上软软的小刺，缩成一团就不走了'],
  ['pet_penguin', '小企鹅', 'pet', 120, '穿黑礼服的小企鹅，走起路来一摇一摆'],
  ['pet_panda', '小熊猫', 'pet', 160, '黑眼圈、圆耳朵，最爱坐下来歇一会儿'],
  // 公共设施（category = facility）：整个办公室共用，每件只需一人购买
  ['f_coffee_pro', '意式咖啡机', 'facility', 160, '把茶水间的基础咖啡机升级成双头意式机'],
  ['f_water', '饮水机', 'facility', 60, '解锁「喝水」：冷热两用，桶装山泉'],
  ['f_sofa', '休息沙发', 'facility', 150, '解锁「去沙发歇会儿」：软软的三人沙发和小茶几'],
  ['f_meeting', '小会议桌', 'facility', 120, '解锁「去会议桌」：圆桌配四张小凳，站会、讨论都方便'],
  ['f_plant', '大型绿植', 'facility', 70, '一棵一人高的琴叶榕，办公室立刻有了生气'],
  ['f_bookshelf', '书架', 'facility', 90, '解锁「去书架翻翻书」：设计、产品、闲书都有'],
  ['f_whiteboard', '白板', 'facility', 50, '挂在墙上的大白板，写满想法和便利贴'],
  ['f_floorlamp', '落地灯', 'facility', 60, '放在角落的亚麻灯罩落地灯，晚上亮起暖光'],
  ['f_purifier', '空气净化器', 'facility', 80, '安静运转，办公室空气更清新'],
  // v0.10：大件娱乐设施，价格约为最贵设施（意式咖啡机 160）的 2.5 倍——全办公室共用、带一整套小游戏（单人练习 + 同事积分对战）
  ['f_foosball', '桌上足球机', 'facility', 400, '四人对战的经典桌上足球，点它开一局：单人练习或和同事积分对战'],
];
const insItem = db.prepare('INSERT OR IGNORE INTO items (slug,name,category,price,description,sort) VALUES (?,?,?,?,?,?)');
ITEMS.forEach((it, i) => insItem.run(...it, i));
// 老库：新商品按 INSERT OR IGNORE 补进来，顺序统一按上面的列表（同类放在一起）
const sortItem = db.prepare('UPDATE items SET sort = ? WHERE slug = ? AND sort <> ?');
ITEMS.forEach((it, i) => sortItem.run(i, it[0], i));
const parrotDesc = '红绿相间，会在办公室上空飞一阵、停一阵';
db.prepare('UPDATE items SET description = ? WHERE slug = ? AND description <> ?').run(parrotDesc, 'pet_parrot', parrotDesc);


// ---------- 多办公室 ----------
// 每个办公室彼此隔离：工位、场景/设置、Logo、公共设施、活动/在线、语音、团队甘特图都按 office_id 区分。
// 积分、个人装饰（inventory）属于用户本人，在他加入的每个办公室的工位上都会显示。
db.exec(`
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS offices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  invite_code TEXT NOT NULL UNIQUE,
  desk_count INTEGER NOT NULL DEFAULT 8,
  scene TEXT,
  logo TEXT,
  logo_ver INTEGER NOT NULL DEFAULT 0,
  logo_style TEXT NOT NULL DEFAULT 'acrylic',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS office_members (
  office_id INTEGER NOT NULL REFERENCES offices(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member',          -- admin / member
  joined_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (office_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_members_user ON office_members(user_id);
CREATE TABLE IF NOT EXISTS office_desks (
  office_id INTEGER NOT NULL REFERENCES offices(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,                          -- 1..8
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  claimed_at TEXT,
  PRIMARY KEY (office_id, idx),
  UNIQUE (office_id, user_id)
);
CREATE TABLE IF NOT EXISTS office_facilities (
  office_id INTEGER NOT NULL REFERENCES offices(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  item_id INTEGER REFERENCES items(id),
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  bought_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (office_id, key)
);
CREATE TABLE IF NOT EXISTS office_activities (
  office_id INTEGER NOT NULL REFERENCES offices(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT,
  from_json TEXT,
  arg INTEGER NOT NULL DEFAULT 0,
  started_at INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT '',
  status_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (office_id, user_id)
);
`);
const cols = db.prepare('PRAGMA table_info(tasks)').all().map(c => c.name);
if (!cols.includes('office_id')) db.exec('ALTER TABLE tasks ADD COLUMN office_id INTEGER REFERENCES offices(id) ON DELETE SET NULL');
db.exec('CREATE INDEX IF NOT EXISTS idx_tasks_office_date ON tasks(office_id, date)');

const SLUG_CH = 'abcdefghijkmnpqrstuvwxyz23456789', CODE_CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function rand(chars, n) { const b = require('crypto').randomBytes(n); let s = ''; for (let i = 0; i < n; i++) s += chars[b[i] % chars.length]; return s; }
function newSlug() { for (;;) { const s = rand(SLUG_CH, 7); if (!db.prepare('SELECT 1 FROM offices WHERE slug = ?').get(s)) return s; } }
function newInviteCode() { for (;;) { const s = rand(CODE_CH, 8); if (!db.prepare('SELECT 1 FROM offices WHERE invite_code = ?').get(s)) return s; } }
db.newSlug = newSlug; db.newInviteCode = newInviteCode;

// 旧版（单办公室）数据自动迁移成一个默认办公室：只执行一次
const tableExists = n => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(n);
const migrated = db.prepare("SELECT value FROM meta WHERE key='multi_office_v1'").get();
if (!migrated) {
  db.transaction(() => {
    const users = db.prepare('SELECT id, username FROM users ORDER BY id').all();
    if (users.length) {
      const getS = k => { if (!tableExists('settings')) return null; const r = db.prepare('SELECT value FROM settings WHERE key = ?').get(k); return r ? r.value : null; };
      const admins = config.admins.map(a => a.toLowerCase());
      const owner = users.find(u => admins.includes(u.username.toLowerCase())) || users[0];
      const n = Number(getS('desk_count'));
      const info = db.prepare('INSERT INTO offices (slug, name, owner_id, invite_code, desk_count, scene, logo, logo_ver, logo_style) VALUES (?,?,?,?,?,?,?,?,?)').run(
        newSlug(), config.defaultOfficeName, owner.id, newInviteCode(), n >= 1 && n <= 8 ? n : config.deskCount,
        getS('scene'), getS('logo'), Number(getS('logo_ver')) || (getS('logo') ? 1 : 0), getS('logo_style') || 'acrylic');
      const oid = Number(info.lastInsertRowid);
      const insM = db.prepare('INSERT OR IGNORE INTO office_members (office_id, user_id, role) VALUES (?,?,?)');
      users.forEach(u => insM.run(oid, u.id, u.id === owner.id || admins.includes(u.username.toLowerCase()) ? 'admin' : 'member'));
      for (let i = 1; i <= 8; i++) db.prepare('INSERT OR IGNORE INTO office_desks (office_id, idx) VALUES (?,?)').run(oid, i);
      if (tableExists('desks')) db.prepare('SELECT id, user_id, claimed_at FROM desks WHERE user_id IS NOT NULL').all()
        .forEach(d => db.prepare('UPDATE office_desks SET user_id = ?, claimed_at = ? WHERE office_id = ? AND idx = ?').run(d.user_id, d.claimed_at, oid, d.id));
      if (tableExists('facilities')) db.prepare('SELECT * FROM facilities').all()
        .forEach(f => db.prepare('INSERT OR IGNORE INTO office_facilities (office_id, key, item_id, user_id, bought_at) VALUES (?,?,?,?,?)').run(oid, f.key, f.item_id, f.user_id, f.bought_at));
      if (tableExists('activities')) db.prepare('SELECT * FROM activities').all()
        .forEach(a => db.prepare('INSERT OR IGNORE INTO office_activities (office_id, user_id, type, from_json, arg, started_at, status, status_at) VALUES (?,?,?,?,?,?,?,?)').run(oid, a.user_id, a.type, a.from_json, a.arg, a.started_at, a.status, a.status_at));
      db.prepare('UPDATE tasks SET office_id = ? WHERE office_id IS NULL').run(oid);
      console.log(`[迁移] 旧数据已迁移为默认办公室「${config.defaultOfficeName}」（${users.length} 位成员）`);
    }
    for (const t of ['desks', 'facilities', 'activities']) if (tableExists(t)) db.exec(`DROP TABLE ${t}`);
    if (tableExists('settings')) db.exec("DELETE FROM settings WHERE key IN ('desk_count','scene','logo','logo_ver','logo_style')");
    db.prepare("INSERT INTO meta (key, value) VALUES ('multi_office_v1', ?)").run(String(Date.now()));
  })();
}

// ---------- 安全与治理：用户协议 / 封号 / 拉黑 / 举报 / 语音进出记录 / 操作日志 ----------
const addCol = (t, c, def) => { if (!db.prepare(`PRAGMA table_info(${t})`).all().some(x => x.name === c)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${def}`); };
addCol('users', 'terms_agreed_at', 'TEXT');            // 注册时勾选同意《用户协议》《隐私政策》的时间
addCol('users', 'terms_version', 'TEXT');
addCol('users', 'banned_until', 'INTEGER');            // 毫秒时间戳；NULL = 正常；9e15 = 永久
addCol('users', 'ban_reason', 'TEXT');
addCol('inventory', 'name', 'TEXT');                 // 宠物的名字（主人起的；其他物品为空）
addCol('offices', 'invite_admin_only', 'INTEGER NOT NULL DEFAULT 0'); // 仅管理员可邀请
addCol('offices', 'frozen_at', 'TEXT');                 // 被网站管理员冻结（只读、不能进语音、不能用邀请码加入）
addCol('offices', 'frozen_reason', 'TEXT');
addCol('users', 'pref_view', 'TEXT');                  // 个人视角偏好：'iso' | 'front' | NULL = 跟随场景
addCol('users', 'pref_skin', 'TEXT');
addCol('office_facilities', 'hidden', 'INTEGER NOT NULL DEFAULT 0'); // 添置人选择「不摆放」：仍归办公室所有，只是不出现在办公室里                  // 个人皮肤（墙面 / 地面配色），NULL = 场景默认
addCol('users', 'pref_lang', 'TEXT');                  // 界面语言：'zh' | 'en' | NULL = 跟随浏览器
addCol('offices', 'name_key', 'TEXT');                 // 名称归一化键（去首尾空格、合并空白、NFKC、小写），全站唯一
// 办公室名称唯一：回填 name_key；历史重名的按创建顺序保留第一个，其余自动加「 (2)」「 (3)」…
function officeNameKey(name) { return String(name || '').normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase(); }
db.officeNameKey = officeNameKey;
if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'index' AND name = 'idx_offices_name_key'").get()) {
  db.transaction(() => {
    const seen = new Set();
    for (const o of db.prepare('SELECT id, name FROM offices ORDER BY id').all()) {
      const base = String(o.name || '').replace(/\s+/g, ' ').trim() || '办公室';
      let name = base, key = officeNameKey(name);
      for (let i = 2; seen.has(key); i++) { const suf = ` (${i})`; name = base.slice(0, 24 - suf.length).trim() + suf; key = officeNameKey(name); }
      seen.add(key);
      db.prepare('UPDATE offices SET name = ?, name_key = ? WHERE id = ?').run(name, key, o.id);
    }
  })();
  db.exec('CREATE UNIQUE INDEX idx_offices_name_key ON offices(name_key)');
}
db.exec(`
CREATE TABLE IF NOT EXISTS office_bans (
  office_id INTEGER NOT NULL REFERENCES offices(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  by_user_id INTEGER,
  reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (office_id, user_id)
);
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_id INTEGER NOT NULL,
  target_id INTEGER NOT NULL,
  office_id INTEGER,                                   -- 不加外键：办公室被解散后举报记录仍保留
  office_name TEXT,
  reason TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  voice_json TEXT NOT NULL DEFAULT '{}',               -- 举报当时双方在该办公室的语音进出记录快照
  status TEXT NOT NULL DEFAULT 'pending',              -- pending / resolved / rejected
  handled_by TEXT, handled_at TEXT, handle_note TEXT,
  created_at INTEGER NOT NULL                          -- 毫秒
);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status, id);
CREATE INDEX IF NOT EXISTS idx_reports_pair ON reports(reporter_id, target_id, created_at);
CREATE TABLE IF NOT EXISTS voice_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  office_id INTEGER NOT NULL,
  office_name TEXT,
  user_id INTEGER NOT NULL,
  joined_at INTEGER NOT NULL,                          -- 毫秒
  left_at INTEGER,
  leave_reason TEXT,                                   -- leave / disconnect / kicked / banned / removed / restart …
  ip TEXT
);
CREATE INDEX IF NOT EXISTS idx_vlog_user ON voice_logs(user_id, joined_at);
CREATE INDEX IF NOT EXISTS idx_vlog_office ON voice_logs(office_id, joined_at);
CREATE TABLE IF NOT EXISTS admin_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at INTEGER NOT NULL,
  actor_id INTEGER, actor_name TEXT,
  scope TEXT NOT NULL,                                 -- site（网站管理员） / office（办公室管理员）
  office_id INTEGER, office_name TEXT,
  action TEXT NOT NULL,
  target_id INTEGER, target_name TEXT,
  detail TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_alog_office ON admin_logs(office_id, id);
`);
// ---------- v0.04：邮箱 / 找回密码 / 办公室公开 / 私密任务 / 最后使用时间 ----------
addCol('users', 'email', 'TEXT');                       // 注册邮箱（用于找回密码）；v0.03 以前注册的老用户为 NULL
addCol('users', 'email_key', 'TEXT');                   // 小写后的邮箱，全站唯一
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_key ON users(email_key) WHERE email_key IS NOT NULL');
addCol('offices', 'scene_public', 'INTEGER NOT NULL DEFAULT 0'); // 场景公开：所有登录用户可旁观办公室布置和人物
addCol('offices', 'work_public', 'INTEGER NOT NULL DEFAULT 0');  // 工作内容公开：所有登录用户可看甘特图
addCol('offices', 'last_active_at', 'INTEGER');          // 最后使用时间（毫秒）：任一成员最近一次在这个办公室里活动
addCol('tasks', 'private', 'INTEGER NOT NULL DEFAULT 0');        // 1 = 任务文字仅自己可见，其他人看到 ****
db.exec(`
CREATE TABLE IF NOT EXISTS password_resets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,      -- sha256(token)，数据库里不存明文
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  ip TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pwreset_user ON password_resets(user_id);
`);

// ---------- v0.05：昵称（用户名不变，仍用于登录 / 管理员判断；昵称只影响别人看到的名字） ----------
addCol('users', 'nickname', 'TEXT');                    // 昵称，可空；不唯一，但不能和别人的用户名或管理员用户名撞车
addCol('users', 'show_nick', 'INTEGER NOT NULL DEFAULT 0'); // 1 = 大家看到的是昵称（没填昵称时仍显示用户名）

// ---------- v0.06：自定义头像照片（浏览器里裁剪压缩成 256×256 WebP/JPEG，服务端只存字节） ----------
// 照片字节存在单独的表里（users 表的常用查询不会读到大字段）；users.photo 存内容哈希，前端用 /api/photo/<哈希> 加载（地址随内容变，可长期缓存）
addCol('users', 'photo', 'TEXT');                       // NULL = 用预设头像
// v0.13：允许陌生人加入（公开办公室，默认关；老办公室迁移后也是关）、官方办公室（网站管理员标记，可选排序，越小越靠前）
addCol('offices', 'open_join', 'INTEGER NOT NULL DEFAULT 0');
addCol('offices', 'official', 'INTEGER NOT NULL DEFAULT 0');
addCol('offices', 'official_sort', 'INTEGER NOT NULL DEFAULT 0');
// v0.14：今日状态（左墙顶上的一行心情 / 状态，每人每个办公室一条，按 Asia/Shanghai 的日期每天自动作废；办公室管理员可以关掉，默认开）
addCol('offices', 'show_moods', 'INTEGER NOT NULL DEFAULT 1');
db.exec(`
CREATE TABLE IF NOT EXISTS office_moods (
  office_id INTEGER NOT NULL REFERENCES offices(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  text TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (office_id, user_id)
);
`);
// v0.26：办公室聊天（右侧窄栏）：每个办公室一份聊天记录，只有成员能看 / 发；只留最近 300 条（见 lib/chat.js）。新表，不改任何已有表
db.exec(`
CREATE TABLE IF NOT EXISTS office_chat (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  office_id INTEGER NOT NULL REFERENCES offices(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_office_chat ON office_chat(office_id, id);
`);
db.exec(`
CREATE TABLE IF NOT EXISTS user_photos (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  hash TEXT NOT NULL,
  type TEXT NOT NULL,                   -- image/webp | image/jpeg | image/png（按文件头判断）
  data BLOB NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_user_photos_hash ON user_photos(hash);
`);

// ---------- v0.10：桌上足球对战记录（只有「同事对战」才有，单人练习不写库、不涉及积分） ----------
db.exec(`
CREATE TABLE IF NOT EXISTS game_matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  office_id INTEGER NOT NULL,
  a_id INTEGER NOT NULL,                -- 发起方（主机，负责模拟物理）
  b_id INTEGER NOT NULL,                -- 接受方
  stake INTEGER NOT NULL DEFAULT 1,
  day TEXT NOT NULL,                    -- 开赛日期（站点时区），每日上限按它算
  status TEXT NOT NULL DEFAULT 'playing', -- playing / settled / void
  score_a INTEGER, score_b INTEGER,
  winner_id INTEGER,
  reason TEXT,                          -- agree / single / forfeit / disconnect / draw / mismatch / timeout / restart
  started_at INTEGER NOT NULL,          -- 毫秒
  ended_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_game_a ON game_matches(a_id, day);
CREATE INDEX IF NOT EXISTS idx_game_b ON game_matches(b_id, day);
`);

// ---------- v0.12：广场（招募 / 求办公室）、推荐办公室、申请加入、站内通知 ----------
db.exec(`
CREATE TABLE IF NOT EXISTS plaza_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL,                   -- recruit 招募（带办公室） / seek 求办公室
  office_id INTEGER,                    -- 招募帖：发帖人所在的办公室
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,          -- 毫秒；超过 30 天自动归档（不再显示）
  deleted_at INTEGER,
  deleted_by INTEGER
);
CREATE INDEX IF NOT EXISTS idx_plaza_time ON plaza_posts(created_at);
CREATE INDEX IF NOT EXISTS idx_plaza_user ON plaza_posts(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_plaza_office ON plaza_posts(office_id);
CREATE TABLE IF NOT EXISTS plaza_recs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL,
  from_id INTEGER NOT NULL,
  office_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  used_at INTEGER,
  UNIQUE (post_id, office_id)
);
CREATE INDEX IF NOT EXISTS idx_plaza_recs_from ON plaza_recs(from_id, created_at);
CREATE TABLE IF NOT EXISTS join_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  office_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  via TEXT NOT NULL DEFAULT 'plaza',    -- plaza 广场招募 / rec 同事推荐（推荐人没有邀请权限时）
  status TEXT NOT NULL DEFAULT 'pending', -- pending / approved / declined / cancelled
  created_at INTEGER NOT NULL,
  handled_by INTEGER,
  handled_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_joinreq_office ON join_requests(office_id, status);
CREATE INDEX IF NOT EXISTS idx_joinreq_user ON join_requests(user_id, created_at);
CREATE TABLE IF NOT EXISTS notices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL,                   -- rec 收到推荐 / request 有人申请加入 / approved / declined
  data TEXT NOT NULL,                   -- JSON
  created_at INTEGER NOT NULL,
  read_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_notices_user ON notices(user_id, id);
`);

// v0.17：「我的工作」/「工作进度」的个人设置（JSON）：标签顺序 / 隐藏、按任务视图列宽、显示时段。任务表不变（任务本来就按 office_id 归属办公室）
addCol('users', 'pref_work', 'TEXT');

// 服务重启时，上次没来得及写「离开时间」的语音记录统一补上
db.prepare("UPDATE voice_logs SET left_at = ?, leave_reason = 'restart' WHERE left_at IS NULL").run(Date.now());

db.getSetting = getSetting; db.setSetting = setSetting; // 全站设置（网站管理员在 /admin 里改，如背景音乐开关）

db.exec(`
CREATE TABLE IF NOT EXISTS farm_seeds (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  crop TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, crop)
);
CREATE TABLE IF NOT EXISTS farm_plots (
  office_id INTEGER NOT NULL REFERENCES offices(id) ON DELETE CASCADE,
  plot_id INTEGER NOT NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  crop TEXT,
  planted_at INTEGER,
  ready_at INTEGER,
  watered_at INTEGER,
  water_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (office_id, plot_id)
);
CREATE INDEX IF NOT EXISTS idx_farm_plots_office ON farm_plots(office_id, plot_id);
`);
{
  const cols = new Set(db.prepare('PRAGMA table_info(farm_plots)').all().map(c => c.name));
  if (!cols.has('watered_at')) db.exec('ALTER TABLE farm_plots ADD COLUMN watered_at INTEGER');
  if (!cols.has('water_count')) db.exec('ALTER TABLE farm_plots ADD COLUMN water_count INTEGER NOT NULL DEFAULT 0');
}

module.exports = db;
