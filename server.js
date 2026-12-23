const express = require('express');
const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const path = require('path');
const payqr = require('./lib/payqr');
const config = require('./config');
const db = require('./lib/db');
const points = require('./lib/points');
const payments = require('./lib/payments');
const { today, addDays, isDate } = require('./lib/time');
const live = require('./lib/live');
const plaza = require('./lib/plaza');
const music = require('./lib/music');
const office = require('./lib/office');
const voice = require('./lib/voice');
const foos = require('./lib/foosball');
const mod = require('./lib/mod');
const nick = require('./lib/nick');
const Geo = require('./public/js/geo.js');
const Scenes = require('./public/js/scenes.js');
const WorkKit = require('./public/js/work.js');
const mailer = require('./lib/mailer');
const web = require('./lib/web');
const seo = require('./lib/seo');
const mood = require('./lib/mood');
const chat = require('./lib/chat');
const farm = require('./lib/farm');
const trial = require('./lib/trial');
trial.migrate(); // 体验办公室模板：第一次启动时写入默认值（已有的不动）

const app = express();
app.set('trust proxy', 1);
app.use(cookieParser());
// 接口 JSON 超过 1 KB 时按 Accept-Encoding 压缩（brotli / gzip）；要放在下面的翻译中间件之前，翻译完再压缩
app.use(web.compressJson);
// 中英双语：按 lang cookie（前端写入）或 Accept-Language 把接口返回的 error 翻译成英文；词典与前端共用
const I18N = require('./public/js/i18n.js');
app.use((req, res, next) => {
  req.lang = I18N.langFromHeaders(req.cookies && req.cookies.lang, req.get('accept-language'));
  if (req.lang === 'en') {
    const json = res.json.bind(res);
    res.json = body => json(body && typeof body.error === 'string' ? { ...body, error: I18N.tr(body.error) } : body);
  }
  next();
});
// Logo 上传（/api/o/:slug/logo）走单独的 1mb 限制，其余接口 50kb
app.use((req, res, next) => (/^\/api\/o\/[^/]+\/logo$/.test(req.path) ? express.json({ limit: '1mb' })(req, res, next) : express.json({ limit: '50kb' })(req, res, next)));
// 接口返回的都是个人数据：默认不许任何缓存（浏览器 / 代理 / CDN）；个别接口自己覆盖（如办公室 Logo 带版本号，可长期缓存）
app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

const AVATARS = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9', 'a10'];
const COLORS = ['sage', 'sky', 'sand', 'rose', 'lilac', 'slate'];
const isAdminName = name => config.admins.some(a => a.toLowerCase() === String(name).toLowerCase());

// ---------- 会话 ----------
const SESSION_COOKIE = 'ro_sid';
const q = {
  userById: db.prepare('SELECT id, username, avatar, photo, points, streak, last_checkin, banned_until, ban_reason, pref_view, pref_skin, pref_lang, pref_work, email, nickname, show_nick FROM users WHERE id = ?'),
  userByName: db.prepare('SELECT * FROM users WHERE username = ?'),
  session: db.prepare('SELECT user_id FROM sessions WHERE token = ? AND expires_at > ?'),
  insSession: db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?,?,?)'),
  delSession: db.prepare('DELETE FROM sessions WHERE token = ?'),
};

function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  q.insSession.run(token, userId, Date.now() + config.sessionDays * 86400000);
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: 'lax', secure: config.cookieSecure, maxAge: config.sessionDays * 86400000,
  });
}

app.use((req, res, next) => {
  const t = req.cookies[SESSION_COOKIE];
  if (t) {
    const s = q.session.get(t, Date.now());
    if (s) req.user = q.userById.get(s.user_id);
    // 被封号：会话立即失效（封号时已删除会话，这里再兜底一次）
    if (req.user && mod.banState(req.user)) { req.banned = mod.banState(req.user); req.user = null; q.delSession.run(t); }
  }
  next();
});

const auth = (req, res, next) => (req.user ? next() : res.status(401).json({ error: req.banned ? mod.banMessage(req.banned) : '请先登录', banned: !!req.banned }));
const clientIp = req => String(req.ip || req.socket.remoteAddress || '').replace(/^::ffff:/, '');
const admin = (req, res, next) => (req.user && isAdminName(req.user.username) ? next() : res.status(403).json({ error: '需要管理员权限' }));
const wrap = fn => (req, res) => {
  try { const r = fn(req, res); if (r !== undefined) res.json(r); }
  catch (e) {
    if (e instanceof points.PointsError || e.expose) return res.status(e.status || 400).json(e.code && typeof e.code === 'string' && !/^E[A-Z]/.test(e.code) ? { error: e.message, code: e.code } : { error: e.message });
    // 并发下两人同时用同一个名字：应用层检查都通过时由唯一索引兜底
    if (/UNIQUE constraint failed: offices\.name_key/.test(String(e && e.message))) return res.status(409).json({ error: office.NAME_TAKEN });
    if (/UNIQUE constraint failed: users\.email_key/.test(String(e && e.message))) return res.status(409).json({ error: EMAIL_TAKEN });
    console.error(e); res.status(500).json({ error: '服务器出错了' });
  }
};
const bad = msg => Object.assign(new Error(msg), { expose: true });
const bad429 = msg => Object.assign(bad(msg), { status: 429 });

// ---------- 邮箱 ----------
const EMAIL_TAKEN = '该邮箱已被注册';
const emailKey = e => String(e || '').trim().toLowerCase();
function checkEmail(raw) {
  const e = String(raw || '').trim();
  if (!e) throw bad('请填写邮箱（用于找回密码）');
  if (e.length > 254 || !/^[^\s@<>()\[\],;:"]{1,64}@[^\s@<>()\[\],;:"]+\.[^\s@<>()\[\],;:".]{2,}$/.test(e)) throw bad('邮箱格式不正确');
  return e;
}
const emailOwner = e => db.prepare('SELECT id FROM users WHERE email_key = ?').get(emailKey(e));
// 简单的内存限流：key 在 windowMs 内最多 max 次（重启后清零；单进程部署足够）
const rate = new Map();
function allow(key, max, windowMs) {
  const now = Date.now(), arr = (rate.get(key) || []).filter(t => now - t < windowMs);
  if (arr.length >= max) { rate.set(key, arr); return false; }
  arr.push(now); rate.set(key, arr); return true;
}
setInterval(() => { const now = Date.now(); for (const [k, v] of rate) if (!v.some(t => now - t < 3600e3)) rate.delete(k); }, 600e3).unref();
// 办公室「最后使用时间」：成员在办公室里的任何请求都会刷新；每个办公室最多 60 秒写一次库
const touched = new Map();
function touchOffice(oid) {
  const now = Date.now();
  if (now - (touched.get(oid) || 0) < 60e3) return;
  touched.set(oid, now);
  db.prepare('UPDATE offices SET last_active_at = ? WHERE id = ?').run(now, oid);
}

function publicMe(u, o) {
  if (!u) return null;
  const desk = o ? db.prepare('SELECT idx FROM office_desks WHERE office_id = ? AND user_id = ? AND idx <= ?').get(o.id, u.id, office.deskCount(o)) : null;
  return {
    id: u.id, username: u.username, avatar: u.avatar, photo: u.photo || null, points: u.points, streak: u.streak,
    checkedInToday: u.last_checkin === today(), deskId: desk ? desk.idx : null, isAdmin: isAdminName(u.username),
    nickname: u.nickname || null, showNick: !!u.show_nick, nick: nick.nickOf(u.id),
    prefView: u.pref_view || null, prefSkin: u.pref_skin || null, prefLang: u.pref_lang || null, prefWork: WorkKit.normPrefs(u.pref_work), email: u.email || null, notices: plaza.unread(u.id),
    ...(o ? { role: office.role(o.id, u.id) } : {}),
  };
}

// ---------- 账户 ----------
app.post('/api/register', wrap((req, res) => {
  const { username, password, avatar, agree } = req.body || {};
  const name = String(username || '').trim();
  if (agree !== true) throw bad('请先阅读并勾选同意《用户协议》和《隐私政策》');
  if (!/^[\p{L}\p{N}_\-]{2,16}$/u.test(name)) throw bad('用户名需为 2-16 位中英文、数字、下划线');
  const email = checkEmail((req.body || {}).email);
  if (String(password || '').length < 6) throw bad('密码至少 6 位');
  if (q.userByName.get(name) || nick.nameClashesNick(name)) throw bad('用户名已被占用');
  if (emailOwner(email)) throw Object.assign(bad(EMAIL_TAKEN), { status: 409 });
  const av = AVATARS.includes(avatar) ? avatar : 'a1';
  const hash = bcrypt.hashSync(String(password), 10);
  const id = db.transaction(() => {
    const info = db.prepare("INSERT INTO users (username, password_hash, avatar, terms_agreed_at, terms_version, email, email_key) VALUES (?,?,?,datetime('now'),?,?,?)").run(name, hash, av, config.termsVersion, email, emailKey(email));
    if (config.signupPoints > 0) points.change(info.lastInsertRowid, config.signupPoints, 'signup', '新人见面礼');
    return info.lastInsertRowid;
  })();
  startSession(res, id);
  return { me: publicMe(q.userById.get(id)), offices: [] };
}));

app.post('/api/login', wrap((req, res) => {
  const { username, password } = req.body || {};
  const u = q.userByName.get(String(username || '').trim());
  if (!u || !bcrypt.compareSync(String(password || ''), u.password_hash)) throw bad('用户名或密码错误');
  const ban = mod.banState(u);
  if (ban) throw Object.assign(bad(mod.banMessage(ban)), { status: 403 });
  startSession(res, u.id);
  return { me: publicMe(q.userById.get(u.id)), offices: office.listForUser(u.id) };
}));

app.post('/api/logout', wrap((req, res) => {
  const t = req.cookies[SESSION_COOKIE];
  if (t) q.delSession.run(t);
  res.clearCookie(SESSION_COOKIE);
  return { ok: true };
}));

app.get('/api/me', wrap(req => ({ me: publicMe(req.user), offices: req.user ? office.listForUser(req.user.id) : [], officials: req.user ? plaza.officialsFor(req.user.id) : [], siteName: config.siteName, publicUrl: config.publicUrl, version: config.version, signupPoints: config.signupPoints, checkinPoints: config.checkinPoints, trial: !!req.user && trial.enabled(), banned: req.banned ? mod.banMessage(req.banned) : undefined })));

app.put('/api/me/avatar', auth, wrap(req => {
  const { avatar } = req.body || {};
  if (!AVATARS.includes(avatar)) throw bad('头像无效');
  db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(avatar, req.user.id);
  live.userChanged(req.user.id);
  return { me: publicMe(q.userById.get(req.user.id)) };
}));

// ---------- 头像照片：浏览器裁剪压缩后以原始字节上传（Content-Type: image/*），服务端按文件头校验类型、限制 200KB ----------
const PHOTO_MAX = 200 * 1024;
function photoType(b) {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length >= 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}
const photoBody = express.raw({ type: () => true, limit: '1mb' });
app.put('/api/me/photo', auth, (req, res, next) => photoBody(req, res, err => (err ? res.status(413).json({ error: '照片太大了（最大 200KB）' }) : next())), wrap(req => {
  const buf = Buffer.isBuffer(req.body) ? req.body : null;
  if (!buf || !buf.length) throw bad('请选择一张照片');
  if (buf.length > PHOTO_MAX) throw Object.assign(bad('照片太大了（最大 200KB）'), { status: 413 });
  const type = photoType(buf);
  if (!type) throw bad('只支持 JPG、PNG、WebP 格式的照片');
  const hash = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 24);
  db.transaction(() => {
    db.prepare('INSERT INTO user_photos (user_id, hash, type, data, updated_at) VALUES (?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET hash = excluded.hash, type = excluded.type, data = excluded.data, updated_at = excluded.updated_at').run(req.user.id, hash, type, buf, Date.now());
    db.prepare('UPDATE users SET photo = ? WHERE id = ?').run(hash, req.user.id);
  })();
  live.userChanged(req.user.id);
  return { me: publicMe(q.userById.get(req.user.id)) };
}));
app.delete('/api/me/photo', auth, wrap(req => {
  db.prepare('DELETE FROM user_photos WHERE user_id = ?').run(req.user.id);
  db.prepare('UPDATE users SET photo = NULL WHERE id = ?').run(req.user.id);
  live.userChanged(req.user.id);
  return { me: publicMe(q.userById.get(req.user.id)) };
}));
// 地址里的哈希随内容变化 → 可以长期缓存（immutable）；换照片后旧地址自然失效
app.get('/api/photo/:hash', (req, res) => {
  const h = String(req.params.hash || '');
  const r = /^[0-9a-f]{24}$/.test(h) && db.prepare('SELECT type, data FROM user_photos WHERE hash = ? LIMIT 1').get(h);
  if (!r) return res.status(404).set('Cache-Control', 'no-store').end();
  res.set({ 'Content-Type': r.type, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'", 'X-Robots-Tag': 'noindex' });
  res.send(Buffer.from(r.data));
});

// 个人显示偏好：视角（iso / front，'' = 跟随场景）、皮肤（墙地配色，'' = 场景默认）。只影响自己的画面
app.put('/api/me/prefs', auth, wrap(req => {
  const b = req.body || {};
  const v = b.view === undefined ? undefined : (b.view || null);
  const k = b.skin === undefined ? undefined : (b.skin || null);
  const l = b.lang === undefined ? undefined : (b.lang || null);
  if (v && !['iso', 'front', 'desk'].includes(v)) throw bad('视角无效'); // desk = 第一人称桌面视角（没有工位时前端自动退回布局默认视角）
  if (k && !Scenes.SKINS.includes(k)) throw bad('皮肤无效');
  if (l && !['zh', 'en'].includes(l)) throw bad('语言无效');
  if (v !== undefined) db.prepare('UPDATE users SET pref_view = ? WHERE id = ?').run(v, req.user.id);
  if (k !== undefined) db.prepare('UPDATE users SET pref_skin = ? WHERE id = ?').run(k, req.user.id);
  if (l !== undefined) db.prepare('UPDATE users SET pref_lang = ? WHERE id = ?').run(l, req.user.id);
  if (b.work !== undefined) db.prepare('UPDATE users SET pref_work = ? WHERE id = ?').run(JSON.stringify(workPrefs(b.work, q.userById.get(req.user.id).pref_work)), req.user.id);
  return { me: publicMe(q.userById.get(req.user.id)) };
}));

// 「我的工作」的个人设置：只改传了的部分 { tabs?: { order, hidden }, cols?: { task, day } }（v0.17 的 ranges 不再使用，传了也忽略）
function workPrefs(w, old) {
  if (!w || typeof w !== 'object' || Array.isArray(w)) throw bad('设置格式不正确');
  const cur = WorkKit.normPrefs(old);
  if (w.tabs !== undefined) {
    const t = w.tabs || {};
    if (!Array.isArray(t.order || []) || !Array.isArray(t.hidden || [])) throw bad('设置格式不正确');
    if ([...(t.order || []), ...(t.hidden || [])].some(k => !WorkKit.TABS.includes(k))) throw bad('视图无效');
    if (WorkKit.TABS.every(k => (t.hidden || []).includes(k))) throw bad('至少保留一个视图');
    cur.tabs = WorkKit.normTabs(t);
  }
  if (w.cols !== undefined) cur.cols = WorkKit.normCols({ ...cur.cols, ...w.cols });
  const raw = rawWork(old);
  if (raw.order) cur.order = raw.order; // v0.19：按任务的行顺序（按办公室分开存）不在这里改，原样保留
  return cur;
}
function rawWork(s) { try { const p = JSON.parse(s || 'null'); return p && typeof p === 'object' && !Array.isArray(p) ? p : {}; } catch { return {}; } }

// 昵称：{ nickname?: string（'' = 清空）, show?: boolean }。用户名不变；改昵称记入操作日志，24 小时内最多改 5 次
app.put('/api/me/nick', auth, wrap(req => {
  const b = req.body || {};
  const u = q.userById.get(req.user.id);
  const sets = [], detail = [];
  if (b.nickname !== undefined) {
    if (b.nickname !== null && typeof b.nickname !== 'string') throw bad(nick.NICK_RULE);
    const v = nick.check(b.nickname, u.id);
    if (v !== (u.nickname || '')) {
      if (nick.changesToday(u.id) >= nick.DAILY) throw Object.assign(bad('昵称 24 小时内最多修改 5 次，明天再来吧'), { status: 429 });
      db.prepare('UPDATE users SET nickname = ? WHERE id = ?').run(v || null, u.id);
      sets.push('nickname'); detail.push(`昵称：${u.nickname || '（无）'} → ${v || '（无）'}`);
    }
  }
  if (b.show !== undefined) {
    const on = b.show ? 1 : 0;
    if (on !== (u.show_nick ? 1 : 0)) { db.prepare('UPDATE users SET show_nick = ? WHERE id = ?').run(on, u.id); sets.push('show'); detail.push(on ? '打开「显示昵称」' : '关闭「显示昵称」'); }
  }
  if (sets.length) {
    nick.invalidate();
    mod.audit({ actor: req.user, scope: 'user', action: sets.includes('nickname') ? 'user.nick' : 'user.nick.show', targetId: u.id, detail: detail.join('；') });
    live.userChanged(u.id);
  }
  return { me: publicMe(q.userById.get(u.id)) };
}));

// 绑定 / 修改邮箱（用于找回密码）。已经有邮箱时修改需要输入当前密码
app.put('/api/me/email', auth, wrap(req => {
  const b = req.body || {};
  const email = checkEmail(b.email);
  const u = db.prepare('SELECT id, email, password_hash FROM users WHERE id = ?').get(req.user.id);
  if (u.email && !bcrypt.compareSync(String(b.password || ''), u.password_hash)) throw bad('当前密码不正确');
  const other = emailOwner(email);
  if (other && other.id !== u.id) throw Object.assign(bad(EMAIL_TAKEN), { status: 409 });
  db.prepare('UPDATE users SET email = ?, email_key = ? WHERE id = ?').run(email, emailKey(email), u.id);
  return { me: publicMe(q.userById.get(u.id)) };
}));

// ---------- 找回密码：邮件里的一次性链接（30 分钟有效，数据库只存 sha256） ----------
const RESET_TTL = 30 * 60 * 1000;
const FORGOT_OK = '如果这个邮箱注册过账号，我们已经发送了重设密码的邮件，请在 30 分钟内查收（也请看看垃圾邮件）';
const sha256 = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const baseUrl = req => config.publicUrl || `${req.protocol}://${req.get('host')}`;
function resetMail(u, link) {
  const en = u.pref_lang === 'en', site = config.siteName;
  const subject = en ? `Reset your ${site} password` : `重设你的 ${site} 密码`;
  const text = en
    ? `Hi ${u.username},\n\nWe received a request to reset your ${site} password. Open this link within 30 minutes to set a new one (it works once):\n\n${link}\n\nIf you didn't ask for this, just ignore this email — your password won't change.`
    : `${u.username}，你好：\n\n我们收到了重设 ${site} 密码的请求。请在 30 分钟内打开下面的链接设置新密码（链接只能用一次）：\n\n${link}\n\n如果不是你本人操作，忽略这封邮件即可，你的密码不会改变。`;
  const e = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const html = `<div style="font-family:-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;max-width:480px;margin:24px auto;color:#2F3A35;line-height:1.6">
    <p style="font-size:18px;font-weight:700;margin:0 0 16px">${e(site)}</p>
    <p>${en ? `Hi ${e(u.username)},` : `${e(u.username)}，你好：`}</p>
    <p>${en ? `We received a request to reset your password. This link is valid for 30 minutes and works once.` : `我们收到了重设密码的请求。下面的链接 30 分钟内有效，只能使用一次。`}</p>
    <p style="margin:24px 0"><a href="${e(link)}" style="background:#2F3A35;color:#fff;text-decoration:none;padding:10px 22px;border-radius:10px;display:inline-block">${en ? 'Set a new password' : '设置新密码'}</a></p>
    <p style="font-size:12px;color:#8A8F8C;word-break:break-all">${e(link)}</p>
    <p style="font-size:12px;color:#8A8F8C">${en ? "If you didn't ask for this, ignore this email — your password won't change." : '如果不是你本人操作，忽略这封邮件即可，你的密码不会改变。'}</p></div>`;
  return { to: u.email, subject, text, html };
}
app.post('/api/password/forgot', wrap(req => {
  const email = checkEmail((req.body || {}).email);
  if (!allow('fip:' + clientIp(req), 5, 15 * 60e3)) throw bad429('请求太频繁，请稍后再试');
  // 同一个邮箱 1 小时最多 3 封；超过了也返回同样的提示（不暴露这个邮箱是否注册过）
  if (!allow('fem:' + emailKey(email), 3, 3600e3)) return { ok: true, message: FORGOT_OK };
  const u = db.prepare('SELECT id, username, email, pref_lang FROM users WHERE email_key = ?').get(emailKey(email));
  if (u) {
    const token = crypto.randomBytes(32).toString('hex'), now = Date.now();
    db.transaction(() => {
      db.prepare('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL').run(now, u.id); // 旧链接作废
      db.prepare('DELETE FROM password_resets WHERE created_at < ?').run(now - 7 * 86400e3);
      db.prepare('INSERT INTO password_resets (user_id, token_hash, expires_at, ip, created_at) VALUES (?,?,?,?,?)').run(u.id, sha256(token), now + RESET_TTL, clientIp(req), now);
    })();
    const m = resetMail(u, `${baseUrl(req)}/reset?token=${token}`);
    // 后台发送：响应时间和邮箱存不存在无关
    setImmediate(() => mailer.send(m).catch(e => console.error('[mail] 发送重设密码邮件失败：', e.message)));
  }
  return { ok: true, message: FORGOT_OK };
}));
const resetRow = token => (/^[a-f0-9]{64}$/.test(String(token || '')) ? db.prepare('SELECT * FROM password_resets WHERE token_hash = ?').get(sha256(token)) : null);
const resetValid = r => !!(r && !r.used_at && r.expires_at > Date.now());
app.get('/api/password/reset', wrap(req => {
  if (!allow('rip:' + clientIp(req), 30, 15 * 60e3)) throw bad429('请求太频繁，请稍后再试');
  return { valid: resetValid(resetRow(req.query.token)) };
}));
app.post('/api/password/reset', wrap(req => {
  const b = req.body || {};
  if (!allow('rip:' + clientIp(req), 30, 15 * 60e3)) throw bad429('请求太频繁，请稍后再试');
  const r = resetRow(b.token);
  if (!resetValid(r)) throw bad('重设链接无效或已过期，请重新申请');
  if (String(b.password || '').length < 6) throw bad('密码至少 6 位');
  const hash = bcrypt.hashSync(String(b.password), 10), now = Date.now();
  db.transaction(() => {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, r.user_id);
    db.prepare('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL').run(now, r.user_id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(r.user_id); // 所有设备都要用新密码重新登录
  })();
  return { ok: true, username: db.prepare('SELECT username FROM users WHERE id = ?').get(r.user_id).username };
}));

// ---------- 积分：签到 / 流水 ----------
app.post('/api/checkin', auth, wrap(req => {
  const d = today();
  const result = db.transaction(() => {
    const u = q.userById.get(req.user.id);
    if (u.last_checkin === d) throw bad('今天已经领取过了');
    const streak = u.last_checkin === addDays(d, -1) ? u.streak + 1 : 1;
    const bonus = Math.min(config.streakBonusMax, (streak - 1) * config.streakBonusPerDay);
    const gained = config.checkinPoints + bonus;
    db.prepare('UPDATE users SET last_checkin = ?, streak = ? WHERE id = ?').run(d, streak, u.id);
    points.change(u.id, gained, 'checkin', bonus > 0 ? `每日登录 +${config.checkinPoints}，连续 ${streak} 天 +${bonus}` : '每日登录奖励');
    return { gained, bonus, streak };
  })();
  return { ...result, me: publicMe(q.userById.get(req.user.id)) };
}));

app.get('/api/points/logs', auth, wrap(req => ({
  balance: q.userById.get(req.user.id).points,
  logs: db.prepare('SELECT id, delta, balance_after, type, note, created_at FROM point_logs WHERE user_id = ? ORDER BY id DESC LIMIT 100').all(req.user.id),
})));

// ---------- 办公室列表 / 创建 / 加入 ----------
app.get('/api/offices', auth, wrap(req => ({ offices: office.listForUser(req.user.id) })));
app.post('/api/offices', auth, wrap(req => {
  const b = req.body || {};
  const o = office.create({ name: b.name, deskCount: b.deskCount, sceneId: b.sceneId, ownerId: req.user.id });
  return { office: { slug: o.slug, name: o.name }, offices: office.listForUser(req.user.id) };
}));
// 所有办公室（旁观）：所有登录用户都能看到列表。公开（场景或工作内容任一公开）的在上面，私密的在下面；各自按建立先后排序
app.get('/api/offices/all', auth, wrap(req => {
  const siteAdmin = isAdminName(req.user.username);
  const mine = new Map(office.listForUser(req.user.id).map(o => [o.slug, o.role]));
  const rows = db.prepare('SELECT id, slug, name, created_at, scene_public, work_public FROM offices').all().map(o => {
    const pub = !!(o.scene_public || o.work_public), role = mine.get(o.slug) || null;
    const canView = pub || !!role || siteAdmin;
    return { slug: canView ? o.slug : undefined, name: o.name, public: pub, scenePublic: !!o.scene_public, workPublic: !!o.work_public, role, canView,
      online: live.onlineIds(o.id).length > 0, createdAt: o.created_at, _id: o.id };
  });
  rows.sort((a, b) => (b.public - a.public) || String(a.createdAt).localeCompare(String(b.createdAt)) || a._id - b._id);
  return { offices: rows.map(({ _id, ...r }) => r), siteAdmin };
}));
// 邀请预览（不需要登录，方便未注册的人先看到要加入哪个办公室）
app.get('/api/invite/:code', wrap(req => {
  const o = office.byCode(req.params.code);
  if (!o) throw Object.assign(bad('邀请码无效或已被重置'), { status: 404 });
  if (o.frozen_at) throw Object.assign(bad('这个办公室已被冻结，暂时不能加入'), { status: 423 });
  const n = db.prepare('SELECT COUNT(*) AS c FROM office_members WHERE office_id = ?').get(o.id).c;
  const owner = db.prepare('SELECT id, username, avatar, photo FROM users WHERE id = ?').get(o.owner_id) || {};
  const joined = !!(req.user && office.role(o.id, req.user.id));
  return { office: { name: o.name, members: n, sceneId: office.sceneOf(o), deskCount: office.deskCount(o), inviter: owner.username || null, inviterNick: nick.nickOf(owner.id), inviterAvatar: owner.avatar || null, inviterPhoto: owner.photo || null,
    joined, slug: joined ? o.slug : undefined, blocked: !!(req.user && !joined && mod.isOfficeBanned(o.id, req.user.id)) } };
}));
app.post('/api/join', auth, wrap(req => {
  const o = office.byCode((req.body || {}).code);
  if (!o) throw Object.assign(bad('邀请码无效或已被重置'), { status: 404 });
  if (o.frozen_at) throw Object.assign(bad('这个办公室已被冻结，暂时不能加入'), { status: 423 });
  if (!office.role(o.id, req.user.id) && mod.isOfficeBanned(o.id, req.user.id)) throw Object.assign(bad('你已被这个办公室的管理员移出，不能再通过邀请码加入。如有误会请联系对方管理员解除'), { status: 403 });
  if (office.join(o.id, req.user.id)) live.officeChanged(o.id);
  return { office: { slug: o.slug, name: o.name }, offices: office.listForUser(req.user.id) };
}));

// ---------- 广场（v0.12）：招募 / 求办公室、推荐办公室、申请加入、站内通知；规则见 lib/plaza.js ----------
const siteAdminOf = req => !!(req.user && isAdminName(req.user.username));
app.get('/api/plaza', auth, wrap(req => ({
  posts: req.query.kind === 'offices' ? [] : plaza.list(req.user.id, { kind: String(req.query.kind || ''), siteAdmin: siteAdminOf(req) }), // 「所有办公室」tab 不要帖子
  requests: plaza.requestsFor(req.user.id), notices: plaza.notices(req.user.id), unread: plaza.unread(req.user.id),
  offices: office.listForUser(req.user.id).filter(o => !o.frozen),
  limits: { daily: plaza.POST_DAILY, used: plaza.usedToday(req.user.id), max: plaza.BODY_MAX, days: plaza.EXPIRE_DAYS },
})));
app.post('/api/plaza', auth, wrap(req => ({ post: plaza.create(req.user.id, req.body || {}) })));
app.delete('/api/plaza/:id', auth, wrap(req => plaza.remove(req.params.id, req.user, siteAdminOf(req))));
app.post('/api/plaza/:id/recommend', auth, wrap(req => plaza.recommend(req.params.id, req.user.id, (req.body || {}).office)));
app.post('/api/plaza/recs/:id/accept', auth, wrap(req => plaza.acceptRec(req.params.id, req.user.id)));
// 不是成员的人从广场点进私密办公室：只给能申请的人看一张简介卡（工位 / 在线 / 成员数），其余一律 404，不泄露办公室信息
app.get('/api/plaza/office/:slug', auth, wrap(req => {
  const o = office.bySlug(String(req.params.slug).toLowerCase());
  if (!o || !(office.role(o.id, req.user.id) || plaza.canApply(o, req.user.id) || plaza.brief(o, req.user.id).applied)) throw Object.assign(bad('办公室不存在'), { status: 404 });
  return { office: plaza.dirCard(o, req.user.id) }; // 私密办公室：非成员不给场景
}));
// 所有办公室（v0.13）：?tier=official|open|view|private&offset=&q=；不带 tier = 四组各取第一页
app.get('/api/plaza/offices', auth, wrap(req => plaza.directory(req.user.id, { tier: req.query.tier ? String(req.query.tier) : '', q: String(req.query.q || ''), offset: req.query.offset, limit: req.query.limit })));
// 体验办公室里的「可以加入的办公室」卡片
app.get('/api/plaza/joinable', auth, wrap(req => ({ offices: plaza.joinable(req.user.id, 5) })));
app.post('/api/plaza/office/:slug/apply', auth, wrap(req => plaza.apply(office.bySlug(String(req.params.slug).toLowerCase()), req.user.id)));
app.post('/api/join-requests/:id', auth, wrap(req => plaza.handle(req.params.id, req.user, String((req.body || {}).action || ''))));
app.post('/api/notices/read', auth, wrap(req => ({ ok: true, read: plaza.markRead(req.user.id) })));
app.get('/api/admin/plaza', admin, wrap(() => ({ posts: plaza.adminList() })));

// ---------- 体验办公室（/api/o/trial/...）：没有办公室的新人先坐在这里；按后台模板现场「摆」出来，不写任何办公室数据 ----------
// 只开放：查看、商店（个人装饰真的兑换到自己账号上）、自己的状态 / 走动（只在自己画面里，不广播）、甘特图；其余一律 403
const T = express.Router();
const trialOff = (req, res, next) => (trial.enabled() ? next() : res.status(404).json({ error: '体验办公室未开放' }));
const TRIAL_ONLY = '这是体验办公室：创建或加入一个办公室后就能使用';
app.use('/api/o/' + trial.SLUG, auth, trialOff, T);
function trialView(req) {
  const t = trial.get(), b = trial.build(t), lang = req.lang === 'en' ? 'en' : 'zh';
  return { t, b, lang, name: t.name[lang] || t.name.zh, welcome: t.welcome[lang] || '' };
}
function trialDesks(req, b) {
  const me = q.userById.get(req.user.id);
  const decor = db.prepare('SELECT inv.item_id, inv.name, i.slug, i.category FROM inventory inv JOIN items i ON i.id = inv.item_id WHERE inv.user_id = ? AND inv.equipped = 1').all(me.id)
    .map(d => (d.category === 'pet' ? { slug: d.slug, category: d.category, id: d.item_id, name: d.name || null } : { slug: d.slug, category: d.category }));
  const desks = [];
  for (let i = 1; i <= b.seats; i++) {
    const p = b.npcs.find(x => x.desk === i);
    if (i === b.myDesk) desks.push({ id: i, user: { id: me.id, username: me.username, nick: nick.nickOf(me.id), avatar: me.avatar, photo: me.photo || null, planned: false }, decor });
    else if (p) desks.push({ id: i, user: { id: p.id, username: p.name, nick: p.name, avatar: p.avatar, photo: null, planned: true, npc: true }, decor: p.decor });
    else desks.push({ id: i, user: null, decor: [] });
  }
  return { me, desks };
}
T.get('/', wrap(req => {
  const { b, name, welcome } = trialView(req);
  const { me, desks } = trialDesks(req, b);
  const statuses = Object.fromEntries(b.npcs.filter(p => p.status).map(p => [p.id, p.status]));
  return {
    me: { ...publicMe(me), deskId: b.myDesk, role: 'trial' }, today: today(), deskCount: b.seats, desks,
    live: { activities: {}, statuses, online: [me.id, ...b.npcs.map(p => p.id)], now: Date.now(), site: live.siteOnline(), moods: mood.trialList(b.npcs, me, req.lang) }, // 全站在线人数：真人连着的实时通道（含体验办公室的「在场」通道 /events），示例同事不算
    office: { id: 0, slug: trial.SLUG, name, sceneId: b.sceneId, deskCount: b.seats, facilities: b.facilities, logo: { ver: 0, style: 'acrylic', url: null }, skin: b.skin || null,
      scenePublic: false, workPublic: false, showMoods: true, role: 'trial', members: b.npcs.length + 1, owner: 0, inviteAdminOnly: false, frozen: null,
      trial: { welcome, npcs: b.npcs.map(p => p.id), joinCard: trial.get().joinCard } },
    voice: [], offices: office.listForUser(me.id), officials: plaza.officialsFor(me.id), config: siteConfig(), music: null,
  };
}));
T.get('/members', wrap(req => {
  const { b } = trialView(req), { desks } = trialDesks(req, b);
  return { members: desks.filter(d => d.user).map(d => ({ id: d.user.id, username: d.user.username, nick: d.user.nick, avatar: d.user.avatar, photo: d.user.photo, role: d.user.npc ? 'npc' : 'member', desk: d.id, npc: !!d.user.npc })), role: 'trial', voice: [] };
}));
T.get('/shop', wrap(req => {
  const fac = trial.build().facilities;
  const items = db.prepare('SELECT id, slug, name, category, price, description FROM items WHERE active = 1 ORDER BY sort').all();
  const owned = db.prepare('SELECT item_id, equipped, name FROM inventory WHERE user_id = ?').all(req.user.id);
  const map = Object.fromEntries(owned.map(o => [o.item_id, o.equipped])), names = Object.fromEntries(owned.map(o => [o.item_id, o.name]));
  return { trial: true, items: items.map(i => {
    if (i.category === 'facility') { const has = !!fac[office.FAC_BY_SLUG[i.slug]]; return { ...i, owned: has, equipped: has, boughtBy: null, mine: false }; }
    return { ...i, owned: i.id in map, equipped: !!map[i.id], mine: i.id in map, ...(i.category === 'pet' ? { petName: names[i.id] || null } : {}) };
  }) };
}));
T.post('/shop/buy', wrap(req => {
  const item = db.prepare('SELECT * FROM items WHERE id = ? AND active = 1').get(Number(req.body && req.body.itemId));
  if (!item) throw bad('商品不存在');
  if (item.category === 'facility') throw Object.assign(bad('体验办公室的公共设施由网站布置；创建自己的办公室后就能添置'), { status: 403 });
  buyPersonal(req.user.id, item);
  return { me: { ...publicMe(q.userById.get(req.user.id)), deskId: 1, role: 'trial' } };
}));
T.post('/shop/place', wrap(() => { throw Object.assign(bad('体验办公室的公共设施由网站布置，不能收起'), { status: 403 }); }));
// 自己的状态 / 走动：校验后原样返回，不存库、不广播（这间办公室里没有别的真人）
T.post('/activity', wrap(req => {
  const { type } = req.body || {};
  if (!(String(type) in live.ACTIVITIES)) throw bad('不支持的活动');
  const need = Geo.NEEDS[type], fac = trial.build().facilities;
  if (need && need !== 'coffee' && need !== 'window' && !fac[need]) throw bad(`办公室还没有${office.FAC_NAME[need] || '这个设施'}，可以去商店「公共设施」里添置`);
  const now = Date.now(), f = (req.body || {}).from;
  let from = 'seat';
  if (f && typeof f === 'object') {
    if (['coffee', 'water', 'read', 'window', 'sofa', 'meet'].includes(f.spot)) from = { spot: f.spot };
    else if (Number.isFinite(Number(f.x)) && Number.isFinite(Number(f.y))) from = { x: Math.max(0, Math.min(40, +Number(f.x).toFixed(2))), y: Math.max(0, Math.min(40, +Number(f.y).toFixed(2))) };
  }
  return { activity: { type, from, arg: type === 'wander' ? Math.floor(Math.random() * 1e6) : 0, startedAt: now }, now };
}));
T.post('/status', wrap(req => {
  const s = String((req.body || {}).status || '');
  if (!(s in live.STATUSES)) throw bad('不支持的状态');
  return { status: s };
}));
// 体验办公室的今日状态：示例同事的是写死的示例；自己的只存在内存里（不连实时通道，接口直接返回新的列表）
T.put('/mood', wrap(req => {
  const { b } = trialView(req), me = q.userById.get(req.user.id);
  const text = mood.trialSet(me.id, (req.body || {}).text);
  return { text, moods: mood.trialList(b.npcs, me, req.lang) };
}));
T.get('/gantt', wrap(req => {
  const { b, lang } = trialView(req), me = q.userById.get(req.user.id), d = today();
  const mine = []; // 体验办公室里还不能写自己的计划（创建 / 加入办公室后再写）
  const npc = trial.npcTasks(b.npcs, lang);
  const showDate = isDate(req.query.date) ? req.query.date : d;
  return {
    date: showDate, today: d, axis: { start: config.dayStartHour * 60, end: config.dayEndHour * 60, defaultEnd: config.dayEndHour * 60 },
    rows: [{ user: { id: me.id, username: me.username, nick: nick.nickOf(me.id), avatar: me.avatar, photo: me.photo || null, deskId: b.myDesk }, tasks: showDate === d ? mine : [] },
      ...b.npcs.map((p, i) => ({ user: { id: p.id, username: p.name, nick: p.name, avatar: p.avatar, photo: null, deskId: p.desk, npc: true }, tasks: showDate === d ? npc[i].tasks : [] }))],
  };
}));
// 「在场」通道：只让坐在这里的真人计入全站在线人数、收到人数变化，不下发任何办公室数据（见 lib/live.js）
T.get('/events', (req, res) => live.handleTrialEvents(req, res, req.user));
T.get('/voice', wrap(() => ({ members: [], max: voice.MAX })));
// 体验办公室聊天栏：只下发几句示例对话，不能发（发消息在 T.use 里统一 403「创建或加入一个办公室后就能使用」）
T.get('/chat', wrap(req => ({ messages: chat.trialSamples(trial.build().npcs, req.lang), trial: true, max: chat.MAX })));
// 体验办公室：桌上足球只能单人练习（浏览器里打电脑，不涉及积分），同事对战不开放
T.get('/foos', wrap(() => ({ table: trial.build().facilities.foosball !== undefined, trial: true, rules: foos.RULES, cap: 0, used: 0, match: null, invite: null })));
T.post('/foos/:action', wrap(() => { throw Object.assign(new Error('体验办公室里只能单人练习，积分对战要在正式办公室里玩'), { status: 403, expose: true }); }));
T.use((req, res) => res.status(403).json({ error: TRIAL_ONLY, code: 'trial' }));

// ---------- 办公室内（/api/o/:slug/...）：所有数据按办公室隔离 ----------
const O = express.Router({ mergeParams: true });
app.use('/api/o/:slug', (req, res, next) => {
  const o = office.bySlug(req.params.slug);
  if (!o) return res.status(404).json({ error: '办公室不存在' });
  req.office = o;
  req.role = req.user ? office.role(o.id, req.user.id) : null;
  // 旁观（只读）：网站管理员可以旁观任何办公室；其他登录用户只能旁观公开的办公室，并且只能看到公开的部分
  const siteAdmin = !!(req.user && isAdminName(req.user.username));
  req.viewer = !req.role && !!req.user && (siteAdmin || !!o.scene_public || !!o.work_public);
  req.spectate = req.viewer ? { scene: siteAdmin || !!o.scene_public, work: siteAdmin || !!o.work_public, full: siteAdmin } : null;
  if (req.method === 'GET' && req.path === '/logo') return next(); // 牌匾图片：拿到链接的人都能看（只是一张图）
  if (!req.user) return res.status(401).json({ error: '请先登录' });
  if (!req.role && !(req.viewer && req.method === 'GET')) return res.status(403).json({ error: req.viewer ? '旁观模式只能查看' : '你不是这个办公室的成员' });
  if (req.spectate && !req.spectate.full) {
    const p = req.path.replace(/\/+$/, '');
    const allowed = p === '' || ((p === '/events' || p === '/voice') && req.spectate.scene) || (p === '/gantt' && req.spectate.work);
    if (!allowed) return res.status(403).json({ error: '这个办公室没有公开这部分内容' });
  }
  if (req.role) touchOffice(o.id);
  // 被网站管理员冻结：只能看，不能改、不能进语音（自己退出 / 离开语音除外）
  if (o.frozen_at && req.method !== 'GET' && !/^\/(voice\/leave|members\/leave)$/.test(req.path)) return res.status(423).json({ error: `这个办公室已被网站管理员冻结${o.frozen_reason ? '（' + o.frozen_reason + '）' : ''}，暂时只能查看` });
  // 会改变办公室外观的写操作成功后，通过实时通道通知本办公室的人刷新
  if (req.method !== 'GET' && /^\/(desks|shop\/(buy|place)|settings|logo|members)/.test(req.path)) res.on('finish', () => { if (res.statusCode < 400) live.officeChanged(o.id); });
  next();
}, O);
const officeAdmin = (req, res, next) => (req.role === 'admin' ? next() : res.status(403).json({ error: '需要办公室管理员权限' }));

function deskState(o) {
  const desks = db.prepare(`SELECT d.idx, u.id AS uid, u.username, u.avatar, u.photo FROM office_desks d LEFT JOIN users u ON u.id = d.user_id
    WHERE d.office_id = ? AND d.idx <= ? ORDER BY d.idx`).all(o.id, office.deskCount(o));
  // 个人装饰跟着人走：同一个人在任何办公室的工位上都摆着自己的装饰
  const decor = db.prepare(`SELECT inv.user_id, inv.item_id, inv.name, i.slug, i.category FROM inventory inv JOIN items i ON i.id = inv.item_id
    JOIN office_desks d ON d.user_id = inv.user_id AND d.office_id = ? WHERE inv.equipped = 1`).all(o.id);
  const byUser = {};
  decor.forEach(d => (byUser[d.user_id] = byUser[d.user_id] || []).push(d.category === 'pet' ? { slug: d.slug, category: d.category, id: d.item_id, name: d.name || null } : { slug: d.slug, category: d.category }));
  const working = new Set(db.prepare('SELECT DISTINCT user_id FROM tasks WHERE date = ? AND office_id = ?').all(today(), o.id).map(r => r.user_id));
  return desks.map(d => ({
    id: d.idx,
    user: d.uid ? { id: d.uid, username: d.username, nick: nick.nickOf(d.uid), avatar: d.avatar, photo: d.photo || null, planned: working.has(d.uid) } : null,
    decor: d.uid ? byUser[d.uid] || [] : [],
  }));
}
const siteConfig = () => ({ siteName: config.siteName, version: config.version, publicUrl: config.publicUrl, termsVersion: config.termsVersion, signupPoints: config.signupPoints, checkinPoints: config.checkinPoints, reportsEnabled: config.reportsEnabled, musicEnabled: music.enabled(), dayStartHour: config.dayStartHour, dayEndHour: config.dayEndHour, trialEnabled: trial.enabled() });
function officeInfo(req) {
  const o = office.byId(req.office.id);
  const n = db.prepare('SELECT COUNT(*) AS c FROM office_members WHERE office_id = ?').get(o.id).c;
  const st = office.state(o);
  // 场景未公开时，旁观者拿不到布置（设施 / Logo）
  if (req.spectate && !req.spectate.scene) { st.facilities = {}; st.logo = null; }
  return { ...st, role: req.role || (req.viewer ? 'viewer' : null), members: n, spectate: req.spectate || undefined, inviteCode: canInvite(o, req.role) ? o.invite_code : undefined, owner: o.owner_id,
    inviteAdminOnly: !!o.invite_admin_only, has3d: farm.enabledFor(o.slug), frozen: o.frozen_at ? { at: o.frozen_at, reason: o.frozen_reason || '' } : null,
    // 旁观者：可以「申请加入」；开了「允许陌生人加入」的直接「加入」（坐满了显示「已满」）
    ...(req.viewer && req.user ? { apply: { can: plaza.canApply(o, req.user.id), pending: plaza.brief(o, req.user.id).applied, open: !!o.open_join, full: plaza.isFull(o) } } : {}) };
}
// 只有办公室成员能拿到邀请码；开了「仅管理员可邀请」时只有管理员能拿到
const canInvite = (o, role) => role === 'admin' || (role === 'member' && !o.invite_admin_only);
const oaudit = (req, action, targetId, detail) => mod.audit({ actor: req.user, scope: 'office', officeId: req.office.id, action, targetId, detail });

O.get('/', wrap(req => {
  const o = office.byId(req.office.id);
  const hide = !!(req.spectate && !req.spectate.scene);
  return {
    me: publicMe(req.user, o), today: today(), deskCount: office.deskCount(o), desks: hide ? [] : deskState(o), live: hide ? { activities: {}, statuses: {}, online: [], moods: [] } : { ...live.snapshot(o.id), moods: moodsOf(o) }, office: officeInfo(req),
    voice: hide ? [] : voice.members(o.id), offices: office.listForUser(req.user.id), officials: plaza.officialsFor(req.user.id), config: siteConfig(),
    music: hide || !music.enabled() ? null : { tracks: music.publicTracks(), state: music.state(o.id) },
  };
}));

O.post('/desks/:id/claim', wrap(req => {
  const id = Number(req.params.id), o = req.office;
  db.transaction(() => {
    const desk = db.prepare('SELECT * FROM office_desks WHERE office_id = ? AND idx = ? AND idx <= ?').get(o.id, id, office.deskCount(o));
    if (!desk) throw bad('工位不存在');
    if (desk.user_id && desk.user_id !== req.user.id) throw bad('这个工位已经有人了');
    db.prepare('UPDATE office_desks SET user_id = NULL, claimed_at = NULL WHERE office_id = ? AND user_id = ?').run(o.id, req.user.id);
    db.prepare("UPDATE office_desks SET user_id = ?, claimed_at = datetime('now') WHERE office_id = ? AND idx = ?").run(req.user.id, o.id, id);
  })();
  live.clearActivity(o.id, req.user.id);
  return { desks: deskState(o), me: publicMe(req.user, o) };
}));
O.post('/desks/leave', wrap(req => {
  db.prepare('UPDATE office_desks SET user_id = NULL, claimed_at = NULL WHERE office_id = ? AND user_id = ?').run(req.office.id, req.user.id);
  live.clearActivity(req.office.id, req.user.id);
  return { desks: deskState(req.office), me: publicMe(req.user, req.office) };
}));

// ---------- 商店：个人装饰（跟着人走）+ 本办公室的公共设施 ----------
O.get('/shop', wrap(req => {
  const items = db.prepare('SELECT id, slug, name, category, price, description FROM items WHERE active = 1 ORDER BY sort').all();
  const owned = db.prepare('SELECT item_id, equipped, name FROM inventory WHERE user_id = ?').all(req.user.id);
  const map = Object.fromEntries(owned.map(o => [o.item_id, o.equipped])), names = Object.fromEntries(owned.map(o => [o.item_id, o.name]));
  const fac = office.allFacilities(req.office.id);
  return {
    items: items.map(i => {
      if (i.category === 'pet') return { ...i, owned: i.id in map, equipped: !!map[i.id], mine: i.id in map, petName: names[i.id] || null };
      if (i.category !== 'facility') return { ...i, owned: i.id in map, equipped: !!map[i.id], mine: i.id in map };
      const f = fac[office.FAC_BY_SLUG[i.slug]];
      // mine：「我的」标签页用——个人装饰 = 我兑换过的；公共设施 = 我为本办公室添置的
      // placed：是否摆在办公室里（添置人可以选择「不摆放」，设施仍归办公室，随时可以再摆上）
      return { ...i, owned: !!f, equipped: !!(f && !f.hidden), placed: !!(f && !f.hidden), boughtBy: f ? f.byNick || f.by : null, mine: !!(f && f.byId === req.user.id) };
    }),
  };
}));
O.post('/shop/buy', wrap(req => {
  const item = db.prepare('SELECT * FROM items WHERE id = ? AND active = 1').get(Number(req.body && req.body.itemId));
  if (!item) throw bad('商品不存在');
  const o = req.office;
  if (item.category === 'facility') {
    // 公共设施：本办公室任何成员都可以用自己的积分为大家添置，每件只需买一次（只属于这个办公室）
    const key = office.FAC_BY_SLUG[item.slug];
    db.transaction(() => {
      if (db.prepare('SELECT 1 FROM office_facilities WHERE office_id = ? AND key = ?').get(o.id, key)) throw bad('办公室里已经有它了');
      points.change(req.user.id, -item.price, 'purchase', `为办公室「${o.name}」添置「${item.name}」`, item.id);
      db.prepare('INSERT INTO office_facilities (office_id, key, item_id, user_id) VALUES (?,?,?,?)').run(o.id, key, item.id, req.user.id);
    })();
    return { me: publicMe(q.userById.get(req.user.id), o), facility: key };
  }
  buyPersonal(req.user.id, item);
  return { me: publicMe(q.userById.get(req.user.id), o) };
}));

// 公共设施「不摆放」/「摆上」：只有添置它的人能切换（别人添置的、网站 / 体验模板布置的都不行）
O.post('/shop/place', wrap(req => {
  const b = req.body || {};
  const item = db.prepare("SELECT * FROM items WHERE id = ? AND category = 'facility'").get(Number(b.itemId));
  if (!item) throw bad('商品不存在');
  const o = req.office, key = office.FAC_BY_SLUG[item.slug];
  const row = db.prepare('SELECT user_id FROM office_facilities WHERE office_id = ? AND key = ?').get(o.id, key);
  if (!row) throw bad('办公室里还没有它');
  if (!req.role || req.role === 'viewer' || row.user_id == null || row.user_id !== req.user.id) throw Object.assign(bad('只有添置这件设施的人可以选择摆不摆放'), { status: 403 });
  const placed = !!b.placed;
  db.prepare('UPDATE office_facilities SET hidden = ? WHERE office_id = ? AND key = ?').run(placed ? 0 : 1, o.id, key);
  if (!placed) {
    // 收起来后，正在用它的人（比如坐在沙发上）回到工位
    const acts = Object.keys(Geo.NEEDS).filter(t => Geo.NEEDS[t] === key);
    if (acts.length) db.prepare(`SELECT user_id FROM office_activities WHERE office_id = ? AND type IN (${acts.map(() => '?').join(',')})`).all(o.id, ...acts).forEach(r => live.clearActivity(o.id, r.user_id));
  }
  return { placed, facility: key };
}));

// ---------- 实时：人物活动 / 状态 / 打招呼 ----------
O.get('/events', (req, res) => live.handleEvents(req, res, req.user, req.office.id, { member: !!req.role, extra: () => ({ moods: moodsOf(office.byId(req.office.id)), voice: voice.members(req.office.id), music: music.enabled() ? music.state(req.office.id) : null }) }));
// ---------- 办公室背景音乐（全办公室同步；音频文件走 /music 静态目录，这里只同步「放哪首、放到哪」） ----------
O.get('/music', wrap(req => { if (!music.enabled()) throw music.DISABLED(); return { tracks: music.publicTracks(), music: music.state(req.office.id) }; }));
O.post('/music', wrap(req => {
  const st = music.act(req.office.id, req.user, req.role, req.body || {});
  if ((req.body || {}).action === 'lock') oaudit(req, st.adminOnly ? 'music.lock' : 'music.unlock', null, st.adminOnly ? '音乐设为仅管理员可切换' : '音乐恢复为成员都可切换');
  live.broadcast(req.office.id, { type: 'music', music: st });
  return { music: st };
}));
const hasDesk = (o, uid) => !!db.prepare('SELECT 1 FROM office_desks WHERE office_id = ? AND user_id = ? AND idx <= ?').get(o.id, uid, office.deskCount(office.byId(o.id)));
O.post('/activity', wrap(req => {
  if (!hasDesk(req.office, req.user.id)) throw bad('先认领一个工位，才能在办公室里走动');
  const { type, from } = req.body || {};
  const need = Geo.NEEDS[type];
  if (need && !office.hasFacility(req.office.id, need)) throw bad(`办公室还没有${office.FAC_NAME[need] || '这个设施'}，可以去商店「公共设施」里添置`);
  return { activity: live.setActivity(req.office.id, req.user.id, String(type || ''), from), now: Date.now() };
}));
O.post('/status', wrap(req => {
  if (!hasDesk(req.office, req.user.id)) throw bad('先认领一个工位');
  return { status: live.setStatus(req.office.id, req.user.id, String((req.body || {}).status || '')) };
}));
// 今日状态：成员（不需要有工位）写自己今天的一行状态；text 为空 = 清除。办公室关掉「展示今日状态」后不能写，也不下发
const moodsOf = o => (o && o.show_moods !== 0 ? mood.list(o.id) : []);
O.put('/mood', wrap(req => {
  if (!mood.enabled(req.office.id)) throw Object.assign(bad('这个办公室没有开启「今日状态」'), { status: 403 });
  const text = mood.set(req.office.id, req.user.id, (req.body || {}).text);
  const moods = mood.list(req.office.id);
  live.broadcast(req.office.id, { type: 'moods', moods });
  return { text, moods };
}));
// 办公室聊天（右侧窄栏）：只有成员能看 / 发（旁观者、平台管理员旁观都不行）；新消息通过实时通道只推给本办公室的成员连接
const chatOnly = req => { if (!req.role) throw Object.assign(bad('只有办公室成员可以使用聊天'), { status: 403 }); };
O.get('/chat', wrap(req => { chatOnly(req); return { messages: chat.list(req.office.id, { before: req.query.before, limit: req.query.limit }), max: chat.MAX }; }));
O.post('/chat', wrap(req => {
  chatOnly(req);
  const msg = chat.post(req.office.id, req.user.id, (req.body || {}).text);
  live.broadcastMembers(req.office.id, { type: 'chat', msg });
  return { message: msg };
}));

// 室外公共菜地（3D 模式专属，按办公室开启）：买种子、播种、收获回收
const farmEnabled = req => { if (!farm.enabledFor(req.office.slug)) throw Object.assign(bad('该办公室暂未开启 3D 菜地'), { status: 403 }); };
const farmMember = req => { farmEnabled(req); if (!req.role) throw Object.assign(bad('只有办公室成员可以使用菜地'), { status: 403 }); };
O.get('/farm', wrap(req => {
  farmEnabled(req);
  if (req.spectate && !req.spectate.scene) throw Object.assign(bad('该办公室未公开场景'), { status: 403 });
  return farm.state(req.office.id, req.role ? req.user.id : null);
}));
O.post('/farm/seeds/buy', wrap(req => {
  farmMember(req);
  const b = req.body || {};
  const r = farm.buySeed(req.user.id, b.crop, b.qty == null ? 1 : b.qty);
  return { ...r, me: publicMe(q.userById.get(req.user.id), req.office) };
}));
O.post('/farm/plant', wrap(req => {
  farmMember(req);
  const b = req.body || {};
  const r = farm.plant(req.office.id, req.user.id, b.plotId, b.crop, !!b.autoBuy);
  live.broadcast(req.office.id, { type: 'farm', action: 'plant', uid: req.user.id, plotId: r.plot.plotId, crop: r.plot.crop, plots: r.plots });
  return { ...r, me: publicMe(q.userById.get(req.user.id), req.office) };
}));
O.post('/farm/water', wrap(req => {
  farmMember(req);
  const b = req.body || {};
  const r = farm.water(req.office.id, req.user.id, b.plotId);
  live.broadcast(req.office.id, { type: 'farm', action: 'water', uid: req.user.id, plotId: r.plotId, crop: r.crop, plots: r.plots });
  return r;
}));
O.post('/farm/harvest', wrap(req => {
  farmMember(req);
  const b = req.body || {};
  const r = farm.harvest(req.office.id, req.user.id, b.plotId);
  live.broadcast(req.office.id, {
    type: 'farm', action: 'harvest', uid: req.user.id, plotId: r.plotId, crop: r.crop, plots: r.plots,
    cropName: r.cropName, harvestedByOther: r.harvestedByOther, pickerId: r.pickerId, pickerName: r.pickerName,
    planterId: r.planterId, planterName: r.planterName, cost: r.cost, profit: r.profit,
    planterEarned: r.planterEarned, pickerEarned: r.pickerEarned, planterBalance: r.planterBalance,
  });
  return { ...r, me: publicMe(q.userById.get(req.user.id), req.office) };
}));
O.post('/wave', wrap(req => {
  const to = Number((req.body || {}).to);
  if (!to || to === req.user.id || !hasDesk(req.office, to)) throw bad('对方不在办公室里');
  live.wave(req.office.id, req.user.id, to);
  return { ok: true };
}));

// ---------- 语音：加入 / 离开 / 信令 / 静音状态 ----------
O.post('/voice/join', wrap(req => voice.join(req.office.id, req.user.id, String((req.body || {}).cid || ''), clientIp(req))));
// 办公室管理员：把成员踢出语音（立即断开对方所有 WebRTC 连接，短时间内不能重进）
O.post('/voice/kick', officeAdmin, wrap(req => {
  const uid = Number((req.body || {}).uid), o = office.byId(req.office.id);
  if (uid === req.user.id) throw bad('不能踢自己，直接点「离开」就好');
  if (uid === o.owner_id) throw bad('不能把办公室创建者踢出语音');
  if (!voice.kick(o.id, uid, 'kicked', '你被办公室管理员移出了语音')) throw bad('对方不在语音里');
  oaudit(req, 'voice.kick', uid, '踢出语音');
  return { members: voice.members(o.id) };
}));
O.post('/voice/leave', wrap(req => ({ ok: voice.leave(req.office.id, req.user.id, (req.body || {}).cid) })));
O.post('/voice/signal', wrap(req => { const b = req.body || {}; voice.signal(req.office.id, req.user.id, b.to, b.data); return { ok: true }; }));
O.post('/voice/state', wrap(req => voice.setState(req.office.id, req.user.id, req.body || {})));

// ---------- 桌上足球：同事积分对战（单人练习不经过服务器） ----------
O.get('/foos', wrap(req => foos.state(req.office.id, req.user.id)));
O.post('/foos/challenge', wrap(req => { const b = req.body || {}; return foos.challenge(req.office.id, req.user.id, b.cid, b.to); }));
O.post('/foos/accept', wrap(req => { const b = req.body || {}; return foos.accept(req.office.id, req.user.id, b.cid, b.id); }));
O.post('/foos/decline', wrap(req => foos.decline(req.office.id, req.user.id, (req.body || {}).id)));
O.post('/foos/cancel', wrap(req => foos.cancel(req.office.id, req.user.id, (req.body || {}).id)));
O.post('/foos/relay', wrap(req => { const b = req.body || {}; return foos.relay(req.office.id, req.user.id, b.id, b.data); }));
O.post('/foos/rejoin', wrap(req => { const b = req.body || {}; return foos.rejoin(req.office.id, req.user.id, b.cid, b.id); }));
O.post('/foos/report', wrap(req => { const b = req.body || {}; return foos.report(req.office.id, req.user.id, b.id, b.score) || { ok: true }; }));
O.post('/foos/forfeit', wrap(req => foos.forfeit(req.office.id, req.user.id, (req.body || {}).id) || { ok: true }));
O.get('/voice', wrap(req => ({ members: voice.members(req.office.id), max: voice.MAX })));

// ---------- 办公室设置（办公室管理员）：名称 / 工位数 / 场景 / Logo 墙 ----------
O.get('/logo', (req, res) => {
  const d = office.logoData(req.office.id);
  if (!d) return res.status(404).end();
  res.set('Content-Type', d.type).set('Cache-Control', 'public, max-age=31536000, immutable').send(d.buf);
});
O.put('/settings', officeAdmin, wrap(req => {
  const b = req.body || {};
  const before = office.byId(req.office.id);
  const released = office.update(req.office, { name: b.name, deskCount: b.deskCount, sceneId: b.sceneId, logoStyle: b.logoStyle });
  if (typeof b.inviteAdminOnly === 'boolean') db.prepare('UPDATE offices SET invite_admin_only = ? WHERE id = ?').run(b.inviteAdminOnly ? 1 : 0, req.office.id);
  if (typeof b.scenePublic === 'boolean') db.prepare('UPDATE offices SET scene_public = ? WHERE id = ?').run(b.scenePublic ? 1 : 0, req.office.id);
  if (typeof b.workPublic === 'boolean') db.prepare('UPDATE offices SET work_public = ? WHERE id = ?').run(b.workPublic ? 1 : 0, req.office.id);
  if (typeof b.openJoin === 'boolean') db.prepare('UPDATE offices SET open_join = ? WHERE id = ?').run(b.openJoin ? 1 : 0, req.office.id);
  if (typeof b.showMoods === 'boolean') db.prepare('UPDATE offices SET show_moods = ? WHERE id = ?').run(b.showMoods ? 1 : 0, req.office.id);
  released.forEach(uid => live.clearActivity(req.office.id, uid));
  const after = office.byId(req.office.id), ch = [];
  if (after.name !== before.name) ch.push(`名称「${before.name}」→「${after.name}」`);
  if (after.desk_count !== before.desk_count) ch.push(`工位 ${before.desk_count} → ${after.desk_count}`);
  if (after.scene !== before.scene) ch.push(`场景 → ${after.scene}`);
  if (after.logo_style !== before.logo_style) ch.push(`牌匾样式 → ${after.logo_style}`);
  if (after.invite_admin_only !== before.invite_admin_only) ch.push(after.invite_admin_only ? '开启「仅管理员可邀请」' : '关闭「仅管理员可邀请」');
  if (after.scene_public !== before.scene_public) ch.push(after.scene_public ? '开启「场景公开」' : '关闭「场景公开」');
  if (after.work_public !== before.work_public) ch.push(after.work_public ? '开启「工作内容公开」' : '关闭「工作内容公开」');
  if (after.open_join !== before.open_join) ch.push(after.open_join ? '开启「允许陌生人加入」' : '关闭「允许陌生人加入」');
  if (after.show_moods !== before.show_moods) ch.push(after.show_moods ? '开启「展示今日状态」' : '关闭「展示今日状态」');
  if (ch.length) oaudit(req, 'office.settings', null, ch.join('；'));
  return { office: officeInfo(req), released: released.length };
}));
O.post('/logo', officeAdmin, wrap(req => {
  const b = req.body || {};
  office.setLogo(req.office.id, b.dataUrl, b.style);
  oaudit(req, 'office.logo', null, '上传 Logo');
  return { office: officeInfo(req) };
}));
O.delete('/logo', officeAdmin, wrap(req => { office.setLogo(req.office.id, null); oaudit(req, 'office.logo', null, '移除 Logo'); return { office: officeInfo(req) }; }));

// ---------- 成员与邀请 ----------
O.get('/members', wrap(req => {
  const o = office.byId(req.office.id);
  return { members: office.members(o.id), inviteCode: canInvite(o, req.role) ? o.invite_code : undefined, inviteAdminOnly: !!o.invite_admin_only, role: req.role || 'viewer',
    voice: voice.members(o.id).map(m => m.uid), bans: req.role === 'admin' ? mod.officeBans(o.id) : undefined };
}));
O.post('/invite/reset', officeAdmin, wrap(req => { const code = office.resetInvite(req.office.id); oaudit(req, 'invite.reset', null, '重置邀请码'); return { inviteCode: code }; }));
function dropMember(o, uid, reason = 'removed', message = '你已被移出这个办公室', note = '') {
  office.removeMember(o.id, uid);
  voice.kick(o.id, uid, reason, message);
  live.clearActivity(o.id, uid);
  live.kickUser(o.id, uid, { type: 'removed', reason: message, note }); // note：管理员填的原因（可空）
}
// 移出成员：body { reason?, ban? }。ban: false = 只移出（不拉黑，之后还能用邀请码 / 申请 / 公开办公室重新加入）；
//   没带 ban 字段按旧行为「移出并拉黑」（v0.13 及更早的前端只有这一个按钮，缓存的旧页面不会因此少拉黑）
//   只有创建者能移出其他管理员；不能移出自己和创建者
O.delete('/members/:uid', officeAdmin, wrap(req => {
  const uid = Number(req.params.uid), o = office.byId(req.office.id), b = req.body || {};
  if (uid === req.user.id) throw bad('不能移除自己，可以用「退出办公室」');
  if (uid === o.owner_id) throw bad('不能移除办公室创建者');
  const r = office.role(o.id, uid);
  if (!r) throw bad('对方不是成员');
  if (r === 'admin' && req.user.id !== o.owner_id) throw Object.assign(bad('只有创建者能移出其他管理员'), { status: 403 });
  const ban = b.ban !== false;
  const reason = String(b.reason || '').trim().slice(0, 100);
  dropMember(o, uid, 'removed', ban ? '你已被办公室管理员移出这个办公室' : '你已被办公室管理员移出这个办公室，之后仍可以重新加入', reason);
  if (ban) mod.officeBan(o.id, uid, req.user.id, reason); // 拉黑：不能再用邀请码进来（可以在「成员与邀请」里解除）
  plaza.notify(uid, 'removed', { office: { slug: o.slug, name: o.name }, ban, reason });
  oaudit(req, 'member.remove', uid, `${ban ? '移出办公室并拉黑' : '移出办公室'}${reason ? '：' + reason : ''}`);
  return { members: office.members(o.id), bans: mod.officeBans(o.id), banned: ban };
}));
O.delete('/bans/:uid', officeAdmin, wrap(req => {
  const uid = Number(req.params.uid);
  if (!mod.officeUnban(req.office.id, uid)) throw bad('对方不在黑名单里');
  oaudit(req, 'member.unban', uid, '解除拉黑');
  return { bans: mod.officeBans(req.office.id) };
}));

// ---------- 举报：右键别人 → 举报；办公室管理员能看到本办公室收到的举报（不显示举报人） ----------
// 举报功能关闭时（config.reportsEnabled = false，默认），所有举报接口都返回 403 + code: reports_disabled；数据库里的举报记录不动
const reportsOn = (req, res, next) => (config.reportsEnabled ? next() : res.status(403).json({ error: '举报功能已关闭', code: 'reports_disabled' }));
O.post('/reports', reportsOn, wrap(req => {
  if (!req.role) throw Object.assign(bad('只有办公室成员可以举报'), { status: 403 });
  const b = req.body || {};
  return mod.createReport({ reporter: req.user, targetId: b.targetId, office: req.office, reason: b.reason, detail: b.detail, inVoice: uid => voice.inRoom(req.office.id, uid) });
}));
O.get('/reports', officeAdmin, reportsOn, wrap(req => {
  const { rows, counts } = mod.listReports({ officeId: req.office.id, excludeTarget: req.user.id, status: ['pending', 'resolved', 'rejected'].includes(req.query.status) ? req.query.status : null });
  return { reports: rows.map(r => mod.rowToReport(r, { hideReporter: true, hideIp: true })), counts, reasons: mod.REASONS };
}));
O.get('/audit', officeAdmin, wrap(req => ({ logs: mod.auditList({ officeId: req.office.id, limit: 200 }).map(mod.tagLog).map(({ actor_id, ...x }) => x) })));
O.post('/members/leave', wrap(req => {
  const o = office.byId(req.office.id);
  if (req.user.id === o.owner_id) throw bad('创建者不能退出自己的办公室');
  dropMember(o, req.user.id);
  return { offices: office.listForUser(req.user.id) };
}));

// ---------- 团队甘特图：只显示本办公室成员，以及归属本办公室的任务 ----------
O.get('/gantt', wrap(req => {
  const o = office.byId(req.office.id);
  const date = isDate(req.query.date) ? req.query.date : today();
  const users = db.prepare(`SELECT u.id, u.username, u.avatar, u.photo, d.idx AS desk_id FROM office_members m JOIN users u ON u.id = m.user_id
    LEFT JOIN office_desks d ON d.office_id = m.office_id AND d.user_id = u.id AND d.idx <= ?
    WHERE m.office_id = ? ORDER BY (d.idx IS NULL), d.idx, u.id`).all(office.deskCount(o), o.id);
  const tasks = db.prepare(`SELECT t.id, t.user_id, t.title, t.start_min, t.end_min, t.overtime, t.color, t.private FROM tasks t
    JOIN office_members m ON m.office_id = t.office_id AND m.user_id = t.user_id WHERE t.date = ? AND t.office_id = ? ORDER BY t.start_min`).all(date, o.id)
    // 私密任务：只有本人能看到文字，其他人（包括管理员、旁观者）只拿到 ****，真实文字不会离开服务器
    .map(t => ({ ...t, private: !!t.private, title: t.private && t.user_id !== req.user.id ? '****' : t.title }));
  const withTasks = new Set(tasks.map(t => t.user_id));
  // 显示有工位的人、当天有任务的人，以及自己
  const rows = users.filter(u => u.desk_id || withTasks.has(u.id) || u.id === req.user.id);
  if (req.role) touchOffice(o.id);
  let start = config.dayStartHour * 60, end = config.dayEndHour * 60;
  tasks.forEach(t => {
    if (t.start_min < start) start = Math.floor(t.start_min / 60) * 60;
    if (t.overtime && t.end_min > end) end = Math.ceil(t.end_min / 60) * 60;
  });
  return {
    date, today: today(), axis: { start, end, defaultEnd: config.dayEndHour * 60 },
    rows: rows.map(u => ({ user: { id: u.id, username: u.username, nick: nick.nickOf(u.id), avatar: u.avatar, photo: u.photo || null, deskId: u.desk_id }, tasks: tasks.filter(t => t.user_id === u.id) })),
  };
}));

// 个人装饰：记在自己账号上，跟着人走（正式办公室和体验办公室共用）
function buyPersonal(uid, item) {
  db.transaction(() => {
    if (db.prepare('SELECT 1 FROM inventory WHERE user_id = ? AND item_id = ?').get(uid, item.id)) throw bad('你已经拥有它了');
    points.change(uid, -item.price, 'purchase', `购买「${item.name}」`, item.id);
    equip(uid, item.id, true);
  })();
  live.userChanged(uid); // 个人装饰：他所在的每个办公室都要刷新
}
// 同一类别只摆放一件；宠物例外（v0.28）：可以同时放出多只，各自单独收起 / 放出
function equip(userId, itemId, on) {
  const item = db.prepare('SELECT category FROM items WHERE id = ?').get(itemId);
  if (on) {
    if (item.category !== 'pet') db.prepare(`UPDATE inventory SET equipped = 0 WHERE user_id = ? AND item_id IN (SELECT id FROM items WHERE category = ?)`).run(userId, item.category);
    db.prepare('INSERT INTO inventory (user_id, item_id, equipped) VALUES (?,?,1) ON CONFLICT(user_id, item_id) DO UPDATE SET equipped = 1').run(userId, itemId);
  } else {
    db.prepare('UPDATE inventory SET equipped = 0 WHERE user_id = ? AND item_id = ?').run(userId, itemId);
  }
}
app.post('/api/inventory/equip', auth, wrap(req => {
  const { itemId, equipped } = req.body || {};
  if (!db.prepare("SELECT 1 FROM inventory v JOIN items i ON i.id = v.item_id WHERE v.user_id = ? AND v.item_id = ? AND i.category != 'facility'").get(req.user.id, Number(itemId))) throw bad('你还没有这件物品');
  db.transaction(() => equip(req.user.id, Number(itemId), !!equipped))();
  live.userChanged(req.user.id);
  return { ok: true };
}));

// 给宠物起名（只有主人能改；空 = 清除名字）
app.post('/api/inventory/name', auth, wrap(req => {
  const { itemId, name } = req.body || {};
  if (!db.prepare("SELECT 1 FROM inventory v JOIN items i ON i.id = v.item_id WHERE v.user_id = ? AND v.item_id = ? AND i.category = 'pet'").get(req.user.id, Number(itemId))) throw bad('你还没有这只宠物');
  const s = nick.petName(name);
  db.prepare('UPDATE inventory SET name = ? WHERE user_id = ? AND item_id = ?').run(s || null, req.user.id, Number(itemId));
  live.userChanged(req.user.id);
  return { ok: true, name: s || null };
}));

app.get('/api/site', wrap(() => ({ siteName: config.siteName, publicUrl: config.publicUrl, version: config.version, signupPoints: config.signupPoints, checkinPoints: config.checkinPoints, reportsEnabled: config.reportsEnabled, musicEnabled: music.enabled() })));
app.get('/api/recharge/config', wrap(() => ({ tiers: payqr.tiers(path.join(__dirname, 'public', 'pay'), config.rechargeTiers), qrcode: config.payQrcode, payee: config.payeeName })));

app.post('/api/recharge', auth, wrap(req => {
  const { tierId, note, channel = 'manual_qrcode' } = req.body || {};
  const tier = config.rechargeTiers.find(t => t.id === tierId);
  if (!tier) throw bad('请选择充值档位');
  if (!payments.providers[channel]) throw bad('暂不支持该支付方式');
  const pending = db.prepare("SELECT COUNT(*) c FROM recharge_requests WHERE user_id = ? AND status = 'pending'").get(req.user.id).c;
  if (pending >= 5) throw bad('你有多笔待确认的申请，请等待管理员处理');
  const info = db.prepare('INSERT INTO recharge_requests (user_id, amount_yuan, points, note, channel) VALUES (?,?,?,?,?)')
    .run(req.user.id, tier.yuan, tier.points, String(note || '').slice(0, 200), channel);
  return { id: info.lastInsertRowid };
}));

app.get('/api/recharge/mine', auth, wrap(req => ({
  requests: db.prepare('SELECT id, amount_yuan, points, note, status, created_at, handled_at FROM recharge_requests WHERE user_id = ? ORDER BY id DESC LIMIT 20').all(req.user.id),
})));

// 支付平台异步回调（扩展点）：接入微信/支付宝后在 lib/payments.js 实现 verifyNotify
app.post('/api/pay/notify/:provider', express.text({ type: '*/*' }), async (req, res) => {
  const p = payments.providers[req.params.provider];
  if (!p || req.params.provider === 'manual_qrcode') return res.status(404).send('unknown provider');
  try {
    const { requestId, tradeNo } = await p.verifyNotify(req);
    payments.fulfill(requestId, { operator: req.params.provider, tradeNo });
    res.send('success');
  } catch (e) { console.error(e); res.status(400).send('fail'); }
});

// ---------- 甘特图 ----------
const toMin = s => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || ''));
  if (!m) return NaN;
  return Number(m[1]) * 60 + Number(m[2]);
};

// 我的工作：只看「当前办公室」里自己的任务（v0.17 起任务只属于添加它的办公室）。office=<slug> 必填，必须是成员
function myworkOffice(req) {
  const slug = String(req.query.office || '');
  if (slug === trial.SLUG) throw Object.assign(bad(TRIAL_ONLY), { status: 403 });
  const o = slug ? office.bySlug(slug) : null;
  if (!o || !office.role(o.id, req.user.id)) throw bad('你不是这个办公室的成员');
  return o;
}
// solo = 没有归属办公室的老任务（office_id 为空，v0.17 前可以这样加）：不动数据库，只在本人的「我的工作」里显示（任何办公室都能看到），不上工作进度
const TASK_COLS = 't.id, t.date, t.title, t.start_min, t.end_min, t.overtime, t.color, t.private, (t.office_id IS NULL) AS solo';
const MINE = 't.user_id = ? AND (t.office_id = ? OR t.office_id IS NULL)';
const taskOut = k => ({ ...k, private: !!k.private, solo: !!k.solo });
// 按日期：某个月每天的任务（纵轴为日期）
app.get('/api/mywork', auth, wrap(req => {
  const t = today();
  const month = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : t.slice(0, 7);
  const [y, mo] = month.split('-').map(Number);
  if (mo < 1 || mo > 12) throw bad('月份不正确');
  const daysIn = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const first = `${month}-01`, last = `${month}-${String(daysIn).padStart(2, '0')}`;
  const fo = myworkOffice(req);
  const tasks = db.prepare(`SELECT ${TASK_COLS} FROM tasks t WHERE ${MINE} AND t.date BETWEEN ? AND ? ORDER BY t.date, t.start_min`)
    .all(req.user.id, fo.id, first, last);
  let start = config.dayStartHour * 60, end = config.dayEndHour * 60; // 时间轴：上班时间，有加班就往后延长
  tasks.forEach(k => {
    if (k.start_min < start) start = Math.floor(k.start_min / 60) * 60;
    if (k.overtime && k.end_min > end) end = Math.ceil(k.end_min / 60) * 60;
  });
  const days = [];
  for (let d = 1; d <= daysIn; d++) {
    const date = `${month}-${String(d).padStart(2, '0')}`;
    days.push({ date, tasks: tasks.filter(k => k.date === date).map(taskOut) });
  }
  return { month, today: t, office: fo.slug, axis: { start, end, defaultEnd: config.dayEndHour * 60 }, days };
}));
// 按任务：从 from 开始 days 天（最多 62 天）的任务，外加之前 30 天用过的任务名（没安排的也能直接点格子添加）
app.get('/api/mywork/range', auth, wrap(req => {
  const fo = myworkOffice(req), t = today();
  const from = isDate(req.query.from) ? req.query.from : t;
  const n = Math.min(62, Math.max(1, Math.floor(Number(req.query.days) || 28)));
  const add = (d, k) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
  const to = add(from, n - 1);
  const tasks = db.prepare(`SELECT ${TASK_COLS} FROM tasks t WHERE ${MINE} AND t.date BETWEEN ? AND ? ORDER BY t.date, t.start_min`)
    .all(req.user.id, fo.id, from, to).map(taskOut);
  const titles = db.prepare(`SELECT title, color, private FROM tasks t WHERE ${MINE} AND date >= ? AND date < ? GROUP BY title ORDER BY MAX(date) DESC, MAX(id) DESC LIMIT 30`)
    .all(req.user.id, fo.id, add(from, -30), from).map(x => ({ ...x, private: !!x.private }));
  let start = config.dayStartHour * 60, end = config.dayEndHour * 60;
  tasks.forEach(k => {
    if (k.start_min < start) start = Math.floor(k.start_min / 60) * 60;
    if (k.overtime && k.end_min > end) end = Math.ceil(k.end_min / 60) * 60;
  });
  return { from, to, days: n, today: t, office: fo.slug, axis: { start, end, defaultEnd: config.dayEndHour * 60 }, tasks, titles, rank: workRank(req.user.id, fo.id) };
}));

// v0.19：按任务的行顺序。rank = 自己拖过的顺序（users.pref_work 里 order[办公室 id]）+ 没拖过的任务名按第一次添加的先后接在后面。
// 跟看的是哪几天无关，所以翻周 / 滚动 / 刷新顺序都不变；新任务排在最后。任务数据本身不动
function workRank(uid, oid) {
  const saved = WorkKit.normOrder((rawWork(q.userById.get(uid).pref_work).order || {})[oid]);
  const all = db.prepare(`SELECT title FROM tasks t WHERE ${MINE} GROUP BY title ORDER BY MIN(id) LIMIT ${WorkKit.ORDER_MAX * 2}`).all(uid, oid).map(x => x.title);
  const have = new Set(all), inSaved = new Set(saved);
  return [...saved.filter(x => have.has(x)), ...all.filter(x => !inSaved.has(x))];
}
// 拖动调整上下顺序：{ order: [任务名…] }（整份顺序），只存在自己的个人设置里，最多记 50 个办公室
app.put('/api/mywork/order', auth, wrap(req => {
  const fo = myworkOffice(req), b = req.body || {};
  if (!Array.isArray(b.order)) throw bad('顺序格式不正确');
  const raw = rawWork(q.userById.get(req.user.id).pref_work);
  const order = raw.order && typeof raw.order === 'object' && !Array.isArray(raw.order) ? raw.order : {};
  order[fo.id] = WorkKit.normOrder(b.order);
  const keys = Object.keys(order).filter(k => k !== String(fo.id)); for (const k of keys.slice(0, Math.max(0, keys.length - 49))) delete order[k]; // 太多时去掉 id 最小的（当前这个保留）
  const cur = WorkKit.normPrefs(raw); cur.order = order;
  db.prepare('UPDATE users SET pref_work = ? WHERE id = ?').run(JSON.stringify(cur), req.user.id);
  return { ok: true, rank: workRank(req.user.id, fo.id) };
}));

function validateTask(body) {
  const title = String(body.title || '').trim().slice(0, 60);
  if (!title) throw bad('请填写内容');
  const s = toMin(body.start), e = toMin(body.end);
  const overtime = body.overtime ? 1 : 0;
  if (isNaN(s) || isNaN(e)) throw bad('时间格式不正确');
  if (s < 0 || e > 24 * 60 || s >= e) throw bad('结束时间需晚于开始时间');
  if (!overtime && e > config.dayEndHour * 60) throw bad(`超过 ${config.dayEndHour}:00 请勾选「加班」`);
  const color = COLORS.includes(body.color) ? body.color : 'sage';
  return { title, s, e, overtime: overtime && e > config.dayEndHour * 60 ? 1 : 0, color, private: body.private ? 1 : 0 };
}

// 任务归属哪个办公室：v0.17 起必填（= 添加它时所在的办公室，只在这个办公室里显示），必须是自己加入的办公室
function taskOffice(req) {
  const slug = (req.body || {}).office;
  if (slug == null || slug === '') throw bad('请先进入一个办公室再添加任务');
  if (slug === trial.SLUG) throw Object.assign(bad(TRIAL_ONLY), { status: 403 });
  const o = office.bySlug(slug);
  if (!o || !office.role(o.id, req.user.id)) throw bad('你不是这个办公室的成员');
  return o;
}
app.post('/api/tasks', auth, wrap(req => {
  const date = isDate(req.body.date) ? req.body.date : today();
  const t = validateTask(req.body || {});
  const o = taskOffice(req);
  const info = db.prepare('INSERT INTO tasks (user_id, date, title, start_min, end_min, overtime, color, office_id, private) VALUES (?,?,?,?,?,?,?,?,?)')
    .run(req.user.id, date, t.title, t.s, t.e, t.overtime, t.color, o.id, t.private);
  touchOffice(o.id); live.officeChanged(o.id);
  return { id: info.lastInsertRowid };
}));

// 按任务：一行 = 一项任务（每天一条记录）。改这一行的日期（几日到几日）：范围外的删掉，往前 / 往后延长出来的日子按这一行的时间补上；
// 同时改名字 / 颜色 / 仅自己可见。不传 ids = 新任务：范围里每天加一条（需要 start / end）。一次事务完成
app.put('/api/tasks/span', auth, wrap(req => {
  const b = req.body || {};
  const o = taskOffice(req);
  const ids = Array.isArray(b.ids) ? [...new Set(b.ids.map(Number).filter(Number.isInteger))] : [];
  if (ids.length > 200) throw bad('任务太多');
  const rows = ids.map(id => db.prepare('SELECT * FROM tasks WHERE id = ?').get(id));
  if (rows.some(r => !r || r.user_id !== req.user.id)) throw bad('只能编辑自己的任务');
  if (rows.some(r => r.office_id != null && r.office_id !== o.id)) throw bad('只能编辑当前办公室里的任务');
  if (new Set(rows.map(r => r.date)).size !== rows.length) throw bad('同一行同一天只能有一项任务');
  const title = String(b.title || '').trim().slice(0, 60);
  if (!title) throw bad('请填写内容');
  const color = COLORS.includes(b.color) ? b.color : rows.length ? rows[0].color : 'sage';
  const priv = 'private' in b ? (b.private ? 1 : 0) : rows.length ? rows[0].private : 0;
  let plan;
  try { plan = WorkKit.spanPlan(rows, String(b.from || ''), String(b.to || ''), b.weekends !== false); } catch (e) { throw bad(e.message); }
  let tpl;
  if (rows.length) {
    const k = plan.keep.length ? plan.keep : rows;
    const f = k.slice().sort((x, y) => (x.date < y.date ? -1 : 1))[0];
    tpl = { s: f.start_min, e: f.end_min, overtime: f.overtime, office: rows.every(r => r.office_id == null) ? null : o.id };
  } else {
    const t = validateTask({ ...b, title });
    tpl = { s: t.s, e: t.e, overtime: t.overtime, office: o.id };
  }
  db.transaction(() => {
    plan.del.forEach(id => db.prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?').run(id, req.user.id));
    plan.keep.forEach(r => db.prepare('UPDATE tasks SET title=?, color=?, private=? WHERE id=?').run(title, color, priv, r.id));
    plan.add.forEach(d => db.prepare('INSERT INTO tasks (user_id, date, title, start_min, end_min, overtime, color, office_id, private) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(req.user.id, d, title, tpl.s, tpl.e, tpl.overtime, color, tpl.office, priv));
  })();
  touchOffice(o.id); live.officeChanged(o.id);
  return { ok: true, added: plan.add.length, removed: plan.del.length, kept: plan.keep.length };
}));

app.put('/api/tasks/:id', auth, wrap(req => {
  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(Number(req.params.id));
  if (!row || row.user_id !== req.user.id) throw bad('只能编辑自己的任务');
  const t = validateTask(req.body || {});
  const o = 'office' in (req.body || {}) ? taskOffice(req) : undefined;
  // 没传 private 时保持原样（兼容旧客户端）。传了 office = 归到这个办公室（没有归属办公室的老任务，本人在编辑时选择让同事看到）
  const priv = 'private' in (req.body || {}) ? t.private : row.private;
  db.prepare('UPDATE tasks SET title=?, start_min=?, end_min=?, overtime=?, color=?, private=? WHERE id=?').run(t.title, t.s, t.e, t.overtime, t.color, priv, row.id);
  if (o !== undefined) db.prepare('UPDATE tasks SET office_id = ? WHERE id = ?').run(o.id, row.id);
  [row.office_id, o && o.id].filter(Boolean).forEach(id => { touchOffice(id); live.officeChanged(id); });
  return { ok: true };
}));

app.delete('/api/tasks/:id', auth, wrap(req => {
  const row = db.prepare('SELECT office_id FROM tasks WHERE id = ? AND user_id = ?').get(Number(req.params.id), req.user.id);
  const r = db.prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user.id);
  if (!r.changes) throw bad('只能删除自己的任务');
  if (row && row.office_id) live.officeChanged(row.office_id);
  return { ok: true };
}));

// ---------- 管理后台 ----------
app.get('/api/admin/recharges', admin, wrap(req => {
  const status = ['pending', 'approved', 'rejected'].includes(req.query.status) ? req.query.status : 'pending';
  return {
    requests: db.prepare(`SELECT r.*, u.username, u.avatar FROM recharge_requests r JOIN users u ON u.id = r.user_id WHERE r.status = ? ORDER BY r.id DESC LIMIT 200`).all(status).map(r => nick.tag(r, 'user_id')),
    pendingCount: db.prepare("SELECT COUNT(*) c FROM recharge_requests WHERE status='pending'").get().c,
  };
}));

app.post('/api/admin/recharges/:id/approve', admin, wrap(req => {
  const override = req.body && req.body.points != null && req.body.points !== '' ? Math.round(Number(req.body.points)) : null;
  if (override != null && (!Number.isFinite(override) || override <= 0)) throw bad('积分数需为正整数');
  const r = payments.fulfill(Number(req.params.id), { operator: req.user.username, pointsOverride: override });
  if (r.already) throw bad('该申请已处理');
  mod.audit({ actor: req.user, scope: 'site', action: 'recharge.approve', targetId: r.request ? r.request.user_id : null, detail: `充值申请 #${req.params.id} 通过${override != null ? `（改为 ${override} 积分）` : ''}` });
  return { ok: true, balance: r.balance };
}));

app.post('/api/admin/recharges/:id/reject', admin, wrap(req => {
  const r = db.prepare(`UPDATE recharge_requests SET status='rejected', handled_by=?, handled_at=datetime('now') WHERE id=? AND status='pending'`).run(req.user.username, Number(req.params.id));
  if (!r.changes) throw bad('该申请已处理');
  mod.audit({ actor: req.user, scope: 'site', action: 'recharge.reject', detail: `充值申请 #${req.params.id} 驳回` });
  return { ok: true };
}));

app.get('/api/admin/users', admin, wrap(req => {
  const kw = `%${String(req.query.q || '').trim()}%`;
  return { users: db.prepare('SELECT id, username, nickname, show_nick, avatar, points, streak, last_checkin, created_at, banned_until, ban_reason FROM users WHERE username LIKE ? OR nickname LIKE ? ORDER BY id DESC LIMIT 50').all(kw, kw)
    .map(u => ({ ...u, nick: nick.nickOf(u.id), banned: mod.banState(u) ? mod.banMessage(mod.banState(u)) : null, isAdmin: isAdminName(u.username) })) };
}));

app.post('/api/admin/users/:id/adjust', admin, wrap(req => {
  const delta = Math.round(Number(req.body && req.body.delta));
  if (!Number.isFinite(delta) || delta === 0) throw bad('请输入非零整数');
  const note = String((req.body && req.body.note) || '').trim().slice(0, 100) || (delta > 0 ? '管理员加积分' : '管理员扣积分');
  const balance = db.transaction(() => points.change(Number(req.params.id), delta, 'admin', note, null, req.user.username))();
  saudit(req, 'points.adjust', null, Number(req.params.id), `${delta > 0 ? '+' : ''}${delta}：${note}`);
  return { ok: true, balance };
}));

app.get('/api/admin/logs', admin, wrap(req => {
  const kw = String(req.query.q || '').trim();
  return {
    logs: db.prepare(`SELECT l.*, u.username FROM point_logs l JOIN users u ON u.id = l.user_id
      WHERE (? = '' OR u.username LIKE ? OR u.nickname LIKE ?) ORDER BY l.id DESC LIMIT 300`).all(kw, `%${kw}%`, `%${kw}%`).map(l => nick.tag(l, 'user_id')),
  };
}));

// 平台管理员：所有办公室一览
app.get('/api/admin/offices', admin, wrap(() => ({ offices: office.listAll().map(o => {
  const r = db.prepare('SELECT frozen_at, frozen_reason FROM offices WHERE id = ?').get(o.id);
  return { ...o, online: live.onlineIds(o.id).length, voice: voice.members(o.id).length, frozen: r.frozen_at ? { at: r.frozen_at, reason: r.frozen_reason || '' } : null };
}) })));

// ---------- 网站管理员：举报 / 封号 / 踢人 / 冻结与解散 / 语音记录 / 操作日志 ----------
const saudit = (req, action, officeId, targetId, detail) => mod.audit({ actor: req.user, scope: 'site', officeId, action, targetId, detail });
const officeById = id => { const o = office.byId(Number(id)); if (!o) throw Object.assign(bad('办公室不存在'), { status: 404 }); return o; };
const userId = v => { const u = q.userById.get(Number(v)); if (!u) throw Object.assign(bad('用户不存在'), { status: 404 }); return u; };
app.get('/api/admin/reports', admin, reportsOn, wrap(req => {
  const status = ['pending', 'resolved', 'rejected', 'all'].includes(req.query.status) ? req.query.status : 'pending';
  const { rows, counts } = mod.listReports({ status: status === 'all' ? null : status });
  return { reports: rows.map(r => mod.rowToReport(r)), counts, reasons: mod.REASONS };
}));
app.post('/api/admin/reports/:id', admin, reportsOn, wrap(req => { mod.handleReport(req.params.id, { status: (req.body || {}).status, note: (req.body || {}).note, actor: req.user }); return { ok: true }; }));
// 官方办公室（v0.13）：网站管理员标记 / 取消，sort 越小越靠前；只是「推荐」，不代表陌生人能直接加入
app.post('/api/admin/offices/:id/official', admin, wrap(req => {
  const o = officeById(req.params.id), b = req.body || {};
  if (typeof b.official !== 'boolean') throw bad('参数无效');
  let sort = b.sort == null || b.sort === '' ? (o.official_sort || 0) : Number(b.sort);
  if (!Number.isInteger(sort) || sort < 0 || sort > 9999) throw bad('排序需为 0–9999 的整数');
  db.prepare('UPDATE offices SET official = ?, official_sort = ? WHERE id = ?').run(b.official ? 1 : 0, sort, o.id);
  if (!!o.official !== b.official || (b.official && sort !== (o.official_sort || 0)))
    saudit(req, b.official ? 'office.official' : 'office.unofficial', o.id, null, b.official ? `设为官方办公室「${o.name}」（排序 ${sort}）` : `取消官方办公室「${o.name}」`);
  return { ok: true, official: b.official, sort };
}));
app.post('/api/admin/offices/:id/voice-kick', admin, wrap(req => {
  const o = officeById(req.params.id), u = userId((req.body || {}).uid);
  if (!voice.kick(o.id, u.id, 'kicked', '你被网站管理员移出了语音')) throw bad('对方不在这个办公室的语音里');
  saudit(req, 'voice.kick', o.id, u.id, '踢出语音');
  return { members: voice.members(o.id) };
}));
app.post('/api/admin/offices/:id/remove', admin, wrap(req => {
  const o = officeById(req.params.id), u = userId((req.body || {}).uid);
  if (u.id === o.owner_id) throw bad('不能移出创建者；如需处理可以冻结或解散办公室');
  if (!office.role(o.id, u.id)) throw bad('对方不是这个办公室的成员');
  const ban = (req.body || {}).ban !== false;
  dropMember(o, u.id, 'removed', '你已被网站管理员移出这个办公室');
  if (ban) mod.officeBan(o.id, u.id, req.user.id, String((req.body || {}).reason || '').slice(0, 100));
  plaza.notify(u.id, 'removed', { office: { slug: o.slug, name: o.name }, ban, site: true });
  saudit(req, 'member.remove', o.id, u.id, ban ? '移出办公室并拉黑' : '移出办公室');
  return { ok: true };
}));
app.post('/api/admin/offices/:id/freeze', admin, wrap(req => {
  const o = officeById(req.params.id), b = req.body || {};
  if (b.frozen) {
    const reason = String(b.reason || '').trim().slice(0, 100);
    db.prepare("UPDATE offices SET frozen_at = datetime('now'), frozen_reason = ? WHERE id = ?").run(reason || null, o.id);
    voice.closeRoom(o.id, 'frozen', '这个办公室已被网站管理员冻结，语音已关闭');
    saudit(req, 'office.freeze', o.id, null, reason ? '冻结：' + reason : '冻结');
  } else {
    db.prepare('UPDATE offices SET frozen_at = NULL, frozen_reason = NULL WHERE id = ?').run(o.id);
    saudit(req, 'office.unfreeze', o.id, null, '解除冻结');
  }
  live.officeChanged(o.id);
  return { ok: true };
}));
app.delete('/api/admin/offices/:id', admin, wrap(req => {
  const o = officeById(req.params.id), reason = String((req.body || {}).reason || req.query.reason || '').trim().slice(0, 100);
  if (String((req.body || {}).confirm || '') !== o.name) throw bad('请输入办公室名称确认解散');
  saudit(req, 'office.dissolve', o.id, o.owner_id, `解散「${o.name}」${reason ? '：' + reason : ''}`);
  voice.closeRoom(o.id, 'dissolved', '这个办公室已被网站管理员解散');
  live.closeOffice(o.id, { type: 'removed', reason: '这个办公室已被网站管理员解散' });
  db.prepare('DELETE FROM offices WHERE id = ?').run(o.id); // 工位/成员/设施/活动/拉黑随之删除；任务保留在各自的「我的工作」里；举报与日志保留
  return { ok: true };
}));
app.post('/api/admin/users/:id/ban', admin, wrap(req => {
  const u = userId(req.params.id), b = req.body || {};
  if (isAdminName(u.username)) throw bad('不能封禁网站管理员');
  const until = mod.siteBan(u.id, { days: b.days, permanent: !!b.permanent, reason: b.reason });
  const msg = mod.banMessage(mod.banState({ banned_until: until, ban_reason: b.reason }));
  voice.kickEverywhere(u.id, 'banned', msg);          // 立即断开所有语音
  live.kickEverywhere(u.id, { type: 'banned', reason: msg }); // 立即关闭所有实时连接，页面会退回登录页
  saudit(req, 'user.ban', null, u.id, `${b.permanent ? '永久封号' : `封号 ${Number(b.days)} 天`}${b.reason ? '：' + b.reason : ''}`);
  return { ok: true, bannedUntil: until };
}));
app.post('/api/admin/users/:id/unban', admin, wrap(req => {
  const u = userId(req.params.id);
  mod.siteUnban(u.id);
  saudit(req, 'user.unban', null, u.id, '解封');
  return { ok: true };
}));
app.get('/api/admin/users/:id/offices', admin, wrap(req => {
  const u = userId(req.params.id);
  return { offices: office.listForUser(u.id).map(o => { const x = office.bySlug(o.slug); return { ...o, id: x.id, inVoice: voice.inRoom(x.id, u.id), owner: x.owner_id === u.id }; }) };
}));
app.get('/api/admin/voice-logs', admin, wrap(req => {
  const qs = req.query;
  let uid = null;
  if (qs.user) { const u = /^\d+$/.test(qs.user) ? q.userById.get(Number(qs.user)) : q.userByName.get(String(qs.user).trim()); if (!u) return { logs: [], retentionDays: config.voiceLogDays }; uid = u.id; }
  let oid = null;
  if (qs.office) { const o = /^\d+$/.test(qs.office) ? office.byId(Number(qs.office)) : office.bySlug(qs.office); oid = o ? o.id : Number(qs.office) || -1; }
  const from = isDate(qs.from) ? new Date(qs.from + 'T00:00:00+08:00').getTime() : 0;
  const to = isDate(qs.to) ? new Date(qs.to + 'T23:59:59+08:00').getTime() : 0;
  return { logs: mod.voiceLogs({ userId: uid, officeId: oid, from, to }), retentionDays: config.voiceLogDays };
}));
// 全站功能开关（存在 settings 表里，改了立即通过 SSE 通知所有在线的人，不用重启）
app.get('/api/admin/settings', admin, wrap(() => ({ musicEnabled: music.enabled() })));
app.post('/api/admin/settings', admin, wrap(req => {
  const b = req.body || {};
  if (typeof b.musicEnabled !== 'boolean') throw bad('参数不正确');
  if (b.musicEnabled !== music.enabled()) {
    music.setEnabled(b.musicEnabled);
    mod.audit({ actor: req.user, scope: 'site', action: b.musicEnabled ? 'site.music_on' : 'site.music_off', detail: b.musicEnabled ? '开启办公室背景音乐' : '关闭办公室背景音乐' });
    live.broadcastAll({ type: 'config', config: { musicEnabled: b.musicEnabled } });
  }
  return { musicEnabled: music.enabled() };
}));
// 体验办公室模板（新人注册后先坐进去的那间）：人数 / 场景 / 皮肤 / 示例同事 / 物品 / 设施 / 名称和欢迎语。保存后立即生效（新人下次打开就是新的）
// 现在坐在体验办公室里的真人（不含示例同事）：只给网站管理员看
app.get('/api/admin/trial/online', admin, wrap(() => ({ users: live.trialOnline().map(x => { const u = q.userById.get(x.uid); return u ? { id: u.id, username: u.username, nick: nick.nickOf(u.id), avatar: u.avatar, photo: u.photo || null, since: x.since, offices: office.listForUser(u.id).length } : null; }).filter(Boolean) })));
app.get('/api/admin/trial', admin, wrap(() => ({ template: trial.get(), options: trial.options() })));
app.put('/api/admin/trial', admin, wrap(req => {
  const before = trial.get(), t = trial.save(req.body || {});
  mod.audit({ actor: req.user, scope: 'site', action: 'site.trial', detail: `体验办公室：${t.enabled ? '开启' : '关闭'}${t.joinCard ? '' : ' · 隐藏可加入列表'} · ${t.seats} 人 · ${t.sceneId}${t.skin ? ' · 皮肤 ' + t.skin : ''} · 示例同事 ${t.coworkers == null ? '自动' : t.coworkers} · 物品 ${t.items.length} · 设施 ${t.facilities.length}${before.enabled !== t.enabled ? '' : ''}` });
  return { template: t };
}));
app.get('/api/admin/audit', admin, wrap(req => ({ logs: mod.auditList({ q: String(req.query.q || '').trim() }).map(mod.tagLog) })));

// ---------- 静态资源 ----------
// 页面由服务端渲染：SEO 标签、首页正文、带哈希的静态文件名（lib/seo.js）；静态文件的压缩和缓存头见 lib/web.js
const PUBLIC_DIR = path.join(__dirname, 'public');
const pages = seo.create({ publicDir: PUBLIC_DIR, config });
const page = key => (req, res) => {
  const pub = !!seo.PUBLIC[key];
  if (!pub) res.set('X-Robots-Tag', 'noindex, nofollow');   // 办公室、邀请链接、找回密码、管理后台都不进搜索引擎
  web.sendHtml(req, res, pages.render(req, key));
};
app.get(['/', '/index.html'], page('/'));
app.get(['/terms', '/terms.html'], page('/terms'));
app.get(['/privacy', '/privacy.html'], page('/privacy'));
app.get('/o/:slug', page('app'));
app.get('/join/:code', page('app'));
app.get(['/forgot', '/reset'], page('app'));
app.get(['/admin', '/admin.html'], page('admin'));
const plain = (type, fn, maxAge = 3600) => (req, res) => res.type(type).set('Cache-Control', `public, max-age=${maxAge}`).send(fn(req));
app.get('/robots.txt', plain('text/plain', pages.robots));
app.get('/sitemap.xml', plain('application/xml', pages.sitemap));
app.get('/manifest.webmanifest', plain('application/manifest+json', pages.manifest, 86400));
// 背景音乐文件：文件名带内容哈希，可以永久缓存；用 express.static 是为了支持 Range（拖动 / 断点续传 / iOS 必须）
app.use('/music', express.static(path.join(PUBLIC_DIR, 'music'), { immutable: true, maxAge: '365d', index: false, redirect: false,
  setHeaders: (res, p) => { res.set('Content-Type', p.endsWith('.webm') ? 'audio/webm' : 'audio/mp4'); res.set('X-Content-Type-Options', 'nosniff'); } }));
app.use('/music', (req, res) => res.status(404).end());
app.use(web.staticFiles(PUBLIC_DIR));
app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));

setInterval(() => db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now()), 3600 * 1000).unref();

/** 启动 HTTP 服务；返回 Promise<http.Server>，端口被占用等错误会 reject */
function start(port = config.port, host = config.host) {
  return new Promise((resolve, reject) => {
    const server = app.listen(port, host);
    server.once('listening', () => resolve(server));
    server.once('error', reject);
  });
}

// 注意：PM2 下 require.main 不是本文件，所以用全局开关；本地启动器 local/launch.js 会自行调用 start()
if (!global.__GWDZ_NO_AUTOSTART) {
  const demo = require('./lib/demo').apply();
  if (demo.mode === 'on') { require('./lib/demo').startBot(); console.log(`已启用演示数据（示例同事密码 ${demo.password}）`); }
  if (demo.mode === 'off' && demo.removed) console.log(`已删除 ${demo.removed} 个演示账号`);
  start().then(() => {
    if (!mailer.configured()) console.log('[mail] 未配置 SMTP_HOST：找回密码邮件不会真正发出，重设链接会打印在这里的日志里');
    else if (!config.publicUrl) console.log('[mail] 提示：建议设置 PUBLIC_URL（如 https://lemonworkspace.com），否则重设密码链接会使用请求里的域名');
    console.log(`${config.siteName} ${config.version}（远程办公室）已启动：http://${config.host}:${config.port}  数据库驱动：${db.driver}  管理员：${config.admins.join(', ')}`);
  }).catch(err => {
    console.error(err.code === 'EADDRINUSE' ? `端口 ${config.port} 已被占用，请换一个 PORT` : err);
    process.exit(1);
  });
}

module.exports = { app, start, db };
