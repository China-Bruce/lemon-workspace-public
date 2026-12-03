// 桌上足球机 × 34 个布局（含宽桌 3×3 场景）的摆放校验：node test/foosgeo.js
// 全部设施（含桌上足球机）都摆上：球桌 + 两侧站人的空间在房间内，不压桌组 / 椅子 / 墙 / 窗 / 其它设施，
// 不占工位 / 活动点，宠物溜达的格子不在球桌上，所有工位和活动点仍互相走得到；
// 加不加球桌，工位布局完全一样；同人数的窄 / 宽场景之间切换，球桌都有位置。
const assert = require('assert');
const Scenes = require('../public/js/scenes.js');
const Geo = require('../public/js/geo.js');
const BASE = ['coffee_pro', 'water', 'sofa', 'meeting', 'plant', 'bookshelf', 'whiteboard', 'floorlamp', 'purifier'];
const ALL = [...BASE, 'foosball'];
const ov = (a, b) => a.x0 < b.x1 - 1e-6 && b.x0 < a.x1 - 1e-6 && a.y0 < b.y1 - 1e-6 && b.y0 < a.y1 - 1e-6;
const inR = (p, r, m = 0) => p[0] > r.x0 - m && p[0] < r.x1 + m && p[1] > r.y0 - m && p[1] < r.y1 + m;
const bad = [];
let wide = 0;
for (const sc of Scenes.SCENES) {
  const id = sc.id + (Scenes.isWide(sc) ? '（宽桌）' : '');
  if (Scenes.isWide(sc)) wide++;
  const spot = Geo.foosSpot(sc);
  if (!spot) { bad.push(id + ' 找不到放球桌的位置'); continue; }
  const g0 = Geo.build(sc, BASE), g = Geo.build(sc, ALL);
  if (!g.has.has('foosball') || !g.fac.foosball) { bad.push(id + ' 摆上后没有球桌'); continue; }
  // 1) 工位布局不变
  const key = s => [s.x, s.y, s.face, s.pod, s.idx, ...(s.approach || [])].join(',');
  if (g.seats.length !== sc.seats || g.seats.map(key).join('|') !== g0.seats.map(key).join('|')) bad.push(id + ' 加球桌后工位布局变了');
  if (JSON.stringify(g.pods) !== JSON.stringify(g0.pods)) bad.push(id + ' 加球桌后桌组变了');
  for (const k of BASE) if (JSON.stringify(g.fac[k]) !== JSON.stringify(g0.fac[k])) bad.push(`${id} 加球桌后 ${k} 的位置变了`);
  // 2) 占地：球桌 + 两侧站人的空间
  const f = g.fac.foosball, foot = f.foot, h = f.dir !== 'v', side = 0.22;
  const play = h ? { x0: foot.x0, y0: foot.y0 - side, x1: foot.x1, y1: foot.y1 + side } : { x0: foot.x0 - side, y0: foot.y0, x1: foot.x1 + side, y1: foot.y1 };
  if (play.x0 < 0.3 || play.y0 < 0.3 || play.x1 > sc.W - 0.2 || play.y1 > sc.D - 0.2) bad.push(id + ' 球桌（含站人空间）贴墙 / 出了房间');
  const others = g0.obstacles.slice();
  Object.values(g0.fac).forEach(x => { if (x && x.visual) others.push(x.visual); if (x && x.foot) others.push(x.foot); });
  (sc.windows || []).forEach(w => others.push(w.wall === 'left' ? { x0: 0, y0: w.at, x1: 1.2, y1: w.at + w.w } : { x0: w.at, y0: 0, x1: w.at + w.w, y1: 1.2 }));
  (sc.props || []).forEach(p => { if (p.x != null && p.type !== 'rug') others.push({ x0: p.x - 0.3, y0: p.y - 0.3, x1: p.x + 0.3, y1: p.y + 0.3, kind: 'prop:' + p.type }); });
  for (const o of others) if (ov(play, o)) { bad.push(`${id} 球桌压到 ${o.kind || '障碍'}`); break; }
  // 3) 不占工位 / 椅子 / 活动点
  const pts = [...g.seats.flatMap(s => [[s.x, s.y], s.approach]), ...Object.values(g.places).flat().flatMap(q => [q.final, q.approach].filter(Boolean))];
  if (pts.some(p => inR(p, foot, 0.05))) bad.push(id + ' 球桌压到工位 / 椅子 / 活动点');
  // 4) 宠物溜达的格子不在球桌上
  if (Geo.wanderCells(g).some(p => inR(p, foot, 0.1))) bad.push(id + ' 宠物会走到球桌上');
  // 5) 连通
  const gr = g.grid, nx = gr.nx, cell = q => { const s = Geo.snap(gr, q); return s ? s[1] * nx + s[0] : -1; };
  const T = [...g.seats.map(s => s.approach), ...Object.values(g.places).flatMap(a => a.map(q => q.approach))].map(cell);
  if (T.some(t => t < 0)) bad.push(id + ' 有工位 / 活动点落在障碍里');
  else {
    const vis = new Uint8Array(nx * gr.ny), st = [T[0]]; vis[T[0]] = 1;
    while (st.length) { const v = st.pop(), i = v % nx, j = (v / nx) | 0; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, c = j + dj; if (a < 0 || c < 0 || a >= nx || c >= gr.ny) continue; const w = c * nx + a; if (!vis[w] && gr.free[w]) { vis[w] = 1; st.push(w); } } }
    if (T.some(t => !vis[t])) bad.push(id + ' 摆上球桌后有地方走不到');
    // 两侧站人的地方也走得到（至少一侧的中点）
    const cx = (foot.x0 + foot.x1) / 2, cy = (foot.y0 + foot.y1) / 2;
    const sides = h ? [[cx, foot.y0 - 0.25], [cx, foot.y1 + 0.25]] : [[foot.x0 - 0.25, cy], [foot.x1 + 0.25, cy]];
    if (!sides.some(p => { const c = cell(p); return c >= 0 && vis[c]; })) bad.push(id + ' 球桌两侧走不过去');
  }
}
// 6) 同人数的窄 / 宽场景互相切换：每个都有球桌位置（办公室里设施按 key 存，换场景只是重新算位置）
for (const n of [8, 12]) {
  const l = Scenes.forSeats(n), w = l.filter(s => Scenes.isWide(s));
  assert.ok(w.length > 0 && w.length < l.length, `${n} 人：既有窄桌也有宽桌场景`);
  for (const s of l) assert.ok(Geo.foosSpot(s), `${n} 人 ${s.id}：换到这个场景球桌仍有位置`);
}
assert.strictEqual(Scenes.SCENES.length, 34);
console.log(`34 个布局（宽桌 ${wide} 个）× 全部 10 种设施`);
if (bad.length) { console.error('✗ ' + [...new Set(bad)].join('\n✗ ')); process.exit(1); }
console.log('  ✓ 球桌都有位置，不压桌椅 / 墙 / 窗 / 设施 / 活动点，宠物不上桌，全部走得通，工位布局不变');
