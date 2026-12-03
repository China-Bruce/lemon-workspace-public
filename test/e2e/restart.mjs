// 服务器重启（pm2 restart = 结束进程 + 重新启动）时，已打开的页面会怎样：
// - 自己启动 / 结束 server.js，前面放一个和 Nginx 一样的反向代理：后端没起来时回 502（EventSource 遇到 502 会彻底放弃，要靠前端自己重连）
// - 两个人在同一个办公室、都在语音里，Bruce 开着麦；重启后不刷新页面：在线状态恢复、语音自动重新进、开麦状态保留、提示「语音已重新连接」
// 用法：node restart.mjs [代理端口=3976]   （后端用 端口-1，临时数据库 /tmp/restart-e2e.db）
import { chromium } from 'playwright';
import { PROD_PORT } from './_server.mjs';
import { spawn } from 'child_process';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { seed } from './seed.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.argv[2] || 3976), BACK = PORT - 1, BASE = `http://127.0.0.1:${PORT}`, DB = '/tmp/restart-e2e.db';
if ([PORT, BACK].includes(PROD_PORT) && process.env.E2E_ALLOW_PROD !== '1') { console.error(`✗ 拒绝运行：端口 ${PORT} / ${BACK} 和生产端口 ${PROD_PORT} 冲突（会结束占用这个端口的服务器）`); process.exit(2); }
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (const f of [DB, DB + '-wal', DB + '-shm']) fs.rmSync(f, { force: true });

// ---- 反向代理（模拟 Nginx：proxy_buffering off；后端连不上 → 502） ----
const proxy = http.createServer((req, res) => {
  const up = http.request({ host: '127.0.0.1', port: BACK, path: req.url, method: req.method, headers: req.headers }, r => {
    res.writeHead(r.statusCode, r.headers); r.pipe(res); r.on('close', () => res.destroy());
  });
  up.on('error', () => { if (!res.headersSent) { res.writeHead(502, { 'Content-Type': 'text/html' }); res.end('<h1>502 Bad Gateway</h1>'); } else res.destroy(); });
  req.pipe(up);
}).listen(PORT);

let srv = null;
async function start() {
  srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, DB_FILE: DB, PORT: String(BACK) }, stdio: ['ignore', 'ignore', 'inherit'] });
  const t0 = Date.now();
  for (;;) { try { const r = await fetch(`http://127.0.0.1:${BACK}/api/me`); if (r.ok) return Date.now() - t0; } catch {} await sleep(50); }
}
const stop = () => new Promise(res => { srv.once('exit', res); srv.kill('SIGTERM'); });

await start();
const S = await seed(BASE), slug = S.o1.slug;
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
async function open(user, uid) {
  const ctx = await b.newContext({ locale: 'zh-CN', viewport: { width: 1280, height: 800 }, permissions: ['microphone'] });
  await ctx.addCookies([cookieOf(S.U[user])]);
  // 记录每一条提示（文字 + 时间）、页面有没有被重新加载
  await ctx.addInitScript(() => {
    window.__toasts = []; window.__loads = (Number(sessionStorage.getItem('__loads')) || 0) + 1; sessionStorage.setItem('__loads', window.__loads);
    addEventListener('DOMContentLoaded', () => { const t = document.getElementById('toast'); let was = '', seen = 0; new MutationObserver(() => { const on = t.classList.contains('show'), txt = t.textContent; if (on && (was !== txt || !seen)) window.__toasts.push({ at: Date.now(), text: txt }); was = on ? txt : ''; seen = on; }).observe(t, { attributes: true, childList: true }); });
  });
  const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; }); p.ctx = ctx; p.uid = uid; p.name = user;
  await p.goto(`${BASE}/o/${slug}`); await p.waitForSelector('#vJoin'); return p;
}
const ids = { Bruce: S.U.Bruce.me ? S.U.Bruce.me.id : 1 };
const bruce = await open('Bruce'), leo = await open('Leo');
const meId = p => p.evaluate(async () => (await (await fetch('/api/me')).json()).me.id);
bruce.uid = await meId(bruce); leo.uid = await meId(leo);
for (const p of [bruce, leo]) { await p.click('#vJoin'); await p.waitForFunction(() => Voice.snapshot().joined && Voice.snapshot().mic !== 'pending', null, { timeout: 8000 }); }
await bruce.click('#vMic'); await bruce.waitForFunction(() => !Voice.snapshot().muted);
const connected = (p, other) => p.waitForFunction(o => Voice.stats().then(s => s[o] && s[o].state === 'connected'), other.uid, { timeout: 15000, polling: 200 });
await connected(bruce, leo); await connected(leo, bruce);
const bytes = (p, o) => p.evaluate(o => Voice.stats().then(s => (s[o] ? s[o].bytes : 0)), o.uid);
const sees = (p, o) => p.evaluate(o => !!document.querySelector(`.person[data-uid="${o}"]:not(.off)`), o.uid);
console.log('重启前');
ok(await sees(bruce, leo) && await sees(leo, bruce), '两人互相看到在线');
const b0 = await bytes(leo, bruce); await sleep(1500); ok(await bytes(leo, bruce) > b0, 'Leo 能收到 Bruce 的声音');
const cid0 = { b: await bruce.evaluate(() => Voice.cid), l: await leo.evaluate(() => Voice.cid) };

console.log('pm2 restart：结束进程 → 重新启动');
const tKill = Date.now(); await stop();
const downBytes0 = await bytes(leo, bruce);
const boot = await start(); const tUp = Date.now();
ok(true, `进程重新起来用了 ${tUp - tKill}ms（其中启动 ${boot}ms）`);
// 每 100ms 看一次：新的实时连接（cid 变了）、在线状态、语音
const T = {};
const watch = async () => {
  const t0 = Date.now();
  while (Date.now() - t0 < 30000) {
    for (const [k, p, o] of [['b', bruce, leo], ['l', leo, bruce]]) {
      const s = await p.evaluate(() => ({ cid: Voice.cid, v: Voice.snapshot() }));
      if (!T[k + 'sse'] && s.cid && s.cid !== cid0[k]) T[k + 'sse'] = Date.now();
      if (T[k + 'sse'] && !T[k + 'seen'] && await sees(p, o)) T[k + 'seen'] = Date.now();
      if (T[k + 'sse'] && !T[k + 'voice'] && s.v.joined && s.v.members.length === 2 && (await p.evaluate(o => Voice.stats().then(x => x[o] && x[o].state), o.uid)) === 'connected') T[k + 'voice'] = Date.now();
    }
    if (T.bvoice && T.lvoice && T.bseen && T.lseen) return true;
    await sleep(100);
  }
  return false;
};
const done = await watch();
const rel = t => (t ? `${((t - tKill) / 1000).toFixed(1)}s` : '—');
console.log(`  时间线（从结束进程算起）：进程恢复 ${rel(tUp)}；实时连接恢复 Bruce ${rel(T.bsse)} / Leo ${rel(T.lsse)}；互相看到在线 ${rel(T.bseen)} / ${rel(T.lseen)}；语音重新接通 ${rel(T.bvoice)} / ${rel(T.lvoice)}`);
ok(done, '不刷新页面：实时连接、在线状态、语音都自动恢复');
if (!done || process.env.DBG) for (const p of [bruce, leo]) console.log('   ', p.name, JSON.stringify(await p.evaluate(async () => ({ stats: await Voice.stats(), snap: Voice.snapshot().members.map(m => [m.uid, m.state, m.muted]) }))));
ok(T.bsse - tUp < 20000 && T.lsse - tUp < 20000, `后端起来后 ${((Math.max(T.bsse, T.lsse) - tUp) / 1000).toFixed(1)}s 内重新连上（经过 502 也能连回）`);
ok(await bruce.evaluate(() => window.__loads) === 1 && await leo.evaluate(() => window.__loads) === 1, '页面没有被重新加载');
ok(await bruce.evaluate(() => !Voice.snapshot().muted && Voice.snapshot().mic === 'ok'), 'Bruce 还是开麦（没有再弹权限框）');
await leo.waitForFunction(u => { const m = Voice.snapshot().members.find(x => x.uid === u); return m && !m.muted; }, bruce.uid, { timeout: 5000 }).then(() => ok(true, 'Leo 那边显示 Bruce 开麦'), () => ok(false, 'Leo 那边显示 Bruce 开麦'));
// 晚到的旧成员列表（比如加入请求的回包比别人加入的广播还慢）不能把人从列表里挤掉，更不能把自己踢出语音
ok(await leo.evaluate(() => { Voice.onMessage({ type: 'voice', members: [], rev: 1 }); return Voice.joined && Voice.snapshot().members.length === 2; }), '晚到的旧成员列表被忽略（不会误判离开语音）');
const b1 = await bytes(leo, bruce); await sleep(1500); ok(await bytes(leo, bruce) > b1, '重启后 Leo 又能收到 Bruce 的声音');
const toasts = { b: await bruce.evaluate(() => __toasts), l: await leo.evaluate(() => __toasts) };
const after = (arr) => arr.filter(t => t.at >= tKill).map(t => `${((t.at - tKill) / 1000).toFixed(1)}s「${t.text}」`);
console.log(`  Bruce 看到的提示：${after(toasts.b).join('，') || '无'}`);
console.log(`  Leo 看到的提示：${after(toasts.l).join('，') || '无'}`);
ok(toasts.b.some(t => t.at >= tKill && t.text === '语音已重新连接') && toasts.l.some(t => t.at >= tKill && t.text === '语音已重新连接'), '两人都看到「语音已重新连接」');
ok(![...toasts.b, ...toasts.l].some(t => t.at >= tKill && /离开语音|刷新页面/.test(t.text)), '没有「你已离开语音」「请刷新页面」之类的提示');
console.log(`  停机期间点对点音频：结束进程后 Leo 又收到 ${(await bytes(leo, bruce)) > downBytes0 ? '有' : '无'}数据（音频不经过服务器）`);
const vl = await fetch(`http://127.0.0.1:${BACK}/api/me`).then(r => r.ok);
ok(vl, '服务器正常');

await b.close(); await stop(); proxy.close();
console.log(fails ? `\n✗ ${fails} 项失败` : '\n全部通过'); process.exit(fails ? 1 : 0);
