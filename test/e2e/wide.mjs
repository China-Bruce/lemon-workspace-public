// v0.08：宽桌布局（桌子 3×3，默认 3×1.5）—— n8w-nordic / f8w-cream（8 人）、n12w-green / f12w-walnut（12 人）
// v0.09：8 / 12 人每个风格都补齐了宽桌（n8w-studio / n8w-green / f8w-lemon / f8w-walnut / n12w-studio / f12w-lemon），这里全部过一遍；
//        设置里 8 / 12 人按风格分组，每组窄桌 + 宽桌，不再按视角分
// v0.10：选房间（设置 / 新建办公室）的缩略图一律斜视；皮肤 = 整套主题（墙地 + 家具 + 地毯），斜视 / 正面 / 桌面视角都检查；夜间亮一点
// 每个布局：斜视 / 正面 / 桌面视角 / 夜间都能画，坐满人、宠物、全部设施；笔记本贴着坐的人（和默认桌同一位置）；
// 中英文名字；12 人宽桌坐了 9 人时不能换 8 人布局；渲染耗时和原型布局同一量级
// 用法：DB_FILE=/tmp/x.db node server.js 后，SHOT_DIR=/workspace/shots-v08 node wide.mjs http://127.0.0.1:PORT /tmp/x.db
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed, client } from './seed.mjs';
import { DatabaseSync } from 'node:sqlite';
const { BASE, DB: DBF } = await testServer();
const OUT = n => `${process.env.SHOT_DIR || '/tmp'}/${n}.png`;
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = await seed(BASE), U = S.U, slug = S.o1.slug;
const reg = async u => { const c = client(BASE); await c('/api/register', { username: u, password: 'secret123', avatar: 'a' + (1 + u.length % 9), agree: true, email: 'u' + Math.random().toString(36).slice(2, 10) + '@example.com' }); return c; };
const WIDE = [['n8w-nordic', 8, 'iso', 'n8-studio'], ['f8w-cream', 8, 'front', 'f8-lemon'], ['n8w-studio', 8, 'iso', 'n8-studio'], ['n8w-green', 8, 'iso', 'n8-green'], ['f8w-lemon', 8, 'front', 'f8-lemon'], ['f8w-walnut', 8, 'front', 'f8-walnut'],
  ['n12w-green', 12, 'iso', 'n12-studio'], ['f12w-walnut', 12, 'front', 'f12-lemon'], ['n12w-studio', 12, 'iso', 'n12-studio'], ['f12w-lemon', 12, 'front', 'f12-lemon']];

let r = await U.Bruce(`/api/o/${slug}/settings`, { deskCount: 8, sceneId: 'n8w-nordic' }, 'PUT');
ok(r.office && r.office.sceneId === 'n8w-nordic' && r.office.deskCount === 8, '换到 n8w-nordic（8 人宽桌）');
await U['老K']('/api/join', { code: S.o1.code }); await U['老K'](`/api/o/${slug}/desks/6/claim`, {});
const more = {};
for (const n of ['Nana', 'Kiki', 'Tom', 'Yuki', 'Ray', 'Ivy']) { more[n] = await reg(n); await more[n]('/api/join', { code: S.o1.code }); }
for (const [i, n] of ['Nana', 'Kiki'].entries()) await more[n](`/api/o/${slug}/desks/${7 + i}/claim`, {});
if (DBF) {
  const db = new DatabaseSync(DBF); const o = db.prepare('SELECT id FROM offices WHERE slug = ?').get(slug);
  const MAP = { f_water: 'water', f_sofa: 'sofa', f_meeting: 'meeting', f_plant: 'plant', f_bookshelf: 'bookshelf', f_whiteboard: 'whiteboard', f_floorlamp: 'floorlamp', f_purifier: 'purifier' };
  for (const [sl, key] of Object.entries(MAP)) { const it = db.prepare('SELECT id FROM items WHERE slug = ?').get(sl); if (it) db.prepare('INSERT OR IGNORE INTO office_facilities (office_id, key, item_id, user_id) VALUES (?,?,?,?)').run(o.id, key, it.id, 1); }
  db.exec('UPDATE users SET points = 5000'); db.close();
}
const shop = (await U.Bruce(`/api/o/${slug}/shop`)).items, pick = s => shop.find(i => i.slug === s);
for (const [u, s] of [['Bruce', 'pet_corgi'], ['Leo', 'pet_cat'], ['Mia', 'pet_shiba']]) { const x = await U[u](`/api/o/${slug}/shop/buy`, { itemId: pick(s).id }); ok(!x.error, `${u} 领养 ${s}`); }
const cats = ['plant', 'flower', 'lamp', 'cup', 'frame'], all = { ...U, ...more };
for (const [i, u] of ['Bruce', 'Leo', '阿青', '周周', 'Mia', '老K', 'Nana', 'Kiki', 'Tom', 'Yuki', 'Ray', 'Ivy'].entries())
  for (const c of cats) { const l = shop.filter(x => x.category === c); if (l.length) await all[u](`/api/o/${slug}/shop/buy`, { itemId: l[i % l.length].id }); }

const b = await chromium.launch();
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
async function page(user, vp = { width: 1440, height: 900 }, locale = 'zh-CN') {
  const ctx = await b.newContext({ locale, viewport: vp });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('ckHint', '1'); } catch {} });
  await ctx.addCookies([cookieOf(user)]);
  const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; });
  await p.goto(BASE + `/o/${slug}`); await p.waitForSelector('#office .person', { state: 'attached' }); await sleep(700);
  await p.evaluate(() => __app.setClock('10:30')); await sleep(300); return p;
}
const setView = async (p, v) => { await p.click(`#viewCtl [data-vc="${v}"]`); await sleep(v === 'desk' ? 900 : 450); };
const fit = p => p.evaluate(() => {
  // 房间外框 = 墙和地板的多边形（地板纹理有 clip-path，getBoundingClientRect 不算裁剪，不能用整个 .bg）
  const svg = document.querySelector('#office'), wr = svg.parentElement.getBoundingClientRect(), i = svg.__info;
  const rs = [...svg.querySelectorAll('.bg polygon')].map(e => e.getBoundingClientRect()).filter(r => r.width);
  const room = { left: Math.min(...rs.map(r => r.left)), right: Math.max(...rs.map(r => r.right)), top: Math.min(...rs.map(r => r.top)), bottom: Math.max(...rs.map(r => r.bottom)) };
  const t = i.geo.pods[0].table, A = i.geo.seats[0], B = i.geo.seats[1];
  return { inside: room.left >= wr.left - 1 && room.right <= wr.right + 1 && room.top >= wr.top - 1 && room.bottom <= wr.bottom + 1, view: svg.dataset.view, scene: i.scene.id, W: i.scene.W, D: i.scene.D,
    desk: [+(t.x1 - t.x0).toFixed(2), +(t.y1 - t.y0).toFixed(2)], gap: +Math.hypot(A.x - B.x, A.y - B.y).toFixed(2), seats: i.geo.seats.length,
    people: svg.querySelectorAll('.person').length, pets: Pets.state().office.length, fac: Object.keys(i.geo.fac).length };
});
// 桌面视角里自己笔记本的位置（屏幕坐标比例）：宽桌和默认桌应该差不多（笔记本贴着人，不会跑到桌子中间）
const myLaptop = p => p.evaluate(() => { const s = document.querySelector('#deskView'), l = s.querySelector('.dk-laptop.mine'), r = s.getBoundingClientRect(); if (!l) return null; const b = l.getBoundingClientRect();
  return { cy: +((b.top + b.height / 2 - r.top) / r.height).toFixed(3), w: +(b.width / r.width).toFixed(3), mates: new Set([...s.querySelectorAll('[data-uid]')].map(e => e.dataset.uid)).size }; });

const dims = {};
for (const [sid, n, v, base] of WIDE) {
  console.log(`\n== ${sid}（原型 ${base}） ==`);
  if (n === 12 && !dims.twelve) { r = await U.Bruce(`/api/o/${slug}/settings`, { deskCount: 12, sceneId: sid }, 'PUT'); for (const [i, m] of ['Tom', 'Yuki', 'Ray', 'Ivy'].entries()) await more[m](`/api/o/${slug}/desks/${9 + i}/claim`, {}); dims.twelve = 1; }
  // 先拍原型布局的桌面视角做对比
  await U.Bruce(`/api/o/${slug}/settings`, { deskCount: n, sceneId: base }, 'PUT');
  let p = await page(U.Bruce); await setView(p, 'desk'); const lapBase = await myLaptop(p); await p.context().close();
  r = await U.Bruce(`/api/o/${slug}/settings`, { deskCount: n, sceneId: sid }, 'PUT');
  ok(r.office && r.office.sceneId === sid, `换到 ${sid}${r.error ? '：' + r.error : ''}`);
  p = await page(U.Bruce);
  for (const vv of [v, v === 'iso' ? 'front' : 'iso']) {
    await setView(p, vv);
    const f = await fit(p); dims[sid] = f;
    ok(f.view === vv && f.scene === sid && f.inside && f.seats === n, `${vv}：${n} 个工位，整个房间 ${f.W}×${f.D} 都在画面里`);
    if (vv === v) {
      ok(f.desk[0] === 3 && f.desk[1] === 3 && f.gap === 4, `桌子 ${f.desk.join('×')}，对坐两人相距 ${f.gap} m`);
      ok(f.people >= n && f.pets === 3 && f.fac >= 9, `${f.people} 个人物、${f.pets} 只宠物、${f.fac} 件设施`);
    }
    await p.screenshot({ path: OUT(`${sid}-${vv}`) });
  }
  await setView(p, v);
  // 近景：放大到桌组
  const bb = await p.evaluate(() => { const svg = document.querySelector('#office'), r = svg.getBoundingClientRect(), ds = [...svg.querySelectorAll('.desk-top')].map(e => e.getBoundingClientRect());
    return { x0: Math.min(...ds.map(d => d.left)) - r.left, x1: Math.max(...ds.map(d => d.right)) - r.left, y0: Math.min(...ds.map(d => d.top)) - r.top, y1: Math.max(...ds.map(d => d.bottom)) - r.top, w: r.width, h: r.height }; });
  const k = Math.min(2.2, bb.w / (bb.x1 - bb.x0 + 80)), cx = (bb.x0 + bb.x1) / 2, cy = (bb.y0 + bb.y1) / 2;
  await p.evaluate(([k, x, y]) => __app.zoom.set(k, x, y), [k, bb.w / 2 - cx * k, bb.h / 2 - cy * k]); await sleep(400);
  await p.screenshot({ path: OUT(`${sid}-closeup`) }); await p.evaluate(() => __app.zoom.set(1));
  await p.evaluate(() => __app.setClock('22:30')); await sleep(500);
  const nt = await p.evaluate(() => { const sv = document.querySelector('#office'); return { sc: sv.querySelectorAll('.daylight .sconce').length, lit: +sv.querySelector('.daylight .lit').getAttribute('opacity') }; });
  ok(nt.sc >= 3 && nt.lit > 0.5, `夜间：${nt.sc} 盏壁灯亮起`);
  await p.screenshot({ path: OUT(`${sid}-night`) });
  await p.evaluate(() => __app.setClock('10:30')); await sleep(300);
  await setView(p, 'desk');
  const lap = await myLaptop(p);
  ok(lap && lapBase && lap.mates >= 3 && Math.abs(lap.cy - lapBase.cy) < 0.08 && Math.abs(lap.w - lapBase.w) < 0.08,
    `桌面视角：看得到 ${lap && lap.mates} 位同事；自己的笔记本还在面前（屏幕位置 ${lap && lap.cy} / 默认桌 ${lapBase && lapBase.cy}）`);
  await p.screenshot({ path: OUT(`${sid}-desk`) });
  await p.evaluate(() => __app.setClock('22:30')); await sleep(500);
  await p.screenshot({ path: OUT(`${sid}-desk-night`) });
  await p.context().close();
}

console.log('\n换布局规则：12 人宽桌坐了 12 人 → 不能换 8 人（宽桌也一样）');
r = await U.Bruce(`/api/o/${slug}/settings`, { deskCount: 8, sceneId: 'n8w-nordic' }, 'PUT');
ok(r.status === 409, '12 人入座 → 换 n8w-nordic 被拒绝：' + r.error);

console.log('\n设置里的布局选择：按风格分组（窄桌 / 宽桌），中英文');
for (const [loc, re, rn, sty] of [['zh-CN', /宽桌/, /窄桌/, '暖木'], ['en-US', /Wide desks/, /Narrow desks/, 'Warm Wood']]) {
  const p = await page(U.Bruce, { width: 1280, height: 800 }, loc);
  await p.evaluate(() => { __app.officeSettings(); }); await p.waitForSelector('#osScenes .sc', { timeout: 5000 }).catch(() => {});
  await sleep(300);
  const scs = await p.$$eval('#osScenes .sc', a => a.map(e => [e.dataset.sc, e.textContent.replace(/\s+/g, ' ').trim(), e.dataset.desk]));
  const grp = await p.$$eval('#osScenes .sc-group', a => a.map(e => e.textContent.trim()));
  ok(scs.length === 8 && scs.filter(([, t]) => re.test(t)).length === 4 && scs.filter(([, t]) => rn.test(t)).length === 4, `${loc}：12 人可选 ${scs.length} 个布局，宽桌 ${scs.filter(([, t]) => re.test(t)).length} 个、窄桌 ${scs.filter(([, t]) => rn.test(t)).length} 个`);
  ok(grp.length === 4 && grp[0] === sty && !grp.some(g => /正面|斜视|Front|Oblique/.test(g)), `${loc}：按风格分 ${grp.length} 组（${grp.join(' / ')}），没有视角分组`);
  ok(scs.every(([, , d], i) => d === (i % 2 ? 'wide' : 'narrow')) && !(await p.$('#osScenes .sc-view')), `${loc}：每组先窄桌后宽桌，卡片上没有视角徽标`);
  await p.$$eval('#osN [data-n="8"]', a => a.forEach(e => e.click())); await sleep(300);
  const s8 = await p.$$eval('#osScenes .sc', a => a.length), g8 = await p.$$eval('#osScenes .sc-group', a => a.length);
  ok(s8 === 12 && g8 === 6, `${loc}：8 人 ${g8} 个风格、${s8} 个布局`);
  await p.$$eval('#osN [data-n="4"]', a => a.forEach(e => e.click())); await sleep(300);
  const s4 = await p.$$eval('#osScenes .sc', a => a.length), g4 = await p.$$eval('#osScenes .sc-group', a => a.length);
  ok(s4 === 2 && g4 === 0, `${loc}：4 人没有宽桌，照旧平铺 ${s4} 个`);
  await p.screenshot({ path: OUT(`settings-12-${loc}`) });
  await p.context().close();
}

console.log('\nv0.10：选房间的缩略图一律斜视；皮肤 = 整套主题（墙地 + 家具），斜视 / 正面 / 桌面视角都一样');
{ const p = await page(U.Bruce, { width: 1280, height: 800 });
  for (const [open, box] of [[() => __app.officeSettings(), '#osScenes'], [() => __app.createOfficeModal(), '#coScenes']]) {
    await p.evaluate(open); await p.waitForSelector(`${box} .sc svg`, { timeout: 5000 }).catch(() => {}); await sleep(300);
    const seg = box === '#osScenes' ? '#osN' : '#coN';
    for (const n of [8, 12, 4, 1]) {
      await p.$$eval(`${seg} [data-n="${n}"]`, a => a.forEach(e => e.click())); await sleep(250);
      const v = await p.$$eval(`${box} .sc`, a => a.map(e => [e.dataset.sc, e.querySelector('svg').dataset.view]));
      ok(v.length > 0 && v.every(([, x]) => x === 'iso'), `${box} ${n} 人：${v.length} 张缩略图全是斜视（含默认正面的 ${await p.evaluate(ids => ids.filter(id => Scenes.byId[id].view === 'front').length, v.map(x => x[0]))} 个）`);
    }
    await p.keyboard.press('Escape'); await sleep(200); await p.evaluate(() => document.querySelectorAll('.modal, .overlay, .mask').forEach(e => e.remove()));
  }
  const res = await p.evaluate(async () => {
    if (!window.DeskView) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/js/desk.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
    // 渲染器里写死的颜色（咖啡机、显示器之类，不属于主题）不算「漏换」
    const hard = new Set((await Promise.all(['/js/office.js', '/js/desk.js', '/js/people.js', '/js/icons.js', '/js/icons-more.js', '/js/pets.js'].map(u => fetch(u).then(r => r.text()).catch(() => '')))).join('').match(/#[0-9A-Fa-f]{6}\b/g).map(c => c.toUpperCase()));
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.style.cssText = 'position:fixed;left:0;top:0;width:800px;height:500px'; document.body.appendChild(svg);
    const cols = () => new Set([...svg.querySelectorAll('[fill],[stop-color]')].flatMap(e => [e.getAttribute('fill'), e.getAttribute('stop-color')]).filter(Boolean).map(c => c.toUpperCase()));
    const me = { id: 1, username: 'Bruce', avatar: 'a1' }, bad = [], seen = { n: 0 };
    for (const id of ['n8-studio', 'f8-lemon', 'f8w-walnut', 'n12-green', 'f12w-lemon', 'n3-loft', 'n1-studio'].filter(i => Scenes.byId[i])) {
      const sc = Scenes.byId[id], B = Scenes.THEMES[sc.theme];
      const facilities = Object.fromEntries(Object.keys(sc.fac).map(k => [k, {}]));
      const desks = Array.from({ length: sc.seats }, (_, i) => ({ idx: i + 1, user: i === 0 ? me : { id: 100 + i, username: 'u' + i, avatar: 'a' + (2 + i % 8) } }));
      for (const sk of Scenes.SKINS) {
        if (sk === sc.theme) continue;
        const S = Scenes.THEMES[sk], all = new Set(Object.values(S).flat().filter(x => typeof x === 'string').map(c => c.toUpperCase()));
        for (const mode of ['iso', 'front', 'desk']) {
          svg.innerHTML = '';
          if (mode === 'desk') DeskView.render(svg, { sceneId: id, desks, me, facilities, skin: sk }); else Office.render(svg, { sceneId: id, desks, me, facilities, view: mode, skin: sk });
          const C = cols(); seen.n++;
          for (const k of ['wallB', 'floor', 'desk', 'chair']) if (!C.has(S[k][0].toUpperCase())) bad.push(`${id} ${mode} ${sk}：没用皮肤的 ${k}`);
          for (const k of ['desk', 'leg', 'chair', 'sofa', 'wallB', 'wallL', 'floor']) for (const c of B[k]) if (!all.has(c.toUpperCase()) && !hard.has(c.toUpperCase()) && C.has(c.toUpperCase())) bad.push(`${id} ${mode} ${sk}：还有场景原来的 ${k} ${c}`);
          for (const pr of sc.props || []) if (pr.type === 'rug' && pr.color && pr.color.startsWith('#') && !all.has(pr.color.toUpperCase()) && C.has(pr.color.toUpperCase())) bad.push(`${id} ${mode} ${sk}：地毯还是场景写死的 ${pr.color}`);
        }
      }
      // 皮肤不改桌子尺寸 / 布局
      const a = Office.render(svg, { sceneId: id, desks, view: 'iso' }), b2 = Office.render(svg, { sceneId: id, desks, view: 'iso', skin: Scenes.SKINS.find(k => k !== sc.theme) });
      if (JSON.stringify(a.geo.seats) !== JSON.stringify(b2.geo.seats) || JSON.stringify(a.geo.pods) !== JSON.stringify(b2.geo.pods)) bad.push(`${id}：换皮肤后布局变了`);
    }
    svg.remove();
    return { bad: [...new Set(bad)], n: seen.n, hard: hard.size };
  });
  ok(res.n > 100 && res.bad.length === 0, `皮肤整套替换：${res.n} 次渲染` + (res.bad.length ? '\n      ' + res.bad.slice(0, 30).join('\n      ') : '，墙地 + 家具都用皮肤配色，布局 / 桌子尺寸不变'));
  // v0.10 夜间整体调亮一点（压暗 0.17 → 0.14、暖色环境光 .24 → .32），灯还是只在墙上
  const nl = await p.evaluate(() => { const d = new Date(); d.setHours(22, 0, 0, 0); const L = Office.daylightAt(d), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg);
    Office.render(svg, { sceneId: 'n8-studio', desks: [], view: 'iso' }); const amb = svg.querySelector('.daylight .lit > path'); const r = { tint: L.tint, lights: L.lights, amb: amb && +amb.getAttribute('opacity'), desklamp: svg.querySelectorAll('.daylight .desklamp, .daylight .lampglow').length }; svg.remove(); return r; });
  ok(nl.tint >= 0.12 && nl.tint <= 0.15 && nl.lights === 1 && nl.amb >= 0.3 && nl.amb <= 0.36 && nl.desklamp === 0, `夜间更亮一点：压暗 ${nl.tint.toFixed(3)}，环境光 ${nl.amb}，桌上没有灯`);
  await p.context().close();
}

console.log('\n性能：宽桌布局和原型各渲染 30 次');
{ const p = await page(U.Bruce);
  const perf = await p.evaluate(ids => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg); const out = {};
    for (const id of [...ids, ...ids]) {
      const n = Scenes.byId[id].seats, desks = Array.from({ length: n }, (_, i) => ({ id: i + 1, user: { id: 9000 + i, username: 'u' + i, avatar: 'a' + (1 + i % 9) }, decor: [{ category: 'plant', slug: 'monstera' }, { category: 'cup', slug: 'latte' }, { category: 'lamp', slug: 'lamp' }] }));
      const fac = Object.fromEntries(['water', 'sofa', 'meeting', 'plant', 'bookshelf', 'whiteboard', 'floorlamp', 'purifier'].map(k => [k, {}]));
      const t0 = performance.now(); for (let i = 0; i < 30; i++) Office.render(svg, { sceneId: id, desks, facilities: fac, view: Scenes.byId[id].view });
      out[id] = { ms: +((performance.now() - t0) / 30).toFixed(2), nodes: svg.querySelectorAll('*').length };
    }
    svg.remove(); return out;
  }, WIDE.flatMap(w => [w[3], w[0]]));
  for (const [sid, , , base] of WIDE) { const A = perf[sid], B = perf[base]; console.log(`  ${base} ${B.ms} ms / ${B.nodes} 节点 → ${sid} ${A.ms} ms / ${A.nodes} 节点`);
    ok(A.ms < Math.max(B.ms * 1.6, B.ms + 3) && A.nodes < B.nodes * 1.3, `${sid} 渲染耗时 / 节点数和原型同一量级`); }
  console.log('PERF ' + JSON.stringify(perf));
  await p.context().close(); }
console.log('DIMS ' + JSON.stringify(Object.fromEntries(Object.entries(dims).filter(([k]) => k !== 'twelve').map(([k, v]) => [k, { W: v.W, D: v.D, desk: v.desk, gap: v.gap }]))));
await b.close();
console.log(fails ? `\n${fails} 项失败` : '\n全部通过'); process.exit(fails ? 1 : 0);
