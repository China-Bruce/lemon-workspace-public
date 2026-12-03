// 安全与治理：举报 / 办公室拉黑 / 全站封号 / 操作日志 / 语音进出记录查询
const db = require('./db');
const nick = require('./nick');
const err = (msg, status = 400) => Object.assign(new Error(msg), { expose: true, status });

const REASONS = {
  abuse: '辱骂、人身攻击',
  illegal: '反动或违法言论',
  porn: '色情低俗',
  harass: '骚扰',
  spam: '广告、诈骗',
  violence: '暴力、威胁',
  other: '其他',
};
const DAY = 86400000;
const PERMANENT = 9e15;
const nameOf = uid => { const r = uid && db.prepare('SELECT username FROM users WHERE id = ?').get(uid); return r ? r.username : null; };
const officeName = oid => { const r = oid && db.prepare('SELECT name FROM offices WHERE id = ?').get(oid); return r ? r.name : null; };

// ---------- 操作日志：所有管理操作都记一笔 ----------
function audit({ actor, scope, officeId = null, action, targetId = null, detail = '' }) {
  db.prepare('INSERT INTO admin_logs (created_at, actor_id, actor_name, scope, office_id, office_name, action, target_id, target_name, detail) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(Date.now(), actor ? actor.id : null, actor ? actor.username : 'system', scope, officeId, officeName(officeId), action, targetId, nameOf(targetId), String(detail || '').slice(0, 500));
}
function auditList({ officeId, q = '', limit = 300 } = {}) {
  const kw = `%${q}%`;
  return db.prepare(`SELECT * FROM admin_logs WHERE (? IS NULL OR office_id = ?) AND (? = '%%' OR actor_name LIKE ? OR target_name LIKE ? OR office_name LIKE ? OR action LIKE ?)
    ORDER BY id DESC LIMIT ?`).all(officeId ?? null, officeId ?? null, kw, kw, kw, kw, kw, limit);
}

// 日志里存的是当时的用户名（账号，不会变）；读取时补上当前显示的昵称，后台显示成「昵称（@用户名）」
const tagLog = l => ({ ...l, actor_nick: nick.nickOf(l.actor_id), target_nick: nick.nickOf(l.target_id) });

// ---------- 语音进出记录 ----------
function voiceLogs({ userId, officeId, from, to, limit = 500 } = {}) {
  return db.prepare(`SELECT v.*, u.username FROM voice_logs v LEFT JOIN users u ON u.id = v.user_id
    WHERE (? IS NULL OR v.user_id = ?) AND (? IS NULL OR v.office_id = ?) AND v.joined_at >= ? AND v.joined_at <= ? ORDER BY v.id DESC LIMIT ?`)
    .all(userId ?? null, userId ?? null, officeId ?? null, officeId ?? null, from || 0, to || PERMANENT, limit).map(l => nick.tag(l, 'user_id'));
}

// ---------- 举报 ----------
/** 举报：reporter 在 office 里举报 target。同一人 24 小时内对同一对象只能举报一次（不分办公室） */
function createReport({ reporter, targetId, office, reason, detail, inVoice }) {
  targetId = Number(targetId);
  if (!REASONS[reason]) throw err('请选择举报原因');
  detail = String(detail || '').trim().slice(0, 500);
  if (reason === 'other' && detail.length < 2) throw err('选择「其他」时请填写说明');
  if (targetId === reporter.id) throw err('不能举报自己');
  const target = db.prepare('SELECT id, username FROM users WHERE id = ?').get(targetId);
  if (!target) throw err('被举报的用户不存在', 404);
  const isMember = !!db.prepare('SELECT 1 FROM office_members WHERE office_id = ? AND user_id = ?').get(office.id, targetId);
  if (!isMember && !inVoice(targetId)) throw err('对方不在这个办公室里', 404);
  const dup = db.prepare('SELECT id FROM reports WHERE reporter_id = ? AND target_id = ? AND created_at > ?').get(reporter.id, targetId, Date.now() - DAY);
  if (dup) throw err('24 小时内你已经举报过 TA 了，我们会尽快处理', 429);
  // 附上举报时双方在本办公室最近 24 小时的语音进出记录（只有时间和 IP，没有任何语音内容）
  const since = Date.now() - DAY;
  const pick = uid => db.prepare('SELECT joined_at, left_at, leave_reason, ip FROM voice_logs WHERE office_id = ? AND user_id = ? AND (joined_at >= ? OR left_at IS NULL OR left_at >= ?) ORDER BY id DESC LIMIT 30').all(office.id, uid, since, since);
  const voice = {
    capturedAt: Date.now(),
    reporter: { id: reporter.id, inVoiceNow: inVoice(reporter.id), logs: pick(reporter.id) },
    target: { id: targetId, inVoiceNow: inVoice(targetId), logs: pick(targetId) },
  };
  const id = Number(db.prepare('INSERT INTO reports (reporter_id, target_id, office_id, office_name, reason, detail, voice_json, created_at) VALUES (?,?,?,?,?,?,?,?)')
    .run(reporter.id, targetId, office.id, office.name, reason, detail, JSON.stringify(voice), Date.now()).lastInsertRowid);
  return { id };
}
function rowToReport(r, { hideReporter = false, hideIp = false } = {}) {
  let voice = {}; try { voice = JSON.parse(r.voice_json); } catch {}
  if (hideIp) for (const k of ['reporter', 'target']) if (voice[k]) voice[k].logs = (voice[k].logs || []).map(({ ip, ...x }) => x);
  if (hideReporter) delete voice.reporter;
  return {
    id: r.id, reason: r.reason, reasonText: REASONS[r.reason] || r.reason, detail: r.detail, status: r.status, createdAt: r.created_at,
    office: { id: r.office_id, name: r.office_name, slug: r.office_slug || null, exists: !!r.office_slug },
    target: { id: r.target_id, username: r.target_name, nick: nick.nickOf(r.target_id), bannedUntil: r.target_banned || null },
    reporter: hideReporter ? null : { id: r.reporter_id, username: r.reporter_name, nick: nick.nickOf(r.reporter_id) },
    handledBy: r.handled_by, handledAt: r.handled_at, handleNote: r.handle_note, voice,
  };
}
const REPORT_SQL = `SELECT r.*, t.username AS target_name, t.banned_until AS target_banned, p.username AS reporter_name, o.slug AS office_slug
  FROM reports r LEFT JOIN users t ON t.id = r.target_id LEFT JOIN users p ON p.id = r.reporter_id LEFT JOIN offices o ON o.id = r.office_id`;
function listReports({ status, officeId, excludeTarget, limit = 200 } = {}) {
  const rows = db.prepare(`${REPORT_SQL} WHERE (? IS NULL OR r.status = ?) AND (? IS NULL OR r.office_id = ?) AND (? IS NULL OR r.target_id != ?) ORDER BY r.id DESC LIMIT ?`)
    .all(status ?? null, status ?? null, officeId ?? null, officeId ?? null, excludeTarget ?? null, excludeTarget ?? null, limit);
  const counts = Object.fromEntries(db.prepare(`SELECT status, COUNT(*) c FROM reports WHERE (? IS NULL OR office_id = ?) GROUP BY status`).all(officeId ?? null, officeId ?? null).map(x => [x.status, x.c]));
  return { rows, counts };
}
function handleReport(id, { status, note, actor }) {
  if (!['resolved', 'rejected', 'pending'].includes(status)) throw err('处理结果无效');
  const r = db.prepare('SELECT * FROM reports WHERE id = ?').get(Number(id));
  if (!r) throw err('举报不存在', 404);
  db.prepare("UPDATE reports SET status = ?, handled_by = ?, handled_at = datetime('now'), handle_note = ? WHERE id = ?").run(status, actor.username, String(note || '').slice(0, 300), r.id);
  audit({ actor, scope: 'site', officeId: r.office_id, action: status === 'resolved' ? 'report.resolve' : status === 'rejected' ? 'report.reject' : 'report.reopen', targetId: r.target_id, detail: `举报 #${r.id}（${REASONS[r.reason] || r.reason}）${note ? '：' + note : ''}` });
  return r;
}

// ---------- 办公室拉黑（被移出后不能再用邀请码加入，可以解除） ----------
const isOfficeBanned = (oid, uid) => !!db.prepare('SELECT 1 FROM office_bans WHERE office_id = ? AND user_id = ?').get(oid, uid);
function officeBan(oid, uid, by, reason) { db.prepare('INSERT OR REPLACE INTO office_bans (office_id, user_id, by_user_id, reason) VALUES (?,?,?,?)').run(oid, uid, by || null, reason || null); }
function officeUnban(oid, uid) { return db.prepare('DELETE FROM office_bans WHERE office_id = ? AND user_id = ?').run(oid, uid).changes > 0; }
function officeBans(oid) {
  return db.prepare(`SELECT b.user_id AS id, u.username, u.avatar, u.photo, b.reason, b.created_at, x.username AS by_name, b.by_user_id FROM office_bans b JOIN users u ON u.id = b.user_id
    LEFT JOIN users x ON x.id = b.by_user_id WHERE b.office_id = ? ORDER BY b.created_at DESC`).all(oid)
    .map(({ by_user_id, ...b }) => ({ ...b, nick: nick.nickOf(b.id), by_nick: nick.nickOf(by_user_id) }));
}

// ---------- 全站封号 ----------
const banState = u => (u && u.banned_until && u.banned_until > Date.now() ? { until: u.banned_until, permanent: u.banned_until >= PERMANENT, reason: u.ban_reason || '' } : null);
function banMessage(b) {
  if (!b) return '';
  const when = b.permanent ? '已被永久封禁' : `已被封禁至 ${new Date(b.until).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })}`;
  return `账号${when}${b.reason ? `（原因：${b.reason}）` : ''}。如有异议请联系网站管理员。`;
}
function siteBan(uid, { days, permanent, reason }) {
  const until = permanent ? PERMANENT : Date.now() + Math.max(1, Number(days) || 0) * DAY;
  if (!permanent && !(Number(days) > 0)) throw err('请填写封号天数，或选择永久');
  db.transaction(() => {
    db.prepare('UPDATE users SET banned_until = ?, ban_reason = ? WHERE id = ?').run(until, String(reason || '').slice(0, 200) || null, uid);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(uid); // 立即下线：所有登录会话作废
  })();
  return until;
}
function siteUnban(uid) { db.prepare('UPDATE users SET banned_until = NULL, ban_reason = NULL WHERE id = ?').run(uid); }

module.exports = { REASONS, PERMANENT, audit, auditList, tagLog, voiceLogs, createReport, listReports, rowToReport, handleReport, isOfficeBanned, officeBan, officeUnban, officeBans, banState, banMessage, siteBan, siteUnban };
