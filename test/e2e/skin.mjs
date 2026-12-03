// 右下角皮肤：弹窗不关、连续换皮肤 → 画面每次都立刻变成最新选的（不等服务器）；服务器最后存的是最后一次；
// 服务器慢也立刻生效；存盘失败回到服务器上的皮肤；刷新后保持。不截图。
// 用法：node skin.mjs http://127.0.0.1:PORT   （全新的临时数据库）
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed } from './seed.mjs';
const { BASE } = await testServer();
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const S = await seed(BASE); const { Bruce } = S.U, slug = S.o1.slug;
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies([{ name: Bruce.cookie.split('=')[0], value: Bruce.cookie.split('=').slice(1).join('='), url: BASE }]);
const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; });
await p.goto(`${BASE}/o/${slug}`); await p.waitForSelector('#viewCtl [data-vcskin]', { timeout: 15000 });
const shows = k => p.evaluate(k => document.querySelector('#office').innerHTML.toLowerCase().includes(Scenes.THEMES[k].wallB[0].toLowerCase()), k);
// 点一下皮肤，返回「点击 → 画面里出现这个皮肤的墙色」用了多少毫秒（两帧内没出现 = -1）
const pick = k => p.evaluate(async k => {
  const want = Scenes.THEMES[k].wallB[0].toLowerCase(), t0 = performance.now();
  document.querySelector(`#vcPop [data-skin="${k}"]`).click();
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  return document.querySelector('#office').innerHTML.toLowerCase().includes(want) ? Math.round(performance.now() - t0) : -1;
}, k);
const srv = async () => (await Bruce('/api/me')).me.prefSkin;
const settle = async k => { for (let i = 0; i < 40 && (await srv()) !== k; i++) await p.waitForTimeout(100); return srv(); };

console.log('弹窗不关，连续换皮肤');
await p.click('[data-vcskin]'); await p.waitForSelector('#vcPop');
const ms = [];
for (const k of ['nordic', 'walnut', 'loft', 'green']) { const t = await pick(k); ms.push(t); ok(t >= 0 && t < 500, `选「${k}」后画面立刻换成 ${k}（${t}ms）`); await p.waitForTimeout(250); }
ok(await p.$('#vcPop'), '换完皮肤弹窗还开着');
ok(await p.$eval('#vcPop .sw.on', e => e.dataset.skin) === 'green', '弹窗里勾选的是最后选的');
ok(await settle('green') === 'green', '服务器存的是最后一次（green）');

console.log('同一帧里连点三次');
await p.evaluate(() => ['cream', 'lemon', 'studio'].forEach(k => document.querySelector(`#vcPop [data-skin="${k}"]`).click()));
ok(await shows('studio'), '画面是最后点的 studio');
ok(await settle('studio') === 'studio', '服务器最后也是 studio');
await p.waitForTimeout(300); ok(await shows('studio'), '存盘完成后画面没被旧响应改回去');

console.log('服务器很慢：先换画面，再存');
await p.route('**/api/me/prefs', async r => { await new Promise(x => setTimeout(x, 1500)); await r.continue(); });
const tSlow = await pick('minimal'); ok(tSlow >= 0 && tSlow < 500, `服务器延迟 1.5s 时画面仍立刻换（${tSlow}ms）`);
const tSlow2 = await pick('walnut'); ok(tSlow2 >= 0, '等待中再换一次也立刻生效');
ok(await settle('walnut') === 'walnut', '慢服务器最终存的是 walnut');
await p.waitForTimeout(1700); ok(await shows('walnut'), '慢响应回来后画面仍是 walnut');
await p.unroute('**/api/me/prefs');

console.log('存盘失败：回到服务器上的皮肤');
await p.route('**/api/me/prefs', async r => { await new Promise(x => setTimeout(x, 400)); await r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: '保存失败' }) }); });
ok(await pick('loft') >= 0, '失败前也先立刻换上 loft');
await p.waitForFunction(() => document.querySelector('#toast.show'), null, { timeout: 5000 }).catch(() => {});
await p.waitForTimeout(200);
ok(await shows('walnut') && !(await shows('loft')), '失败后画面回到 walnut');
ok(await p.$eval('#vcPop .sw.on', e => e.dataset.skin) === 'walnut', '弹窗勾选也回到 walnut');
ok(await srv() === 'walnut', '服务器仍是 walnut');
await p.unroute('**/api/me/prefs');

console.log('刷新后保持');
await p.reload(); await p.waitForSelector('#viewCtl [data-vcskin]', { timeout: 15000 });
ok(await shows('walnut'), '刷新后仍是 walnut');
console.log(`  (换皮肤到画面生效：${ms.join(' / ')}ms)`);
await b.close();
console.log(fails ? `\n${fails} 项失败` : '\n全部通过'); process.exit(fails ? 1 : 0);
