// v0.31 3D 端到端测试：人脸、鹦鹉收翅、白板图案、窗光、书柜防闪烁、右键人物动作菜单、底部控件不重叠、性能
// v0.30 3D 端到端测试：默认进 3D、2D/3D 切换、室内布局与皮肤颜色同步、日常活动（倒咖啡）、8 块长方形菜地、播种→浇水（水壶+湿润土壤）→收获回收
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';

const ok = (c, m) => { assert(c, m); console.log('  ✓', m); };

// FARM_TIME_SCALE=0.00035 => lettuce 3h = 3.78s (enough time to water before maturity!)
const testServerRef = testServer({ env: { OFFICE_3D_SLUGS: '*', FARM_TIME_SCALE: '0.00035' } });
const { BASE } = await testServerRef;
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
  ok(afterHarvest === 110, `成熟后采摘并由系统按固定价回收 +20 积分（90 → ${afterHarvest}）`);


  // ---------- v0.31 ----------
  const { DatabaseSync } = await import('node:sqlite');
  const srv = await testServerRef;
  if (srv.DB) new DatabaseSync(srv.DB).prepare('UPDATE users SET points = 5000').run();
  await page.evaluate(async slug => {
    const post = (u, b) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
    const shop = await fetch(`/api/o/${slug}/shop`).then(r => r.json());
    for (const s of ['f_water', 'f_sofa', 'f_meeting', 'f_bookshelf', 'f_whiteboard', 'pet_parrot']) {
      const it = shop.items.find(i => i.slug === s);
      if (it) await post(`/api/o/${slug}/shop/buy`, { itemId: it.id });
    }
  }, setup.slug);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#scene3dWrap canvas', { timeout: 15000 });
  await page.waitForTimeout(2500);
  let dbg = await page.evaluate(() => window.Scene3D.getDebugState());
  const face = dbg.characters[setup.uid].face || {};
  ok(face.shine === 2 && face.brow === 2 && face.nose === 1 && face.smile === 1, `3D 人物有清晰五官：眼睛高光 ${face.shine}、眉毛 ${face.brow}、鼻子 ${face.nose}、微笑 ${face.smile}`);
  ok(dbg.parrots.length >= 1, `办公室里有鹦鹉（${dbg.parrots.length} 只）`);
  let sawFolded = false, sawSpread = false;
  for (let i = 0; i < 120 && !(sawFolded && sawSpread); i++) {
    const ps = (await page.evaluate(() => window.Scene3D.getDebugState())).parrots;
    for (const q of ps) { if (q.mode === 'perch' && q.folded) sawFolded = true; if (q.mode === 'fly' && !q.folded) sawSpread = true; }
    await page.waitForTimeout(150);
  }
  ok(sawFolded, '鹦鹉停靠时翅膀向后收拢');
  ok(sawSpread, '鹦鹉飞行时翅膀展开');
  dbg = await page.evaluate(() => window.Scene3D.getDebugState());
  ok(dbg.room.whiteboard && dbg.room.whiteboard.art, '墙上白板贴有与 2D 一致的图案纹理');
  ok(dbg.room.sunlight.length > 0 && dbg.room.sunlight.every(s => s.visible && s.opacity > 0.1), `白天窗外阳光照进室内（${dbg.room.sunlight.length} 扇窗）`);
  await page.evaluate(() => window.Scene3D.update({ hour: 23 }));
  const night = (await page.evaluate(() => window.Scene3D.getDebugState())).room.sunlight;
  ok(night.every(s => !s.visible), '夜里窗光隐藏');
  await page.evaluate(() => window.Scene3D.update({ hour: new Date().getHours() }));
  const bs = dbg.room.bookshelf;
  ok(bs && bs.offset >= 0.03 && bs.coplanar === 0, `书柜离墙 ${bs && bs.offset}m，部件之间没有共面重叠（${bs && bs.coplanar}）`);

  // 右键 3D 人物 → 动作菜单 → 倒咖啡
  await page.evaluate(async slug => { await fetch(`/api/o/${slug}/activity`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'return' }) }); }, setup.slug);
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.Scene3D.focus('indoor'));
  await page.waitForTimeout(1200);
  const meScreen = async () => (await page.evaluate(() => window.Scene3D.getDebugState())).characters[setup.uid];
  let c0 = await meScreen();
  const prevented = await page.evaluate(([x, y]) => { const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2 }); document.elementFromPoint(x, y).dispatchEvent(e); return e.defaultPrevented; }, [c0.screen.x, c0.screen.y]);
  await page.mouse.click(c0.screen.x, c0.screen.y, { button: 'right' });
  await page.waitForSelector('#ctx', { timeout: 5000 });
  const menuActs = await page.evaluate(() => [...document.querySelectorAll('#ctx [data-act]')].map(b => b.dataset.act));
  ok(prevented && menuActs.includes('coffee'), `右键 3D 人物：阻止浏览器菜单并弹出人物动作菜单（${menuActs.join('/')}）`);
  const actResp = page.waitForResponse(r => r.url().includes('/activity') && r.request().method() === 'POST', { timeout: 5000 });
  await page.click('#ctx [data-act="coffee"]');
  const ar = await actResp;
  ok(ar.status() === 200, `菜单「倒咖啡」调用活动接口成功（HTTP ${ar.status()}）`);
  let moved = false, sawCoffee = false;
  for (let i = 0; i < 20; i++) {
    const c = await meScreen();
    if (c.act === 'coffee') sawCoffee = true;
    if (Math.hypot(c.pos.x - c0.pos.x, c.pos.z - c0.pos.z) > 0.3) { moved = true; break; }
    await page.waitForTimeout(150);
  }
  ok(sawCoffee && moved, '3D 人物立刻起身去倒咖啡（离开工位走动）');

  // 性能：像素比上限、切回 2D 后动画循环停止
  const pr = await page.evaluate(() => { const c = document.querySelector('#scene3dWrap canvas'); return { pr: window.devicePixelRatio, w: c.width, css: c.getBoundingClientRect().width }; });
  ok(pr.w <= Math.ceil(pr.css * 1.5) + 1, `3D 像素比上限 1.5（画布 ${pr.w}px / CSS ${pr.css.toFixed(0)}px）`);
  await page.click('[data-mode3d="0"]');
  await page.waitForTimeout(600);
  ok(await page.evaluate(() => !window.Scene3D.getDebugState()), '切回 2D 后 3D 场景卸载，动画循环停止');
  await page.click('[data-mode3d="1"]');
  await page.waitForSelector('#scene3dWrap canvas', { timeout: 10000 });
  await page.waitForTimeout(1200);

  // 底部控件不重叠：桌面 1440 / 1280 / 1024，手机 390 / 375，2D 与 3D，聊天栏展开与收起
  const storage = await ctx.storageState();
  const overlapCheck = () => {
    const sels = ['#viewCtl', '#voiceDock', '#legend', '#zoomCtl', '#chatTab', '#chatCol'];
    const vis = el => el && !el.hidden && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden' && +getComputedStyle(el).opacity > 0.05;
    const boxes = [];
    for (const s of sels) {
      const el = document.querySelector(s);
      if (s === '#chatCol' && !document.querySelector('#officeView').classList.contains('chat-open')) continue;
      if (!vis(el)) continue;
      if (s === '#viewCtl') { for (const ch of el.children) if (vis(ch) && ch.id !== 'vcPop') boxes.push({ id: s + '>' + (ch.className || ch.tagName), r: ch.getBoundingClientRect() }); }
      else boxes.push({ id: s, r: el.getBoundingClientRect() });
    }
    const bad = [];
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i].r, b = boxes[j].r;
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ox > 1 && oy > 1) bad.push(`${boxes[i].id}<>${boxes[j].id}`);
    }
    for (const b of boxes) if (b.r.left < -1 || b.r.right > innerWidth + 1) bad.push(`${b.id} 超出屏幕`);
    return bad;
  };
  const overlapFails = [];
  let combos = 0;
  for (const [w, h] of [[1440, 900], [1280, 800], [1024, 768], [390, 844], [375, 667]]) {
    for (const mode of ['3d', '2d']) {
      for (const chat of ['open', 'closed']) {
        const c2 = await browser.newContext({ viewport: { width: w, height: h }, storageState: storage, hasTouch: w < 500 });
        const p2 = await c2.newPage();
        await p2.goto(`${BASE}/o/${setup.slug}`, { waitUntil: 'networkidle' });
        await p2.waitForTimeout(1600);
        if (mode === '2d') { await p2.click('[data-mode3d="0"]'); await p2.waitForTimeout(900); }
        const open = await p2.evaluate(() => document.querySelector('#officeView').classList.contains('chat-open'));
        if (chat === 'closed' && open) { await p2.click('#chatClose'); await p2.waitForTimeout(700); }
        if (chat === 'open' && !open && await p2.locator('#chatTab').isVisible()) { await p2.click('#chatTab'); await p2.waitForTimeout(700); }
        await p2.waitForTimeout(300);
        const bad = await p2.evaluate(overlapCheck);
        combos++;
        if (bad.length) overlapFails.push(`${w}x${h} ${mode} chat-${chat}: ${bad.join(', ')}`);
        await c2.close();
      }
    }
  }
  ok(overlapFails.length === 0, `${combos} 种组合下底部 / 浮动控件互不重叠${overlapFails.length ? '：' + overlapFails.join('；') : ''}`);


  // ---------- v0.32 ----------
  // 上传头像照片后，3D 脸上也不贴照片，仍然显示五官；头部不转向镜头
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwADecGA/n8/K3kBBQEAAAAfFcSJAAAAUk5ErkJggg==', 'base64');
  const upPhoto = await page.evaluate(async b64 => {
    const bin = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0));
    const r = await fetch('/api/me/photo', { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: bin });
    return r.status;
  }, png.toString('base64'));
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#scene3dWrap canvas', { timeout: 15000 });
  await page.waitForTimeout(2500);
  const photoState = await page.evaluate(async () => (await fetch('/api/me').then(r => r.json())).me.photo);
  const f2 = (await page.evaluate(() => window.Scene3D.getDebugState())).characters;
  const anyPhoto = Object.values(f2).some(c => c.face && c.face.photo);
  const allFaces = Object.values(f2).every(c => c.face && c.face.shine === 2 && c.face.nose === 1 && c.face.smile === 1);
  const headsStraight = Object.values(f2).every(c => Math.abs(c.headYaw || 0) < 0.01);
  ok(upPhoto === 200 && photoState && !anyPhoto && allFaces, '上传头像照片后 3D 人物脸上没有照片贴纸，仍然显示眼睛、鼻子、微笑');
  ok(headsStraight, '3D 人物头部不转向镜头，顺着身体朝向（headYaw = 0）');

  // 种子商店：6 种作物，回收价都不超过 100
  await page.click('#actions [data-act="shop"]');
  await page.waitForSelector('.cats button[data-cat="seed"]', { timeout: 5000 });
  await page.click('.cats button[data-cat="seed"]');
  await page.waitForSelector('.good.is-seed', { timeout: 5000 });
  const seedCards = await page.evaluate(() => [...document.querySelectorAll('.good.is-seed')].map(g => ({ name: g.querySelector('.nm').textContent.trim(), ds: g.querySelector('.ds').textContent })));
  const farmCrops = await page.evaluate(async slug => (await fetch('/api/o/' + slug + '/farm').then(r => r.json())).crops, setup.slug);
  ok(seedCards.length === 6 && ['玉米', '茄子'].every(n => seedCards.some(c => c.name === n)), '种子商店显示 6 种作物，包括玉米和茄子：' + seedCards.map(c => c.name).join('、'));
  ok(farmCrops.every(c => c.sellPrice <= 100), '所有作物回收价 ≤ 100（' + farmCrops.map(c => c.name + c.sellPrice).join('、') + '）');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);

  // 另一个成员来摘我成熟的菜
  const ctxB = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const pb = await ctxB.newPage();
  const bErrors = [];
  pb.on('console', m => { if (m.type() === 'error') bErrors.push(m.text() + ' ' + ((m.location() || {}).url || '')); });
  pb.on('pageerror', e => bErrors.push(String(e)));
  await pb.goto(BASE, { waitUntil: 'domcontentloaded' });
  const invite = await page.evaluate(async slug => (await fetch('/api/o/' + slug).then(r => r.json())).office.inviteCode, setup.slug);
  const bUser = await pb.evaluate(async code => {
    const post = (u, b) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
    const reg = await post('/api/register', { username: 'e2e3dv32b', password: 'pass1234', avatar: 'a2', agree: true, email: 'e2e3dv32b@example.com' });
    const j = await post('/api/join', { code });
    return { uid: reg.me.id, join: j };
  }, invite);
  await page.evaluate(async slug => { await fetch('/api/o/' + slug + '/farm/plant', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plotId: 4, crop: 'tomato', autoBuy: true }) }); }, setup.slug);
  const aBefore = await page.evaluate(async () => (await fetch('/api/me').then(r => r.json())).me.points);
  await pb.goto(BASE + '/o/' + setup.slug, { waitUntil: 'networkidle' });
  await pb.waitForSelector('#scene3dWrap canvas', { timeout: 15000 });
  await pb.waitForTimeout(1500);
  // 未成熟时不能摘
  const earlyB = await pb.evaluate(async slug => (await fetch('/api/o/' + slug + '/farm/harvest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plotId: 4 }) })).status, setup.slug);
  ok(earlyB === 400, '别人种的菜没成熟时不能摘（HTTP ' + earlyB + '）');
  for (let i = 0; i < 200; i++) {
    const m = await pb.evaluate(async slug => (await fetch('/api/o/' + slug + '/farm').then(r => r.json())).plots[3].mature, setup.slug);
    if (m) break;
    await pb.waitForTimeout(200);
  }
  await pb.evaluate(() => window.Scene3D.clickPlot(4));
  await pb.waitForSelector('#farmPop [data-fp-harvest="4"]', { timeout: 5000 });
  const helpTxt = await pb.$eval('#farmPop [data-fp-harvest="4"]', b => b.textContent);
  ok(/帮摘/.test(helpTxt) && /\+12/.test(helpTxt), '别人成熟的菜地弹出「' + helpTxt.trim() + '」按钮');
  const bBefore = await pb.evaluate(async () => (await fetch('/api/me').then(r => r.json())).me.points);
  await pb.click('#farmPop [data-fp-harvest="4"]');
  let bent = false;
  for (let i = 0; i < 60; i++) {
    const c = (await pb.evaluate(() => window.Scene3D.getDebugState())).characters[bUser.uid];
    if (c && (c.state === 'walkToPlot' || c.state === 'bendHarvest')) bent = true;
    const crop = await pb.evaluate(async slug => (await fetch('/api/o/' + slug + '/farm').then(r => r.json())).plots[3].crop, setup.slug);
    if (crop === null && bent) break;
    await pb.waitForTimeout(120);
  }
  const bAfter = await pb.evaluate(async () => (await fetch('/api/me').then(r => r.json())).me.points);
  let aAfter = aBefore;
  for (let i = 0; i < 30; i++) {
    aAfter = await page.evaluate(async () => (await fetch('/api/me').then(r => r.json())).me.points);
    if (aAfter !== aBefore) break;
    await page.waitForTimeout(150);
  }
  const cleared = await pb.evaluate(async slug => (await fetch('/api/o/' + slug + '/farm').then(r => r.json())).plots[3].crop, setup.slug);
  ok(cleared === null && bAfter === bBefore + 12, 'B 摘了 A 成熟的番茄：菜地清空，B 得到净收益一半 +12（' + bBefore + ' → ' + bAfter + '）');
  ok(aAfter === aBefore + 42, '种植者 A 收到成本 + 一半收益 +42（' + aBefore + ' → ' + aAfter + '）');
  ok(bent, 'B 的 3D 人物走过去弯腰采摘');
  const bReal = bErrors.filter(e => !/status of 400/.test(e) || !/farm\/harvest/.test(e));
  bErrors.length = 0; bErrors.push(...bReal);
  ok(bErrors.length === 0, 'B 端 0 控制台报错（实际：' + bErrors.length + ' ' + bErrors.join(' | ') + '）');
  await ctxB.close();

  ok(consoleErrors.length === 0, `全程 0 控制台报错（实际：${consoleErrors.length}）`);
  ok(externalReqs.length === 0, `全程 0 外网/CDN 请求（实际：${externalReqs.length}）`);

  console.log('\n✓ v0.32 3D 端到端 Playwright 验证全部通过');
} finally {
  await browser.close();
}
