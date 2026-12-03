// 广场（v0.12）：招募帖（带自己所在的办公室）/ 求办公室帖；给求办公室的人推荐办公室；申请加入（办公室管理员同意 / 拒绝）；站内通知。
// 规则：
//   - 每人 24 小时内最多发 POST_DAILY 帖（删掉的也算，防止删了重发刷屏）；正文 2–BODY_MAX 个字、只能一行；超过 EXPIRE_DAYS 天自动归档（不再显示）
//   - 发帖人可以删自己的帖，网站管理员可以删任何帖（记操作日志）
//   - 招募帖：点办公室名进入；不是成员 → 「申请加入」，由办公室管理员在广场里同意 / 拒绝
//   - 推荐办公室：推荐人必须是那个办公室的成员。求助人点推荐时——推荐人（此刻）有邀请权限 = 相当于邀请，直接加入；
//     没有邀请权限（开了「仅管理员可邀请」的普通成员）= 转成一条「申请加入」，等管理员同意
//   - 被办公室移出（拉黑）的人不能申请、也不能通过推荐加入；冻结的办公室不能招募 / 推荐 / 加入
//   - v0.13：任何不是成员的登录用户都可以申请加入（不再要求有招募帖或推荐）；办公室开了「允许陌生人加入」（公开办公室）
//     = 点「加入」直接成为成员，不用审批；成员数达到工位数时算「已满」，陌生人不能再直接加入（邀请 / 管理员同意不受影响）
//   - 「所有办公室」目录：官方 → 公开 → 仅参观 → 私密 四组，排除冻结的办公室（体验办公室本来就不在 offices 表里）
const db = require('./db');
const office = require('./office');
const nick = require('./nick');
const mod = require('./mod');
const live = require('./live');

const POST_DAILY = 3, BODY_MAX = 40, EXPIRE_DAYS = 30, REC_DAILY = 20, APPLY_DAILY = 10;
const DAY = 86400000;
const KINDS = ['recruit', 'seek'];
const err = (msg, status = 400) => Object.assign(new Error(msg), { expose: true, status });
const since = () => Date.now() - EXPIRE_DAYS * DAY;
const canInvite = (o, role) => role === 'admin' || (role === 'member' && !o.invite_admin_only);

function cleanBody(raw) {
  const s0 = String(raw == null ? '' : raw).replace(/[\r\n\t]+/g, ' ');
  if (/[\p{Cc}\p{Cf}\u2028\u2029]/u.test(s0)) throw err('内容不能包含控制字符或不可见字符');
  const s = s0.replace(/\s+/g, ' ').trim(), n = [...s].length;
  if (n < 2 || n > BODY_MAX) throw err(`内容需 2–${BODY_MAX} 个字`);
  return s;
}
const userOut = id => { const u = db.prepare('SELECT id, username, avatar, photo FROM users WHERE id = ?').get(id); return u ? { id: u.id, username: u.username, nick: nick.nickOf(u.id), avatar: u.avatar, photo: u.photo || null } : null; };
const pending = (oid, uid) => db.prepare("SELECT id FROM join_requests WHERE office_id = ? AND user_id = ? AND status = 'pending'").get(oid, uid);

/** 办公室卡片：工位占用、在线人数、成员数；joined = 我在这个办公室里的角色，applied = 我已经申请、等待处理 */
function brief(o, uid) {
  const n = office.deskCount(o);
  const seated = db.prepare('SELECT COUNT(*) AS c FROM office_desks WHERE office_id = ? AND user_id IS NOT NULL AND idx <= ?').get(o.id, n).c;
  const members = db.prepare('SELECT COUNT(*) AS c FROM office_members WHERE office_id = ?').get(o.id).c;
  return { slug: o.slug, name: o.name, sceneId: office.sceneOf(o), deskCount: n, seated, members, online: live.onlineIds(o.id).length, scenePublic: !!o.scene_public,
    workPublic: !!o.work_public, open: !!o.open_join, official: !!o.official, full: members >= n, tier: tierOf(o),
    joined: uid ? office.role(o.id, uid) : null, applied: !!(uid && pending(o.id, uid)) };
}
/** 公开（允许陌生人加入）/ 仅参观（场景或工作内容公开）/ 私密 */
const tierOf = o => (o.open_join ? 'open' : o.scene_public || o.work_public ? 'view' : 'private');
const isFull = o => db.prepare('SELECT COUNT(*) AS c FROM office_members WHERE office_id = ?').get(o.id).c >= office.deskCount(o);
/** 能不能申请 / 直接加入：不是成员、没被这个办公室拉黑、办公室没冻结（v0.12 还要求有招募帖或推荐，v0.13 起不再要求） */
const canApply = (o, uid) => !!(o && uid && !o.frozen_at && !office.role(o.id, uid) && !mod.isOfficeBanned(o.id, uid));

function notify(uid, kind, data) { db.prepare('INSERT INTO notices (user_id, kind, data, created_at) VALUES (?,?,?,?)').run(uid, kind, JSON.stringify(data), Date.now()); }
const officeAdmins = oid => db.prepare("SELECT user_id FROM office_members WHERE office_id = ? AND role = 'admin'").all(oid).map(r => r.user_id);

// ---------- 帖子 ----------
function postOut(p, uid, siteAdmin) {
  const mine = p.user_id === uid;
  const out = { id: p.id, kind: p.kind, body: p.body, createdAt: p.created_at, expiresAt: p.created_at + EXPIRE_DAYS * DAY, mine, canDelete: mine || siteAdmin, user: userOut(p.user_id) };
  if (p.kind === 'recruit') {
    const o = office.byId(p.office_id); if (!o || o.frozen_at) return null;
    out.office = brief(o, uid);
  } else {
    const recs = db.prepare('SELECT * FROM plaza_recs WHERE post_id = ? ORDER BY id').all(p.id);
    out.recCount = recs.length;
    out.myRecs = recs.filter(r => r.from_id === uid).map(r => { const o = office.byId(r.office_id); return o ? o.slug : null; }).filter(Boolean);
    if (mine) out.recs = recs.map(r => {
      const o = office.byId(r.office_id); if (!o) return null;
      return { id: r.id, office: brief(o, uid), from: userOut(r.from_id), invite: canInvite(o, office.role(o.id, r.from_id)), used: !!r.used_at, createdAt: r.created_at };
    }).filter(Boolean);
  }
  return out;
}
function list(uid, { kind, siteAdmin = false } = {}) {
  const rows = db.prepare(`SELECT * FROM plaza_posts WHERE deleted_at IS NULL AND created_at > ? AND (? IS NULL OR kind = ?) ORDER BY id DESC LIMIT 100`)
    .all(since(), KINDS.includes(kind) ? kind : null, KINDS.includes(kind) ? kind : null);
  return rows.map(p => postOut(p, uid, siteAdmin)).filter(Boolean);
}
const usedToday = uid => db.prepare('SELECT COUNT(*) AS c FROM plaza_posts WHERE user_id = ? AND created_at > ?').get(uid, Date.now() - DAY).c;

function create(uid, { kind, body, office: slug }) {
  if (!KINDS.includes(kind)) throw err('请选择帖子类型');
  body = cleanBody(body);
  let oid = null;
  if (kind === 'recruit') {
    const o = office.bySlug(String(slug || '').toLowerCase());
    if (!o || !office.role(o.id, uid)) throw err('只能为自己所在的办公室招募', 403);
    if (o.frozen_at) throw err('这个办公室已被冻结，暂时不能招募', 423);
    oid = o.id;
  }
  if (usedToday(uid) >= POST_DAILY) throw err(`每人 24 小时内最多发 ${POST_DAILY} 条`, 429);
  const id = Number(db.prepare('INSERT INTO plaza_posts (user_id, kind, office_id, body, created_at) VALUES (?,?,?,?,?)').run(uid, kind, oid, body, Date.now()).lastInsertRowid);
  return postOut(db.prepare('SELECT * FROM plaza_posts WHERE id = ?').get(id), uid, false);
}
function remove(id, user, siteAdmin) {
  const p = db.prepare('SELECT * FROM plaza_posts WHERE id = ? AND deleted_at IS NULL').get(Number(id));
  if (!p) throw err('帖子不存在或已删除', 404);
  if (p.user_id !== user.id && !siteAdmin) throw err('只能删除自己发的帖子', 403);
  db.prepare('UPDATE plaza_posts SET deleted_at = ?, deleted_by = ? WHERE id = ?').run(Date.now(), user.id, p.id);
  if (p.user_id !== user.id) mod.audit({ actor: user, scope: 'site', action: 'plaza.delete', targetId: p.user_id, detail: `删除广场帖子 #${p.id}：${p.body}` });
  return { ok: true };
}

// ---------- 推荐办公室 ----------
function recommend(postId, uid, slug) {
  const p = db.prepare('SELECT * FROM plaza_posts WHERE id = ? AND deleted_at IS NULL AND created_at > ?').get(Number(postId), since());
  if (!p || p.kind !== 'seek') throw err('帖子不存在或已过期', 404);
  if (p.user_id === uid) throw err('不能给自己推荐');
  const o = office.bySlug(String(slug || '').toLowerCase());
  if (!o || !office.role(o.id, uid)) throw err('只能推荐自己所在的办公室', 403);
  if (o.frozen_at) throw err('这个办公室已被冻结，暂时不能推荐', 423);
  if (office.role(o.id, p.user_id)) throw err('TA 已经在这个办公室里了');
  if (db.prepare('SELECT 1 FROM plaza_recs WHERE post_id = ? AND office_id = ?').get(p.id, o.id)) throw err('这个办公室已经推荐过了', 409);
  if (db.prepare('SELECT COUNT(*) AS c FROM plaza_recs WHERE from_id = ? AND created_at > ?').get(uid, Date.now() - DAY).c >= REC_DAILY) throw err(`每人 24 小时内最多推荐 ${REC_DAILY} 次`, 429);
  const id = Number(db.prepare('INSERT INTO plaza_recs (post_id, from_id, office_id, created_at) VALUES (?,?,?,?)').run(p.id, uid, o.id, Date.now()).lastInsertRowid);
  notify(p.user_id, 'rec', { recId: id, postId: p.id, office: { slug: o.slug, name: o.name }, from: userOut(uid) });
  return { ok: true, id };
}
/** 求助人点推荐：推荐人有邀请权限 → 直接加入；否则转成申请 */
function acceptRec(recId, uid) {
  const r = db.prepare('SELECT r.*, p.user_id AS poster FROM plaza_recs r JOIN plaza_posts p ON p.id = r.post_id WHERE r.id = ?').get(Number(recId));
  if (!r || r.poster !== uid) throw err('推荐不存在', 404);
  const o = office.byId(r.office_id); if (!o) throw err('这个办公室已经不在了', 404);
  if (office.role(o.id, uid)) return { joined: true, slug: o.slug };
  if (o.frozen_at) throw err('这个办公室已被冻结，暂时不能加入', 423);
  if (mod.isOfficeBanned(o.id, uid)) throw err('你已被这个办公室的管理员移出，不能再加入。如有误会请联系对方管理员解除', 403);
  if (canInvite(o, office.role(o.id, r.from_id))) {
    if (office.join(o.id, uid)) live.officeChanged(o.id);
    db.prepare('UPDATE plaza_recs SET used_at = ? WHERE id = ?').run(Date.now(), r.id);
    db.prepare("UPDATE join_requests SET status = 'cancelled' WHERE office_id = ? AND user_id = ? AND status = 'pending'").run(o.id, uid);
    notify(r.from_id, 'recJoined', { office: { slug: o.slug, name: o.name }, user: userOut(uid) });
    return { joined: true, slug: o.slug };
  }
  return { ...apply(o, uid, 'rec'), slug: o.slug };
}

// ---------- 申请加入 ----------
function apply(o, uid, via = 'plaza') {
  if (!o) throw err('办公室不存在', 404);
  if (office.role(o.id, uid)) return { joined: true };
  if (!canApply(o, uid)) throw err(mod.isOfficeBanned(o.id, uid) ? '你已被这个办公室的管理员移出，不能再申请' : '这个办公室已被冻结，暂时不能加入', o.frozen_at ? 423 : 403);
  if (o.open_join) {
    if (isFull(o)) throw err('办公室已满', 409);
    if (office.join(o.id, uid)) live.officeChanged(o.id);
    db.prepare("UPDATE join_requests SET status = 'cancelled' WHERE office_id = ? AND user_id = ? AND status = 'pending'").run(o.id, uid);
    return { joined: true, direct: true, slug: o.slug };
  }
  if (pending(o.id, uid)) return { applied: true, already: true };
  if (db.prepare('SELECT COUNT(*) AS c FROM join_requests WHERE user_id = ? AND created_at > ?').get(uid, Date.now() - DAY).c >= APPLY_DAILY) throw err(`每人 24 小时内最多申请 ${APPLY_DAILY} 次`, 429);
  const id = Number(db.prepare('INSERT INTO join_requests (office_id, user_id, via, created_at) VALUES (?,?,?,?)').run(o.id, uid, via, Date.now()).lastInsertRowid);
  officeAdmins(o.id).forEach(a => notify(a, 'request', { reqId: id, office: { slug: o.slug, name: o.name }, user: userOut(uid) }));
  return { applied: true, id };
}
/** 我管理的办公室里等待处理的申请 */
function requestsFor(uid) {
  return db.prepare(`SELECT j.* FROM join_requests j JOIN office_members m ON m.office_id = j.office_id AND m.user_id = ? AND m.role = 'admin'
    WHERE j.status = 'pending' ORDER BY j.id DESC LIMIT 50`).all(uid).map(j => {
    const o = office.byId(j.office_id); return o ? { id: j.id, via: j.via, createdAt: j.created_at, office: { slug: o.slug, name: o.name }, user: userOut(j.user_id) } : null;
  }).filter(Boolean);
}
function handle(reqId, actor, action) {
  if (!['approve', 'decline'].includes(action)) throw err('处理结果无效');
  const j = db.prepare('SELECT * FROM join_requests WHERE id = ?').get(Number(reqId));
  if (!j) throw err('申请不存在', 404);
  const o = office.byId(j.office_id);
  if (!o || office.role(o.id, actor.id) !== 'admin') throw err('需要办公室管理员权限', 403);
  if (j.status !== 'pending') throw err('该申请已处理', 409);
  if (action === 'approve' && o.frozen_at) throw err('这个办公室已被冻结，暂时不能加入', 423);
  const ok = db.prepare("UPDATE join_requests SET status = ?, handled_by = ?, handled_at = ? WHERE id = ? AND status = 'pending'").run(action === 'approve' ? 'approved' : 'declined', actor.id, Date.now(), j.id).changes;
  if (!ok) throw err('该申请已处理', 409);
  if (action === 'approve' && office.join(o.id, j.user_id)) live.officeChanged(o.id);
  notify(j.user_id, action === 'approve' ? 'approved' : 'declined', { office: { slug: o.slug, name: o.name } });
  mod.audit({ actor, scope: 'office', officeId: o.id, action: action === 'approve' ? 'join.approve' : 'join.decline', targetId: j.user_id, detail: action === 'approve' ? '同意加入申请' : '拒绝加入申请' });
  return { ok: true };
}

// ---------- 通知 ----------
const unread = uid => db.prepare('SELECT COUNT(*) AS c FROM notices WHERE user_id = ? AND read_at IS NULL').get(uid).c;
function notices(uid) {
  return db.prepare('SELECT * FROM notices WHERE user_id = ? ORDER BY id DESC LIMIT 30').all(uid).map(n => {
    let d = {}; try { d = JSON.parse(n.data); } catch { /* */ }
    if (n.kind === 'request') { const j = db.prepare('SELECT status FROM join_requests WHERE id = ?').get(d.reqId); d.status = j ? j.status : 'cancelled'; }
    return { id: n.id, kind: n.kind, createdAt: n.created_at, read: !!n.read_at, ...d };
  });
}
const markRead = uid => db.prepare('UPDATE notices SET read_at = ? WHERE user_id = ? AND read_at IS NULL').run(Date.now(), uid).changes;

// ---------- 所有办公室（v0.13）：官方 → 公开 → 仅参观 → 私密；分页 + 按名称搜索；排除冻结的办公室 ----------
const TIERS = ['official', 'open', 'view', 'private'];
const TIER_SQL = {
  official: 'official = 1',
  open: 'official = 0 AND open_join = 1',
  view: 'official = 0 AND open_join = 0 AND (scene_public = 1 OR work_public = 1)',
  private: 'official = 0 AND open_join = 0 AND scene_public = 0 AND work_public = 0',
};
const TIER_ORDER = { official: 'official_sort, id', open: 'COALESCE(last_active_at, 0) DESC, id', view: 'COALESCE(last_active_at, 0) DESC, id', private: 'COALESCE(last_active_at, 0) DESC, id' };
const DIR_PAGE = 12, DIR_MAX = 48;
/** 私密办公室：只给名称和人数（不给场景缩略图、也不给链接以外的东西） */
function dirCard(o, uid) {
  const b = brief(o, uid);
  if (b.tier === 'private' && !b.joined) { b.sceneId = null; }
  return b;
}
function dirSection(uid, tier, { q = '', offset = 0, limit = DIR_PAGE } = {}) {
  const kw = String(q || '').trim().slice(0, 24), like = kw ? `%${kw.replace(/[\\%_]/g, c => '\\' + c)}%` : null;
  offset = Math.max(0, Math.floor(Number(offset) || 0)); limit = Math.max(1, Math.min(DIR_MAX, Math.floor(Number(limit) || DIR_PAGE)));
  const where = `frozen_at IS NULL AND ${TIER_SQL[tier]} AND (? IS NULL OR name LIKE ? ESCAPE '\\')`;
  const total = db.prepare(`SELECT COUNT(*) AS c FROM offices WHERE ${where}`).get(like, like).c;
  const ids = db.prepare(`SELECT id FROM offices WHERE ${where} ORDER BY ${TIER_ORDER[tier]} LIMIT ? OFFSET ?`).all(like, like, limit, offset).map(r => r.id);
  const items = ids.map(id => office.byId(id)).filter(Boolean).map(o => dirCard(o, uid));
  return { tier, total, offset, items, more: offset + items.length < total };
}
/** tier 不填 = 四组各取第一页；填了 = 只取这一组的下一页 */
function directory(uid, { tier, q, offset, limit } = {}) {
  if (tier) { if (!TIERS.includes(tier)) throw err('分组无效'); return { sections: [dirSection(uid, tier, { q, offset, limit })] }; }
  return { sections: TIERS.map(t => dirSection(uid, t, { q, limit })) };
}
/** 顶栏下拉菜单里的「官方办公室」：我还不是成员的（最多 20 个，只要名称 / 人数） */
function officialsFor(uid) {
  return db.prepare(`SELECT o.slug, o.name, o.desk_count, o.open_join, o.scene_public, o.work_public, (SELECT COUNT(*) FROM office_members x WHERE x.office_id = o.id) AS members
    FROM offices o WHERE o.official = 1 AND o.frozen_at IS NULL AND NOT EXISTS (SELECT 1 FROM office_members m WHERE m.office_id = o.id AND m.user_id = ?)
    ORDER BY o.official_sort, o.id LIMIT 20`).all(uid)
    .map(r => { const n = office.deskCount(r); return { slug: r.slug, name: r.name, members: r.members, deskCount: n, open: !!r.open_join, full: r.members >= n, tier: tierOf(r), official: true }; });
}
/** 体验办公室里的「可以加入的办公室」：先官方、再公开（公开的只列没坐满的），我不是成员、没被拉黑的，最多 limit 个 */
function joinable(uid, limit = 5) {
  const pick = sql => db.prepare(`SELECT id FROM offices o WHERE frozen_at IS NULL AND ${sql}
    AND NOT EXISTS (SELECT 1 FROM office_members m WHERE m.office_id = o.id AND m.user_id = ?) ORDER BY ${sql.startsWith('official = 1') ? 'official_sort, id' : 'COALESCE(last_active_at, 0) DESC, id'} LIMIT 40`).all(uid).map(r => office.byId(r.id));
  const out = [];
  for (const o of [...pick(TIER_SQL.official), ...pick(TIER_SQL.open)]) {
    if (out.length >= limit) break;
    if (!o || mod.isOfficeBanned(o.id, uid)) continue;
    const b = dirCard(o, uid);
    if (!b.official && b.full) continue;
    out.push(b);
  }
  return out;
}

// ---------- 网站管理员 ----------
function adminList() {
  return db.prepare('SELECT p.*, u.username, o.name AS office_name, o.slug AS office_slug FROM plaza_posts p LEFT JOIN users u ON u.id = p.user_id LEFT JOIN offices o ON o.id = p.office_id ORDER BY p.id DESC LIMIT 300').all()
    .map(p => ({ id: p.id, kind: p.kind, body: p.body, createdAt: p.created_at, user: { id: p.user_id, username: p.username, nick: nick.nickOf(p.user_id) }, office: p.office_id ? { name: p.office_name, slug: p.office_slug } : null,
      status: p.deleted_at ? 'deleted' : p.created_at <= since() ? 'archived' : 'active' }));
}

module.exports = { POST_DAILY, BODY_MAX, EXPIRE_DAYS, REC_DAILY, APPLY_DAILY, list, create, remove, recommend, acceptRec, apply, canApply, brief, requestsFor, handle, notices, unread, markRead, usedToday, adminList, directory, dirCard, officialsFor, joinable, tierOf, isFull, TIERS, notify };
