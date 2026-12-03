// Lemon Workspace：人物菜单「状态」在「活动」上面 + 举报功能开关（REPORTS_ENABLED，默认关闭）
// 用法：node v7.mjs http://127.0.0.1:PORT   （PORT 上的服务器用默认配置启动，也就是举报关闭）
// 另外会自己在 3958 端口用临时数据库 /tmp/v7-toggle.db 启停两次服务器，检查「打开 → 关闭 → 再打开」时举报记录一直保留
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { seed, client } from './seed.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { BASE } = await testServer({ reports: false });
const OUT = n => `${process.env.SHOT_DIR || '/tmp'}/${n}.png`;
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = await seed(BASE), U = S.U, slug = S.o1.slug;
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
const raw = async (u, p, body) => { const r = await fetch(BASE + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', cookie: u.cookie }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, j: await r.json().catch(() => ({})) }; };
const b = await chromium.launch();
async function page(user, p, locale = 'zh-CN', vp = { width: 1280, height: 800 }) {
  const ctx = await b.newContext({ locale, viewport: vp });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('ckHint', '1'); } catch {} });
  await ctx.addCookies([cookieOf(user)]);
  const pg = await ctx.newPage(); pg.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; });
  await pg.goto(BASE + p); return pg;
}

console.log('举报默认关闭：接口');
const site = await (await fetch(BASE + '/api/site')).json();
ok(site.reportsEnabled === false, '/api/site：reportsEnabled = false');
ok((await U.Bruce(`/api/o/${slug}`)).config.reportsEnabled === false, '办公室配置：reportsEnabled = false');
let r = await raw(U.Leo, `/api/o/${slug}/reports`, { targetId: U.Bruce.me.id, reason: 'abuse' });
ok(r.status === 403 && r.j.code === 'reports_disabled' && r.j.error === '举报功能已关闭', '成员提交举报 → 403 举报功能已关闭');
r = await raw(U.Bruce, `/api/o/${slug}/reports`);
ok(r.status === 403 && r.j.code === 'reports_disabled', '办公室管理员看本办公室举报 → 403 已关闭');
r = await raw(U.Leo, `/api/o/${slug}/reports`);
ok(r.status === 403 && r.j.code !== 'reports_disabled', '普通成员看举报列表仍然先被权限拦住');
r = await raw(U.admin, '/api/admin/reports?status=pending');
ok(r.status === 403 && r.j.code === 'reports_disabled', '网站管理员看举报 → 403 已关闭');
r = await raw(U.admin, '/api/admin/reports/1', { status: 'resolved' });
ok(r.status === 403 && r.j.code === 'reports_disabled', '网站管理员处理举报 → 403 已关闭');
r = await raw(U.Leo, '/api/admin/reports');
ok(r.status === 403 && r.j.code !== 'reports_disabled', '非管理员访问后台举报仍是「需要管理员权限」');

console.log('人物菜单');
{ const p = await page(U.Bruce, `/o/${slug}`); await p.waitForSelector('.person'); await sleep(900);
  await p.evaluate(uid => __app.personMenu(uid, { clientX: 520, clientY: 260 }), U.Bruce.me.id); await p.waitForSelector('#ctx.show'); await sleep(350);
  const secs = await p.$$eval('#ctx .ctx-sec', a => a.map(x => x.textContent.trim()));
  ok(secs[0] === '状态' && secs[1] === '活动', '自己的菜单：「状态」在「活动」上面 ' + JSON.stringify(secs));
  const y = await p.evaluate(() => [document.querySelector('#ctx .ctx-st').getBoundingClientRect().top, document.querySelector('#ctx [data-act="wander"]').getBoundingClientRect().top]);
  ok(y[0] < y[1], '状态按钮显示在活动按钮上方');
  await p.screenshot({ path: OUT('lemon-menu-status-first'), clip: await p.evaluate(() => { const r = document.querySelector('#ctx').getBoundingClientRect(); return { x: Math.max(0, r.x - 30), y: Math.max(0, r.y - 30), width: r.width + 60, height: Math.min(innerHeight - Math.max(0, r.y - 30), r.height + 60) }; }) });
  await p.mouse.click(5, 790); await sleep(300);
  await p.evaluate(uid => __app.personMenu(uid, { clientX: 520, clientY: 260 }), U.Leo.me.id); await p.waitForSelector('#ctx.show'); await sleep(350);
  const t = await p.textContent('#ctx');
  ok(!(await p.$('#ctx [data-report]')) && !/举报/.test(t), '别人的菜单里没有「举报」');
  ok(/打招呼/.test(t) && /移出办公室/.test(t) && /移出并拉黑/.test(t), '其他选项（打招呼、管理：移出办公室 / 移出并拉黑）还在');
  await p.screenshot({ path: OUT('lemon-menu-no-report'), clip: await p.evaluate(() => { const r = document.querySelector('#ctx').getBoundingClientRect(); return { x: Math.max(0, r.x - 30), y: Math.max(0, r.y - 30), width: r.width + 60, height: Math.min(innerHeight - Math.max(0, r.y - 30), r.height + 60) }; }) });
  await p.mouse.click(5, 790); await sleep(300);
  await p.click('[data-act="menu"]'); await p.waitForSelector('#drop'); await sleep(300);
  ok(!(await p.$('#drop [data-m="reports"]')) && !!(await p.$('#drop [data-m="office"]')), '办公室管理员菜单里没有「本办公室的举报」，办公室设置还在');
  await p.context().close(); }
{ const p = await page(U.Leo, `/o/${slug}`, 'en-US'); await p.waitForSelector('.person'); await sleep(900);
  await p.evaluate(uid => __app.personMenu(uid, { clientX: 520, clientY: 260 }), U.Leo.me.id); await p.waitForSelector('#ctx.show'); await sleep(500);
  const secs = await p.$$eval('#ctx .ctx-sec', a => a.map(x => x.textContent.trim()));
  ok(secs.length >= 2 && !/[\u4e00-\u9fff]/.test(secs.join('')) && secs[0] !== secs[1], '英文菜单：状态 / 活动 都已翻译，顺序同中文 ' + JSON.stringify(secs));
  await p.screenshot({ path: OUT('lemon-menu-status-first-en'), clip: await p.evaluate(() => { const r = document.querySelector('#ctx').getBoundingClientRect(); return { x: Math.max(0, r.x - 30), y: Math.max(0, r.y - 30), width: r.width + 60, height: Math.min(innerHeight - Math.max(0, r.y - 30), r.height + 60) }; }) });
  await p.mouse.click(5, 790); await sleep(300);
  await p.evaluate(uid => __app.personMenu(uid, { clientX: 520, clientY: 260 }), U.Bruce.me.id); await p.waitForSelector('#ctx.show'); await sleep(300);
  ok(!(await p.$('#ctx [data-report]')) && !/report/i.test(await p.textContent('#ctx')), '英文：别人的菜单里也没有 Report');
  await p.context().close(); }
{ const p = await page(U.Leo, `/o/${slug}`, 'zh-CN', { width: 390, height: 844 }); await p.waitForSelector('.person'); await sleep(900);
  await p.evaluate(uid => __app.personMenu(uid, { clientX: 120, clientY: 300 }), U.Bruce.me.id); await p.waitForSelector('#ctx.show'); await sleep(300);
  ok(!(await p.$('#ctx [data-report]')), '手机：长按别人的菜单里也没有「举报」');
  await p.context().close(); }

console.log('管理后台');
{ const p = await page(U.admin, '/admin'); await p.waitForSelector('.atabs'); await sleep(600);
  const tabs = await p.$$eval('.atabs button', a => a.map(x => x.dataset.tab));
  ok(!tabs.includes('reports') && tabs[0] === 'users', '后台没有「举报处理」标签，默认打开「用户与封号」 ' + JSON.stringify(tabs));
  ok((await p.$eval('.atabs button.on', x => x.dataset.tab)) === 'users' && !!(await p.$('.card table')), '用户列表正常显示');
  await p.screenshot({ path: OUT('lemon-admin-no-reports') });
  await p.goto(BASE + '/admin#reports'); await p.reload(); await p.waitForSelector('.atabs'); await sleep(500);
  ok((await p.$eval('.atabs button.on', x => x.dataset.tab)) === 'users', '/admin#reports 也回到「用户与封号」');
  await p.context().close(); }

console.log('打开 → 关闭 → 再打开：举报记录一直保留');
{ const PORT = 3958, B2 = `http://127.0.0.1:${PORT}`, DB = '/tmp/v7-toggle.db';
  for (const f of [DB, DB + '-wal', DB + '-shm']) fs.rmSync(f, { force: true });
  let srv;
  const start = async env => { srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, ...env, DB_FILE: DB, PORT: String(PORT) }, stdio: ['ignore', 'ignore', 'inherit'] });
    for (;;) { try { if ((await fetch(B2 + '/api/me')).ok) return; } catch {} await sleep(50); } };
  const stop = () => new Promise(res => { srv.once('exit', res); srv.kill('SIGTERM'); });
  await start({ REPORTS_ENABLED: '1' });
  const T = await seed(B2), o = T.o1.slug;
  ok((await (await fetch(B2 + '/api/site')).json()).reportsEnabled === true, 'REPORTS_ENABLED=1：reportsEnabled = true');
  r = await T.U.Leo(`/api/o/${o}/reports`, { targetId: T.U.Bruce.me.id, reason: 'abuse', detail: 'v7 开关测试' });
  ok(r.status === 200 || r.ok || r.id, '打开时可以举报');
  ok((await T.U.admin('/api/admin/reports?status=pending')).reports.length === 1, '后台看到 1 条');
  await stop(); await start({ REPORTS_ENABLED: '' });
  ok((await (await fetch(B2 + '/api/site')).json()).reportsEnabled === false, '关闭后 reportsEnabled = false');
  r = await T.U.admin('/api/admin/reports?status=pending'); ok(r.status === 403, '关闭后后台举报接口 403');
  await stop(); await start({ REPORTS_ENABLED: 'true' });
  r = await T.U.admin('/api/admin/reports?status=pending');
  ok(r.reports && r.reports.length === 1 && r.reports[0].detail === 'v7 开关测试', '再打开（REPORTS_ENABLED=true）：原来的举报记录还在');
  await stop(); for (const f of [DB, DB + '-wal', DB + '-shm']) fs.rmSync(f, { force: true }); }

await b.close();
console.log(fails ? `\n${fails} 项失败` : '\n全部通过'); process.exit(fails ? 1 : 0);
