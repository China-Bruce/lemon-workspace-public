// 昵称：用户名固定（登录、管理员判断、日志里的账号），昵称只是「显示名」。
//   nickOf(uid)  → 这个人当前对外显示的昵称（打开了「显示昵称」且填了昵称），否则 null
//   tag(obj, idKey) → 给接口返回的用户对象补上 nick 字段（前端用 nick || username 显示）
//   check(raw, uid) → 校验并返回要保存的昵称（'' = 清空）；不合法时抛错
const db = require('./db');
const config = require('../config');
const err = (msg, status = 400) => Object.assign(new Error(msg), { expose: true, status });

let cache = null; // uid → 昵称（只缓存正在显示昵称的人）；单进程部署，改昵称时清掉
const load = () => new Map(db.prepare("SELECT id, nickname FROM users WHERE show_nick = 1 AND nickname IS NOT NULL AND nickname <> ''").all().map(r => [r.id, r.nickname]));
const nickOf = uid => { if (!cache) cache = load(); return (uid != null && cache.get(Number(uid))) || null; };
const invalidate = () => { cache = null; };
function tag(o, idKey = 'id', out = 'nick') { if (o) o[out] = nickOf(o[idKey]); return o; }

// 比较用的键：NFKC（全角 / 半角统一）+ 小写 + 去掉所有空白，防止「Ａdmin」「ad min」冒充 admin
const key = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[\s\u200b-\u200f\u2060\ufeff]+/g, '');
const RULE = /^[\p{L}\p{N}_\-]+(?: [\p{L}\p{N}_\-]+)*$/u;
const NICK_RULE = '昵称需为 1-16 位中英文、数字、下划线、短横线，中间可以有空格';
const DAILY = 5; // 24 小时内最多改 5 次昵称

function check(raw, uid) {
  if (raw == null) return '';
  const s0 = String(raw);
  if (/[\p{Cc}\p{Cf}\u2028\u2029]/u.test(s0.replace(/^[\s]+|[\s]+$/g, ''))) throw err('昵称不能包含控制字符或不可见字符');
  const s = s0.trim().replace(/ {2,}/g, ' ');
  if (!s) return '';
  if ([...s].length > 16) throw err(NICK_RULE);
  if (!RULE.test(s)) throw err(NICK_RULE);
  const k = key(s);
  const self = db.prepare('SELECT username FROM users WHERE id = ?').get(uid);
  const own = self && key(self.username) === k;
  if (!own && config.admins.some(a => key(a) === k)) throw err('这个昵称和管理员的用户名太像了，换一个吧');
  if (!own && db.prepare('SELECT id, username FROM users WHERE id != ?').all(uid).some(u => key(u.username) === k)) throw err('这个昵称和其他用户的用户名太像了，换一个吧');
  return s;
}
// 宠物名：和昵称同一套字符规则（不允许控制 / 不可见字符），1-12 个字；不能冒充管理员的用户名
const PET_RULE = '名字需为 1-12 位中英文、数字、下划线、短横线，中间可以有空格';
function petName(raw) {
  const s0 = String(raw == null ? '' : raw);
  if (/[\p{Cc}\p{Cf}\u2028\u2029]/u.test(s0.replace(/^[\s]+|[\s]+$/g, ''))) throw err('名字不能包含控制字符或不可见字符');
  const s = s0.trim().replace(/ {2,}/g, ' ');
  if (!s) return '';
  if ([...s].length > 12 || !RULE.test(s)) throw err(PET_RULE);
  if (config.admins.some(a => key(a) === key(s))) throw err('这个名字和管理员的用户名太像了，换一个吧');
  return s;
}
// 注册时：新用户名不能和别人正在用的昵称撞车（防止反向冒充）
const nameClashesNick = name => { const k = key(name); return db.prepare("SELECT nickname FROM users WHERE nickname IS NOT NULL AND nickname <> ''").all().some(r => key(r.nickname) === k); };
const changesToday = uid => db.prepare("SELECT COUNT(*) AS c FROM admin_logs WHERE actor_id = ? AND action = 'user.nick' AND created_at > ?").get(uid, Date.now() - 86400000).c;

module.exports = { petName, PET_RULE, nickOf, tag, invalidate, check, key, nameClashesNick, changesToday, DAILY, NICK_RULE };
