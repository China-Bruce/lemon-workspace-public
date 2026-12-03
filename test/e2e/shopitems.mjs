// Lemon Workspace：商店扩充（每类 ≥ 8 件）的自动检查
// 1) 接口每类 ≥ 8 件，每件都有图标 / 英文翻译；图标不出 64×64 画框
// 2) 物品图（icons-more.js）按需加载：落地页、普通办公室都不下载，打开商店才加载；同事摆了新物品时办公室会补加载
// 3) 34 个布局 × 斜视 / 正面 × 白天 / 夜间 × 皮肤，全部设施（含新的落地灯、空气净化器）都摆上：
//    占地不压其它家具 / 座位 / 活动点，路线连通；画面上不压任何人的头和名牌
// 4) 第一人称桌面视角摆满新装饰不报错，新物件都画出来了
// 5) 每段新音乐都能播放（全部 Web Audio 实时合成，不用音频文件）
// 用法：node shopitems.mjs http://127.0.0.1:PORT（全新的临时数据库）
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed } from './seed.mjs';
const { BASE } = await testServer();
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = await seed(BASE), U = S.U, slug = S.o1.slug;
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
const get = async (path, u) => (await fetch(BASE + path, { headers: u ? { cookie: u.cookie } : {} })).json();
const post = async (path, u, body) => { const r = await fetch(BASE + path, { method: 'POST', headers: { cookie: u.cookie, 'content-type': 'application/json' }, body: JSON.stringify(body || {}) }); return { status: r.status, j: await r.json().catch(() => ({})) }; };

console.log('1. 商品数量 / 图标 / 翻译');
const shop = await get(`/api/o/${slug}/shop`, U.Bruce);
const items = shop.items || shop;
const CATS = ['facility', 'plant', 'flower', 'lamp', 'frame', 'cup', 'music', 'pet'];
const by = Object.fromEntries(CATS.map(c => [c, items.filter(i => i.category === c)]));
for (const c of CATS) ok(by[c].length >= 8, `${c}：${by[c].length} 件`);
ok(items.every(i => i.price > 0 && (i.price <= 200 || i.slug === 'f_foosball')), '价格都在 1–200 积分之间（桌上足球机除外）');
const fz = items.find(i => i.slug === 'f_foosball');
ok(fz && fz.category === 'facility' && fz.price === 400, '桌上足球机：公共设施，400 积分');
ok(items.every(i => i.description), '每件商品都有说明');

const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
async function page(user, path, locale = 'zh-CN') {
  const ctx = await b.newContext({ locale, viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('ckHint', '1'); } catch {} });
  if (user) await ctx.addCookies([cookieOf(user)]);
  const p = await ctx.newPage(); p.reqs = []; p.on('request', r => p.reqs.push(r.url()));
  p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; });
  await p.goto(BASE + path); return p;
}
const ART = u => /\/js\/icons-more(\.[0-9a-f]{8})?\.js/.test(u);

console.log('2. 物品图按需加载');
{ const p = await page(null, '/'); await sleep(800); ok(!p.reqs.some(ART), '落地页不下载 icons-more.js'); await p.context().close(); }
const bruce = await page(U.Bruce, `/o/${slug}`);
await bruce.waitForSelector('.person'); await sleep(800);
ok(!bruce.reqs.some(ART), '办公室（没人用新物品时）不下载 icons-more.js');
await bruce.click('[data-act="shop"]'); await bruce.waitForSelector('.goods .good'); await sleep(400);
ok(bruce.reqs.some(ART), '打开商店才加载 icons-more.js');
const chk = await bruce.evaluate(slugs => {
  const out = { missing: [], outside: [] };
  document.body.insertAdjacentHTML('beforeend', '<div id="icoTest" style="position:fixed;left:0;top:0;width:64px;height:64px"></div>');
  const box = document.getElementById('icoTest');
  for (const s of slugs) {
    if (!Icons.has(s)) { out.missing.push(s); continue; }
    box.innerHTML = Icons.item(s); const svg = box.querySelector('svg');
    if (!svg) { out.missing.push(s); continue; }
    svg.setAttribute('width', 64); svg.setAttribute('height', 64);
    const bb = svg.getBBox(), vb = svg.viewBox.baseVal;
    if (bb.x < vb.x - 0.5 || bb.y < vb.y - 0.5 || bb.x + bb.width > vb.x + vb.width + 0.5 || bb.y + bb.height > vb.y + vb.height + 0.5) out.outside.push(s);
  }
  box.remove(); return out;
}, items.filter(i => i.category !== 'facility').map(i => i.slug));
ok(!chk.missing.length, '每件装饰 / 音乐都有图标' + (chk.missing.length ? '：缺 ' + chk.missing.join(',') : ''));
ok(!chk.outside.length, '图标都在画框里' + (chk.outside.length ? '：出框 ' + chk.outside.join(',') : ''));
{ const raw = (await import('fs')).readFileSync(new URL('../../public/js/i18n-en.js', import.meta.url), 'utf8');
  const keys = new Set(raw.split('\n').filter(l => l.includes('|')).map(l => l.split('|')[0]));
  const miss = items.flatMap(i => [i.name, i.desc || i.description].filter(Boolean)).filter(s => !keys.has(s));
  ok(!miss.length, '商品名和说明都有英文' + (miss.length ? '：缺 ' + miss.slice(0, 6).join(' / ') : '')); }
// 英文界面下商店也是英文
{ const p = await page(U.Bruce, `/o/${slug}`, 'en-US'); await p.waitForSelector('.person'); await p.click('[data-act="shop"]'); await p.waitForSelector('.goods .good'); await sleep(300);
  const zh = await p.$$eval('.goods .good', g => g.map(e => e.textContent).filter(t => /[\u4e00-\u9fff]/.test(t)));
  ok(!zh.length, '英文界面的商品卡片没有中文' + (zh.length ? '：' + zh.slice(0, 3).join(' / ') : '')); await p.context().close(); }

console.log('3. 34 个布局 × 视角 × 昼夜 × 皮肤：新设施的占地、连通、不压人');
const lay = await bruce.evaluate(() => {
  const FAC = ['coffee_pro', 'water', 'sofa', 'meeting', 'plant', 'bookshelf', 'whiteboard', 'floorlamp', 'purifier', 'foosball'];
  const bad = [], seen = { sc: 0, renders: 0 };
  const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:0;top:0;width:616px;height:330px'; document.body.appendChild(host);
  host.innerHTML = '<svg id=st width="616" height="330"></svg>'; const svg = host.firstChild;
  const S = 46, R = 0.34 * S, hit = (a, c) => a[0] < c[2] && c[0] < a[2] && a[1] < c[3] && c[1] < a[3];
  const ov = (a, c, m = 0) => a.x0 < c.x1 + m && c.x0 - m < a.x1 && a.y0 < c.y1 + m && c.y0 - m < a.y1;
  for (const sc of Scenes.SCENES) {
    seen.sc++;
    for (const key of ['floorlamp', 'purifier']) {
      const f = sc.fac[key]; if (!f) { bad.push(sc.id + ' 没有 ' + key + ' 位置'); continue; }
      const others = Geo.build(sc, FAC.filter(k => k !== key)), h = 0.26, fr = { x0: f.x - h, y0: f.y - h, x1: f.x + h, y1: f.y + h };
      if (f.x - h < 0 || f.y - h < 0 || f.x + h > sc.W || f.y + h > sc.D) bad.push(`${sc.id} ${key} 出了房间`);
      if (others.obstacles.some(o => ov(fr, o))) bad.push(`${sc.id} ${key} 占地压到别的家具`);
      const pts = [...others.seats.flatMap(s => [[s.x, s.y], s.approach]), ...Object.values(others.places).flat().flatMap(q => [q.final, q.approach].filter(Boolean))];
      if (pts.some(q => Math.hypot(q[0] - f.x, q[1] - f.y) < 0.6)) bad.push(`${sc.id} ${key} 离座位 / 活动点太近`);
    }
    // 连通：全部设施都摆上后，所有座位和活动点仍然走得到
    const geo = Geo.build(sc, FAC), g = geo.grid, nx = g.nx;
    const cell = q => { const s = Geo.snap(g, q); return s ? s[1] * nx + s[0] : -1; };
    const T = [...geo.seats.map(s => s.approach), ...Object.values(geo.places).flatMap(a => a.map(q => q.approach))].map(cell);
    if (T.some(t => t < 0)) bad.push(sc.id + ' 有座位 / 活动点落在障碍里');
    else { const vis = new Uint8Array(nx * g.ny), st = [T[0]]; vis[T[0]] = 1;
      while (st.length) { const v = st.pop(), i = v % nx, j = (v / nx) | 0; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, c = j + dj; if (a < 0 || c < 0 || a >= nx || c >= g.ny) continue; const w = c * nx + a; if (!vis[w] && g.free[w]) { vis[w] = 1; st.push(w); } } }
      if (T.some(t => !vis[t])) bad.push(sc.id + ' 摆满设施后有地方走不到'); }
    const desks = Array.from({ length: sc.seats }, (_, i) => ({ id: i + 1, user: { id: 100 + i, username: 'u' + i }, decor: [] }));
    const facilities = Object.fromEntries(FAC.map(k => [k, {}]));
    for (const view of Scenes.viewsOf ? Scenes.viewsOf(sc).filter(v => v !== 'desk') : ['iso', 'front'])
      for (const night of [false, true])
        for (const skin of [null, ...Scenes.SKINS.filter((s, i) => i % 3 === seen.sc % 3)]) {
          seen.renders++;
          const inf = Office.render(svg, { sceneId: sc.id, desks, view, facilities, skin });
          Office.setDaylight(svg, new Date(2026, 0, 1, night ? 22 : 10, 0));
          const inv = svg.getScreenCTM().inverse();
          const toU = r => { const a = new DOMPoint(r.left, r.top).matrixTransform(inv), c = new DOMPoint(r.right, r.bottom).matrixTransform(inv); return [a.x, a.y, c.x, c.y]; };
          const boxes = inf.geo.seats.flatMap(st => { const [hx, hy] = inf.proj(st.x, st.y + (st.face === 'down' ? 0.02 : 0), 1.32), k = inf.scale(st.y), ay = hy - R * k; return [[hx - R * k - 2, hy - R * k - 4, hx + R * k + 2, hy + R * k + 2], [hx - 38, ay - 34, hx + 38, ay - 10]]; });
          const pur = svg.querySelectorAll('.scene .pc-purifier'), lamps = svg.querySelectorAll('.scene .pc-lamp');
          const nProp = (sc.props || []).filter(p => p.type === 'floorlamp').length;
          if (pur.length !== 1) bad.push(`${sc.id} ${view} 空气净化器画了 ${pur.length} 台`);
          const fz = svg.querySelectorAll('.scene .pc-foosball');
          if (fz.length !== 1) bad.push(`${sc.id} ${view} 桌上足球画了 ${fz.length} 张`);
          else { const r = fz[0].getBoundingClientRect(); if (!(r.width > 4 && r.height > 4)) bad.push(`${sc.id} ${view} 桌上足球没画出来`); }
          if (lamps.length !== nProp + 1) bad.push(`${sc.id} ${view} 落地灯 ${lamps.length} 盏（应为 ${nProp + 1}）`);
          const mine = [...pur, ...lamps, ...(night ? svg.querySelectorAll('.daylight .warm ellipse') : [])];
          for (const n of mine) { const r = toU(n.getBoundingClientRect()); if (r[2] - r[0] < 0.5) continue; if (boxes.some(x => hit(r, x))) { bad.push(`${sc.id} ${view}${night ? ' 夜' : ''}${skin ? ' ' + skin : ''} ${n.getAttribute('class') || n.tagName} 压到人`); break; } }
        }
  }
  host.remove(); return { bad, seen };
});
ok(lay.seen.sc === 34, `${lay.seen.sc} 个布局，共 ${lay.seen.renders} 次渲染`);
ok(!lay.bad.length, '新设施摆放全部合格' + (lay.bad.length ? '：\n     ' + [...new Set(lay.bad)].slice(0, 12).join('\n     ') : ''));

console.log('4. 桌面视角摆满新装饰');
const NEW = { plant: ['succulent', 'pothos', 'snake', 'terrarium', 'bonsai'], flower: ['daisy', 'babysbreath', 'lavender', 'rose', 'hydrangea', 'cherry'], lamp: ['lemonlamp', 'lantern', 'saltlamp', 'cloudlamp', 'moonlamp', 'banker'], frame: ['polaroid', 'pcat', 'stars', 'wave', 'abstract', 'herbarium', 'calli'], cup: ['americano', 'soda', 'lemontea', 'cocoa', 'boba', 'gaiwan'] };
ok(Object.entries(NEW).every(([c, l]) => l.every(s => by[c].some(i => i.slug === s))), '新装饰都在商店里');
await bruce.evaluate(() => new Promise((res, rej) => { if (window.DeskView) return res(); const s = document.createElement('script'); s.src = '/js/desk.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); }));
const dk = await bruce.evaluate(NEW => {
  const FAC = ['coffee_pro', 'water', 'sofa', 'meeting', 'plant', 'bookshelf', 'whiteboard', 'floorlamp', 'purifier'];
  const bad = []; let n = 0;
  const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:0;top:0;width:900px;height:560px'; document.body.appendChild(host);
  host.innerHTML = '<svg width="900" height="560"></svg>'; const svg = host.firstChild;
  for (const sc of Scenes.SCENES) for (let r = 0; r < 7; r++) {
    const desks = Array.from({ length: sc.seats }, (_, i) => ({ idx: i, user: { id: 1000 + i, username: 'u' + i, avatar: 'a1' }, decor: Object.entries(NEW).map(([category, l]) => ({ category, slug: l[(i + r) % l.length] })) }));
    const me = desks[r % sc.seats].user;
    try { DeskView.render(svg, { sceneId: sc.id, desks, me, facilities: Object.fromEntries(FAC.map(k => [k, {}])), live: { online: desks.map(d => d.user.id) } }); n++; }
    catch (e) { bad.push(sc.id + ' ' + e.message); continue; }
    const html = svg.innerHTML;
    if (/undefined|NaN/.test(html)) bad.push(sc.id + ' 画面里有 undefined / NaN');
  }
  host.remove(); return { bad, n };
}, NEW);
ok(!dk.bad.length && dk.n >= 18 * 7, `桌面视角渲染 ${dk.n} 次，没有报错` + (dk.bad.length ? '：' + dk.bad.slice(0, 5).join(' / ') : ''));

console.log('5. 新音乐都能播放（实时合成）');
const mus = await bruce.evaluate(async slugs => {
  const P = AudioContext.prototype, cnt = { n: 0 };
  for (const k of ['createBufferSource', 'createOscillator']) { const o = P[k]; P[k] = function () { cnt.n++; return o.apply(this, arguments); }; }
  const out = {};
  for (const s of slugs) { const before = cnt.n; try { Ambient.play(s); await new Promise(r => setTimeout(r, 700)); out[s] = { nodes: cnt.n - before, cur: Ambient.current }; } catch (e) { out[s] = { err: e.message }; } }
  Ambient.stop(); return out;
}, by.music.map(i => i.slug));
for (const [s, r] of Object.entries(mus)) ok(!r.err && r.nodes > 0 && r.cur === s, `${s}：${r.err || r.nodes + ' 个声源'}`);
ok(!bruce.reqs.some(u => /\.(mp3|ogg|wav|m4a|aac|flac)(\?|$)/i.test(u)), '没有下载任何音频文件');

console.log('6. 同事摆了新物品：办公室会补加载物品图');
{ const r1 = await post(`/api/o/${slug}/shop/buy`, U.Leo, { itemId: by.plant.find(i => i.slug === 'succulent').id });
  const p = await page(U.Mia, `/o/${slug}`); await p.waitForSelector('.person'); await sleep(600);
  const eq = await get(`/api/o/${slug}`, U.Mia);
  ok(r1.status === 200 && JSON.stringify(eq).includes('succulent'), `Leo 买下并摆上多肉拼盆（${r1.status}）`);
  ok(p.reqs.some(ART), '有人摆着新物品时办公室会加载 icons-more.js');
  ok(await p.evaluate(() => !!document.querySelector('#office') && Icons.has('succulent')), '加载后重画了办公室');
  await p.context().close(); }

await b.close();
console.log(fails ? `\n✗ ${fails} 项失败` : '\n全部通过');
process.exit(fails ? 1 : 0);
