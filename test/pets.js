// 宠物走动校验：node test/pets.js —— 每个场景：路线确定（同一时刻算两次一样）、不穿过工位 / 墙 / 家具、不会瞬移、会走也会停
const assert = require('assert');
const Scenes = require('../public/js/scenes.js');
const Geo = require('../public/js/geo.js');
global.Geo = Geo;
const Pets = require('../public/js/pets.js');
const ALL = ['water', 'sofa', 'meeting', 'plant', 'bookshelf', 'whiteboard'];
const SLUGS = Object.keys(Pets.NAMES);
const WALKERS = SLUGS.filter(s => s !== 'pet_parrot');
assert.strictEqual(SLUGS.length, 12, '12 只宠物');
let fails = 0, n = 0;
// 宠物身体按 0.15 m 半宽算：和任何真实障碍物（工位、墙、家具、设施）都不能重叠；也不能出房间
const M = 0.15;
const hit = (g, x, y) => x < M || y < M || x > g.W - M || y > g.D - M || g.obstacles.some(r => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.y0 - y, 0, y - r.y1)) < M);
const inRoom = (g, p, m = 0.15) => p.x >= m && p.y >= m && p.x <= g.W - m && p.y <= g.D - m && p.z >= 0.55 && p.z <= 2.6;
for (const sc of Scenes.SCENES) for (const owned of [[], ALL]) {
  const g = Geo.build(sc, owned), g2 = Geo.build(sc, owned), errs = [];
  const cells = Pets.cells(g);
  if (cells.length < 6) errs.push(`空地太少：${cells.length}`);
  // 鹦鹉：有桌子栖点，路线在房间里、飞到半空，起点终点落在栖木上
  const spots = Pets.perches(g, { seat: 0 }), spots2 = Pets.perches(g2, { seat: 0 });
  if (spots.length < 4) errs.push(`栖点太少：${spots.length}`);
  if (!spots.some(s => s.kind === 'desk' && s.prefer)) errs.push('没有自己桌面上的栖点');
  if (spots.length !== spots2.length || spots.some((s, i) => Math.abs(s.x - spots2[i].x) > 1e-9 || s.z !== spots2[i].z)) errs.push('栖点不确定');
  for (const s of spots) if (!inRoom(g, s, 0.15)) errs.push(`栖点出界 ${s.kind} (${s.x.toFixed(2)},${s.y.toFixed(2)},${s.z})`);
  if (owned.includes('bookshelf') && !spots.some(s => s.kind === 'bookshelf')) errs.push('有书架时没有书架顶栖点');
  const a = spots[0], b = spots[Math.min(3, spots.length - 1)] || spots[0];
  const path = Pets.flightPath(a, b, g, 7), path2 = Pets.flightPath(a, b, g, 7);
  if (path.some((p, i) => Math.abs(p.x - path2[i].x) > 1e-9)) errs.push('飞行路线不确定');
  let midZ = 0, prev = null;
  for (let t = 0; t <= 1; t += 0.05) {
    const q = Pets.along(path, t);
    n++;
    if (!inRoom(g, q, 0.15)) { errs.push(`飞行出界 @${t.toFixed(2)} (${q.x.toFixed(2)},${q.y.toFixed(2)},${q.z.toFixed(2)})`); break; }
    if (t >= 0.2 && t <= 0.8) midZ = Math.max(midZ, q.z);
    if (prev && Math.hypot(q.x - prev.x, q.y - prev.y, q.z - prev.z) > 0.8) { errs.push(`飞行跳跃过大 ${Math.hypot(q.x - prev.x, q.y - prev.y, q.z - prev.z).toFixed(2)} m`); break; }
    prev = q;
  }
  const start = Pets.along(path, 0), end = Pets.along(path, 1);
  if (Math.hypot(start.x - a.x, start.y - a.y, start.z - a.z) > 0.05) errs.push('起飞点不在栖木上');
  if (Math.hypot(end.x - b.x, end.y - b.y, end.z - b.z) > 0.05) errs.push('落点不在栖木上');
  if (midZ < 1.5) errs.push(`飞得不够高：最高 ${midZ.toFixed(2)} m`);
  // 地上走的宠物不进 seat 的「拉椅子」区域以外的障碍物：所有采样点都必须在可走区域里
  for (const [i, slug] of WALKERS.entries()) {
    const seed = `${i + 1}:${100 + i}`, t0 = 1.7e12 + i * 7777;
    let prev = null, modes = new Set(), sat = 0;
    for (let t = t0; t < t0 + 20 * 60e3; t += 250) {
      const s = Pets.at(g, seed, slug, t), s2 = Pets.at(g2, seed, slug, t);
      n++;
      if (!s) { errs.push('没有位置'); break; }
      if (Math.abs(s.x - s2.x) > 1e-9 || Math.abs(s.y - s2.y) > 1e-9 || s.mode !== s2.mode) { errs.push(`${slug} 不确定 @${t}`); break; }
      if (hit(g, s.x, s.y)) { errs.push(`${slug} 走进了障碍物 (${s.x.toFixed(2)},${s.y.toFixed(2)})`); break; }
      if (prev && Math.hypot(s.x - prev.x, s.y - prev.y) > 0.35) { errs.push(`${slug} 瞬移 ${Math.hypot(s.x - prev.x, s.y - prev.y).toFixed(2)} m @${t}`); break; }
      if (s.until <= t - 1) { errs.push('until 早于当前时间'); break; }
      modes.add(s.mode); if (s.mode === 'sit') sat++;
      prev = s;
    }
    if (!modes.has('walk') || !modes.has('idle') || !modes.has('sit')) errs.push(`${slug} 动作不全：${[...modes]}`);
  }
  // 不同宠物路线不同
  const ca = Pets.at(g, '1:100', 'pet_cat', 1.8e12), cb = Pets.at(g, '2:101', 'pet_cat', 1.8e12);
  if (Math.abs(ca.x - cb.x) + Math.abs(ca.y - cb.y) < 1e-6 && Math.abs(Pets.at(g, '1:100', 'pet_cat', 1.8e12 + 4e5).x - Pets.at(g, '2:101', 'pet_cat', 1.8e12 + 4e5).x) < 1e-6) errs.push('两只宠物路线一样');
  if (errs.length) { fails++; console.log(`✗ ${sc.id} [${owned.length ? '全部设施' : '无设施'}]：${errs.slice(0, 3).join('；')}`); }
  else console.log(`✓ ${sc.id} [${owned.length ? '全部设施' : '无设施'}]：${cells.length} 个空地格子，11 只走地宠物 20 分钟不穿墙、不瞬移，鹦鹉 ${spots.length} 个栖点、飞行在房间上空`);
}
console.log(`${n} 个采样点`);
if (fails) { console.log(`${fails} 个场景失败`); process.exit(1); }
console.log('全部通过');
