// 场景几何 + 寻路 + 活动时间线（浏览器和 Node 共用，纯函数、可确定性复现）
(function (root) {
  const G = 0.25;            // 寻路网格
  const INFL = 0.15;         // 障碍物外扩
  const SPEED = 1.7;         // 走路速度（格/秒）
  const ACT_MS = { coffee: 6500, water: 4500, read: 7000, wander: 2200, window: Infinity, sofa: Infinity, meet: Infinity };
  const AUTO = { coffee: 1, water: 1, read: 1, wander: 1 };
  // 活动依赖的设施（coffee 场景自带基础咖啡机）
  const NEEDS = { coffee: 'coffee', water: 'water', sofa: 'sofa', meet: 'meeting', read: 'bookshelf', window: 'window', wander: null, return: null };

  const rect = (x0, y0, x1, y1, kind) => ({ x0, y0, x1, y1, kind });

  /** 桌子尺寸：四人桌组 宽 × 深（默认 3 × 1.5；场景可用 scene.desk 单独指定，如宽桌布局 3 × 3） */
  const DESK = { w: 3, d: 1.5 };
  /** 桌组：dir h = 桌子沿 x 排列（A 侧在 y 小的一边），v = 沿 y 排列（A 侧在 x 小的一边） */
  function podGeo(p, desk) {
    const dk = desk || DESK, cw = dk.w / 2;
    const k = p.k, cols = Math.ceil(k / 2), len = cols * cw, dep = k === 1 ? dk.d / 2 : dk.d;
    const seats = [];
    for (let i = 0; i < k; i++) {
      const col = Math.floor(i / 2), side = i % 2 ? 'B' : 'A', along = cw / 2 + col * cw;
      if (p.dir === 'h') {
        const x = p.x + along, y = side === 'A' ? p.y - 0.5 : p.y + dep + 0.5;
        seats.push({ x, y, side, col, face: side === 'A' ? 'down' : 'up', approach: [x, side === 'A' ? p.y - 1.28 : p.y + dep + 1.28] });
      } else {
        const y = p.y + along, x = side === 'A' ? p.x - 0.5 : p.x + dep + 0.5;
        seats.push({ x, y, side, col, face: side === 'A' ? 'right' : 'left', approach: [side === 'A' ? p.x - 1.28 : p.x + dep + 1.28, y] });
      }
    }
    const table = p.dir === 'h' ? rect(p.x, p.y, p.x + len, p.y + dep) : rect(p.x, p.y, p.x + dep, p.y + len);
    const hasB = k > 1;
    const foot = p.dir === 'h'
      ? rect(p.x - 0.05, p.y - 0.85, p.x + len + 0.05, p.y + dep + (hasB ? 0.85 : 0.05), 'pod')
      : rect(p.x - 0.85, p.y - 0.05, p.x + dep + (hasB ? 0.85 : 0.05), p.y + len + 0.05, 'pod');
    return { ...p, cols, len, dep, seats, table, foot };
  }

  /** 设施几何：占地 + 活动点 */
  function facGeo(key, f) {
    const back = f.wall !== 'left', a = f.at;
    const W = (x0, x1, d0, d1) => back ? rect(x0, d0, x1, d1, key) : rect(d0, x0, d1, x1, key); // 靠墙物体：沿墙 [x0,x1]，离墙 [d0,d1]
    const P = (u, d) => back ? [u, d] : [d, u];
    switch (key) {
      case 'coffee': return { key, wall: back ? 'back' : 'left', at: a, foot: W(a, a + 1.7, 0, 0.65), spots: [P(a + 0.5, 1.15), P(a + 1.2, 1.15)] };
      case 'water': return { key, wall: back ? 'back' : 'left', at: a, foot: W(a, a + 0.55, 0.05, 0.6), spots: [P(a + 0.27, 1.1)] };
      case 'bookshelf': return { key, wall: back ? 'back' : 'left', at: a, foot: W(a, a + 1.4, 0, 0.4), spots: [P(a + 0.4, 0.95), P(a + 1.0, 0.95)] };
      case 'whiteboard': return { key, wall: back ? 'back' : 'left', at: a, foot: null, spots: [] };
      case 'plant': return { key, x: f.x, y: f.y, foot: rect(f.x - 0.3, f.y - 0.3, f.x + 0.3, f.y + 0.3, key), spots: [] };
      case 'floorlamp': case 'purifier': return { key, x: f.x, y: f.y, foot: rect(f.x - 0.26, f.y - 0.26, f.x + 0.26, f.y + 0.26, key), spots: [] };
      case 'foosball': { // 桌上足球机：中心 (x, y)，dir h = 长边沿 x（球门在左右两端），v = 长边沿 y；摇杆从两条长边伸出来
        const h = f.dir !== 'v', a = FOOS.L / 2, b = FOOS.W / 2, r = b + FOOS.ROD;
        const table = h ? rect(f.x - a, f.y - b, f.x + a, f.y + b) : rect(f.x - b, f.y - a, f.x + b, f.y + a);
        const foot = h ? rect(f.x - a, f.y - r, f.x + a, f.y + r, key) : rect(f.x - r, f.y - a, f.x + r, f.y + a, key);
        return { key, x: f.x, y: f.y, dir: h ? 'h' : 'v', table, foot, spots: [] };
      }
      case 'meeting': {
        const { x, y } = f, R = 0.95;
        return { key, x, y, foot: rect(x - 0.6, y - 0.6, x + 0.6, y + 0.6, key), visual: rect(x - 1.15, y - 1.15, x + 1.15, y + 1.15),
          stools: [[x, y - R], [x + R, y], [x, y + R], [x - R, y]],
          places: [[x, y - R], [x - R, y], [x + R, y], [x, y + R]].map(s => ({ final: s, approach: s, pose: 'stool' })) };
      }
      case 'sofa': {
        const { x, y } = f, down = f.dir !== 'right';
        const sofa = down ? rect(x, y, x + 2.3, y + 0.9, 'sofa') : rect(x, y, x + 0.9, y + 2.3, 'sofa');
        const table = down ? rect(x + 0.55, y + 1.75, x + 1.75, y + 2.3, 'sofaTable') : rect(x + 1.75, y + 0.55, x + 2.3, y + 1.75, 'sofaTable');
        const places = [0.65, 1.65].map(u => down
          ? { final: [x + u, y + 0.5], approach: [x + u, y + 1.32], pose: 'sofa' }
          : { final: [x + 0.5, y + u], approach: [x + 1.32, y + u], pose: 'sofa' });
        return { key, x, y, dir: down ? 'down' : 'right', foot: sofa, table, places };
      }
    }
    return null;
  }

  // ---------- 桌上足球机的位置（v0.10）----------
  // 场景没写 fac.foosball 时自动找：假设所有设施都已添置，在公共区域里找一块「桌子 + 两侧站人」都放得下、
  // 离桌组 / 设施 / 墙最宽敞、并且放下以后所有工位和活动点仍然互相走得通的空地。纯函数、按场景缓存，浏览器和 Node 结果一致
  const FOOS = { L: 1.4, W: 0.76, ROD: 0.2 };
  const foosCache = new Map();
  function foosSpot(scene) {
    if (scene.fac && scene.fac.foosball) return scene.fac.foosball;
    if (foosCache.has(scene.id)) return foosCache.get(scene.id);
    const all = Object.keys(scene.fac || {}).filter(k => k !== 'foosball');
    const base = build(scene, all, true);
    const W = scene.W, D = scene.D;
    const obs = base.obstacles.slice();
    Object.values(base.fac).forEach(f => { if (f.visual) obs.push(f.visual); });
    (scene.windows || []).forEach(w => obs.push(w.wall === 'left' ? rect(0, w.at, 1.2, w.at + w.w) : rect(w.at, 0, w.at + w.w, 1.2)));
    const pts = [];
    base.seats.forEach(s => pts.push(s.approach));
    Object.values(base.places).forEach(l => l.forEach(p => { pts.push(p.approach); pts.push(p.final); }));
    const gap = (a, b) => { // 两个矩形的间距；重叠 = -1
      const dx = Math.max(0, a.x0 - b.x1, b.x0 - a.x1), dy = Math.max(0, a.y0 - b.y1, b.y0 - a.y1);
      return dx === 0 && dy === 0 && a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1 ? -1 : Math.hypot(dx, dy);
    };
    let pick = null;
    // 由宽松到紧凑：长边留出站人的空间 side、两端 end、离活动点 tol（小房间只能放得紧凑一点）
    for (const [side, end, tol] of [[0.55, 0.35, 0.2], [0.42, 0.22, 0.1], [0.3, 0.12, 0], [0.22, 0.05, -0.1]]) {
      const cands = [];
      for (const dir of ['h', 'v']) for (let x = 0.5; x < W; x += 0.25) for (let y = 0.5; y < D; y += 0.25) {
        const f = facGeo('foosball', { x, y, dir }).foot;
        const pl = dir === 'h' ? rect(f.x0 - end, f.y0 - side, f.x1 + end, f.y1 + side) : rect(f.x0 - side, f.y0 - end, f.x1 + side, f.y1 + end);
        if (pl.x0 < 0.4 || pl.y0 < 0.4 || pl.x1 > W - 0.3 || pl.y1 > D - 0.3) continue;
        let cl = Math.min(pl.x0, pl.y0, W - pl.x1, D - pl.y1) - 0.4, bad = false;
        for (const o of obs) { const d = gap(pl, o); if (d < 0) { bad = true; break; } cl = Math.min(cl, d); }
        if (bad || pts.some(([px, py]) => px > pl.x0 - tol && px < pl.x1 + tol && py > pl.y0 - tol && py < pl.y1 + tol)) continue;
        const cen = Math.hypot(x - W / 2, y - D * 0.6) / Math.hypot(W, D);
        cands.push({ x, y, dir, score: Math.min(cl, 1.2) - cen * 0.5 + (dir === 'h' ? 0.01 : 0) });
      }
      cands.sort((a, b) => b.score - a.score || a.x - b.x || a.y - b.y);
      for (const c of cands) { if (reachableWith(scene, all, c, pts)) { pick = { x: c.x, y: c.y, dir: c.dir }; break; } }
      if (pick) break;
    }
    foosCache.set(scene.id, pick);
    return pick;
  }
  // 放下桌上足球机后：所有工位 / 活动点是否仍在同一个连通区域里
  function reachableWith(scene, all, spot, pts) {
    const geo = build({ ...scene, fac: { ...scene.fac, foosball: spot } }, [...all, 'foosball'], true);
    const g = geo.grid, seen = new Uint8Array(g.nx * g.ny), cells = pts.map(p => snap(g, p)).filter(Boolean);
    if (!cells.length) return true;
    const st = [cells[0][1] * g.nx + cells[0][0]]; seen[st[0]] = 1;
    while (st.length) {
      const c = st.pop(), i = c % g.nx, j = (c - i) / g.nx;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= g.nx || b >= g.ny) continue;
        const n = b * g.nx + a; if (!seen[n] && g.free[n]) { seen[n] = 1; st.push(n); }
      }
    }
    return cells.every(([i, j]) => seen[j * g.nx + i]);
  }

  /**
   * 计算场景几何
   * scene: 场景配置（见 scenes.js）
   * owned: 已拥有的公共设施（Set/数组），coffee 永远存在
   */
  function build(scene, owned, raw) {
    const has = new Set(owned || []); has.add('coffee'); has.add('window');
    if (!raw && has.has('foosball') && !(scene.fac || {}).foosball) { const sp = foosSpot(scene); scene = sp ? { ...scene, fac: { ...scene.fac, foosball: sp } } : scene; if (!sp) has.delete('foosball'); }
    const W = scene.W, D = scene.D;
    const pods = scene.pods.map(p => podGeo(p, scene.desk));
    const seats = [];
    pods.forEach((p, pi) => p.seats.forEach((s, si) => seats.push({ ...s, pod: pi, idx: seats.length })));
    const fac = {};
    for (const [k, f] of Object.entries(scene.fac || {})) if (has.has(k)) fac[k] = facGeo(k, f);
    const obstacles = [];
    pods.forEach(p => obstacles.push(p.foot));
    for (const f of Object.values(fac)) { if (f.foot) obstacles.push(f.foot); if (f.table && f.key !== 'foosball') obstacles.push(f.table); }
    (scene.props || []).forEach(pr => { if (pr.type === 'plant' || pr.type === 'floorlamp') obstacles.push(rect(pr.x - 0.28, pr.y - 0.28, pr.x + 0.28, pr.y + 0.28, 'prop')); });
    // 活动点
    const places = {};
    const stand = (pts) => pts.map(p => ({ final: p, approach: p, pose: 'stand' }));
    if (fac.coffee) places.coffee = stand(fac.coffee.spots);
    if (fac.water) places.water = stand(fac.water.spots);
    if (fac.bookshelf) places.read = stand(fac.bookshelf.spots);
    if (fac.sofa) places.sofa = fac.sofa.places;
    if (fac.meeting) places.meet = fac.meeting.places;
    const win = (scene.windows || [])[scene.windowSpot || 0];
    if (win) {
      const c = win.at + win.w / 2;
      places.window = stand([-0.45, 0.45].map(d => win.wall === 'left' ? [0.9, c + d] : [c + d, 0.9]));
    }
    const geo = { scene, W, D, pods, seats, fac, obstacles, places, has };
    geo.grid = makeGrid(geo);
    return geo;
  }

  // ---------- 寻路 ----------
  function makeGrid(geo) {
    const nx = Math.floor(geo.W / G), ny = Math.floor(geo.D / G);
    const free = new Uint8Array(nx * ny);
    const ob = geo.obstacles.map(r => rect(r.x0 - INFL, r.y0 - INFL, r.x1 + INFL, r.y1 + INFL));
    const ok = (x, y) => x >= 0.4 && y >= 0.4 && x <= geo.W - 0.3 && y <= geo.D - 0.3 && !ob.some(r => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) free[j * nx + i] = ok((i + 0.5) * G, (j + 0.5) * G) ? 1 : 0;
    return { nx, ny, free, ok };
  }
  const cellOf = (grid, p) => [Math.max(0, Math.min(grid.nx - 1, Math.floor(p[0] / G))), Math.max(0, Math.min(grid.ny - 1, Math.floor(p[1] / G)))];
  const center = (i, j) => [(i + 0.5) * G, (j + 0.5) * G];
  function snap(grid, p) {
    const [ci, cj] = cellOf(grid, p);
    let best = null, bd = Infinity;
    for (let r = 0; r <= 12 && !best; r++) {
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        if (i < 0 || j < 0 || i >= grid.nx || j >= grid.ny || !grid.free[j * grid.nx + i]) continue;
        const c = center(i, j), d = (c[0] - p[0]) ** 2 + (c[1] - p[1]) ** 2;
        if (d < bd) { bd = d; best = [i, j]; }
      }
    }
    return best;
  }
  function lineFree(grid, a, b) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 0.08);
    for (let k = 1; k < n; k++) { const t = k / n; if (!grid.ok(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) return false; }
    return true;
  }
  /** A*（8 方向，禁止切角）+ 视线平滑；返回世界坐标点列 */
  function astar(grid, a, b) {
    const s = snap(grid, a), g = snap(grid, b);
    if (!s || !g) return [a, b];
    const { nx, ny, free } = grid, N = nx * ny;
    const si = s[1] * nx + s[0], gi = g[1] * nx + g[0];
    const gs = new Float64Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const heap = []; // [f, idx]
    const push = (f, i) => { heap.push([f, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    const h = i => { const dx = Math.abs((i % nx) - g[0]), dy = Math.abs(Math.floor(i / nx) - g[1]); return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy); };
    gs[si] = 0; push(h(si), si);
    while (heap.length) {
      const [, cur] = pop();
      if (cur === gi) break;
      if (closed[cur]) continue; closed[cur] = 1;
      const ci = cur % nx, cj = (cur - ci) / nx;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const i = ci + di, j = cj + dj;
        if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
        const n = j * nx + i;
        if (!free[n] || closed[n]) continue;
        if (di && dj && (!free[cj * nx + i] || !free[j * nx + ci])) continue;
        const ng = gs[cur] + (di && dj ? 1.4142 : 1);
        if (ng < gs[n]) { gs[n] = ng; came[n] = cur; push(ng + h(n), n); }
      }
    }
    if (si !== gi && came[gi] < 0) return [a, b];
    const cells = [];
    for (let c = gi; c !== -1; c = c === si ? -1 : came[c]) cells.push(center(c % nx, Math.floor(c / nx)));
    cells.reverse();
    // 视线平滑
    const out = [cells[0]];
    let i = 0;
    while (i < cells.length - 1) {
      let j = cells.length - 1;
      while (j > i + 1 && !lineFree(grid, cells[i], cells[j])) j--;
      out.push(cells[j]); i = j;
    }
    return out;
  }

  // ---------- 活动时间线 ----------
  const near = (p, q) => Math.abs(p[0] - q[0]) < 1e-6 && Math.abs(p[1] - q[1]) < 1e-6;
  function seatPlace(geo, seatIdx) { const s = geo.seats[seatIdx]; return s ? { final: [s.x, s.y], approach: s.approach, pose: 'seat' } : null; }
  function wanderCells(geo) {
    if (geo._wander) return geo._wander;
    const g = geo.grid, out = [];
    for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
      const [x, y] = center(i, j);
      if ((i + j) % 2 === 0 && [[0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]].every(([dx, dy]) => g.ok(x + dx, y + dy))) out.push([x, y]);
    }
    return (geo._wander = out);
  }
  function spotPlace(geo, type, uid, arg) {
    if (type === 'wander') { const c = wanderCells(geo); const p = c.length ? c[arg % c.length] : [geo.W / 2, geo.D / 2]; return { final: p, approach: p, pose: 'stand' }; }
    const list = geo.places[type];
    if (!list || !list.length) return null;
    return list[uid % list.length];
  }
  function legs(geo, a, b) {
    const pts = [];
    if (a.raw) pts.push(a.raw);
    else if (!near(a.final, a.approach)) pts.push(a.final);
    const mid = astar(geo.grid, a.raw || a.approach, b.approach);
    for (const p of mid) if (!pts.length || !near(pts[pts.length - 1], p)) pts.push(p);
    if (!pts.length || !near(pts[pts.length - 1], b.approach)) pts.push(b.approach);
    if (!near(b.final, b.approach)) pts.push(b.final);
    let len = 0; const cum = [0];
    for (let i = 1; i < pts.length; i++) { len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); cum.push(len); }
    return { pts, cum, len, ms: len / SPEED * 1000 };
  }
  /** 生成某人的活动计划；返回 null 表示坐在工位上 */
  function plan(geo, uid, seatIdx, act) {
    if (!act || !act.type) return null;
    const seat = seatPlace(geo, seatIdx);
    if (!seat) return null;
    const f = act.from;
    let from;
    if (f && typeof f === 'object' && 'x' in f) from = { raw: [f.x, f.y] };
    else if (f && typeof f === 'object' && f.spot) from = spotPlace(geo, f.spot, uid, act.arg) || seat;
    else from = seat;
    if (act.type === 'return') {
      if (from === seat) return null;
      return { type: 'return', phases: [{ kind: 'walk', leg: legs(geo, from, seat) }] };
    }
    const target = spotPlace(geo, act.type, uid, act.arg || 0);
    if (!target) return null;
    const phases = [{ kind: 'walk', leg: legs(geo, from, target) }, { kind: 'act', ms: ACT_MS[act.type] || 3000, place: target }];
    if (AUTO[act.type]) phases.push({ kind: 'walk', leg: legs(geo, target, seat), carry: act.type === 'coffee' || act.type === 'water' ? act.type : null });
    return { type: act.type, phases, target };
  }
  /** 在 t 毫秒时的状态 */
  function evaluate(pl, t) {
    if (!pl) return { mode: 'seat' };
    let acc = 0;
    for (const ph of pl.phases) {
      const dur = ph.kind === 'walk' ? ph.leg.ms : ph.ms;
      if (t < acc + dur) {
        const lt = Math.max(0, t - acc);
        if (ph.kind === 'act') {
          const p = ph.place;
          return { mode: p.pose, x: p.final[0], y: p.final[1], act: pl.type, progress: Number.isFinite(dur) ? lt / dur : null, endsIn: dur - lt };
        }
        const d = lt / 1000 * SPEED, { pts, cum } = ph.leg;
        let k = 1; while (k < cum.length - 1 && cum[k] < d) k++;
        const seg = cum[k] - cum[k - 1] || 1, u = Math.min(1, Math.max(0, (d - cum[k - 1]) / seg));
        const a = pts[k - 1], b = pts[k] || a;
        return { mode: 'walk', x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u, dx: b[0] - a[0], dy: b[1] - a[1], dist: d, carry: ph.carry || null, heading: pl.type };
      }
      acc += dur;
    }
    return { mode: 'seat' };
  }

  const api = { FOOS, foosSpot, DESK, G, SPEED, ACT_MS, AUTO, NEEDS, build, astar, snap, lineFree, plan, evaluate, wanderCells, podGeo, facGeo };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Geo = api;
})(typeof window !== 'undefined' ? window : globalThis);
