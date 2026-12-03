// 测试保护：生产端口 3100、非本机地址、非临时数据库默认拒绝运行（测试会注册账号、改数据），除非设置 E2E_ALLOW_PROD=1
const path = require('path');
const ROOT = path.join(__dirname, '..');
const PROD_PORT = 3100;
function guard(base, dbFile) {
  if (process.env.E2E_ALLOW_PROD === '1') return;
  const no = m => { console.error(`✗ 拒绝运行：${m}\n  测试只能对临时测试服务器运行（npm run test:all 会自己起一个）。确实要这样做请设置 E2E_ALLOW_PROD=1`); process.exit(2); };
  let u; try { u = new URL(base); } catch { no(`地址不正确：${base}`); }
  const port = Number(u.port || (u.protocol === 'https:' ? 443 : 80));
  if (port === PROD_PORT) no(`${base} 是生产端口 ${PROD_PORT}`);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)) no(`${base} 不是本机测试服务器`);
  if (dbFile) { const f = path.resolve(dbFile); if (f.startsWith(path.join(ROOT, 'data') + path.sep) || path.basename(f) === 'office.db') no(`${dbFile} 看起来是正式数据库`); }
}
/** 测试服务器地址：命令行第 1 个参数 > TEST_BASE 环境变量 > 默认测试端口 3990 */
function base() { const b = process.argv[2] || process.env.TEST_BASE || 'http://127.0.0.1:3990'; guard(b, process.env.DB_FILE); return b; }
module.exports = { guard, base, PROD_PORT };
