// 单元 / 接口测试入口：在空闲端口起一个临时服务器 + 全新临时数据库，依次跑测试，跑完关掉、删库。
//   node test/run.js            → 全部（npm run test:all）
//   node test/run.js smoke v7   → 只跑指定的几个
// 不会连接生产端口 3100（见 test/_guard.js）
const { spawn, spawnSync } = require('child_process');
const fs = require('fs'), net = require('net'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..');
const ALL = ['scenes', 'smoke', 'activity', 'office', 'isolation', 'moderation', 'names', 'v4', 'v5', 'music', 'web', 'reset', 'v7', 'trial', 'plaza', 'directory', 'remove', 'mood', 'work', 'chat'];
const list = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
(async () => {
  const port = await new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  const db = path.join(os.tmpdir(), `lw-unit-${process.pid}-${port}.db`);
  const rm = () => { for (const x of ['', '-wal', '-shm']) fs.rmSync(db + x, { force: true }); };
  rm();
  const env = { ...process.env, PORT: String(port), DB_FILE: db };
  delete env.REPORTS_ENABLED;
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: ['ignore', 'ignore', 'inherit'] });
  const stop = () => { try { srv.kill(); } catch { /* */ } rm(); };
  process.on('exit', stop);
  const BASE = `http://127.0.0.1:${port}`;
  let up = false;
  for (let i = 0; i < 120 && !up; i++) { try { await fetch(BASE + '/api/site'); up = true; } catch { await new Promise(r => setTimeout(r, 100)); } }
  if (!up) { console.error('✗ 临时测试服务器没有启动'); process.exit(2); }
  for (const n of list) {
    console.log(`\n=== ${n} ===`);
    const r = spawnSync(process.execPath, [path.join(__dirname, n + '.js'), BASE], { cwd: ROOT, env: { ...process.env, DB_FILE: db, TEST_BASE: BASE }, stdio: 'inherit' });
    if (r.status !== 0) { console.error(`✗ ${n} 失败（退出码 ${r.status}）`); process.exit(1); }
  }
  console.log(`\n全部 ${list.length} 组测试通过`);
  process.exit(0);
})();
