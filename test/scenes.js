// 场景校验：node test/scenes.js —— 每个场景：物体互不重叠、都在房间内、每个工位 / 活动点都能走到
const assert = require('assert');
const Scenes = require('../public/js/scenes.js');
const Geo = require('../public/js/geo.js');
const ALL = ['water', 'sofa', 'meeting', 'plant', 'bookshelf', 'whiteboard'];
let fails = 0;
const overlap = (a, b) => a.x0 < b.x1 - 1e-6 && b.x0 < a.x1 - 1e-6 && a.y0 < b.y1 - 1e-6 && b.y0 < a.y1 - 1e-6;
for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 12]) assert.strictEqual(Scenes.forSeats(n).length, n === 8 ? 12 : n === 12 ? 8 : 2, `${n} 人场景数量不对`);
for (const n of [9, 10, 11]) assert.strictEqual(Scenes.forSeats(n).length, 0);
assert.strictEqual(Scenes.SCENES.length, 34, '共 34 个布局');
assert.strictEqual(new Set(Scenes.SCENES.map(s => s.id)).size, 34, '场景 id 不重复');
assert.strictEqual(new Set(Scenes.SCENES.map(s => s.name)).size, 34, '场景名字不重复');
// 老 id 必须还在（已有办公室存的是 sceneId）
for (const id of ['n8-studio', 'n8-green', 'f8-lemon', 'f8-walnut', 'n12-studio', 'f12-lemon', 'n8w-nordic', 'f8w-cream', 'n12w-green', 'f12w-walnut']) assert.ok(Scenes.byId[id], id + ' 不能丢');
assert.strictEqual(Scenes.SCENES.filter(s => s.view === 'front').length, 10, '应有 10 个默认正面视角的场景');
for (const s of Scenes.SCENES) assert.deepStrictEqual(s.views, ['iso', 'front'], s.id + ' 两种视角都要能用');
for (const s of Scenes.SCENES.filter(s => s.view === 'front')) assert.ok([8, 12].includes(s.seats) && s.pods.every(p => p.dir === 'h'), '正面场景应为 8 / 12 人、桌组横排（一人面向镜头一人背对）');
// 12 人场景：和 8 人原型同一深度 / 同一桌组尺寸（不缩小道具），只把房间加宽
for (const [a, b] of [['n12-studio', 'n8-studio'], ['f12-lemon', 'f8-lemon']]) { const A = Scenes.byId[a], B = Scenes.byId[b]; assert.ok(A.D === B.D && A.W > B.W && A.pods.length === 3 && A.pods.every(p => p.k === 4), a + ' 应是 ' + b + ' 加宽版'); }
// 桌子尺寸是场景属性：没写 desk 的都是默认 3×1.5；宽桌布局 3×3，是窄桌原型的加深版
// h 桌组：房间深 +1.5，宽度 / 桌组位置不变；v 桌组（n8-green）：每组往 x 方向加深 1.5，房间加宽
const WIDE = { 'n8w-nordic': 'n8-studio', 'f8w-cream': 'f8-lemon', 'n12w-green': 'n12-studio', 'f12w-walnut': 'f12-lemon',
  'n8w-studio': 'n8-studio', 'n8w-green': 'n8-green', 'f8w-lemon': 'f8-lemon', 'f8w-walnut': 'f8-walnut', 'n12w-studio': 'n12-studio', 'f12w-lemon': 'f12-lemon' };
for (const sc of Scenes.SCENES) {
  const g = Geo.build(sc, []), want = WIDE[sc.id] ? [3, 3] : [3, 1.5];
  g.pods.forEach(p => { const t = p.table, h = p.dir === 'h', w = +((h ? t.x1 - t.x0 : t.y1 - t.y0) * 2 / p.cols).toFixed(2), d = +(h ? t.y1 - t.y0 : t.x1 - t.x0).toFixed(2);
    assert.deepStrictEqual([w, p.k === 1 ? d * 2 : d], want, `${sc.id} 桌子应为 ${want.join('×')}`); });
  assert.ok(!!sc.desk === !!WIDE[sc.id] && Scenes.isWide(sc) === !!WIDE[sc.id], sc.id + (WIDE[sc.id] ? ' 应指定 desk' : ' 不应指定 desk（默认尺寸）'));
  assert.ok(sc.style && Scenes.THEMES[sc.style], sc.id + ' 要有风格');
}
for (const [a, b] of Object.entries(WIDE)) {
  const A = Scenes.byId[a], B = Scenes.byId[b], gA = Geo.build(A, []), h = B.pods.every(p => p.dir === 'h');
  assert.ok(A.seats === B.seats && A.view === B.view && A.pods.length === B.pods.length && /宽桌$/.test(A.name) && /窄桌$/.test(B.name), a + ' 应是 ' + b + ' 的宽桌版');
  assert.ok(h ? A.W === B.W && A.D === +(B.D + 1.5).toFixed(2) : A.D === B.D && A.W >= B.W + 1.5 * B.pods.length, a + ' 房间尺寸不对');
  const sa = gA.seats[0], sb = gA.seats[1];
  assert.strictEqual(+Math.hypot(sa.x - sb.x, sa.y - sb.y).toFixed(2), 4, a + ' 对坐两人相距 4 m（默认桌 2.5 m）');
}
// v0.09：8 人 / 12 人按风格分组，每个风格都有窄桌 + 宽桌；双胞胎同风格同配色同摆件，只有桌深 / 房间尺寸不同
for (const n of [8, 12]) {
  const G = Scenes.styleGroups(Scenes.forSeats(n));
  assert.strictEqual(G.length, n === 8 ? 6 : 4, n + ' 人风格数');
  assert.strictEqual(new Set(G.map(g => g.style)).size, G.length);
  for (const g of G) {
    const N = g.narrow, W = g.wide;
    assert.ok(N && W && !Scenes.isWide(N) && Scenes.isWide(W), `${n} 人 ${g.style} 缺窄桌或宽桌`);
    assert.ok(N.theme === W.theme && N.style === W.style && N.view === W.view && N.pods.length === W.pods.length && Object.keys(N.fac).join() === Object.keys(W.fac).join()
      && N.props.map(p => p.type + (p.slug || '')).join() === W.props.map(p => p.type + (p.slug || '')).join(), `${N.id} / ${W.id} 应是同风格双胞胎`);
    assert.strictEqual(N.name.replace(/窄桌$/, ''), W.name.replace(/宽桌$/, ''), '双胞胎名字只差 窄桌 / 宽桌');
  }
}
for (const n of [1, 2, 3, 4, 5, 6, 7]) assert.strictEqual(Scenes.styleGroups(Scenes.forSeats(n)), null, n + ' 人没有宽桌，照旧平铺');
// v0.10 皮肤 = 整套主题：墙 / 地 / 踢脚线 + 家具（桌、桌腿、椅子、沙发、隔板、地毯、窗框、窗型、点缀色）全部换
for (const k of ['wallB', 'wallL', 'floor', 'pattern', 'line', 'trim', 'desk', 'leg', 'chair', 'sofa', 'divider', 'rug', 'frame', 'window', 'accent', 'brick', 'slats', 'wainscot', 'stripe']) assert.ok(Scenes.SKIN_KEYS.includes(k), '皮肤要覆盖 ' + k);
assert.ok(!Scenes.SKIN_KEYS.includes('name'));
for (const sc of Scenes.SCENES) for (const sk of Scenes.SKINS) {
  const T = Scenes.skinned(Scenes.THEMES[sc.theme], sk), S = Scenes.THEMES[sk];
  for (const k of Object.keys(Scenes.THEMES[sc.theme]).concat(Object.keys(S))) if (k !== 'name') assert.deepStrictEqual(T[k], S[k], `${sc.id} + 皮肤 ${sk}：${k} 应该用皮肤的`);
  assert.strictEqual(T.skin, sk);
}
assert.strictEqual(Scenes.skinned(Scenes.THEMES.loft, ''), Scenes.THEMES.loft, '没皮肤 = 场景默认');
assert.strictEqual(Scenes.skinned(Scenes.THEMES.loft, 'nope'), Scenes.THEMES.loft, '不支持的皮肤 = 场景默认');
for (const sc of Scenes.SCENES) {
  const g = Geo.build(sc, ALL);
  const errs = [];
  if (g.seats.length !== sc.seats) errs.push(`工位数 ${g.seats.length} ≠ ${sc.seats}`);
  if (!Scenes.THEMES[sc.theme]) errs.push('主题不存在');
  const obs = g.obstacles;
  for (let i = 0; i < obs.length; i++) {
    const o = obs[i];
    if (o.x0 < -0.01 || o.y0 < -0.01 || o.x1 > sc.W + 0.01 || o.y1 > sc.D + 0.01) errs.push(`${o.kind} 超出房间`);
    for (let j = i + 1; j < obs.length; j++) if (overlap(o, obs[j]) && !(o.kind === 'sofa' && obs[j].kind === 'sofaTable')) errs.push(`${o.kind} 与 ${obs[j].kind} 重叠`);
  }
  if (g.fac.meeting) { const v = g.fac.meeting.visual; obs.filter(o => o.kind !== 'meeting').forEach(o => { if (overlap(v, o)) errs.push(`会议桌凳子挤到 ${o.kind}`); }); if (v.x1 > sc.W || v.y1 > sc.D || v.x0 < 0) errs.push('会议桌超出房间'); }
  // 可达性：从 0 号工位出发能走到所有地方，且路径不穿过障碍
  const start = g.seats[0].approach;
  const targets = [...g.seats.map((s, i) => ['工位' + (i + 1), s.approach])];
  for (const [k, list] of Object.entries(g.places)) list.forEach((p, i) => targets.push([k + i, p.approach]));
  for (const [name, t] of targets) {
    const s = Geo.snap(g.grid, t);
    if (!s) { errs.push(`${name} 附近没有可走的格子`); continue; }
    const c = [(s[0] + 0.5) * Geo.G, (s[1] + 0.5) * Geo.G];
    if (Math.hypot(c[0] - t[0], c[1] - t[1]) > 0.45) errs.push(`${name} 的站位被挡住（偏移 ${Math.hypot(c[0] - t[0], c[1] - t[1]).toFixed(2)}）`);
    const path = Geo.astar(g.grid, start, t);
    for (let i = 1; i < path.length - 1; i++) if (!Geo.lineFree(g.grid, path[i - 1], path[i])) { errs.push(`${name} 路径穿过障碍`); break; }
    if (path.length === 2 && !Geo.lineFree(g.grid, start, t) && Math.hypot(start[0] - t[0], start[1] - t[1]) > 0.5) errs.push(`${name} 走不到`);
  }
  if (Geo.wanderCells(g).length < 10) errs.push('可走动的空地太少');
  // 活动时间线：倒咖啡最终回到工位
  const pl = Geo.plan(g, 7, 0, { type: 'coffee', from: 'seat', arg: 0, startedAt: 0 });
  const end = pl.phases.reduce((a, p) => a + (p.kind === 'walk' ? p.leg.ms : p.ms), 0);
  if (Geo.evaluate(pl, end + 10).mode !== 'seat' || Geo.evaluate(pl, pl.phases[0].leg.ms + 100).mode !== 'stand') errs.push('咖啡时间线不正确');
  console.log(errs.length ? '  ✗' : '  ✓', sc.id.padEnd(15), sc.name, errs.length ? '\n      ' + [...new Set(errs)].join('\n      ') : '');
  fails += errs.length ? 1 : 0;
}
if (fails) { console.error(`\n${fails} 个场景有问题 ❌`); process.exit(1); }
console.log(`\n${Scenes.SCENES.length} 个场景全部通过 ✅`);
