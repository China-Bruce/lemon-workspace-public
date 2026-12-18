// 宠物：主人「放出来」的宠物在办公室的空地上溜达（按需加载：办公室里有宠物时才下载，见 app.js NEED_PETS）
// 同步方式：不走 SSE。每只宠物的路线完全由「种子（主人 id + 物品 id）+ 服务器时间」算出来，所有人看到的一模一样：
//   时间切成 16 秒一段；第 n 段的目的地 = 空地格子[hash(种子, n)]，从上一段的目的地沿 A* 走过去（绕开工位 / 墙 / 家具），
//   走到后随机「站着张望」或「坐下」，等下一段。只在走路时以 ~20fps 刷新，停下来就睡到下一次出发；标签页隐藏时完全停止。
// 金刚鹦鹉例外：不在地上走，改为在办公室上空飞一阵、停在桌子 / 架子 / 墙沿上歇一阵。飞停时长和路线由本机自己算（不用和别人对齐）；
//   飞行用 requestAnimationFrame，歇着时只偶尔刷新；标签页隐藏时时钟停住，回来接着飞；系统开了「减少动态效果」就一直停在栖木上。
(function (root) {
  const SLOT = 16000, WALK_MAX = 11000, FPS = 50;
  const SPEED = { pet_turtle: 0.2, pet_hedgehog: 0.24, pet_penguin: 0.32, pet_panda: 0.42, pet_hamster: 0.45, pet_parrot: 0.38, pet_rabbit: 0.62, pet_corgi: 0.6, pet_fox: 0.58 }, DEF_SPEED = 0.55;
  const NAMES = { pet_cat: '橘猫', pet_dog: '小金毛', pet_rabbit: '垂耳兔', pet_hamster: '仓鼠', pet_corgi: '柯基', pet_shiba: '柴犬', pet_parrot: '金刚鹦鹉', pet_turtle: '小乌龟', pet_fox: '小狐狸', pet_hedgehog: '小刺猬', pet_penguin: '小企鹅', pet_panda: '小熊猫' };
  const SIZE = { pet_hamster: 0.72, pet_hedgehog: 0.7, pet_turtle: 0.85, pet_parrot: 0.85, pet_penguin: 0.86, pet_rabbit: 0.9, pet_panda: 0.95 }; // 相对大小（猫狗 = 1）
  const FLY_MIN = 3000, FLY_MAX = 6000, REST_MIN = 4000, REST_MAX = 12000;
  const FLY_Z0 = 1.75, FLY_Z1 = 2.35, PERCH_M = 0.22, CEIL = 2.55;
  const hash = (...a) => {
    let h = 2166136261;
    for (const v of a) { const s = String(v) + '|'; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } }
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return h >>> 0;
  };
  const Geo = root.Geo || (typeof require !== 'undefined' ? require('./geo.js') : null);

  // 可去的空地：Geo.wanderCells（四周 0.35 m 都空着）里最大的连通区域，保证任意两点之间都走得通
  function cells(geo) {
    if (geo._petCells) return geo._petCells;
    const all = Geo.wanderCells(geo), g = geo.grid, { nx, ny, free } = g;
    const comp = new Int32Array(nx * ny).fill(-1), size = [];
    for (let s = 0; s < nx * ny; s++) {
      if (!free[s] || comp[s] >= 0) continue;
      const id = size.length, q = [s]; comp[s] = id; let n = 0;
      while (q.length) {
        const c = q.pop(); n++;
        const i = c % nx, j = (c - i) / nx;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const a = i + di, b = j + dj, k = b * nx + a;
          if (a >= 0 && b >= 0 && a < nx && b < ny && free[k] && comp[k] < 0) { comp[k] = id; q.push(k); }
        }
      }
      size.push(n);
    }
    const big = size.indexOf(Math.max(...size, 0));
    const idx = ([x, y]) => Math.min(ny - 1, Math.floor(y / Geo.G)) * nx + Math.min(nx - 1, Math.floor(x / Geo.G));
    return (geo._petCells = all.filter(p => comp[idx(p)] === big));
  }
  const pathLen = p => { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return L; };
  // 第 n 段：从上一段的目的地走到这一段的目的地（带缓存，A* 每段只算一次）
  function leg(geo, seed, n) {
    const cache = geo._petLegs || (geo._petLegs = new Map()), key = seed + ':' + n;
    let L = cache.get(key);
    if (L) return L;
    const cs = cells(geo);
    if (!cs.length) return null;
    const a = cs[hash(seed, n - 1) % cs.length], b = cs[hash(seed, n) % cs.length];
    const path = a === b ? [a, a] : Geo.astar(geo.grid, a, b);
    L = { a, b, path, len: pathLen(path) };
    if (cache.size > 400) cache.clear();
    cache.set(key, L);
    return L;
  }
  /** 某只宠物在时刻 t（服务器时间，毫秒）的状态：{ x, y, mode: 'walk' | 'idle' | 'sit', hx, hy（朝向）, dist（已走距离，用来做走路动画）, until（这个状态持续到） } */
  function at(geo, seed, slug, t) {
    const t0 = t + (hash(seed, 'phase') % SLOT); // 每只宠物错开出发时间
    const n = Math.floor(t0 / SLOT), tau = t0 - n * SLOT, base = t - tau;
    const L = leg(geo, seed, n);
    if (!L) return null;
    // 房间比 12 米宽（12 人布局）时路线更长：允许多走一会儿，速度不变快（≤ 12 米宽的布局不受影响）
    const wm = WALK_MAX * Math.max(1, geo.W / 12);
    const v = Math.max(SPEED[slug] || DEF_SPEED, L.len / (wm / 1000)), walkMs = (L.len / v) * 1000;
    if (tau < walkMs && L.len > 0) {
      let d = (tau / 1000) * v;
      const dist = d;
      for (let i = 1; i < L.path.length; i++) {
        const p = L.path[i - 1], q = L.path[i], s = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (d <= s || i === L.path.length - 1) { const k = s ? Math.min(1, d / s) : 1; return { x: p[0] + (q[0] - p[0]) * k, y: p[1] + (q[1] - p[1]) * k, mode: 'walk', hx: q[0] - p[0], hy: q[1] - p[1], dist, until: base + walkMs }; }
        d -= s;
      }
    }
    const end = L.path[L.path.length - 1], pr = L.path[Math.max(0, L.path.length - 2)];
    const rest = tau - walkMs, sit = hash(seed, n, 'sit') % 3 !== 0;
    const hx = end[0] - pr[0] || 1, hy = end[1] - pr[1];
    if (rest < 1800 || !sit) {
      // 站着张望：停下一会儿后回头看一眼
      const look = hash(seed, n, 'look') % 2 === 0 && rest > 4000 && rest < 8000;
      return { x: end[0], y: end[1], mode: 'idle', hx: look ? -hx : hx, hy, dist: 0, until: base + walkMs + (rest < 1800 ? 1800 : rest < 4000 ? 4000 : rest < 8000 ? 8000 : SLOT - walkMs) };
    }
    return { x: end[0], y: end[1], mode: 'sit', hx, hy, dist: 0, until: base + SLOT };
  }

  // ---------- 鹦鹉：栖点 + 飞行路线（纯函数，浏览器和 Node 都能跑） ----------
  const clamp = (geo, x, y, z) => ({
    x: Math.max(PERCH_M, Math.min(geo.W - PERCH_M, x)),
    y: Math.max(PERCH_M, Math.min(geo.D - PERCH_M, y)),
    z: Math.max(0.55, Math.min(CEIL, z))
  });
  const wallPt = (wall, a, d, z) => (wall === 'left' ? { x: d, y: a, z } : { x: a, y: d, z });
  /** 可停的地方：自己的桌面优先，还有别人的桌子、书架顶、墙上层板、会议桌 / 球桌、墙沿 */
  function perches(geo, pet) {
    const out = [], want = pet && pet.seat;
    const add = (x, y, z, kind, extra) => {
      const p = clamp(geo, x, y, z);
      out.push({ ...p, kind, prefer: !!(extra && extra.prefer), seat: extra && extra.seat });
    };
    (geo.seats || []).forEach(st => {
      const tb = geo.pods[st.pod] && geo.pods[st.pod].table; if (!tb) return;
      const off = 0.38;
      let x = st.x, y = st.y;
      if (st.face === 'down') { x = st.x + off; y = tb.y0 + 0.16; }
      else if (st.face === 'up') { x = st.x + off; y = tb.y1 - 0.16; }
      else if (st.face === 'right') { x = tb.x0 + 0.16; y = st.y + off; }
      else { x = tb.x1 - 0.16; y = st.y + off; }
      add(x, y, 0.72, 'desk', { prefer: want === st.idx, seat: st.idx });
    });
    const bs = geo.fac && geo.fac.bookshelf;
    if (bs) { const p = wallPt(bs.wall, bs.at + 0.7, 0.22, 1.9); add(p.x, p.y, p.z, 'bookshelf'); }
    const cf = geo.fac && geo.fac.coffee;
    if (cf) { const p = wallPt(cf.wall, cf.at + 0.85, 0.35, 0.91); add(p.x, p.y, p.z, 'coffee'); }
    const mt = geo.fac && geo.fac.meeting;
    if (mt) add(mt.x + 0.28, mt.y - 0.2, 0.74, 'meeting');
    const fo = geo.fac && geo.fac.foosball, ft = fo && fo.table;
    if (ft) add((ft.x0 + ft.x1) / 2, (ft.y0 + ft.y1) / 2, 0.9, 'foosball');
    const sofa = geo.fac && geo.fac.sofa;
    if (sofa) {
      if (sofa.dir === 'down') add(sofa.x + 1.15, sofa.y + 0.12, 0.92, 'sofa');
      else add(sofa.x + 0.12, sofa.y + 1.15, 0.92, 'sofa');
    }
    ((geo.scene && geo.scene.props) || []).forEach(pr => {
      if (pr.type !== 'shelf') return;
      const L = 2.2, p = wallPt(pr.wall, pr.at + L - 0.5, 0.22, 1.76);
      add(p.x, p.y, p.z, 'shelf');
    });
    // 后墙 / 左墙沿：像一条画镜线，飞累了停在上面
    const step = 1.5, zL = 2.15;
    for (let x = 0.7; x < geo.W - 0.5; x += step) add(x, 0.22, zL, 'ledge');
    for (let y = 0.7; y < geo.D - 0.5; y += step) add(0.22, y, zL, 'ledge');
    return out;
  }
  function flightPath(from, to, geo, salt) {
    const h = hash(from.x, from.y, from.z, to.x, to.y, to.z, salt == null ? 'r' : salt);
    const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 0.4;
    const nx = -dy / len, ny = dx / len;
    const side = ((h % 200) / 100 - 1) * Math.min(1.8, 0.5 + len * 0.35);
    const cruise = FLY_Z0 + (h % 61) / 61 * (FLY_Z1 - FLY_Z0);
    const lift = (h >> 8) % 2 ? 1 : -1;
    const p0 = clamp(geo, from.x, from.y, from.z), p3 = clamp(geo, to.x, to.y, to.z);
    const p1 = clamp(geo, from.x + dx * 0.28 + nx * side, from.y + dy * 0.28 + ny * side, cruise + lift * 0.08);
    const p2 = clamp(geo, from.x + dx * 0.72 - nx * side * 0.6, from.y + dy * 0.72 - ny * side * 0.6, cruise - lift * 0.08);
    return [p0, p1, p2, p3];
  }
  function along(path, t) {
    const k = t < 0 ? 0 : t > 1 ? 1 : t, u = 1 - k, uu = u * u, tt = k * k, a = uu * u, b = 3 * uu * k, c = 3 * u * tt, d = tt * k;
    const x = a * path[0].x + b * path[1].x + c * path[2].x + d * path[3].x;
    const y = a * path[0].y + b * path[1].y + c * path[2].y + d * path[3].y;
    const z = a * path[0].z + b * path[1].z + c * path[2].z + d * path[3].z;
    const k2 = Math.min(1, k + 0.04), u2 = 1 - k2, a2 = u2 * u2 * u2, b2 = 3 * u2 * u2 * k2, c2 = 3 * u2 * k2 * k2, d2 = k2 * k2 * k2;
    return { x, y, z, hx: (a2 * path[0].x + b2 * path[1].x + c2 * path[2].x + d2 * path[3].x) - x, hy: (a2 * path[0].y + b2 * path[1].y + c2 * path[2].y + d2 * path[3].y) - y };
  }
  const reduced = () => !!(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const rnd = (a, b) => a + Math.random() * (b - a);

  // ---------- 画面 ----------
  const NS = 'http://www.w3.org/2000/svg';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tr = s => (root.I18N ? I18N.t(s) : s);
  const f1 = v => Math.round(v * 10) / 10;
  let pets = [], office = null, desk = null, timer = 0, raf = 0, hot = null, hotUntil = 0;
  let flights = new Map(), geoKey = '', animT = 0, animLast = 0;
  const list = state => {
    const out = [];
    (state.desks || []).forEach((d, idx) => {
      // v0.28：一个人可以同时放出多只宠物
      if (!d.user) return;
      (d.decor || []).filter(x => x.category === 'pet').forEach(p => out.push({ seed: d.user.id + ':' + (p.id || p.slug), slug: p.slug, name: p.name || '', owner: d.user.nick || d.user.username, uid: d.user.id, seat: idx }));
    });
    return out;
  };
  const label = p => `${p.name || tr(NAMES[p.slug] || '宠物')} · ${p.owner}`;
  const art = (p, sz) => {
    const sh = `<ellipse class="psh" cx="0" cy="-1" rx="${f1(sz * 0.3)}" ry="${f1(sz * 0.05)}" fill="#000" opacity=".12"/>`;
    if (p.slug === 'pet_parrot' && root.Icons) {
      const inner = Icons.item(p.slug).replace(/^<svg[^>]*>/i, '').replace(/<\/svg>\s*$/i, '');
      return `<g class="pb">${sh}<g class="ppose"><g class="pim" transform="translate(${f1(-sz / 2)},${f1(-sz)}) scale(${f1(sz / 64)})">${inner}</g></g></g>`;
    }
    return `<g class="pb">${sh}<g class="ppose"><image href="${root.Icons ? Icons.uri(Icons.item(p.slug)) : ''}" x="${f1(-sz / 2)}" y="${f1(-sz)}" width="${f1(sz)}" height="${f1(sz)}"/></g></g>`;
  };
  const node = (p, sz, cls) => {
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'pet ' + cls); g.dataset.pet = p.seed; g.dataset.slug = p.slug; g.style.cursor = 'pointer';
    g.innerHTML = art(p, sz); g._sz = sz;
    g.addEventListener('pointerenter', () => { hot = p.seed; hotUntil = Infinity; draw(); });
    g.addEventListener('pointerleave', () => { if (hot === p.seed) { hotUntil = Date.now() + 1200; schedule(1250); } });
    g.addEventListener('click', e => { e.stopPropagation(); hot = p.seed; hotUntil = Date.now() + 3500; draw(); schedule(3550); });
    return g;
  };
  // 走路：一跳一跳 + 轻微摇摆；坐下：压扁一点、往下沉；站着：不动（省电）；飞：略前倾、身子随翅膀轻轻起伏
  function pose(g, s, flip, k, ground) {
    const flying = s.mode === 'fly';
    const ph = s.mode === 'walk' ? s.dist * 9 : flying ? s.dist * 16 : 0;
    const bob = s.mode === 'walk' ? Math.abs(Math.sin(ph)) * 2.6 : flying ? Math.sin(ph) * 1.5 : 0;
    const rot = s.mode === 'walk' ? Math.sin(ph) * 4 : flying ? -10 + Math.sin(ph) * 5 : 0;
    const sy = s.mode === 'sit' ? 0.86 : 1, sx = s.mode === 'sit' ? 1.06 : 1;
    const pb = g.firstChild, im = pb.lastChild, sh = pb.firstChild;
    im.setAttribute('transform', `translate(0,${f1(-bob)}) rotate(${f1(rot)} 0 ${f1(-g._sz * 0.3)}) scale(${flip ? -sx : sx},${sy})`);
    // 鹦鹉：飞的时候左右两只翅膀都展开、一起扇（近侧翅膀 pwing + 远侧翅膀 pfar）；停着时收起翅膀（pfold）
    const wing = g.querySelector('.pwing'), far = g.querySelector('.pfar'), fold = g.querySelector('.pfold');
    if (wing) {
      const w = Math.sin(ph * 1.35);
      wing.setAttribute('transform', flying ? `rotate(${f1(-4 - 22 * w)} 27 41)` : '');
      wing.setAttribute('opacity', flying ? '1' : '0');
      if (far) { far.setAttribute('transform', flying ? `rotate(${f1(4 + 20 * w)} 30 40)` : ''); far.setAttribute('opacity', flying ? '1' : '0'); }
    }
    if (fold) fold.setAttribute('opacity', flying ? '0' : '1');
    if (ground && s.z) {
      const k0 = k || 1, dx = (ground.gx - ground.sx) / k0, dy = (ground.gy - ground.sy) / k0;
      const sc = Math.max(0.4, 1 - s.z * 0.18), op = Math.max(0.04, 0.12 * (1 - s.z * 0.28));
      sh.setAttribute('transform', `translate(${f1(dx)},${f1(dy)}) scale(${f1(sc)})`);
      sh.setAttribute('opacity', f1(op));
      sh.setAttribute('rx', f1(g._sz * 0.3));
    } else {
      sh.removeAttribute('transform');
      sh.setAttribute('opacity', '.12');
      sh.setAttribute('rx', f1(g._sz * (0.3 - bob * 0.012)));
    }
    g.dataset.mode = s.mode;
    if (s.z != null) g.dataset.z = String(Math.round(s.z * 100) / 100);
    g.style.pointerEvents = flying ? 'none' : '';
  }
  const tagSvg = (p, x, y) => {
    const s = label(p), w = (root.Office && Office.textW ? Office.textW(s) : s.length * 12) + 22;
    return `<g class="pet-tag" pointer-events="none" translate="no"><rect x="${f1(x - w / 2)}" y="${f1(y - 12)}" width="${f1(w)}" height="24" rx="12" fill="rgba(255,255,255,.95)" stroke="rgba(38,53,45,.1)"/>
      <text x="${f1(x)}" y="${f1(y + 4.5)}" text-anchor="middle" font-size="12.5" font-weight="600" fill="#2F3A35">${esc(s)}</text></g>`;
  };

  function ensureStyle() {
    if (typeof document === 'undefined' || document.getElementById('pet-style')) return;
    const el = document.createElement('style'); el.id = 'pet-style';
    el.textContent = `.pet .ish{display:none}
      .pet[data-mode="fly"]{pointer-events:none}
      .pet[data-mode="perch"] .ppose{animation:pet-bob 2.2s ease-in-out infinite}
      @keyframes pet-bob{0%,100%{translate:0 0}50%{translate:0 -1.6px}}
      @media (prefers-reduced-motion:reduce){.pet .ppose{animation:none!important}}
      .pet-paused .pet .ppose{animation-play-state:paused!important}`;
    document.head.appendChild(el);
  }
  function airLayer(svg) {
    const scene = svg.querySelector('.scene');
    let g = scene && scene.querySelector(':scope > .pet-air');
    if (!g && scene) {
      g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'pet-air');
      scene.appendChild(g);
    }
    return g;
  }
  function animNow() {
    const n = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (!animLast) animLast = n;
    animT += n - animLast;
    animLast = n;
    return animT;
  }
  function holdClock() {
    animLast = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  }
  function pickPerch(geo, p, cur) {
    const spots = perches(geo, p);
    if (!spots.length) return clamp(geo, geo.W / 2, geo.D / 2, 0.72);
    const home = spots.find(s => s.prefer);
    const far = spots.filter(s => !cur || Math.hypot(s.x - cur.x, s.y - cur.y, (s.z - (cur.z || 0))) > 0.45);
    const pool = far.length ? far : spots;
    // 大约三分之一的时间飞回自己的桌子
    if (home && Math.random() < 0.32 && (!cur || Math.hypot(home.x - cur.x, home.y - cur.y) > 0.3)) return home;
    return pool[(Math.random() * pool.length) | 0];
  }
  function homePerch(geo, p) {
    const spots = perches(geo, p);
    return (spots.find(s => s.prefer) || spots[0] || clamp(geo, geo.W / 2, geo.D / 2, 0.72));
  }
  function parrotAt(p, geo, now) {
    const key = (geo.scene && geo.scene.id) + ':' + geo.W + 'x' + geo.D + ':' + (geo.seats || []).length;
    if (key !== geoKey) { flights.clear(); geoKey = key; }
    let st = flights.get(p.seed);
    const quiet = reduced();
    if (!st) {
      const home = homePerch(geo, p);
      st = { mode: 'perch', x: home.x, y: home.y, z: home.z, hx: 1, hy: 0, until: now + rnd(REST_MIN, REST_MAX), to: home };
      if (quiet) st.until = now + 86400e3;
      flights.set(p.seed, st);
    }
    if (quiet) {
      if (st.mode === 'fly') {
        const land = st.to || homePerch(geo, p);
        st = { mode: 'perch', x: land.x, y: land.y, z: land.z, hx: land.x - st.x || 1, hy: land.y - st.y, until: now + 86400e3, to: land };
        flights.set(p.seed, st);
      } else st.until = now + 86400e3;
      return { x: st.x, y: st.y, z: st.z, mode: 'perch', hx: st.hx, hy: st.hy, dist: 0, until: st.until };
    }
    if (st.until > now + REST_MAX + FLY_MAX + 1000) st.until = now + rnd(REST_MIN, REST_MAX);
    if (now >= st.until) {
      if (st.mode === 'fly') {
        const land = st.to || homePerch(geo, p);
        const hx = land.x - (st.from && st.from.x || st.x) || 1, hy = land.y - (st.from && st.from.y || st.y);
        st = { mode: 'perch', x: land.x, y: land.y, z: land.z, hx, hy, until: now + rnd(REST_MIN, REST_MAX), to: land };
      } else {
        const dest = pickPerch(geo, p, st), path = flightPath(st, dest, geo, (Math.random() * 1e9) | 0);
        const ms = rnd(FLY_MIN, FLY_MAX);
        st = { mode: 'fly', from: { x: st.x, y: st.y, z: st.z }, to: dest, path, t0: now, until: now + ms, hx: dest.x - st.x, hy: dest.y - st.y };
      }
      flights.set(p.seed, st);
    }
    if (st.mode === 'fly') {
      const span = Math.max(1, st.until - st.t0), u = Math.min(1, Math.max(0, (now - st.t0) / span));
      const ease = u * u * (3 - 2 * u);
      const q = along(st.path, ease);
      return { x: q.x, y: q.y, z: q.z, mode: 'fly', hx: q.hx || st.hx, hy: q.hy || st.hy, dist: u * 8, until: st.until };
    }
    const look = Math.sin(now / 1700 + hash(p.seed, 'look') / 1e6) > 0.55;
    return { x: st.x, y: st.y, z: st.z, mode: 'perch', hx: look ? -st.hx : st.hx, hy: st.hy, dist: 0, until: Math.min(st.until, now + 700) };
  }
  function forgetPets(alive) {
    const keep = new Set(alive.map(p => p.seed));
    for (const k of flights.keys()) if (!keep.has(k)) flights.delete(k);
  }

  // 俯视 / 正面
  function mount(svg, info, state) {
    if (office) office.nodes.forEach(n => n.remove());
    if (office && office.tag) office.tag.remove();
    office = null;
    pets = list(state);
    forgetPets(pets);
    if (!svg || !info || !info.geo || !pets.length) { schedule(0); return 0; }
    ensureStyle();
    const sz = (root.Office ? Office.S : 46) * 1.02;
    const tag = document.createElementNS(NS, 'g'); tag.setAttribute('class', 'pet-tags'); (svg.querySelector('.ovl') || svg).appendChild(tag);
    office = { svg, info, nodes: pets.map(p => node(p, sz * (SIZE[p.slug] || 1), 'pet-o')), tag, last: {} };
    schedule(0);
    return pets.length;
  }
  // 桌面视角（第一人称）：按到相机的距离插进家具之间（desk.js 在每件东西前放了 .dkz 深度标记）
  function mountDesk(svg, dinfo, state) {
    if (desk) desk.nodes.forEach(n => n.remove());
    if (desk && desk.tag) desk.tag.remove();
    desk = null;
    const ps = list(state);
    if (!svg || !dinfo || !ps.length || !root.DeskView || !DeskView.project) { schedule(0); return 0; }
    if (!pets.length) pets = ps;
    forgetPets(ps);
    ensureStyle();
    const tag = document.createElementNS(NS, 'g'); tag.setAttribute('class', 'pet-tags'); svg.appendChild(tag);
    desk = { svg, info: dinfo, geo: dinfo.geo, nodes: ps.map(p => node(p, 64, 'pet-d')), tag, ps };
    schedule(0);
    return ps.length;
  }
  // v0.28：多只宠物同时放出来后，地上的宠物可能走到同一个点。画之前把靠得太近的地上宠物轻轻推开（只改画面位置，不改路线），
  //   推开后仍要站在可走的地方（不进工位 / 墙 / 家具）；推不开就不推。按种子排序处理，所有人看到的结果一样。
  const GAP = 0.78;
  const freeAt = (geo, x, y) => (geo.grid && geo.grid.ok ? geo.grid.ok(x, y) && geo.grid.ok(x + 0.15, y) && geo.grid.ok(x - 0.15, y) && geo.grid.ok(x, y + 0.15) && geo.grid.ok(x, y - 0.15) : true);
  function spread(geo, ps, ss) {
    const idx = ps.map((p, i) => i).filter(i => ss[i] && ps[i].slug !== 'pet_parrot').sort((a, b) => (ps[a].seed < ps[b].seed ? -1 : 1));
    if (idx.length < 2) return ss;
    const pos = idx.map(i => ({ x: ss[i].x, y: ss[i].y }));
    for (let it = 0; it < 6; it++) for (let a = 0; a < idx.length; a++) for (let b = a + 1; b < idx.length; b++) {
      const A = pos[a], B = pos[b];
      let dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy);
      if (d >= GAP) continue;
      if (d < 1e-3) { const h = hash(ps[idx[a]].seed, ps[idx[b]].seed); dx = Math.cos(h % 628 / 100); dy = Math.sin(h % 628 / 100); d = 1; }
      const push = (GAP - Math.min(d, GAP)) / 2 + 0.01, ux = dx / d, uy = dy / d;
      for (const [P, sg] of [[A, -1], [B, 1]]) {
        const nx = P.x + sg * ux * push, ny = P.y + sg * uy * push;
        if (freeAt(geo, nx, ny)) { P.x = nx; P.y = ny; }
        else { // 推不开：换几个方向试试（垂直方向、斜前方）
          for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI / 4, -Math.PI / 4, Math.PI * 0.75, -Math.PI * 0.75]) {
            const vx = sg * (ux * Math.cos(a) - uy * Math.sin(a)), vy = sg * (ux * Math.sin(a) + uy * Math.cos(a));
            const mx = P.x + vx * push * 1.6, my = P.y + vy * push * 1.6;
            if (freeAt(geo, mx, my)) { P.x = mx; P.y = my; break; }
          }
        }
      }
    }
    const out = ss.slice();
    idx.forEach((i, k) => { if (pos[k].x !== ss[i].x || pos[k].y !== ss[i].y) out[i] = { ...ss[i], x: pos[k].x, y: pos[k].y }; });
    return out;
  }
  const clock = () => (root.People && People.now ? People.now() : Date.now());
  function draw() {
    timer = 0; raf = 0;
    if (typeof document !== 'undefined' && document.hidden) { holdClock(); pauseAnim(true); return; } // 标签页隐藏：停；回来时 visibilitychange 再启动
    pauseAnim(false);
    const t = clock(), now = animNow();
    let next = Infinity, tagHtml = '', dtag = '', flying = false;
    if (hot && hotUntil < Date.now()) hot = null;
    if (office && office.svg.isConnected && !office.svg.closest('.desk-mode')) { // 桌面视角时俯视画面是隐藏的，不用动
      const { info, svg } = office, scene = svg.querySelector('.scene'), air = airLayer(svg);
      const S = spread(info.geo, pets, pets.map(p => (p.slug === 'pet_parrot' ? parrotAt(p, info.geo, now) : at(info.geo, p.seed, p.slug, t))));
      pets.forEach((p, i) => {
        const g = office.nodes[i], s = S[i];
        if (!s) { g.style.display = 'none'; return; }
        const z = s.z || 0;
        const [sx, sy] = info.proj ? info.proj(s.x, s.y, z) : Office.iso(s.x, s.y, z), k = info.scale ? info.scale(s.y) : 1;
        const [ex] = info.proj ? info.proj(s.x + s.hx * 0.01, s.y + s.hy * 0.01, z) : Office.iso(s.x + s.hx * 0.01, s.y + s.hy * 0.01, z);
        const [gx, gy] = z ? (info.proj ? info.proj(s.x, s.y, 0) : Office.iso(s.x, s.y, 0)) : [sx, sy];
        g.setAttribute('transform', `translate(${f1(sx)},${f1(sy)})${k !== 1 ? ` scale(${k.toFixed(3)})` : ''}`);
        pose(g, s, ex < sx - 1e-6, k, z ? { gx, gy, sx, sy } : null);
        const airy = p.slug === 'pet_parrot';
        if (airy) {
          if (g.parentNode !== air) air.appendChild(g);
          if (air && air.parentNode === scene && air.nextSibling) scene.appendChild(air);
        } else {
          const ref = root.People && People.place ? People.place(g, { x0: s.x - 0.12, y0: s.y - 0.12, x1: s.x + 0.12, y1: s.y + 0.12 }) : null;
          if (g.parentNode !== scene || g.nextSibling !== ref) scene.insertBefore(g, ref || null);
        }
        if (hot === p.seed) tagHtml += tagSvg(p, sx, sy - g._sz * k - 12);
        if (s.mode === 'fly') flying = true;
        next = Math.min(next, (s.mode === 'walk' || s.mode === 'fly') ? FPS : s.until - (s.mode === 'perch' ? now : t));
      });
      office.tag.innerHTML = tagHtml;
    }
    if (desk && desk.svg.isConnected) {
      const { svg, info, geo } = desk, scene = svg.querySelector('.dk-scene');
      const marks = scene ? [...scene.querySelectorAll(':scope > .dkz')] : [];
      const DS = spread(geo, desk.ps, desk.ps.map(p => (p.slug === 'pet_parrot' ? parrotAt(p, geo, now) : at(geo, p.seed, p.slug, t))));
      desk.ps.forEach((p, i) => {
        const g = desk.nodes[i], s = DS[i];
        const q = s && DeskView.project(info, [s.x, s.y, s.z || 0]);
        if (!q || q.d < 0.35 || q.x < -200 || q.x > DeskView.VW + 200 || !scene) { g.remove(); if (s) { if (s.mode === 'fly') flying = true; next = Math.min(next, s.mode === 'walk' || s.mode === 'fly' ? FPS * 2 : s.until - (s.mode === 'perch' ? now : t)); } return; }
        const sz = 0.62 * q.k * (SIZE[p.slug] || 1) / 64;
        const e = DeskView.project(info, [s.x + s.hx * 0.01, s.y + s.hy * 0.01, s.z || 0]);
        const ground = (s.z && DeskView.project(info, [s.x, s.y, 0]));
        g.setAttribute('transform', `translate(${f1(q.x)},${f1(q.y)}) scale(${sz.toFixed(3)})`);
        pose(g, s, e && e.x < q.x - 1e-6, 1, ground ? { gx: ground.x, gy: ground.y, sx: q.x, sy: q.y } : null);
        // 画家算法：插在第一件比它近的东西前面
        const ref = marks.find(m => Number(m.dataset.d) < q.d) || null;
        if (g.parentNode !== scene || g.nextSibling !== ref) scene.insertBefore(g, ref);
        if (hot === p.seed) dtag += tagSvg(p, q.x, q.y - 64 * sz - 16);
        if (s.mode === 'fly') flying = true;
        next = Math.min(next, (s.mode === 'walk' || s.mode === 'fly') ? FPS : s.until - (s.mode === 'perch' ? now : t));
      });
      desk.tag.innerHTML = dtag;
    }
    if (hot && hotUntil !== Infinity) next = Math.min(next, hotUntil - Date.now() + 20);
    if (flying) raf = requestAnimationFrame(draw);
    else if (next < Infinity) schedule(Math.max(FPS, Math.min(next + 5, 60000)));
  }
  function pauseAnim(on) {
    if (typeof document === 'undefined') return;
    [office && office.svg, desk && desk.svg].forEach(s => { if (s) s.classList.toggle('pet-paused', !!on); });
  }
  function schedule(ms) { clearTimeout(timer); if (raf) { cancelAnimationFrame(raf); raf = 0; } timer = setTimeout(draw, ms); }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { holdClock(); if (!document.hidden) schedule(0); else pauseAnim(true); });
  /** 测试用：让指定鹦鹉马上起飞或落地（which = slug 或 seed，mode = 'fly' | 'perch'） */
  function nudge(which, mode) {
    const now = animNow();
    pets.filter(p => p.slug === which || p.seed === which).forEach(p => {
      const geo = (office && office.info && office.info.geo) || (desk && desk.geo);
      if (!geo) return;
      parrotAt(p, geo, now);
      const st = flights.get(p.seed); if (!st) return;
      if (mode === 'fly' && st.mode !== 'fly') st.until = now;
      if (mode === 'perch' && st.mode === 'fly') st.until = now;
      if (mode === 'perch' && st.mode === 'perch') st.until = now + rnd(REST_MIN, REST_MAX);
    });
    schedule(0);
  }
  const snap = n => ({ seed: n.dataset.pet, slug: n.dataset.slug, mode: n.dataset.mode, t: n.getAttribute('transform'), parent: n.parentNode && n.parentNode.getAttribute('class'), z: n.dataset.z });
  const api = { at, cells, leg, hash, perches, flightPath, along, spread, mount, mountDesk, nudge, NAMES, SLOT, count: () => pets.length, state: () => ({ office: office ? office.nodes.map(snap) : [], desk: desk ? desk.nodes.map(n => ({ seed: n.dataset.pet, slug: n.dataset.slug, shown: !!n.parentNode, mode: n.dataset.mode, z: n.dataset.z })) : [] }) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Pets = api;
})(typeof window !== 'undefined' ? window : globalThis);
