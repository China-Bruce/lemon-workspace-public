// 办公室：创建 / 成员 / 邀请码 / 工位数 / 场景 / 公共设施 / Logo 墙。所有函数都按 officeId 隔离。
const config = require('../config');
const db = require('./db');
const nick = require('./nick');
const Scenes = require('../public/js/scenes.js');

// 设施 item slug -> 设施 key（与前端 geo.js / scenes.js 中的 key 一致）
const FAC_BY_SLUG = {
  f_coffee_pro: 'coffee_pro', f_water: 'water', f_sofa: 'sofa', f_meeting: 'meeting',
  f_plant: 'plant', f_bookshelf: 'bookshelf', f_whiteboard: 'whiteboard',
  f_floorlamp: 'floorlamp', f_purifier: 'purifier', f_foosball: 'foosball',
};
const FAC_NAME = { water: '饮水机', sofa: '休息沙发', meeting: '小会议桌', bookshelf: '书架', coffee: '咖啡机', window: '窗户', foosball: '桌上足球机' };
const LOGO_STYLES = ['acrylic', 'wood', 'glow'];
const LOGO_MAX = 600 * 1024; // 处理后的 PNG/WebP data URL 上限
const err = (msg, status = 400) => Object.assign(new Error(msg), { expose: true, status });

const COLS = 'id, slug, name, owner_id, invite_code, desk_count, scene, logo_ver, logo_style, created_at, invite_admin_only, frozen_at, frozen_reason, scene_public, work_public, open_join, official, official_sort, last_active_at, show_moods, (logo IS NOT NULL) AS has_logo';
const byId = id => db.prepare(`SELECT ${COLS} FROM offices WHERE id = ?`).get(id);
const bySlug = slug => db.prepare(`SELECT ${COLS} FROM offices WHERE slug = ?`).get(String(slug || ''));
const byCode = code => db.prepare(`SELECT ${COLS} FROM offices WHERE invite_code = ?`).get(String(code || '').trim().toUpperCase());
const role = (oid, uid) => { const r = db.prepare('SELECT role FROM office_members WHERE office_id = ? AND user_id = ?').get(oid, uid); return r ? r.role : null; };

function cleanName(name) {
  name = String(name || '').replace(/\s+/g, ' ').trim();
  if (name.length < 1 || name.length > 24) throw err('办公室名称需 1–24 个字');
  return name;
}
// 名称全站唯一（忽略大小写 / 首尾空格 / 多余空白 / 全半角），改名时排除自己
const NAME_TAKEN = '该办公室名称已被使用';
function nameTaken(name, exceptId = 0) { return !!db.prepare('SELECT 1 FROM offices WHERE name_key = ? AND id != ?').get(db.officeNameKey(name), exceptId); }
function checkNameFree(name, exceptId = 0) { if (nameTaken(name, exceptId)) throw err(NAME_TAKEN, 409); return name; }
/** 演示数据 / 迁移用：重名时自动加「 (2)」… */
function freeName(name) {
  name = cleanName(name); let out = name;
  for (let i = 2; nameTaken(out); i++) { const suf = ` (${i})`; out = name.slice(0, 24 - suf.length).trim() + suf; }
  return out;
}
// 工位数只能是「有对应场景」的人数：1–8、12（12 人布局把房间加宽，多一组 4 人桌）
const SEAT_OPTIONS = [...new Set(Scenes.SCENES.map(s => s.seats))].sort((a, b) => a - b);
const validSeats = n => SEAT_OPTIONS.includes(n);
function checkDesks(n) { n = Number(n); if (!Number.isInteger(n) || !validSeats(n)) throw err(`工位数需为 ${SEAT_OPTIONS.join(' / ')}`); return n; }
// 工位行：老办公室固定有 1–8 号；用到 12 人布局时补上 9–12 号（幂等）
const ensureDesks = (oid, n) => { for (let i = 1; i <= Math.max(8, n); i++) db.prepare('INSERT OR IGNORE INTO office_desks (office_id, idx) VALUES (?,?)').run(oid, i); };
function checkScene(sid, n) {
  if (sid == null || sid === '') return Scenes.defaultFor(n).id;
  const sc = Scenes.byId[String(sid)];
  if (!sc || sc.seats !== n) throw err('场景和工位数不匹配');
  return sc.id;
}

/** 创建办公室：创建者成为该办公室管理员 */
function create({ name, deskCount = 4, sceneId, ownerId, skipLimit = false, autoSuffix = false }) {
  name = autoSuffix ? freeName(name) : checkNameFree(cleanName(name));
  const n = checkDesks(deskCount), sid = checkScene(sceneId, n);
  if (!skipLimit) {
    const owned = db.prepare('SELECT COUNT(*) AS c FROM offices WHERE owner_id = ?').get(ownerId).c;
    if (owned >= config.maxOfficesPerUser) throw err(`每人最多创建 ${config.maxOfficesPerUser} 个办公室`);
  }
  return db.transaction(() => {
    const id = Number(db.prepare('INSERT INTO offices (slug, name, name_key, owner_id, invite_code, desk_count, scene) VALUES (?,?,?,?,?,?,?)')
      .run(db.newSlug(), name, db.officeNameKey(name), ownerId, db.newInviteCode(), n, sid).lastInsertRowid);
    ensureDesks(id, n);
    db.prepare("INSERT INTO office_members (office_id, user_id, role) VALUES (?,?,'admin')").run(id, ownerId);
    return byId(id);
  })();
}

/** 我加入的办公室（顶栏切换器） */
function listForUser(uid) {
  return db.prepare(`SELECT o.id, o.slug, o.name, o.desk_count, o.scene, o.frozen_at, m.role,
      (SELECT COUNT(*) FROM office_members x WHERE x.office_id = o.id) AS members
    FROM office_members m JOIN offices o ON o.id = m.office_id WHERE m.user_id = ? ORDER BY m.joined_at, o.id`).all(uid)
    .map(r => ({ slug: r.slug, name: r.name, role: r.role, members: r.members, deskCount: r.desk_count, sceneId: sceneOf(r), frozen: !!r.frozen_at }));
}
/** 平台管理员：所有办公室 */
function listAll() {
  return db.prepare(`SELECT o.id, o.slug, o.name, o.desk_count, o.scene, o.created_at, o.last_active_at, o.scene_public, o.work_public, o.open_join, o.official, o.official_sort, u.username AS owner, o.owner_id,
      (SELECT COUNT(*) FROM office_members x WHERE x.office_id = o.id) AS members,
      (SELECT COUNT(*) FROM office_desks d WHERE d.office_id = o.id AND d.user_id IS NOT NULL AND d.idx <= o.desk_count) AS seated
    FROM offices o LEFT JOIN users u ON u.id = o.owner_id ORDER BY o.id`).all()
    .map(r => ({ id: r.id, slug: r.slug, name: r.name, owner: r.owner, ownerNick: nick.nickOf(r.owner_id), members: r.members, seated: r.seated, deskCount: r.desk_count, sceneId: sceneOf(r), createdAt: r.created_at,
      lastActiveAt: r.last_active_at || null, scenePublic: !!r.scene_public, workPublic: !!r.work_public, openJoin: !!r.open_join, official: !!r.official, officialSort: r.official_sort || 0 }));
}
function members(oid) {
  return db.prepare(`SELECT u.id, u.username, u.avatar, u.photo, m.role, m.joined_at, d.idx AS desk
    FROM office_members m JOIN users u ON u.id = m.user_id
    LEFT JOIN office_desks d ON d.office_id = m.office_id AND d.user_id = m.user_id
    WHERE m.office_id = ? ORDER BY (m.role = 'admin') DESC, m.joined_at, u.id`).all(oid)
    .map(r => ({ id: r.id, username: r.username, nick: nick.nickOf(r.id), avatar: r.avatar, photo: r.photo || null, role: r.role, joinedAt: r.joined_at, desk: r.desk || null }));
}
function join(oid, uid) { return db.prepare("INSERT OR IGNORE INTO office_members (office_id, user_id, role) VALUES (?,?,'member')").run(oid, uid).changes > 0; }
/** 移除成员 / 自己退出：同时让出工位、清掉活动 */
function removeMember(oid, uid) {
  db.transaction(() => {
    db.prepare('UPDATE office_desks SET user_id = NULL, claimed_at = NULL WHERE office_id = ? AND user_id = ?').run(oid, uid);
    db.prepare('DELETE FROM office_activities WHERE office_id = ? AND user_id = ?').run(oid, uid);
    db.prepare('DELETE FROM office_members WHERE office_id = ? AND user_id = ?').run(oid, uid);
    db.prepare('DELETE FROM office_moods WHERE office_id = ? AND user_id = ?').run(oid, uid);
    // 他添置、又选了「不摆放」的公共设施：只有添置人能改回来，人走了就一直藏着 → 离开时摆回去（设施仍归办公室，添置人记录不变）
    db.prepare('UPDATE office_facilities SET hidden = 0 WHERE office_id = ? AND user_id = ? AND hidden = 1').run(oid, uid);
  })();
}
function resetInvite(oid) { const code = db.newInviteCode(); db.prepare('UPDATE offices SET invite_code = ? WHERE id = ?').run(code, oid); return code; }

const deskCount = o => (validSeats(o.desk_count) ? o.desk_count : config.deskCount);
function sceneOf(o) { const n = deskCount(o), sc = o.scene && Scenes.byId[o.scene]; return sc && sc.seats === n ? sc.id : Scenes.defaultFor(n).id; }
// facilities = 摆放在办公室里的设施（渲染 / 活动 / 桌上足球都用它）；allFacilities 还包含添置人选择「不摆放」收起来的（商店用）
function allFacilities(oid) {
  const rows = db.prepare('SELECT f.key, f.bought_at, f.hidden, u.username, u.id AS uid FROM office_facilities f LEFT JOIN users u ON u.id = f.user_id WHERE f.office_id = ?').all(oid);
  return Object.fromEntries(rows.map(r => [r.key, { by: r.username || null, byNick: nick.nickOf(r.uid), byId: r.uid || null, at: r.bought_at, hidden: !!r.hidden }]));
}
function facilities(oid) {
  const all = allFacilities(oid);
  return Object.fromEntries(Object.entries(all).filter(([, f]) => !f.hidden).map(([k, { hidden, ...f }]) => [k, f]));
}
const hasFacility = (oid, key) => key === 'coffee' || key === 'window' || !!db.prepare('SELECT 1 FROM office_facilities WHERE office_id = ? AND key = ? AND hidden = 0').get(oid, key);

function logoInfo(o) {
  return { ver: o.has_logo ? Number(o.logo_ver) || 1 : 0, style: LOGO_STYLES.includes(o.logo_style) ? o.logo_style : 'acrylic', url: o.has_logo ? `/api/o/${o.slug}/logo?v=${Number(o.logo_ver) || 1}` : null };
}
function logoData(oid) {
  const r = db.prepare('SELECT logo FROM offices WHERE id = ?').get(oid);
  const m = r && r.logo && /^data:(image\/(?:png|webp));base64,(.+)$/.exec(r.logo);
  return m ? { type: m[1], buf: Buffer.from(m[2], 'base64') } : null;
}

function state(o) {
  return { id: o.id, slug: o.slug, name: o.name, sceneId: sceneOf(o), deskCount: deskCount(o), facilities: facilities(o.id), logo: logoInfo(o), scenePublic: !!o.scene_public, workPublic: !!o.work_public, openJoin: !!o.open_join, showMoods: o.show_moods !== 0, official: !!o.official };
}

/** 办公室管理员：改名称 / 工位数 / 场景 / Logo 样式。返回被请离工位的 user id 列表 */
function update(o, { name, deskCount: n, sceneId: sid, logoStyle }) {
  const released = [];
  db.transaction(() => {
    if (name != null) { const nm = checkNameFree(cleanName(name), o.id); db.prepare('UPDATE offices SET name = ?, name_key = ? WHERE id = ?').run(nm, db.officeNameKey(nm), o.id); }
    let cur = deskCount(o);
    if (n != null) {
      const old = cur;
      cur = checkDesks(n);
      ensureDesks(o.id, cur);
      // 从 12 人布局换回小布局：不请人离座，而是把 9–12 号上的同事挪到前面的空位；坐不下就拒绝（先让部分同事让出工位）
      if (old > 8 && cur < old) {
        const seated = db.prepare('SELECT idx, user_id, claimed_at FROM office_desks WHERE office_id = ? AND idx <= ? AND user_id IS NOT NULL ORDER BY idx').all(o.id, old);
        if (seated.length > cur) throw err(`办公室里有 ${seated.length} 人已入座，${cur} 人布局坐不下：请先让部分同事让出工位`, 409);
        const free = db.prepare('SELECT idx FROM office_desks WHERE office_id = ? AND idx <= ? AND user_id IS NULL ORDER BY idx').all(o.id, cur).map(r => r.idx);
        seated.filter(r => r.idx > cur).forEach(r => {
          const to = free.shift();
          db.prepare('UPDATE office_desks SET user_id = NULL, claimed_at = NULL WHERE office_id = ? AND idx = ?').run(o.id, r.idx);
          db.prepare('UPDATE office_desks SET user_id = ?, claimed_at = ? WHERE office_id = ? AND idx = ?').run(r.user_id, r.claimed_at, o.id, to);
          released.push(r.user_id); // 换了工位：清掉进行中的活动（走动路线按旧工位算的）
        });
      }
      db.prepare('SELECT user_id FROM office_desks WHERE office_id = ? AND idx > ? AND user_id IS NOT NULL').all(o.id, cur).forEach(r => released.push(r.user_id));
      db.prepare('UPDATE office_desks SET user_id = NULL, claimed_at = NULL WHERE office_id = ? AND idx > ?').run(o.id, cur);
      db.prepare('UPDATE offices SET desk_count = ? WHERE id = ?').run(cur, o.id);
    }
    if (sid != null) db.prepare('UPDATE offices SET scene = ? WHERE id = ?').run(checkScene(sid, cur), o.id);
    else if (n != null) db.prepare('UPDATE offices SET scene = ? WHERE id = ?').run(Scenes.defaultFor(cur).id, o.id);
    if (logoStyle != null) {
      if (!LOGO_STYLES.includes(logoStyle)) throw err('不支持的牌匾样式');
      db.prepare('UPDATE offices SET logo_style = ? WHERE id = ?').run(logoStyle, o.id);
    }
  })();
  return released;
}

function setLogo(oid, dataUrl, style) {
  if (dataUrl == null) { db.prepare('UPDATE offices SET logo = NULL, logo_ver = ? WHERE id = ?').run(Date.now(), oid); return; }
  if (typeof dataUrl !== 'string' || !/^data:image\/(png|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) throw err('Logo 需为浏览器处理后的 PNG/WebP');
  if (dataUrl.length > LOGO_MAX) throw err('Logo 处理后仍然太大，请换一张更简单的图');
  const buf = Buffer.from(dataUrl.split(',')[1], 'base64');
  const png = buf[0] === 0x89 && buf[1] === 0x50, webp = buf.slice(8, 12).toString() === 'WEBP';
  if (!png && !webp) throw err('图片格式无效');
  db.prepare('UPDATE offices SET logo = ?, logo_ver = ? WHERE id = ?').run(dataUrl, Date.now(), oid);
  if (style && LOGO_STYLES.includes(style)) db.prepare('UPDATE offices SET logo_style = ? WHERE id = ?').run(style, oid);
}

module.exports = { nameTaken, NAME_TAKEN, byId, bySlug, byCode, role, create, listForUser, listAll, members, join, removeMember, resetInvite, deskCount, sceneOf, facilities, allFacilities, hasFacility, state, update, setLogo, logoData, logoInfo, FAC_BY_SLUG, FAC_NAME, LOGO_STYLES, LOGO_MAX };
