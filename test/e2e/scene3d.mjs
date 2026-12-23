// v0.30 3D 端到端测试：默认进 3D、2D/3D 切换、室内布局与皮肤颜色同步、日常活动（倒咖啡）、8 块长方形菜地、播种→浇水（水壶+湿润土壤）→收获回收
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';

const ok = (c, m) => { assert(c, m); console.log('  ✓', m); };

// FARM_TIME_SCALE=0.00035 => lettuce 3h = 3.78s (enough time to water before maturity!)
const { BASE } = await testServer({ env: { OFFICE_3D_SLUGS: '*', FARM_TIME_SCALE: '0.00035' } });
const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();

  const consoleErrors = [];
  const externalReqs = [];
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', e => consoleErrors.push(String(e)));
  page.on('request', req => {
    const u = req.url();
    if (/^https?:\/\//.test(u) && !u.startsWith(BASE)) externalReqs.push(u);
  });

  // 1. Register user & create a 12-person office
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  const setup = await page.evaluate(async () => {
    const post = (u, b) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
    const reg = await post('/api/register', { username: 'e2e3dv30', password: 'pass1234', avatar: 'a1', agree: true, email: 'e2e3dv30@example.com' });
    const off = await post('/api/offices', { name: '3D自习室v30', deskCount: 12 });
    const slug = off.office.slug;
    await post(`/api/o/${slug}/desks/1/claim`, {});
    return { slug, uid: reg.me.id, points: reg.me.points };
  });
  ok(!!setup.slug, `创建 12 人测试办公室 /o/${setup.slug} 并认领 1 号工位`);

  // 2. First visit to has3d office defaults straight into 3D mode!
  await page.goto(`${BASE}/o/${setup.slug}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#scene3dWrap canvas', { timeout: 15000 });
  await page.waitForFunction(() => window.Scene3D && window.Scene3D.getDebugState() && window.Scene3D.getDebugState().plotCount === 8, { timeout: 10000 });
  await page.waitForTimeout(400);

  const dbg0 = await page.evaluate(() => window.Scene3D.getDebugState());
  ok(dbg0.deskCount === 12 && dbg0.plotCount === 8 && dbg0.walkSpeed === 1.85, `首次进入默认打开 3D 模式：${dbg0.deskCount} 工位、${dbg0.plotCount} 块长方形菜地、正常步速 ${dbg0.walkSpeed} m/s`);

  // Switch to 2D and back to 3D
  await page.click('[data-mode3d="0"]');
  await page.waitForSelector('svg#office', { timeout: 5000 });
  ok(await page.locator('#scene3dWrap').isHidden(), '可自由切回 2D 界面');
  await page.click('[data-mode3d="1"]');
  await page.waitForSelector('#scene3dWrap canvas', { timeout: 10000 });
  await page.waitForFunction(() => window.Scene3D && window.Scene3D.getDebugState(), { timeout: 10000 });
  ok(true, '可自由切回 3D 界面');

  // 3. Switch skin in 3D mode and verify indoor 3D wall & floor colors match 2D Scenes.THEMES.walnut!
  const beforeWall = (await page.evaluate(() => window.Scene3D.getDebugState())).wallColor;
  await page.click('[data-vcskin]');
  await page.waitForSelector('#vcPop [data-skin="walnut"]', { timeout: 5000 });
  await page.click('#vcPop [data-skin="walnut"]');
  await page.waitForFunction(() => {
    const d = window.Scene3D && window.Scene3D.getDebugState();
    return d && d.skin === 'walnut' && d.wallColor === window.Scenes.THEMES.walnut.wallB[0];
  }, { timeout: 5000 });
  const afterSkin = await page.evaluate(() => window.Scene3D.getDebugState());
  ok(afterSkin.wallColor !== beforeWall && afterSkin.floorColor === '#8C6649', `切换「胡桃深木」皮肤后 3D 室内配色立即同步 2D（墙色 ${beforeWall} → ${afterSkin.wallColor}，地面 ${afterSkin.floorColor}）`);
  await page.click('[data-vcskin]'); // close skin popover

  // 4. Verify WebGL canvas renders non-blank
  const canvasStats = await page.evaluate(() => {
    const c = document.querySelector('#scene3dWrap canvas');
    const tmp = document.createElement('canvas');
    tmp.width = 64; tmp.height = 40;
    const g = tmp.getContext('2d');
    g.drawImage(c, 0, 0, 64, 40);
    const d = g.getImageData(0, 0, 64, 40).data;
    let minL = 255, maxL = 0, nonZero = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 0) nonZero++;
      const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
      if (l < minL) minL = l;
      if (l > maxL) maxL = l;
    }
    return { w: c.width, h: c.height, nonZero, spread: Math.round(maxL - minL) };
  });
  ok(canvasStats.nonZero > 1000 && canvasStats.spread > 30, `WebGL 画布渲染正常非空白（${canvasStats.w}x${canvasStats.h}，亮度跨度 ${canvasStats.spread}）`);

  // 5. Verify 2D indoor activity (pouring coffee) syncs into 3D character!
  await page.evaluate(async slug => {
    await fetch(`/api/o/${slug}/activity`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'coffee' }) });
  }, setup.slug);
  await page.waitForFunction(uid => {
    const s = window.Scene3D && window.Scene3D.getDebugState();
    return s && s.characters && s.characters[uid] && s.characters[uid].act === 'coffee';
  }, setup.uid, { timeout: 5000 });
  ok(true, '日常活动「倒咖啡」实时同步到 3D 人物并显示活动状态');

  // 6. Plant lettuce on plot #2 via autoBuy (100 → 80 pts)
  await page.evaluate(() => window.Scene3D.clickPlot(2));
  await page.waitForSelector('#farmPop [data-fp-plant="lettuce"]', { timeout: 5000 });
  await page.click('#farmPop [data-fp-plant="lettuce"]');
  await page.waitForFunction(uid => {
    const s = window.Scene3D && window.Scene3D.getDebugState();
    return s && s.characters && s.characters[uid] && s.characters[uid].state === 'walkToPlot';
  }, setup.uid, { timeout: 5000 });
  ok(true, '在 2 号长方形菜地购买并播种生菜，人物按自然步速走向菜地');

  // 7. Click growing plot #2 → click Water button → verify watering action, watering can, wet soil & reduced remaining time!
  const beforeWater = await page.evaluate(async slug => (await fetch(`/api/o/${slug}/farm`).then(r => r.json())).plots[1], setup.slug);
  await page.evaluate(() => window.Scene3D.clickPlot(2));
  await page.waitForSelector('#farmPop [data-fp-water="2"]', { timeout: 5000 });
  await page.click('#farmPop [data-fp-water="2"]');
  await page.waitForFunction(() => {
    const s = window.Scene3D && window.Scene3D.getDebugState();
    const p2 = s && s.plots && s.plots.find(p => p.plotId === 2);
    return p2 && p2.watered === true && p2.wetMat === true;
  }, { timeout: 5000 });
  const afterWater = await page.evaluate(async slug => {
    const [f, d] = await Promise.all([
      fetch(`/api/o/${slug}/farm`).then(r => r.json()),
      Promise.resolve(window.Scene3D.getDebugState()),
    ]);
    return { plot: f.plots[1], char: d.characters };
  }, setup.slug);
  ok(afterWater.plot.readyAt < beforeWater.readyAt && afterWater.plot.waterCount === 1, '浇水成功：剩余成熟时间缩短、土壤切换为湿润深色材质');
  ok(afterWater.char[setup.uid].action === 'water' && afterWater.char[setup.uid].wateringCan === true, '触发人物拎蓝色水壶浇水动画');

  // 8. Wait for plot #2 to mature, then click to harvest & verify +35 buyback points (80 → 115)
  for (let i = 0; i < 60; i++) {
    const m = await page.evaluate(async slug => (await fetch(`/api/o/${slug}/farm`).then(r => r.json())).plots[1].mature, setup.slug);
    if (m) break;
    await page.waitForTimeout(150);
  }
  await page.evaluate(() => window.Scene3D.clickPlot(2));

  for (let i = 0; i < 40; i++) {
    const c = await page.evaluate(async slug => (await fetch(`/api/o/${slug}/farm`).then(r => r.json())).plots[1].crop, setup.slug);
    if (c === null) break;
    await page.waitForTimeout(120);
  }

  const afterHarvest = await page.evaluate(async slug => (await fetch(`/api/o/${slug}/`).then(r => r.json())).me.points, setup.slug);
  ok(afterHarvest === 115, `成熟后采摘并由系统按固定价回收 +35 积分（80 → ${afterHarvest}）`);

  ok(consoleErrors.length === 0, `全程 0 控制台报错（实际：${consoleErrors.length}）`);
  ok(externalReqs.length === 0, `全程 0 外网/CDN 请求（实际：${externalReqs.length}）`);

  console.log('\n✓ v0.30 3D 端到端 Playwright 验证全部通过');
} finally {
  await browser.close();
}
