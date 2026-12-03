// v0.14 回归：夜间（本机时间 22:00）连续换 3 个皮肤，弹窗一直开着、画面是最后选的。
// 两次选择之间故意触发后台重画（每分钟一次的办公室刷新、SSE 办公室变化）——以前这些重画会重建 #viewCtl，把弹窗丢掉。
// 真实鼠标点击（会触发弹窗外点关闭的 pointerdown 判断）。不截图。
// 用法：node skinnight.mjs http://127.0.0.1:PORT   （全新的临时数据库）
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed } from './seed.mjs';
const { BASE } = await testServer();
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const S = await seed(BASE); const { Bruce, Leo } = S.U, slug = S.o1.slug;
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies([{ name: Bruce.cookie.split('=')[0], value: Bruce.cookie.split('=').slice(1).join('='), url: BASE }]);
const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; });
const night = new Date(); night.setHours(22, 0, 0, 0);
await p.clock.install({ time: night });
await p.goto(`${BASE}/o/${slug}`); await p.waitForSelector('#viewCtl [data-vcskin]', { timeout: 15000 }); await p.waitForTimeout(800);
ok(await p.$eval('#office', e => e.dataset.daylight) === 'night', '本机时间 22:00 → 办公室是夜间');
const shows = k => p.evaluate(k => document.querySelector('#office').innerHTML.toLowerCase().includes(Scenes.THEMES[k].wallB[0].toLowerCase()), k);
const open = async () => !!(await p.$('#vcPop'));
const srv = async () => (await Bruce('/api/me')).me.prefSkin;
const settle = async k => { for (let i = 0; i < 40 && (await srv()) !== k; i++) await p.waitForTimeout(100); return srv(); };

console.log('夜间连续换 3 个皮肤，中间有后台重画');
await p.click('[data-vcskin]'); await p.waitForSelector('#vcPop');
const picks = ['nordic', 'walnut', 'loft'];
const between = [
  ['每分钟的办公室刷新', async () => { await p.clock.fastForward(61000); await p.waitForTimeout(1200); }],
  ['SSE 办公室变化（同事换工位）', async () => { await Leo(`/api/o/${slug}/desks/6/claim`, {}); await p.waitForTimeout(1500); }],
  ['', async () => {}],
];
for (let i = 0; i < picks.length; i++) {
  const k = picks[i];
  if (!(await open())) { ok(false, `选「${k}」前弹窗已经关了`); await p.click('[data-vcskin]'); }
  await p.click(`#vcPop [data-skin="${k}"]`); await p.waitForTimeout(300);
  ok(await open() && await shows(k), `选「${k}」：弹窗还开着，画面是 ${k}`);
  const [what, fn] = between[i];
  if (what) { await fn(); ok(await open(), `${what}之后弹窗还开着`); ok(await shows(k), `${what}之后画面仍是 ${k}`); }
}
ok(await p.$eval('#vcPop .sw.on', e => e.dataset.skin) === 'loft', '弹窗里勾选的是最后选的 loft');
ok(await settle('loft') === 'loft', '服务器存的是 loft');
ok(await p.$eval('#office', e => e.dataset.daylight) === 'night', '换完皮肤仍是夜间光照');

console.log('点弹窗外面仍会关闭');
// 办公室里一个真正的空白处（不是「今日状态」气泡、人物、设施等可点的东西）
const blank = await p.evaluate(() => { for (let y = 860; y > 120; y -= 20) for (let x = 40; x < 1400; x += 20) { const e = document.elementFromPoint(x, y); if (e && e.closest('#office') && !e.closest('.moodbar') && getComputedStyle(e).cursor !== 'pointer') return [x, y]; } return null; });
await p.mouse.click(blank[0], blank[1]); await p.waitForTimeout(200);
ok(!(await open()), '点办公室空白处弹窗关闭');
await p.click('[data-vcskin]'); ok(await open(), '再点皮肤按钮又能打开');
await p.click('[data-vcskin]'); await p.waitForTimeout(100); ok(!(await open()), '再点一次按钮关闭');

await b.close();
console.log(fails ? `\n${fails} 项失败` : '\n全部通过'); process.exit(fails ? 1 : 0);
