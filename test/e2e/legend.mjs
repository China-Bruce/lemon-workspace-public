// 左下角图例只剩「在线 / 离线 / 空位」（不再有「在语音中」和「右键（或点击）人物可以互动」）；
// 添加任务弹窗的加班选项文字「加班，可选18:00后」/「Overtime, after 18:00」。中 / 英 × 桌面 / 手机
// 用法：SHOT_DIR=/workspace node legend.mjs http://127.0.0.1:PORT（新空库）
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed } from './seed.mjs';
const { BASE } = await testServer();
const OUT = n => `${process.env.SHOT_DIR || '/tmp'}/${n}.png`;
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = await seed(BASE), slug = S.o1.slug;
const b = await chromium.launch();
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
const EXP = { 'zh-CN': ['在线', '离线', '空位'], 'en-US': ['Online', 'Offline', 'Free'] };
const OT = { 'zh-CN': '加班，可选18:00后', 'en-US': 'Overtime, after 18:00' };
for (const loc of ['zh-CN', 'en-US']) for (const mob of [false, true]) {
  const tag = `${loc.slice(0, 2)}-${mob ? 'mobile' : 'desktop'}`;
  const ctx = await b.newContext({ locale: loc, viewport: mob ? { width: 390, height: 844 } : { width: 1280, height: 800 }, isMobile: mob, hasTouch: mob, deviceScaleFactor: 2 });
  await ctx.addCookies([cookieOf(S.U.Bruce)]);
  const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; });
  await p.goto(`${BASE}/o/${slug}`); await p.waitForSelector('#legend span'); await sleep(600);
  const items = await p.$$eval('#legend span', a => a.filter(e => getComputedStyle(e).display !== 'none').map(e => e.textContent.trim()));
  const html = await p.$eval('#legend', e => e.textContent);
  ok(items.join('/') === EXP[loc].join('/'), `${tag} 图例：${items.join(' · ')}`);
  ok(!/语音|voice|右键|Right-click|可认领/i.test(html), `${tag} 没有「在语音中」/ 右键提示`);
  const lg = await p.$eval('#legend', e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  ok(lg.h > 0 && lg.h < 30, `${tag} 图例一行（高 ${lg.h.toFixed(0)}px）`);
  await p.screenshot({ path: OUT(`v07-legend-${tag}`), clip: { x: Math.max(0, lg.x - 16), y: Math.max(0, lg.y - 16), width: Math.min(lg.w + 32, mob ? 390 : 1280), height: lg.h + 32 } });
  if (!mob) {
    await p.screenshot({ path: OUT(`v07-legend-${tag}-full`) });
    await p.click('#ganttToggle'); await p.waitForSelector('#gantt [data-add]'); await sleep(400);
    await p.click('#gantt [data-add]'); await p.waitForSelector('#tOt');
    const t = await p.$eval('#tOt', e => e.closest('label').textContent.trim());
    ok(t === OT[loc], `${tag} 添加任务：「${t}」`);
    await sleep(300); await p.screenshot({ path: OUT(`v07-addtask-${tag}`) });
  }
  await ctx.close();
}
await b.close();
console.log(fails ? `\n${fails} 项失败` : '\n全部通过'); process.exit(fails ? 1 : 0);
