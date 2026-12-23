// 3D 自习室 + 16 块室外公共菜地 + 人物走动弯腰种菜/采摘 Playwright 端到端测试
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';

const ok = (c, m) => { assert(c, m); console.log('  ✓', m); };

// Start temp server with 3D enabled for all test offices and fast growth (lettuce ~1.3s)
process.env.OFFICE_3D_SLUGS = '*';
process.env.FARM_TIME_SCALE = '0.00012';

const { BASE } = await testServer({ env: { OFFICE_3D_SLUGS: '*', FARM_TIME_SCALE: '0.00012' } });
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

  // 1. Register user & create a 12-person office via API in browser context
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  const setup = await page.evaluate(async () => {
    const post = (u, b) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
    const reg = await post('/api/register', { username: 'e2e3d', password: 'pass1234', avatar: 'a1', agree: true, email: 'e2e3d@example.com' });
    const off = await post('/api/offices', { name: '3D自习室测试', deskCount: 12 });
    const slug = off.office.slug;
    await post(`/api/o/${slug}/desks/1/claim`, {});
    return { slug, uid: reg.me.id, points: reg.me.points };
  });
  ok(!!setup.slug, `创建测试办公室 /o/${setup.slug} 并认领 1 号工位（初始积分 ${setup.points}）`);

  // 2. Open office in default 2D mode
  await page.goto(`${BASE}/o/${setup.slug}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#office svg, svg#office', { timeout: 10000 });
  const has3dToggle = await page.locator('[data-mode3d="1"]').isVisible();
  ok(has3dToggle, '2D 模式下正常加载且显示 2D/3D 切换按钮');
  ok(consoleErrors.length === 0, '2D 模式 0 控制台报错');

  // 3. Switch to 3D mode
  await page.click('[data-mode3d="1"]');
  await page.waitForSelector('#scene3dWrap canvas', { timeout: 15000 });
  await page.waitForFunction(() => window.Scene3D && window.Scene3D.getDebugState() && window.Scene3D.getDebugState().plotCount === 16, { timeout: 10000 });
  await page.waitForTimeout(450);

  const dbg0 = await page.evaluate(() => window.Scene3D.getDebugState());
  ok(dbg0.deskCount === 12 && dbg0.plotCount === 16 && dbg0.characterCount >= 1, `3D 场景挂载完成：${dbg0.deskCount} 工位、${dbg0.plotCount} 块菜地、${dbg0.characterCount} 人物`);

  // Verify WebGL canvas is non-blank (sampled pixels have color variation)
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
  ok(canvasStats.nonZero > 1000 && canvasStats.spread > 35, `WebGL 画布渲染正常非空白（${canvasStats.w}x${canvasStats.h}，亮度跨度 ${canvasStats.spread}）`);

  // Verify camera controls work (camera preset + mouse drag)
  await page.click('[data-cam3d="garden"]');
  await page.waitForTimeout(700);
  const dbgGarden = await page.evaluate(() => window.Scene3D.getDebugState());
  ok(dbgGarden.cameraPos[0] !== dbg0.cameraPos[0] || dbgGarden.target[0] !== dbg0.target[0], `视角切换生效：${dbg0.cameraPos} → ${dbgGarden.cameraPos}`);

  // 4. Buy a lettuce seed from Shop ('种子' tab)
  await page.click('[data-act="shop"]');
  await page.waitForSelector('.cats button[data-cat="seed"]', { timeout: 5000 });
  await page.click('.cats button[data-cat="seed"]');
  await page.waitForSelector('[data-buy-seed="lettuce"]', { timeout: 5000 });
  await page.click('[data-buy-seed="lettuce"]');
  await page.waitForFunction(() => document.querySelector('#shopBal')?.textContent === '80', { timeout: 5000 });
  ok(true, '在商店「种子」分类成功购买生菜种子（积分 100 → 80）');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // 5. Click empty plot #3 → plant lettuce → verify walk + bend-down planting state
  await page.evaluate(() => window.Scene3D.clickPlot(3));
  await page.waitForSelector('#farmPop [data-fp-plant="lettuce"]', { timeout: 5000 });
  await page.click('#farmPop [data-fp-plant="lettuce"]');

  // Poll character state to observe walkToPlot and bendPlant with torsoPitch > 0.35
  let sawWalk = false, sawBendPlant = false, maxPitch = 0;
  for (let i = 0; i < 120; i++) {
    const cs = await page.evaluate(uid => {
      const s = window.Scene3D.getDebugState();
      return s && s.characters && s.characters[uid];
    }, setup.uid);
    if (cs) {
      if (cs.state === 'walkToPlot') sawWalk = true;
      if (cs.state === 'bendPlant') sawBendPlant = true;
      if (cs.torsoPitch > maxPitch) maxPitch = cs.torsoPitch;
      if (sawWalk && sawBendPlant && maxPitch > 0.4) break;
    }
    await page.waitForTimeout(120);
  }
  ok(sawWalk, '播种后人物起身并走向室外菜地（walkToPlot）');
  ok(sawBendPlant && maxPitch > 0.4, `人物到达菜地后执行弯腰播种动画（bendPlant，最大弯腰倾角 ${maxPitch} rad）`);

  // 6. Reload page and verify 3D mode & planted plot #3 persist
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#scene3dWrap canvas', { timeout: 15000 });
  await page.waitForFunction(() => window.Scene3D && window.Scene3D.getDebugState(), { timeout: 10000 });
  const persisted = await page.evaluate(async slug => {
    const f = await fetch(`/api/o/${slug}/farm`).then(r => r.json());
    return f.plots[2];
  }, setup.slug);
  ok(persisted && persisted.crop === 'lettuce', '刷新页面后自动保持 3D 模式且 3 号菜地作物持久化');

  // 7. Wait until plot #3 matures, then click plot #3 to harvest + system buyback (+35 pts)
  await page.waitForFunction(async slug => {
    const f = await fetch(`/api/o/${slug}/farm`).then(r => r.json());
    return f.plots[2] && f.plots[2].mature === true;
  }, setup.slug, { timeout: 8000 });
  // Trigger a refresh so client state knows it's mature, then click plot #3
  await page.waitForTimeout(500);
  await page.evaluate(() => window.Scene3D.clickPlot(3));

  let sawHarvestWalk = false;
  for (let i = 0; i < 40; i++) {
    const cs = await page.evaluate(uid => {
      const s = window.Scene3D.getDebugState();
      return s && s.characters && s.characters[uid];
    }, setup.uid);
    if (cs && (cs.state === 'walkToPlot' || cs.state === 'bendHarvest') && cs.action === 'harvest') {
      sawHarvestWalk = true;
      break;
    }
    await page.waitForTimeout(100);
  }
  ok(sawHarvestWalk, '点击成熟菜地触发人物走去弯腰采摘动画');

  const afterHarvest = await page.evaluate(async slug => {
    const [o, f] = await Promise.all([
      fetch(`/api/o/${slug}/`).then(r => r.json()),
      fetch(`/api/o/${slug}/farm`).then(r => r.json()),
    ]);
    return { points: o.me.points, plot3: f.plots[2] };
  }, setup.slug);
  ok(afterHarvest.points === 115, `收获后系统固定价回收 +35 积分入账（80 → ${afterHarvest.points}）`);
  ok(afterHarvest.plot3.crop === null, '收获后 3 号菜地恢复空地');

  // 8. Switch back to 2D cleanly
  await page.click('[data-mode3d="0"]');
  await page.waitForSelector('svg#office', { timeout: 5000 });
  ok(consoleErrors.length === 0, `全程 0 控制台报错（实际：${consoleErrors.length}）`);
  ok(externalReqs.length === 0, `全程 0 外网/CDN 请求（实际：${externalReqs.length}）`);

  console.log('\n✓ 3D 端到端 Playwright 验证全部通过');
} finally {
  await browser.close();
  
}
