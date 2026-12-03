// v0.15 回归：手机上「创建办公室」选完房间后看不到「创建并进入」按钮。
// 原因：手机版顶栏菜单的样式写成了通用的 .actions（应该只给顶栏 #actions），所有弹窗里的 .actions 按钮行在 ≤760px 时都被隐藏（visibility:hidden + position:fixed）。
// 另外弹窗底部按钮现在吸底（.m-ft，position:sticky）：内容比屏幕高时也一直看得到。
// 检查：竖屏 / 横屏 / 小屏 / 桌面矮窗口 × 创建办公室（换工位数、选最后一个房间、错误提示可见、真的创建成功）、加入办公室、办公室设置（选场景后「保存设置」）、
// 桌面上内容放得下时不出现分隔阴影、手机顶栏菜单（#actions）照常展开 / 收起。不截图（SHOT_DIR= 时截图）。
// 用法：node modalfoot.mjs http://127.0.0.1:PORT   （全新的临时数据库）
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed } from './seed.mjs';
const { BASE } = await testServer();
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = await seed(BASE); const { Bruce } = S.U, slug = S.o1.slug;
const b = await chromium.launch();
const VPS = [[375, 667, '竖屏 375×667'], [390, 844, '竖屏 390×844'], [360, 740, '竖屏 360×740'], [320, 568, '小屏 320×568'], [667, 375, '横屏 667×375'], [844, 390, '横屏 844×390'], [1440, 900, '桌面 1440×900'], [1280, 600, '桌面矮窗口 1280×600']];
// 按钮真的能点到：可见、不透明、在视口和弹窗里、中心点最上层就是它
const reach = (p, sel) => p.evaluate(sel => {
  const e = document.querySelector(sel); if (!e) return 'missing';
  for (let x = e; x && x !== document.body; x = x.parentElement) { const cs = getComputedStyle(x); if (cs.visibility === 'hidden' || +cs.opacity < 0.99 || cs.display === 'none') return 'hidden by ' + (x.id || x.className); }
  const r = e.getBoundingClientRect(), m = e.closest('.modal').getBoundingClientRect();
  if (r.width < 20 || r.height < 20) return 'too small';
  if (r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth) return `outside viewport ${JSON.stringify([r.left, r.top, r.right, r.bottom].map(Math.round))}`;
  if (r.top < m.top - 1 || r.bottom > m.bottom + 1) return 'outside modal';
  const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return t && (t === e || e.contains(t)) ? 'ok' : 'covered by ' + (t ? t.id || t.className : 'nothing');
}, sel);
const shot = async (p, n) => { if (process.env.SHOT_DIR) await p.screenshot({ path: `${process.env.SHOT_DIR}/modalfoot-${n}.png` }); };
let created = 0;
for (const [w, h, label] of VPS) {
  console.log(label);
  const mob = w < 900;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: mob, isMobile: mob, deviceScaleFactor: mob ? 2 : 1 });
  await ctx.addCookies([{ name: Bruce.cookie.split('=')[0], value: Bruce.cookie.split('=').slice(1).join('='), url: BASE }]);
  const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; });
  await p.goto(`${BASE}/o/${slug}`); await p.waitForSelector('.person'); await sleep(500);
  // 创建办公室
  await p.click('.office-switch'); await sleep(200); await p.click('[data-a=create]'); await p.waitForSelector('#coGo'); await sleep(350);
  ok(await reach(p, '#coGo') === 'ok', `创建办公室：打开就能点到「创建并进入」（${await reach(p, '#coGo')}）`);
  for (const n of [1, 8, 12, 6]) {
    await p.click(`#coN [data-n="${n}"]`); await sleep(150);
    const last = (await p.$$('#coScenes [data-sc]')).pop(); await last.scrollIntoViewIfNeeded(); await last.click(); await sleep(200);
    const on = await p.$eval('#coScenes .sc.on', e => e.dataset.sc) === await last.getAttribute('data-sc');
    const r = await reach(p, '#coGo');
    ok(on && r === 'ok', `${n} 个工位、选最后一个房间之后「创建并进入」点得到（${r}）`);
  }
  await p.$eval('.modal', m => { m.scrollTop = 0; }); await sleep(250);
  const over = await p.evaluate(() => { const m = document.querySelector('.modal'); return { over: m.classList.contains('m-over'), scroll: m.scrollHeight > m.clientHeight + 2 }; });
  if (over.scroll) {
    ok(over.over, '内容比弹窗高：吸底栏上有分隔阴影');
    await p.$eval('.modal', m => { m.scrollTop = m.scrollHeight; }); await sleep(250);
    ok(!(await p.$eval('.modal', m => m.classList.contains('m-over'))), '滚到底以后分隔阴影去掉');
    const gap = await p.evaluate(() => { const m = document.querySelector('.modal').getBoundingClientRect(), f = document.querySelector('.m-ft').getBoundingClientRect(); return Math.round(m.bottom - f.bottom); });
    ok(Math.abs(gap) <= 1, `滚到底时吸底栏贴着弹窗底边，底下没有空白（差 ${gap}px）`);
  } else ok(!over.over, '内容放得下：没有分隔阴影（和原来一样）');
  await shot(p, `create-${w}x${h}`);
  // 不填名称直接点：错误提示要看得到（和按钮一起在吸底栏里）
  await p.fill('#coName', ''); await p.click('#coGo'); await sleep(400);
  const err = await p.evaluate(() => { const e = document.querySelector('#coErr'), r = e.getBoundingClientRect(); return { t: e.textContent, vis: r.top >= 0 && r.bottom <= innerHeight && r.height > 0, inFt: !!e.closest('.m-ft') }; });
  ok(err.t && err.vis && err.inFt, `名称为空：错误提示「${err.t}」就在按钮上方看得到`);
  if (w === 375 || w === 667) {
    await p.fill('#coName', `手机测试${++created}`); await p.click('#coGo');
    await p.waitForURL(/\/o\//, { timeout: 8000 }).catch(() => {}); await sleep(800);
    const st = await p.evaluate(() => (document.querySelector('.office-switch') || {}).textContent || '');
    ok(st.includes(`手机测试${created}`), `点「创建并进入」真的创建了办公室并进去了（${st.trim().slice(0, 30)}）`);
    await p.goto(`${BASE}/o/${slug}`); await p.waitForSelector('.person'); await sleep(400);
  } else { await p.click('.modal .close'); await sleep(300); }
  // 加入办公室
  await p.click('.office-switch'); await sleep(200); await p.click('[data-a=join]'); await p.waitForSelector('#jnGo'); await sleep(350);
  ok(await reach(p, '#jnGo') === 'ok', `加入办公室：「加入」点得到（${await reach(p, '#jnGo')}）`);
  await p.click('.modal .close'); await sleep(300);
  // 办公室设置：换场景后「保存设置」
  await p.evaluate(() => __app.officeSettings()); await p.waitForSelector('#osSave'); await sleep(400);
  await p.click('#osN [data-n="8"]'); await sleep(200);
  const sc = (await p.$$('#osScenes [data-sc]')).pop(); await sc.scrollIntoViewIfNeeded(); await sc.click(); await sleep(250);
  ok(await reach(p, '#osSave') === 'ok', `办公室设置：选完场景「保存设置」点得到（${await reach(p, '#osSave')}）`);
  await shot(p, `settings-${w}x${h}`);
  await p.click('#osCancel'); await sleep(300);
  // 手机顶栏菜单照常工作（以前那条 .actions 样式本来就是给它的）
  if (w <= 760) {
    const vis = () => p.$eval('#actions', e => getComputedStyle(e).visibility);
    ok(await vis() === 'hidden', '顶栏菜单默认收起');
    await p.tap('#menuBtn'); await sleep(300);
    const r = await p.$eval('#actions', e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return { v: cs.visibility, pos: cs.position, top: Math.round(r.top) }; });
    ok(r.v === 'visible' && r.pos === 'fixed' && r.top >= 50, `点菜单按钮：顶栏菜单展开（${JSON.stringify(r)}）`);
    await p.tap('#menuBtn'); await sleep(300);
    ok(await vis() === 'hidden', '再点一次收起');
  }
  await ctx.close();
}
await b.close();
console.log(fails ? `\n${fails} 项失败` : '\nmodalfoot 全部通过'); process.exit(fails ? 1 : 0);
