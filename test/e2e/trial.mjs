// v0.08：体验办公室 —— 网页注册 → 直接坐进体验办公室（示例同事带「体验」标签，不是真实用户）；
// 后台「体验办公室」页：先选人数，场景按人数筛选；保存后新人这边立刻变；从提示条创建自己的办公室；已有办公室的人不受影响
// 用法：DB_FILE=/tmp/x.db node server.js 后，node trial.mjs（可选 SHOT_DIR=目录 截图） http://127.0.0.1:PORT
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed } from './seed.mjs';
const { BASE } = await testServer();
const SHOT = process.env.SHOT_DIR; // 只有设置了 SHOT_DIR 才截图
const shot = (p, n, o = {}) => (SHOT ? p.screenshot({ path: `${SHOT}/${n}.png`, ...o }) : null);
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = await seed(BASE), U = S.U;
const b = await chromium.launch();
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
async function ctxPage(locale = 'zh-CN', vp = { width: 1440, height: 900 }, cookie) {
  const ctx = await b.newContext({ locale, viewport: vp });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('ckHint', '1'); } catch {} });
  if (cookie) await ctx.addCookies([cookie]);
  const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; }); p.ctx = ctx; return p;
}
const npcs = p => p.$$eval('.person', l => l.map(e => +e.dataset.uid).filter(n => n < 0).length);

console.log('后台：体验办公室页');
const A = await ctxPage('zh-CN', { width: 1360, height: 1000 }, cookieOf(U.admin));
await A.goto(BASE + '/admin#trial'); await A.waitForSelector('.tr-head', { timeout: 8000 });
ok(await A.$eval('[data-tseats].on', e => e.textContent) === '8', '默认 8 人');
const scenes8 = await A.$$eval('[data-tscene]', l => l.length);
ok(scenes8 === 12 && await A.$$eval('.tr-sty', l => l.length) === 6 && await A.$eval('[data-tscene].on', e => e.dataset.tscene) === 'n8-studio', `场景只列 8 人的（${scenes8} 个，6 个风格 × 窄桌 / 宽桌），默认 n8-studio`);
await shot(A, 'trial-admin', { fullPage: true });

console.log('新人：网页注册 → 体验办公室');
const N = await ctxPage();
await N.goto(BASE + '/'); await N.click('[data-l="register"]'); await N.waitForSelector('#authForm input[name=email]');
await N.fill('#authForm input[name=username]', '新同学'); await N.fill('#authForm input[name=password]', 'secret123');
await N.fill('#authForm input[name=email]', 'newbie' + Date.now() + '@example.com');
await N.click('#agree'); await N.click('#authForm button[type=submit]');
await N.waitForURL('**/o/trial', { timeout: 10000 }).catch(() => {});
ok(N.url().endsWith('/o/trial'), '注册后进入 /o/trial');
await N.waitForSelector('#trialBar', { timeout: 8000 }); await N.waitForSelector('.person'); await sleep(1200);
const bar = await N.textContent('#trialBar');
ok(/体验/.test(bar) && /示例角色/.test(bar) && /创建办公室/.test(bar) && /邀请码/.test(bar), '顶部提示条：体验标签 / 示例角色 / 创建 / 加入');
ok(await npcs(N) === 5, '8 人间：5 位示例同事');
ok(await N.evaluate(() => __app.state.me.deskId === 1 && __app.state.office.role === 'trial'), '新人坐 1 号工位');
ok(!(await N.isVisible('#voiceDock').catch(() => false)), '没有语音条');
await shot(N, 'trial-newcomer-zh');
await N.click('.person[data-uid="-1"]'); await sleep(400);
const menu = await N.textContent('.ctx').catch(() => '');
ok(/体验/.test(menu) && /不是真实用户/.test(menu) && !/挥手|举报/.test(menu), '点示例同事：带「体验」标签，只能看今日工作');
await shot(N, 'trial-npc-menu');
await N.keyboard.press('Escape'); await N.mouse.click(5, 300);
const ck = (await N.ctx.cookies()).find(c => c.name === cookieOf(U.admin).name);

console.log('v0.20：体验办公室里的真人计入「N 人在线」；网站管理员从下拉菜单进来、后台看到谁在里面');
const chipN = p => p.$eval('#onlineChip .lbl', e => +((e.textContent.match(/\d+/) || [-1])[0])).catch(() => -1);
await N.waitForFunction(() => __app.state.live && __app.state.live.site >= 1, null, { timeout: 8000 }).catch(() => {});
const n0 = await chipN(N);
ok(n0 >= 1 && n0 === await N.evaluate(() => __app.state.live.site), `新人自己也算在线：顶栏 ${n0} 人在线`);
await A.click('#tRefresh');
await A.waitForFunction(() => /新同学/.test((document.querySelector('.tr-who') || {}).textContent || ''), null, { timeout: 6000 }).catch(() => {});
ok(await A.evaluate(() => /新同学/.test(document.querySelector('.tr-who').textContent) && /现在在里面（1 人）/.test(document.querySelector('#app .card').textContent)), '后台「现在在里面（1 人）」：新同学');
const B0 = await ctxPage('zh-CN', { width: 1280, height: 800 }, cookieOf(U.Bruce));
await B0.goto(BASE + '/'); await B0.waitForSelector('.person');
await N.waitForFunction(n => __app.state.live.site === n + 1, n0, { timeout: 8000 }).catch(() => {});
ok(await chipN(N) === n0 + 1, `别人打开办公室：新人这边实时 +1（${n0 + 1} 人在线）`);
await B0.click('#officeSwitch'); await B0.waitForSelector('#osMenu');
ok(!(await B0.$('#osMenu [data-a="trial"]')), '普通用户的下拉菜单里没有体验办公室');
await B0.ctx.close();
const own = await U.admin('/api/offices', { name: '管理员的办公室', deskCount: 4 });
const AO = await ctxPage('zh-CN', { width: 1360, height: 900 }, cookieOf(U.admin));
await AO.goto(BASE + '/o/' + own.office.slug); await AO.waitForFunction(s => window.__app && __app.state.office && __app.state.office.slug === s, own.office.slug, { timeout: 8000 }); await AO.waitForSelector('#officeSwitch:not([hidden])');
await AO.click('#officeSwitch'); await AO.waitForSelector('#osMenu');
const it = await AO.$eval('#osMenu [data-a="trial"]', e => e.textContent.replace(/\s+/g, ' ')).catch(() => '');
ok(/体验办公室/.test(it) && /只能查看/.test(it) && await AO.$eval('#osMenu', m => !!m.querySelector('.dd-h.os-off-h') && /网站管理员/.test(m.textContent)), '网站管理员（有自己的办公室）的下拉菜单：「网站管理员 · 体验办公室」');
await shot(AO, 'trial-admin-menu');
await AO.click('#osMenu [data-a="trial"]');
await AO.waitForURL('**/o/trial', { timeout: 8000 }).catch(() => {}); await AO.waitForSelector('#trialBar', { timeout: 8000 }).catch(() => {});
ok(AO.url().endsWith('/o/trial') && await AO.evaluate(() => __app.state.office.role === 'trial' && localStorage.getItem('lw_last') !== 'trial'), '点一下进体验办公室（只读，和新人一样），不记成「上次的办公室」');
await AO.click('#officeSwitch'); await AO.waitForSelector('#osMenu');
ok(await AO.$eval('#osMenu [data-a="trial"]', e => e.classList.contains('cur') && /✓/.test(e.textContent)).catch(() => false), '在体验办公室里：菜单这一项打勾');
await AO.keyboard.press('Escape'); await AO.mouse.click(5, 300);
await A.click('#tRefresh');
await A.waitForFunction(() => /现在在里面（2 人）/.test(document.querySelector('#app .card').textContent), null, { timeout: 6000 }).catch(() => {});
ok(await A.evaluate(() => /现在在里面（2 人）/.test(document.querySelector('#app .card').textContent) && document.querySelectorAll('.tr-who').length === 2), '后台：现在在里面 2 人（新同学 + admin）');
await shot(A, 'trial-admin-here');
await AO.ctx.close();
await A.waitForTimeout(300); await A.click('#tRefresh');
await A.waitForFunction(() => /现在在里面（1 人）/.test(document.querySelector('#app .card').textContent), null, { timeout: 6000 }).catch(() => {});
ok(await A.evaluate(() => /现在在里面（1 人）/.test(document.querySelector('#app .card').textContent)), '管理员关掉页面：后台名单马上少一个');

console.log('英文');
const E = await ctxPage('en-US', { width: 1440, height: 900 }, { name: ck.name, value: ck.value, url: BASE });
await E.goto(BASE + '/o/trial'); await E.waitForSelector('#trialBar'); await E.waitForSelector('.person'); await sleep(1200);
const eb = await E.textContent('#trialBar');
ok(/Trial/.test(eb) && /demo characters/i.test(eb) && !/[\u4e00-\u9fff]/.test(eb.replace(/阿青|小林|周周/g, '')), '英文提示条：' + eb.replace(/\s+/g, ' ').slice(0, 90));
await shot(E, 'trial-newcomer-en');
await E.ctx.close();

console.log('后台改成 12 人');
await A.click('[data-tseats="12"]'); await A.waitForSelector('[data-tseats="12"].on');
const sc12 = await A.$$eval('[data-tscene]', l => l.map(e => e.dataset.tscene));
ok(sc12.length === 8 && sc12.includes('f12w-walnut') && sc12.includes('f12-walnut'), '场景只剩 12 人的 8 个：' + sc12.join(' / '));
ok(await A.$$eval('[data-tscene]', l => l.every(e => !/正面|斜视/.test(e.textContent)) && l.filter(e => e.textContent.trim() === '宽桌').length === 4), '体验办公室的场景按风格分组，只标窄桌 / 宽桌，不标视角');
await A.click('[data-tscene="n12w-green"]'); await A.selectOption('#tSkin', 'lemon').catch(async () => A.selectOption('#tSkin', { index: 2 }));
await A.click('#tSave'); await A.waitForFunction(() => /已保存/.test(document.querySelector('#toast').textContent), null, { timeout: 5000 }).catch(() => {});
ok(/已保存/.test(await A.textContent('#toast')), '保存成功');
await shot(A, 'trial-admin-12', { fullPage: true });
await N.reload(); await N.waitForSelector('.person'); await sleep(1200);
ok(await N.evaluate(() => __app.state.office.sceneId === 'n12w-green' && __app.state.desks.length === 12), '新人这边：12 人 n12w-green');
ok(await npcs(N) === 7, '12 人间：7 位示例同事（自动）');
await shot(N, 'trial-newcomer-12');

console.log('从提示条创建自己的办公室');
await N.click('#trialBar [data-t="create"]'); await N.waitForSelector('#coName');
await N.fill('#coName', '新同学的工作室'); await N.click('#coGo');
await N.waitForURL(u => !String(u).endsWith('/o/trial') && /\/o\//.test(String(u)), { timeout: 8000 }).catch(() => {});
await N.waitForFunction(() => window.__app && __app.state.office && __app.state.office.slug !== 'trial', null, { timeout: 8000 }).catch(() => {}); await sleep(600);
ok(!/\/o\/trial$/.test(N.url()) && !(await N.$('#trialBar')) && await N.evaluate(() => __app.state.office.role === 'admin' && !document.body.classList.contains('trial')), '进入自己的办公室（管理员），提示条消失');
await N.goto(BASE + '/'); await N.waitForFunction(() => window.__app && __app.state.office, null, { timeout: 8000 }).catch(() => {}); await sleep(300);
ok(!/\/o\/trial$/.test(N.url()), '有了办公室后打开首页不再进体验办公室');
await N.ctx.close();

console.log('已有办公室的人不受影响');
const B = await ctxPage('zh-CN', { width: 1280, height: 800 }, cookieOf(U.Bruce));
await B.goto(BASE + '/'); await B.waitForSelector('.person'); await sleep(300);
ok(!/\/o\/trial$/.test(B.url()) && !(await B.$('#trialBar')), 'Bruce 打开首页：进自己的办公室');
await B.ctx.close();
await A.click('[data-tseats="8"]'); await A.click('[data-tscene="n8-studio"]'); await A.click('#tSave'); await sleep(500); await A.ctx.close();
await b.close();
console.log(fails ? `trial e2e: ${fails} 项失败` : 'trial e2e ok'); process.exit(fails ? 1 : 0);
