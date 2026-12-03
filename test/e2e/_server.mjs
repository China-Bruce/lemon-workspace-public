// e2e 测试的目标服务器：
//   node xxx.mjs                         → 自己在空闲端口起一个临时服务器 + 全新临时数据库（REPORTS_ENABLED=1），测完自动关掉、删库
//   node xxx.mjs http://127.0.0.1:PORT [DB] → 用你已经启动的测试服务器
// 保护：生产端口 3100、非本机地址、非临时数据库（data/ 下或 office.db）默认拒绝运行，除非显式设置 E2E_ALLOW_PROD=1
import { spawn } from 'child_process';
import fs from 'fs';
import net from 'net';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const PROD_PORT = 3100;

export function guard(base, dbFile) {
  if (process.env.E2E_ALLOW_PROD === '1') return;
  const no = m => { console.error(`✗ 拒绝运行：${m}\n  测试会注册账号、建办公室、改数据，只能对临时测试服务器运行。确实要这样做请设置 E2E_ALLOW_PROD=1`); process.exit(2); };
  let u; try { u = new URL(base); } catch { no(`地址不正确：${base}`); }
  const port = Number(u.port || (u.protocol === 'https:' ? 443 : 80));
  if (port === PROD_PORT) no(`${base} 是生产端口 ${PROD_PORT}`);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)) no(`${base} 不是本机测试服务器`);
  if (dbFile) {
    const f = path.resolve(dbFile);
    if (f.startsWith(path.join(ROOT, 'data') + path.sep) || path.basename(f) === 'office.db') no(`${dbFile} 看起来是正式数据库`);
  }
}

const freePort = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });

/** 返回 { BASE, DB }。opts.reports = false 时不开 REPORTS_ENABLED（v7 用）；opts.dbArg = false：第 3 个参数不是数据库路径；opts.env 额外环境变量 */
export async function testServer(opts = {}) {
  const arg = process.argv[2];
  if (arg) { const DB = (opts.dbArg === false ? null : process.argv[3]) || process.env.DB_FILE; guard(arg, DB); return { BASE: arg, DB, own: false }; }
  const port = await freePort();
  const DB = path.join(os.tmpdir(), `lw-e2e-${path.basename(process.argv[1] || 'x', '.mjs')}-${process.pid}-${port}.db`);
  const rm = () => { for (const x of ['', '-wal', '-shm']) fs.rmSync(DB + x, { force: true }); };
  rm();
  const env = { ...process.env, PORT: String(port), DB_FILE: DB, ...(opts.reports === false ? {} : { REPORTS_ENABLED: '1' }), ...(opts.env || {}) };
  if (opts.reports === false) delete env.REPORTS_ENABLED;
  const proc = spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: ['ignore', 'ignore', 'inherit'] });
  proc.unref(); // 测试脚本跑完（没有显式 process.exit）时不要被这个子进程拖住；退出时 stop() 会关掉它
  const stop = () => { try { proc.kill(); } catch { /* */ } rm(); };
  process.on('exit', stop);
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(130));
  const BASE = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 120; i++) { try { await fetch(BASE + '/api/site'); return { BASE, DB, own: true }; } catch { await new Promise(r => setTimeout(r, 100)); } }
  console.error('✗ 临时测试服务器没有启动'); process.exit(2);
}
