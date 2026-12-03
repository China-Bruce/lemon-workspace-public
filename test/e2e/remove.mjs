// v0.14：「移出办公室」（不拉黑）和「移出并拉黑」两个入口、两种确认框；被移出的人实时离开并看到提示；只移出的人还能回来。不截图。
// 用法：node remove.mjs http://127.0.0.1:PORT   （全新的临时数据库）
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed } from './seed.mjs';
const { BASE } = await testServer();
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const S = await seed(BASE); const { Bruce, Leo } = S.U, Q = S.U['阿青'], slug = S.o1.slug;
const b = await chromium.launch();
const page = async c => {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' });
  await ctx.addCookies([{ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE }]);
  const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; }); return p;
};
const bp = await page(Bruce), lp = await page(Leo);
for (const p of [bp, lp]) { await p.goto(`${BASE}/o/${slug}`); await p.waitForSelector('#office .person', { timeout: 15000 }); }
await bp.waitForTimeout(500);
const members = async () => (await Bruce(`/api/o/${slug}/members`));

console.log('人物菜单：两个按钮');
await bp.evaluate(uid => __app.personMenu(uid, { clientX: 600, clientY: 300 }), Leo.me.id); await bp.waitForSelector('#ctx');
const items = await bp.$$eval('#ctx [data-remove]', bs => bs.map(b => [b.textContent.trim(), b.hasAttribute('data-ban'), b.className]));
ok(items.length === 2 && /移出办公室/.test(items[0][0]) && !items[0][1] && /移出并拉黑/.test(items[1][0]) && items[1][1] && /danger/.test(items[1][2]), '「移出办公室」和「移出并拉黑」（危险样式）');
await bp.click('#ctx [data-remove]:not([data-ban])'); await bp.waitForSelector('#rmGo');
const t1 = await bp.$eval('#modalRoot', e => e.textContent);
ok(/移出办公室 · /.test(t1) && /不会拉黑/.test(t1) && !/黑名单/.test(t1), '只移出的确认框：说明不会拉黑');
await bp.fill('#rmWhy', '项目结束'); await bp.click('#rmGo');
await bp.waitForFunction(() => !document.querySelector('#rmGo'));
let m = await members();
ok(!m.members.some(u => u.id === Leo.me.id) && !m.bans.some(u => u.id === Leo.me.id), 'Leo 已移出、不在黑名单');

console.log('Leo 实时离开并看到提示');
await lp.waitForFunction(s => !location.pathname.startsWith('/o/' + s), slug, { timeout: 10000 }).catch(() => {});
ok(!lp.url().includes('/o/' + slug), 'Leo 的页面离开了柠檬产品部：' + new URL(lp.url()).pathname.replace(/[a-z0-9]{6,}/g, '…'));
await lp.waitForSelector('[data-ui-ok]', { timeout: 10000 }).catch(() => {});
const al = await lp.$eval('.ui-dlg', e => e.textContent).catch(() => '');
ok(/你已被移出办公室/.test(al) && al.includes('柠檬产品部') && al.includes('项目结束'), 'Leo 看到「你已被移出办公室」，带办公室名和原因');
await lp.click('[data-ui-ok]').catch(() => {});
ok((await Leo('/api/join', { code: S.o1.code })).office, 'Leo 可以再用邀请码回来');

console.log('成员弹窗：移出并拉黑');
await bp.evaluate(() => __app.membersModal()); await bp.waitForSelector(`.mem [data-kick]`);
const row = `.mem[data-uid="${Q.me.id}"]`;
ok(await bp.$$eval(`${row} [data-kick]`, bs => bs.map(b => b.textContent.trim()).join('/')) === '移出/移出并拉黑', '成员行有「移出」「移出并拉黑」');
await bp.click(`${row} [data-kick][data-ban]`); await bp.waitForSelector('#rmGo');
const t2 = await bp.$eval('#modalRoot', e => e.textContent);
ok(/移出并拉黑 · /.test(t2) && /黑名单/.test(t2) && await bp.$eval('#rmGo', e => e.classList.contains('danger')), '拉黑的确认框：说明会拉黑，红色按钮');
await bp.click('#rmGo'); await bp.waitForSelector('.mem [data-kick]');
m = await members();
ok(!m.members.some(u => u.id === Q.me.id) && m.bans.some(u => u.id === Q.me.id), '阿青已移出并在黑名单');
ok((await Q('/api/join', { code: S.o1.code })).status === 403, '阿青不能用邀请码回来');
ok(!(await bp.$(`.mem[data-uid="${Bruce.me.id}"] [data-kick]`)), '自己那行没有移出按钮');

await b.close();
console.log(fails ? `\n✗ ${fails} 项失败` : '\nremove e2e 全部通过'); process.exit(fails ? 1 : 0);
