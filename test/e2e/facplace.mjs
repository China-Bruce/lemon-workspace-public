// 公共设施「不摆放」e2e：只有自己添置的设施才有按钮；收起后自己和同事的办公室里都实时消失，摆回后再出现；刷新后保持；中英文。不截图。
// 用法：node facplace.mjs http://127.0.0.1:PORT（全新的临时数据库）
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed } from './seed.mjs';
const { BASE } = await testServer();
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = await seed(BASE);
const { Bruce, Leo, admin } = S.U, slug = S.o1.slug;
for (const u of [Bruce, Leo]) await admin(`/api/admin/users/${u.me.id}/adjust`, { delta: 500, note: 'e2e' });
const items = (await Bruce(`/api/o/${slug}/shop`)).items, sofa = items.find(i => i.slug === 'f_sofa'), water = items.find(i => i.slug === 'f_water');
ok((await Bruce(`/api/o/${slug}/shop/buy`, { itemId: sofa.id })).me && (await Leo(`/api/o/${slug}/shop/buy`, { itemId: water.id })).me, 'Bruce 添置沙发，Leo 添置饮水机');

const b = await chromium.launch();
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
async function page(user, locale) {
  const ctx = await b.newContext({ locale, viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('ckHint', '1'); } catch {} });
  await ctx.addCookies([cookieOf(user)]);
  const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; });
  await p.goto(`${BASE}/o/${slug}`); await p.waitForSelector('.person'); return p;
}
const has = (p, k) => p.$$eval(`.pc-${k}`, a => a.length > 0);
const until = async (fn, ms = 4000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(100); } return false; };
const openShop = async (p, cat) => { await p.click('#actions [data-act="shop"]'); await p.waitForSelector('.goods .good'); await p.click(`.cats [data-cat="${cat}"]`); await sleep(150); };
const closeModal = async p => { await p.keyboard.press('Escape'); await sleep(350); };
const btn = (p, id) => p.$eval(`.goods [data-place="${id}"]`, e => e.textContent.trim()).catch(() => null);

const P = await page(Bruce, 'zh-CN'), L = await page(Leo, 'en-US');
ok(await has(P, 'sofa') && await has(L, 'sofa') && await has(P, 'water'), '两边办公室里都有沙发和饮水机');

console.log('按钮只在自己添置的设施上');
await openShop(P, 'mine');
ok(await btn(P, sofa.id) === '不摆放', '「我的」：沙发有「不摆放」按钮');
ok(!(await P.$(`.goods [data-place="${water.id}"]`)) && !(await P.evaluate(() => document.querySelector('.goods').innerText.includes('饮水机'))), '「我的」里没有 Leo 添置的饮水机');
await P.click('.cats [data-cat="facility"]'); await sleep(150);
ok(await btn(P, sofa.id) === '不摆放' && !(await P.$(`.goods [data-place="${water.id}"]`)), '「公共设施」：沙发有按钮，饮水机（别人添置）没有');

console.log('收起');
await P.click(`.goods [data-place="${sofa.id}"]`);
ok(await until(async () => await btn(P, sofa.id) === '摆上'), '按钮变成「摆上」');
ok(await P.evaluate(() => document.querySelector('.goods').innerText.includes('未摆放')), '显示「未摆放」');
ok(await until(async () => !(await has(P, 'sofa'))), '自己的办公室里沙发消失');
ok(await until(async () => !(await has(L, 'sofa'))), '同事的办公室里也实时消失（SSE）');
ok(await has(L, 'water'), '饮水机不受影响');
await closeModal(P);

console.log('同事（英文）');
await openShop(L, 'facility');
ok(!(await L.$(`.goods [data-place="${sofa.id}"]`)), '同事看不到沙发的按钮');
ok(await L.evaluate(() => /Not placed/.test(document.querySelector('.goods').innerText)), '英文：Not placed');
ok(await btn(L, water.id) === "Don't place", "英文：自己的饮水机有「Don't place」");
await closeModal(L);

console.log('刷新后保持 / 摆回');
await P.reload(); await P.waitForSelector('.person'); await sleep(500);
ok(!(await has(P, 'sofa')), '刷新后沙发仍然收着');
await openShop(P, 'mine');
ok(await btn(P, sofa.id) === '摆上', '「我的」里还在（仍归办公室），可以摆上');
await P.click(`.goods [data-place="${sofa.id}"]`);
ok(await until(async () => await btn(P, sofa.id) === '不摆放'), '摆上后按钮变回「不摆放」');
ok(await until(async () => await has(P, 'sofa')) && await until(async () => await has(L, 'sofa')), '沙发回到两边的办公室');

await b.close();
console.log(fails ? `\n✗ ${fails} 项失败` : '\n全部通过');
process.exit(fails ? 1 : 0);
