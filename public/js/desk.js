/* 桌面视角（第一人称）：坐在自己工位上往前看。
 * 完全按办公室数据实时画出来（布局坐标 + 主题 / 皮肤 + 工位装饰 + 在线 / 活动状态），不需要为每个办公室准备图片。
 * 做法：用同一套场景坐标（单位：米，x 沿后墙、y 沿左墙、z 向上）放一台固定的透视相机——
 * 眼睛在椅子稍后方、高 1.18 m，朝工位正对的方向，微微低头；不能转动。
 * 画法是画家算法：房间壳（地面 / 墙 / 天花板 + 墙上的窗、Logo、白板…）→ 家具 / 人按到相机的距离由远到近 → 夜间光照 → 名牌。 */
(function () {
  const VW = 1600, VH = 900, FOC = 640, EYE = 1.25, BACK = 0.08, PITCH = 0.3, NEAR = 0.06, LID = 0.26; // 桌面视角的屏幕比俯视画面矮一些，好让对面的同事露出来
  const DIRV = { down: [0, 1], up: [0, -1], right: [1, 0], left: [-1, 0] };
  const f1 = n => (Math.round(n * 10) / 10).toString();
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shade = (hex, k) => { const n = parseInt(String(hex).slice(1), 16); const f = c => Math.max(0, Math.min(255, Math.round(c * k))); return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(c => f(c).toString(16).padStart(2, '0')).join(''); };
  const t = (s, ...v) => (window.I18N ? I18N.t(s, ...v) : s);

  function camera(seat) {
    const [dx, dy] = DIRV[seat.face] || [0, -1];
    return { x: seat.x - dx * BACK, y: seat.y - dy * BACK, z: EYE, dx, dy, cp: Math.cos(PITCH), sp: Math.sin(PITCH) };
  }
  // 世界坐标 → 相机坐标 [右, 上, 前]
  const toCam = (c, p) => {
    const rx = p[0] - c.x, ry = p[1] - c.y, rz = p[2] - c.z, h = rx * c.dx + ry * c.dy;
    return [-rx * c.dy + ry * c.dx, h * c.sp + rz * c.cp, h * c.cp - rz * c.sp];
  };
  const scr = q => [VW / 2 + FOC * q[0] / q[2], VH / 2 - FOC * q[1] / q[2]];
  // 近平面裁剪（Sutherland–Hodgman，只裁「前」这一维）
  function clip(qs) {
    const out = [];
    for (let i = 0; i < qs.length; i++) {
      const a = qs[i], b = qs[(i + 1) % qs.length], ia = a[2] >= NEAR, ib = b[2] >= NEAR;
      if (ia) out.push(a);
      if (ia !== ib) { const k = (NEAR - a[2]) / (b[2] - a[2]); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, NEAR]); }
    }
    return out;
  }

  function render(svg, opts) {
    const t0 = performance.now();
    const sc = Scenes.byId[opts.sceneId] || Scenes.defaultFor(Math.max(1, (opts.desks || []).length || 8));
    const T = Scenes.skinned(Scenes.THEMES[sc.theme], opts.skin);
    const owned = new Set(Object.keys(opts.facilities || {}));
    const geo = Geo.build(sc, owned);
    const desks = opts.desks || [], me = opts.me;
    const myIdx = desks.findIndex(d => d.user && me && d.user.id === me.id);
    const seat = geo.seats[myIdx]; // 没有工位 → 没有桌面视角
    if (!seat) { svg.innerHTML = ''; return null; }
    const cam = camera(seat), { W, D } = sc, H = Office.H, P = 'dk';
    const C = p => toCam(cam, p), depth = p => C(p)[2];
    const pts = ps => { const q = clip(ps.map(C)); return q.length < 3 ? null : q.map(scr); };
    const poly = (ps, fill, extra = '') => { const q = pts(ps); return q ? `<path d="M${q.map(p => f1(p[0]) + ' ' + f1(p[1])).join('L')}Z" fill="${fill}" ${extra}/>` : ''; };
    const seg = (a, b, stroke, w, extra = '') => {
      let qa = C(a), qb = C(b);
      if (qa[2] < NEAR && qb[2] < NEAR) return '';
      if (qa[2] < NEAR || qb[2] < NEAR) { const k = (NEAR - qa[2]) / (qb[2] - qa[2]), m = [qa[0] + (qb[0] - qa[0]) * k, qa[1] + (qb[1] - qa[1]) * k, NEAR]; if (qa[2] < NEAR) qa = m; else qb = m; }
      const [x1, y1] = scr(qa), [x2, y2] = scr(qb);
      return `<path d="M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}" stroke="${stroke}" stroke-width="${w}" ${extra}/>`;
    };
    // 凸长方体：只画朝向相机的面（凸体的可见面互不遮挡）
    const box = (x0, y0, z0, x1, y1, z1, c, extra = '') => {
      let s = '';
      if (cam.z > z1) s += poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], c[0], extra);
      if (cam.z < z0) s += poly([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], shade(c[1], 0.8), extra);
      if (cam.x < x0) s += poly([[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], c[1], extra);
      if (cam.x > x1) s += poly([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], c[1], extra);
      if (cam.y < y0) s += poly([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], c[2], extra);
      if (cam.y > y1) s += poly([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], c[2], extra);
      return s;
    };
    // 自己的桌面：眼睛在桌面之上，所以屏幕上落在自己桌面投影里的、整个低于桌面的东西（别的桌子的桌腿 / 桌沿、椅子下半截、矮家具…）
    // 一定在桌面后面、被桌面挡住。画家算法只按「到相机的距离」排序，相邻桌组的桌子比自己（双排、很深）的桌子「近」，会被后画、盖到桌面上——
    // 所以这些低于桌面的部分统一用「挖掉自己桌面」的裁剪路径来画，跟绘制顺序无关
    const TOPZ = 0.78, myTb = geo.pods[seat.pod].table;
    const myTop = pts([[myTb.x0, myTb.y0, TOPZ], [myTb.x1, myTb.y0, TOPZ], [myTb.x1, myTb.y1, TOPZ], [myTb.x0, myTb.y1, TOPZ]]);
    const underClip = myTop ? `<clipPath id="${P}under"><path clip-rule="evenodd" d="M${-VW} ${-VH}H${2 * VW}V${2 * VH}H${-VW}Z M${myTop.map(q => f1(q[0]) + ' ' + f1(q[1])).join('L')}Z"/></clipPath>` : '';
    const under = (html, what) => html && myTop ? `<g class="dk-under" data-what="${what}" clip-path="url(#${P}under)">${html}</g>` : html;
    // 跨过桌面高度的长方体：桌面以下那段裁掉，以上照常
    const boxS = (x0, y0, z0, x1, y1, z1, c, what, extra = '') => z1 <= TOPZ ? under(box(x0, y0, z0, x1, y1, z1, c, extra), what)
      : z0 >= TOPZ ? box(x0, y0, z0, x1, y1, z1, c, extra) : under(box(x0, y0, z0, x1, y1, TOPZ, c, extra), what) + box(x0, y0, TOPZ, x1, y1, z1, c, extra);
    const circle = (cx, cy, cz, r, plane, fill, extra = '', n = 20) => {
      const ps = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, u = Math.cos(a) * r, v = Math.sin(a) * r;
        ps.push(plane === 'z' ? [cx + u, cy + v, cz] : plane === 'y' ? [cx + u, cy, cz + v] : [cx, cy + u, cz + v]);
      }
      return poly(ps, fill, extra);
    };
    // 墙面局部坐标：back 墙 (u→+x)，left 墙 (u→-y，人面向左墙时从左往右读)；off = 离墙的距离
    const wallPt = (wall, u, z, off = 0.012) => wall === 'left' ? [off, u, z] : [u, off, z];
    const wallQuad = (wall, a0, a1, z0, z1, fill, extra, off) => poly([wallPt(wall, a0, z0, off), wallPt(wall, a1, z0, off), wallPt(wall, a1, z1, off), wallPt(wall, a0, z1, off)], fill, extra);
    // 墙上的图片：用三个投影角点求仿射（Logo 等小面积，近似足够）
    const wallImage = (wall, a0, a1, zTop, h, href, extra = '') => {
      const L = wall === 'left', s0 = L ? a1 : a0, s1 = L ? a0 : a1;
      const qo = C(wallPt(wall, s0, zTop, 0.02)), qu = C(wallPt(wall, s1, zTop, 0.02)), qv = C(wallPt(wall, s0, zTop - h, 0.02));
      if (qo[2] < NEAR || qu[2] < NEAR || qv[2] < NEAR) return '';
      const o = scr(qo), u = scr(qu), v = scr(qv), Wp = Math.abs(a1 - a0) * 100, Hp = h * 100;
      const m = [(u[0] - o[0]) / Wp, (u[1] - o[1]) / Wp, (v[0] - o[0]) / Hp, (v[1] - o[1]) / Hp, o[0], o[1]].map(n => +n.toFixed(4));
      return `<image href="${esc(href)}" width="${f1(Wp)}" height="${f1(Hp)}" preserveAspectRatio="xMidYMid meet" transform="matrix(${m.join(',')})" ${extra}/>`;
    };
    // 贴着地面 / 桌面的点上的小图标（公告牌式，正对相机，按距离缩放）
    const icon = (slug, x, y, z, size, extra = '') => {
      const q = C([x, y, z]); if (q[2] < NEAR * 3) return '';
      const [sx, sy] = scr(q), px = size * FOC / q[2];
      return `<image href="${Icons.uri(Icons.item(slug))}" x="${f1(sx - px / 2)}" y="${f1(sy - px * 0.94)}" width="${f1(px)}" height="${f1(px)}" ${extra}/>`;
    };

    const items = []; // [depth, html]
    const add = (d, html) => { if (html) items.push([d, html]); };

    // ---------- defs ----------
    const defs = `<defs>
      <linearGradient id="${P}sky" x1="0" y1="0" x2="0" y2="1"><stop class="sky0" offset="0" stop-color="#C6DCE9"/><stop class="sky1" offset="1" stop-color="#EEF3F1"/></linearGradient>
      <linearGradient id="${P}wb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.wallB[0]}"/><stop offset="1" stop-color="${T.wallB[1]}"/></linearGradient>
      <linearGradient id="${P}wl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.wallL[0]}"/><stop offset="1" stop-color="${T.wallL[1]}"/></linearGradient>
      <linearGradient id="${P}fl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.floor[1]}"/><stop offset="1" stop-color="${T.floor[0]}"/></linearGradient>
      <linearGradient id="${P}scr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#43566A"/><stop offset="1" stop-color="#2C3844"/></linearGradient>
      <linearGradient id="${P}wash" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#FFF1D2" stop-opacity=".97"/><stop offset="1" stop-color="#FFE2A8" stop-opacity="0"/></linearGradient>
      <radialGradient id="${P}vig" cx=".5" cy=".45" r=".75"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#2A2018" stop-opacity=".16"/></radialGradient>
      ${underClip}
    </defs>`;

    // ---------- 房间壳 ----------
    let shell = poly([[0, 0, H], [W, 0, H], [W, D, H], [0, D, H]], shade(T.wallB[0], 1.015));
    shell += poly([[0, 0, 0], [W, 0, 0], [W, D, 0], [0, D, 0]], `url(#${P}fl)`);
    // 地面纹理（木地板 / 地砖）
    const ln = T.line || '#DED5C9';
    if (T.pattern === 'planks' || T.pattern === 'herring') for (let x = 0.6; x < W; x += 0.6) shell += seg([x, 0, 0.001], [x, D, 0.001], ln, 1, 'opacity=".7"');
    else if (T.pattern !== 'concrete') { for (let x = 1; x < W; x += 1) shell += seg([x, 0, 0.001], [x, D, 0.001], ln, 1, 'opacity=".6"'); for (let y = 1; y < D; y += 1) shell += seg([0, y, 0.001], [W, y, 0.001], ln, 1, 'opacity=".6"'); }
    shell += poly([[0, 0, 0], [W, 0, 0], [W, 0, H], [0, 0, H]], `url(#${P}wb)`, 'class="wall-back"');
    shell += poly([[0, 0, 0], [0, D, 0], [0, D, H], [0, 0, H]], `url(#${P}wl)`, 'class="wall-left"');
    shell += poly([[W, 0, 0], [W, D, 0], [W, D, H], [W, 0, H]], `url(#${P}wl)`, 'class="wall-right"');
    shell += poly([[0, D, 0], [W, D, 0], [W, D, H], [0, D, H]], `url(#${P}wb)`, 'class="wall-front"');
    if (T.brick) for (let z = 0.3; z < H; z += 0.3) shell += seg([0, 0.01, z], [W, 0.01, z], shade(T.wallB[1], 0.9), 1, 'opacity=".55"');
    const trim = T.trim || T.line;
    shell += poly([[0, 0.01, 0], [W, 0.01, 0], [W, 0.01, 0.1], [0, 0.01, 0.1]], trim) + poly([[0.01, 0, 0], [0.01, D, 0], [0.01, D, 0.1], [0.01, 0, 0.1]], trim);
    shell += poly([[W - 0.01, 0, 0], [W - 0.01, D, 0], [W - 0.01, D, 0.1], [W - 0.01, 0, 0.1]], trim) + poly([[0, D - 0.01, 0], [W, D - 0.01, 0], [W, D - 0.01, 0.1], [0, D - 0.01, 0.1]], trim);
    // 天花板与墙的交线，帮助读出空间
    shell += seg([0, 0, H], [W, 0, H], shade(T.wallB[1], 0.9), 1.2) + seg([0, 0, H], [0, D, H], shade(T.wallB[1], 0.9), 1.2) + seg([W, 0, H], [W, D, H], shade(T.wallB[1], 0.9), 1.2) + seg([0, D, H], [W, D, H], shade(T.wallB[1], 0.9), 1.2);
    // 窗户（真实天色：.sky0/.sky1/.stars/.hill 由 Office.setDaylight 按时间刷新）
    (sc.windows || []).forEach(w => {
      const tall = T.window === 'tall' || T.window === 'arch', z0 = tall ? 0.62 : 1.05, z1 = tall ? 2.72 : 2.6, a0 = w.at, a1 = w.at + w.w, wl = w.wall;
      const A = wl === 'left' ? [a1, a0] : [a0, a1]; // 从左往右
      const U = k => A[0] + (A[1] - A[0]) * k, Z = k => z0 + (z1 - z0) * k;
      let s = wallQuad(wl, a0 - 0.07, a1 + 0.07, z0 - 0.07, z1 + 0.07, T.frame, '', 0.01);
      s += wallQuad(wl, a0, a1, z0, z1, `url(#${P}sky)`, 'class="glass"', 0.014);
      s += poly([wallPt(wl, U(0), Z(0), 0.016), wallPt(wl, U(0.3), Z(0.34), 0.016), wallPt(wl, U(0.55), Z(0.2), 0.016), wallPt(wl, U(0.82), Z(0.4), 0.016), wallPt(wl, U(1), Z(0.26), 0.016), wallPt(wl, U(1), Z(0), 0.016)], '#BFD2C9', 'class="hill" opacity=".85"');
      s += poly([wallPt(wl, U(0), Z(0), 0.017), wallPt(wl, U(0.25), Z(0.16), 0.017), wallPt(wl, U(0.62), Z(0.08), 0.017), wallPt(wl, U(1), Z(0.15), 0.017), wallPt(wl, U(1), Z(0), 0.017)], '#A9C1B4', 'class="hill" opacity=".8"');
      s += `<g class="stars" opacity="0">${circle(...wallPt(wl, U(0.72), Z(0.8), 0.018), Math.min(w.w, z1 - z0) * 0.07, wl === 'left' ? 'x' : 'y', '#F6EFD6')}${[[0.2, 0.86], [0.38, 0.7], [0.55, 0.9], [0.88, 0.62]].map(([a, b]) => circle(...wallPt(wl, U(a), Z(b), 0.018), 0.012, wl === 'left' ? 'x' : 'y', '#FFFFFF', '', 6)).join('')}</g>`;
      const mul = T.window === 'shoji' ? [0.25, 0.5, 0.75] : T.window === 'factory' ? [1 / 3, 2 / 3] : [0.5];
      mul.forEach(k => (s += seg(wallPt(wl, U(k), z0, 0.02), wallPt(wl, U(k), z1, 0.02), T.frame, 3)));
      [T.window === 'factory' ? [1 / 3, 2 / 3] : [0.55]].flat().forEach(k => (s += seg(wallPt(wl, U(0), Z(k), 0.02), wallPt(wl, U(1), Z(k), 0.02), T.frame, 3)));
      s += wallQuad(wl, a0 - 0.1, a1 + 0.1, z0 - 0.1, z0 - 0.05, shade(T.frame, 0.94), '', 0.03);
      shell += `<g class="dk-window">${s}</g>`;
    });
    // 公司 Logo 牌匾
    if (sc.logo) {
      const lg = sc.logo, w = lg.w || 1.8, h = 0.72, zt = lg.z || 2.78, style = (opts.logo && opts.logo.style) || 'acrylic';
      const bg = style === 'wood' ? '#B88A5E' : style === 'glow' ? '#262B30' : 'rgba(255,255,255,.7)';
      let s = wallQuad(lg.wall, lg.at, lg.at + w, zt - h, zt, bg, style === 'acrylic' ? 'stroke="#fff" stroke-width="1.5"' : '', 0.016);
      const href = opts.logo && (opts.logo.src || opts.logo.url) ? (opts.logo.src || opts.logo.url) : (style === 'acrylic' ? Office.brand.dark : Office.brand.light);
      s += wallImage(lg.wall, lg.at + 0.1, lg.at + w - 0.1, zt - 0.1, h - 0.2, href, 'class="brand-logo"');
      shell += `<g class="dk-logo">${s}</g>`;
    }
    if (geo.fac.whiteboard) {
      const f = sc.fac.whiteboard, wl = f.wall === 'left' ? 'left' : 'back', a = f.at;
      shell += wallQuad(wl, a, a + 1.6, 0.95, 2.05, '#B9BEC2', '', 0.015) + wallQuad(wl, a + 0.04, a + 1.56, 0.99, 2.01, '#FBFCFC', '', 0.02);
      shell += seg(wallPt(wl, a + 0.2, 1.7, 0.025), wallPt(wl, a + 0.8, 1.62, 0.025), '#6F87A6', 2) + wallQuad(wl, a + 1.05, a + 1.25, 1.4, 1.6, '#F3D98B', '', 0.025) + wallQuad(wl, a + 1.28, a + 1.46, 1.62, 1.8, '#BFD7C4', '', 0.025);
    }
    (sc.props || []).forEach(pr => {
      if (!pr.wall || pr.at == null) return;
      const wl = pr.wall === 'left' ? 'left' : 'back', z = pr.z || 2.3;
      if (pr.type === 'clock') {
        const [x, y] = wallPt(wl, pr.at, z, 0.02), pl = wl === 'left' ? 'x' : 'y';
        shell += circle(x, y, z, 0.24, pl, '#5A5550') + circle(...wallPt(wl, pr.at, z, 0.03), 0.2, pl, '#FFFDF8');
        shell += seg(wallPt(wl, pr.at, z, 0.035), wallPt(wl, pr.at, z + 0.13, 0.035), '#3E3A36', 2) + seg(wallPt(wl, pr.at, z, 0.035), wallPt(wl, pr.at + (wl === 'left' ? -0.09 : 0.09), z, 0.035), '#3E3A36', 2);
      } else if (pr.type === 'art') {
        shell += wallQuad(wl, pr.at, pr.at + 1.2, z - 0.8, z, T.frame === '#FFFFFF' ? '#B9A58C' : T.frame, '', 0.015) + wallQuad(wl, pr.at + 0.06, pr.at + 1.14, z - 0.74, z - 0.06, T.accent || '#7E9A86', 'opacity=".75"', 0.02);
      } else if (pr.type === 'shelf') {
        shell += wallQuad(wl, pr.at, pr.at + 1.2, z - 0.04, z, shade(T.desk[1], 0.95), '', 0.03);
        [['#9DB2A1', 0.1, 0.24], ['#D8B4A0', 0.2, 0.2], ['#A7B5C6', 0.29, 0.26], ['#E5D3B3', 0.4, 0.18]].forEach(([c, u, hh]) => (shell += wallQuad(wl, pr.at + u, pr.at + u + 0.08, z, z + hh, c, '', 0.04)));
      }
    });
    // 壁灯（与俯视画面同一套位置：靠近天花板、避开窗户 / Logo）
    const sconces = Office.sconces ? Office.sconces(sc) : [];
    let wash = '';
    sconces.forEach(({ wall, at }) => {
      if (wall === 'right') return;
      const z = H - 0.32;
      shell += wallQuad(wall, at - 0.03, at + 0.03, z - 0.14, z, '#B9A27C', '', 0.02) + wallQuad(wall, at - 0.13, at + 0.13, z - 0.06, z + 0.06, '#E9C98E', 'class="sconce"', 0.06);
      wash += poly([wallPt(wall, at - 0.14, z + 0.06, 0.03), wallPt(wall, at + 0.14, z + 0.06, 0.03), wallPt(wall, at + 0.55, H, 0.03), wallPt(wall, at - 0.55, H, 0.03)], `url(#${P}wash)`);
      wash += wallQuad(wall, at - 0.13, at + 0.13, z + 0.04, z + 0.07, '#FFF6DD', '', 0.065);
    });

    // ---------- 公共设施 / 落地物 ----------
    const fac = geo.fac, F = (k) => fac[k] && fac[k].foot;
    if (F('coffee')) { const r = F('coffee'); add(depth([(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 0.5]), boxS(r.x0, r.y0, 0, r.x1, r.y1, 0.9, T.desk, 'coffee') + icon(owned.has('coffee_pro') ? 'f_coffee_pro' : 'f_coffee_pro', (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 0.9, 0.62)); }
    if (F('water')) { const r = F('water'); add(depth([(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 0.5]), icon('f_water', (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 0, 1.3)); }
    if (F('bookshelf')) { const r = F('bookshelf'); add(depth([(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 0.9]), boxS(r.x0, r.y0, 0, r.x1, r.y1, 1.9, ['#C9AE8C', '#B89B78', '#BFA27F'], 'bookshelf') + icon('f_bookshelf', (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2 + (sc.fac.bookshelf.wall === 'left' ? 0 : 0.2), 0.05, 1.8)); }
    if (fac.sofa) { const r = fac.sofa.foot, tb = fac.sofa.table; add(depth([(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 0.4]), boxS(r.x0, r.y0, 0.1, r.x1, r.y1, 0.45, T.sofa, 'sofa') + (fac.sofa.dir === 'down' ? boxS(r.x0, r.y0, 0.45, r.x1, r.y0 + 0.25, 0.85, T.sofa, 'sofa') : boxS(r.x0, r.y0, 0.45, r.x0 + 0.25, r.y1, 0.85, T.sofa, 'sofa')));
      if (tb) add(depth([(tb.x0 + tb.x1) / 2, (tb.y0 + tb.y1) / 2, 0.3]), boxS(tb.x0, tb.y0, 0, tb.x1, tb.y1, 0.4, T.desk, 'sofa-table')); }
    if (fac.meeting) { const m = fac.meeting; add(depth([m.x, m.y, 0.6]), under(box(m.x - 0.05, m.y - 0.05, 0, m.x + 0.05, m.y + 0.05, 0.72, T.leg) + circle(m.x, m.y, 0.75, 0.62, 'z', T.desk[0], `stroke="${T.desk[1]}" stroke-width="1.5"`, 28), 'meeting'));
      m.stools.forEach(([x, y]) => add(depth([x, y, 0.3]), boxS(x - 0.16, y - 0.16, 0, x + 0.16, y + 0.16, 0.45, T.chair, 'stool'))); }
    if (fac.plant) add(depth([fac.plant.x, fac.plant.y, 0.5]), icon('f_plant', fac.plant.x, fac.plant.y, 0, 1.4));
    const floorLamp = (x, y) => add(depth([x, y, 0.8]), boxS(x - 0.12, y - 0.12, 0, x + 0.12, y + 0.12, 0.03, ['#4A4A48', '#3A3A38', '#424240'], 'lamp') + boxS(x - 0.015, y - 0.015, 0, x + 0.015, y + 0.015, 1.45, ['#4A4A48', '#3A3A38', '#424240'], 'lamp') + box(x - 0.2, y - 0.2, 1.45, x + 0.2, y + 0.2, 1.75, ['#F4E7CC', '#E8D6B2', '#EFDDBB']));
    if (fac.floorlamp) floorLamp(fac.floorlamp.x, fac.floorlamp.y);
    if (fac.foosball) { // 桌上足球机：箱体 + 绿色球场 + 摇杆（桌面视角里看得到，点它开一局）
      const g = fac.foosball, t = g.table, h = g.dir === 'h', ZT = 0.9, ZF = 0.84, mm = 0.06;
      let s = boxS(t.x0 + 0.05, t.y0 + 0.05, 0, t.x0 + 0.13, t.y0 + 0.13, 0.52, ['#5B3B22', '#3F2814', '#4B311B'], 'foos') + boxS(t.x1 - 0.13, t.y1 - 0.13, 0, t.x1 - 0.05, t.y1 - 0.05, 0.52, ['#5B3B22', '#3F2814', '#4B311B'], 'foos')
        + boxS(t.x1 - 0.13, t.y0 + 0.05, 0, t.x1 - 0.05, t.y0 + 0.13, 0.52, ['#5B3B22', '#3F2814', '#4B311B'], 'foos') + boxS(t.x0 + 0.05, t.y1 - 0.13, 0, t.x0 + 0.13, t.y1 - 0.05, 0.52, ['#5B3B22', '#3F2814', '#4B311B'], 'foos');
      s += boxS(t.x0, t.y0, 0.52, t.x1, t.y1, ZT, ['#B07A4A', '#7E5432', '#946340'], 'foos');
      s += poly([[t.x0 + mm, t.y0 + mm, ZT + 0.002], [t.x1 - mm, t.y0 + mm, ZT + 0.002], [t.x1 - mm, t.y1 - mm, ZT + 0.002], [t.x0 + mm, t.y1 - mm, ZT + 0.002]], '#2E8B4E');
      const L = h ? t.x1 - t.x0 : t.y1 - t.y0;
      for (let i = 0; i < 8; i++) {
        const u = mm + 0.06 + (L - 2 * mm - 0.12) * i / 7, team = [0, 0, 1, 0, 1, 0, 1, 1][i];
        const a = h ? [t.x0 + u, t.y0 - 0.2, ZT + 0.05] : [t.x0 - 0.2, t.y0 + u, ZT + 0.05], b = h ? [t.x0 + u, t.y1 + 0.2, ZT + 0.05] : [t.x1 + 0.2, t.y0 + u, ZT + 0.05];
        s += seg(a, b, '#C9CED3', 2.2, 'stroke-linecap="round"');
        const mid = h ? [t.x0 + u, (t.y0 + t.y1) / 2] : [(t.x0 + t.x1) / 2, t.y0 + u];
        s += box(mid[0] - 0.02, mid[1] - 0.03, ZF, mid[0] + 0.02, mid[1] + 0.03, ZT + 0.08, team ? ['#4A78B8', '#33598E', '#3F6BA6'] : ['#F5C518', '#C99C0C', '#E4B610']);
      }
      add(depth([g.x, g.y, 0.6]), `<g class="dk-foos" style="cursor:pointer">${s}</g>`);
    }
    if (fac.purifier) add(depth([fac.purifier.x, fac.purifier.y, 0.5]), icon('f_purifier', fac.purifier.x, fac.purifier.y, 0, 1.0));
    (sc.props || []).forEach(pr => {
      if (pr.type === 'plant') add(depth([pr.x, pr.y, 0.5]), icon(pr.slug || 'olive', pr.x, pr.y, 0, (pr.size || 1) * 0.9));
      else if (pr.type === 'rug') add(1e5, poly([[pr.x, pr.y, 0.003], [pr.x + pr.w, pr.y, 0.003], [pr.x + pr.w, pr.y + pr.d, 0.003], [pr.x, pr.y + pr.d, 0.003]], T.skin ? T.rug : pr.color === 'tatami' ? '#D8D09F' : pr.color || T.rug, 'opacity=".8"'));
      else if (pr.type === 'floorlamp') floorLamp(pr.x, pr.y);
    });

    // ---------- 工位：桌子、隔板、电脑、装饰、椅子、同事 ----------
    const top = 0.72, Tz = top + 0.06, METAL = ['#E2E5E8', '#C3C8CD', '#D3D7DB'];
    const live = opts.live || {}, online = new Set(live.online || []);
    const persons = [], tags = [];
    // 每侧最近的邻座（先算好，避免两位挤在同一个边上）
    const edgeSide = {};
    geo.seats.forEach(st => { const u = (desks[st.idx] || {}).user; if (!u || st.idx === myIdx) return; const q = C([st.x, st.y, 1.3]); if (q[2] < 1.1 && q[2] >= -0.4 && Math.abs(q[0]) > 0.6 * q[2]) { const sd = q[0] < 0 ? 'L' : 'R'; edgeSide[sd] = Math.min(edgeSide[sd] || 1e9, Math.abs(q[0])); } });
    geo.pods.forEach((pod, pi) => {
      const tb = pod.table, h = pod.dir === 'h';
      const far = Math.max(...[[tb.x0, tb.y0], [tb.x1, tb.y0], [tb.x0, tb.y1], [tb.x1, tb.y1]].map(([x, y]) => depth([x, y, Tz])));
      let s = '', legs = '';
      const L = T.leg, lw = 0.07, myPod = pi === seat.pod;
      [[tb.x0 + 0.04, tb.y0 + 0.04], [tb.x1 - 0.04 - lw, tb.y0 + 0.04], [tb.x0 + 0.04, tb.y1 - 0.04 - lw], [tb.x1 - 0.04 - lw, tb.y1 - 0.04 - lw]].forEach(([x, y]) => (legs += box(x, y, 0, x + lw, y + lw, top, L)));
      s += under(`<g class="dk-leg">${legs}</g>`, 'legs');
      // 别的桌组：整块桌板（桌沿在桌面以下）也裁；自己的桌板不裁
      s += myPod ? box(tb.x0, tb.y0, top, tb.x1, tb.y1, Tz, T.desk) : under(box(tb.x0, tb.y0, top, tb.x1, tb.y1, Tz, T.desk), 'table');
      add(far + 0.01, `<g class="dk-table" data-pod="${pi}">${s}</g>`);
      if (pod.k > 1) {
        const mid = h ? (tb.y0 + tb.y1) / 2 : (tb.x0 + tb.x1) / 2, dv = T.divider;
        const dvb = h ? box(tb.x0 + 0.06, mid - 0.025, Tz, tb.x1 - 0.06, mid + 0.025, Tz + 0.34, [shade(dv, 1.04), shade(dv, 0.88), dv], 'opacity=".94"')
          : box(mid - 0.025, tb.y0 + 0.06, Tz, mid + 0.025, tb.y1 - 0.06, Tz + 0.34, [shade(dv, 1.04), dv, shade(dv, 0.9)], 'opacity=".94"');
        add(h ? depth([Math.min(Math.max(cam.x, tb.x0), tb.x1), mid, Tz]) : depth([mid, Math.min(Math.max(cam.y, tb.y0), tb.y1), Tz]), `<g class="dk-divider">${dvb}</g>`);
      }
      geo.seats.filter(st => st.pod === pi).forEach(st => {
        const d = desks[st.idx] || {}, user = d.user, mine = st.idx === myIdx;
        const dec = Object.fromEntries((d.decor || []).map(x => [x.category, x.slug]));
        const sideA = st.side === 'A', hd = pod.k === 1 ? pod.dep : pod.dep / 2, dir = sideA ? 1 : -1;
        const zh = Math.min(hd, 0.75) / 2, ex = Math.max(0, hd - 0.75) * 0.5; // 和俯视画面一致：笔记本贴着人，装饰往后挪
        const c0 = h ? (sideA ? tb.y0 + zh : tb.y1 - zh) : (sideA ? tb.x0 + zh : tb.x1 - zh);
        const at = (u, a) => h ? [st.x + u, c0 + a * dir] : [c0 + a * dir, st.y + u];
        const dAt = (u, a, z = Tz) => depth([...at(u, a), z]);
        // 电脑：屏幕立在靠隔板一侧，正对坐着的人
        {
          const [bx0, by0] = at(-0.3, -0.17), [bx1, by1] = at(0.3, 0.19);
          let l = box(Math.min(bx0, bx1), Math.min(by0, by1), Tz, Math.max(bx0, bx1), Math.max(by0, by1), Tz + 0.022, METAL);
          const [sx0, sy0] = at(-0.3, 0.19), [sx1, sy1] = at(0.3, 0.22);
          const lid = user ? ['#E2E5E8', '#C3C8CD', '#D3D7DB'] : ['#E9EBED', '#D0D3D6', '#DDE0E2'];
          const lidB = box(Math.min(sx0, sx1), Math.min(sy0, sy1), Tz + 0.02, Math.max(sx0, sx1), Math.max(sy0, sy1), Tz + LID, lid);
          // 相机在屏幕那一面（自己、同侧的邻座）→ 看到屏幕；否则看到背面 + 灯标
          const camA = h ? (cam.y - c0) * dir : (cam.x - c0) * dir;
          const sp = (u, a, z) => [...at(u, a), z];
          let face = '';
          if (camA < 0.19) {
            const a = 0.185;
            face = poly([sp(-0.28, a, Tz + 0.04), sp(0.28, a, Tz + 0.04), sp(0.28, a, Tz + LID - 0.02), sp(-0.28, a, Tz + LID - 0.02)], user ? `url(#${P}scr)` : '#59636B', 'class="screen"');
            if (user) {
              face += poly([sp(-0.25, a - 0.002, Tz + 0.2), sp(0.25, a - 0.002, Tz + 0.2), sp(0.25, a - 0.002, Tz + 0.23), sp(-0.25, a - 0.002, Tz + 0.23)], '#7FB3C8', 'opacity=".55"');
              face += poly([sp(-0.25, a - 0.002, Tz + 0.12), sp(0.05, a - 0.002, Tz + 0.12), sp(0.05, a - 0.002, Tz + 0.18), sp(-0.25, a - 0.002, Tz + 0.18)], '#A9C9A0', 'opacity=".5"');
              face += poly([sp(0.09, a - 0.002, Tz + 0.06), sp(0.25, a - 0.002, Tz + 0.06), sp(0.25, a - 0.002, Tz + 0.18), sp(0.09, a - 0.002, Tz + 0.18)], '#E8D9A8', 'opacity=".35"');
            }
            if (mine) face += poly([sp(-0.24, -0.02, Tz + 0.023), sp(0.24, -0.02, Tz + 0.023), sp(0.24, 0.15, Tz + 0.023), sp(-0.24, 0.15, Tz + 0.023)], '#CDD2D7', 'class="keys"');
            l = l + lidB + face;
          } else {
            const [lx, ly] = at(0, 0.225);
            l = lidB + circle(lx + (h ? 0 : 0.001 * dir), ly + (h ? 0.001 * dir : 0), Tz + 0.15, 0.025, h ? 'y' : 'x', '#F4F6F7') + l;
          }
          add(dAt(0, 0.1) - 0.02, `<g class="dk-laptop ${mine ? 'mine' : ''}">${l}</g>`);
        }
        // 桌面装饰（和俯视画面同一位置）
        const S2 = 0.62;
        const lb = dec.plant || dec.frame, lf = dec.plant ? (dec.flower || dec.frame) : dec.flower;
        const deco = (slug, u, a, size) => { const [x, y] = at(u, a); add(dAt(u, a), icon(slug, x, y, Tz, size * S2, `class="dk-deco" data-slug="${esc(slug)}"`)); };
        if (lb) deco(lb, -0.52, 0.12 + ex, dec.plant === lb ? 0.78 : 0.62);
        if (lf) deco(lf, -0.5, -0.18, 0.62);
        if (dec.lamp) deco(dec.lamp, 0.54, 0.14 + ex, 0.8);
        if (dec.cup) deco(dec.cup, 0.46, -0.18, 0.42);
        if (dec.music) deco(dec.music, 0.66, -0.12, 0.4);
        if (mine) return; // 自己：不画自己的椅子和人
        // 椅子
        const ch = T.chair, x = st.x, y = st.y;
        const bk = { down: [x - 0.31, y - 0.42, x + 0.31, y - 0.32], up: [x - 0.31, y + 0.32, x + 0.31, y + 0.42], right: [x - 0.42, y - 0.31, x - 0.32, y + 0.31], left: [x + 0.32, y - 0.31, x + 0.42, y + 0.31] }[st.face];
        add(depth([x, y, 0.45]) + 0.05, under(box(x - 0.03, y - 0.03, 0.05, x + 0.03, y + 0.03, 0.4, ch) + box(x - 0.31, y - 0.31, 0.4, x + 0.31, y + 0.31, 0.48, ch), 'chair'));
        const back = boxS(bk[0], bk[1], 0.44, bk[2], bk[3], 1.04, ch, 'chair-back'), backD = depth([(bk[0] + bk[2]) / 2, (bk[1] + bk[3]) / 2, 0.7]);
        add(backD, back);
        if (!user) return;
        // 同事：在座位上才画；不在（倒咖啡 / 走动…）就留一张空椅子 + 小提示
        const cur = window.People && People.current ? People.current(user.id) : null;
        const away = cur && cur.mode && cur.mode !== 'seat';
        const isOn = online.has(user.id);
        const q = C([x, y, 1.3]);
        let hx, hy, k, edge = false;
        if (q[2] < 1.1 && Math.abs(q[0]) > 0.6 * q[2]) {
          // 同一排的邻座（和自己差不多远、在视野外）：在画面两侧露出半个，大小按 1.3 m 远处算，不会糊满屏幕
          if (q[2] < -0.4) return;
          const sd = q[0] < 0 ? 'L' : 'R';
          if (edgeSide[sd] < Math.abs(q[0]) - 1e-6) return; // 每侧只露最近的一位
          edge = true; k = FOC / 1.3; hx = q[0] < 0 ? -0.02 * k : VW + 0.02 * k; hy = VH * 0.36;
        } else {
          if (q[2] < 0.35) return;
          [hx, hy] = scr(q); k = FOC / q[2];
          edge = hx < 60 || hx > VW - 60;
          hx = Math.max(-0.06 * k, Math.min(VW + 0.06 * k, hx));
        }
        const fd = DIRV[st.face], front = (cam.x - x) * fd[0] + (cam.y - y) * fd[1] > 0;
        if (!away) {
          const r = 0.17 * k, shirt = Icons.shirt(user.avatar);
          const body = `<path d="M${f1(hx - r * 1.55)},${f1(hy + r * 3.1)} q0,${f1(-r * 1.75)} ${f1(r * 1.55)},${f1(-r * 1.75)} t${f1(r * 1.55)},${f1(r * 1.75)} z" fill="${shirt}"/>
            <circle cx="${f1(hx)}" cy="${f1(hy + 2)}" r="${f1(r * 1.08)}" fill="rgba(60,40,20,.14)"/><circle cx="${f1(hx)}" cy="${f1(hy)}" r="${f1(r * 1.08)}" fill="#fff"/>
            ${Icons.head(user, hx, hy, r, !front)}`;
          add(depth([x, y, 1]) - (front ? 0.02 : -0.02), `<g class="dk-person ${isOn ? 'on' : 'off'} ${front ? 'front' : 'back'} ${edge ? 'edge' : ''}" data-uid="${user.id}" opacity="${isOn ? 1 : 0.55}" style="cursor:pointer">${body}</g>`);
        }
        persons.push({ uid: user.id, x: hx, y: hy, k, away, on: isOn, name: UI.dn(user), act: away && live.activities ? live.activities[user.id] : null, status: (live.statuses || {})[user.id] || '', d: q[2] });
      });
    });

    // 名牌：头顶上方，按距离缩放（限制在可读范围）
    const placed = [];
    persons.sort((a, b) => b.d - a.d).forEach(p => {
      const z = Math.max(0.62, Math.min(1.15, p.k / 230)), fs = 13 * z;
      const nm = p.name, w = (window.Office ? Office.textW(nm) : nm.length * 12) * z * 1.04 + 26 * z;
      let ty = p.away ? p.y + 0.15 * p.k : p.y - 0.17 * p.k - 14 * z;
      const tx = Math.max(w / 2 + 8, Math.min(VW - w / 2 - 8, p.x));
      // 名牌互相不叠：撞到已放好的就往下挪一格
      for (let n = 0; n < 8 && placed.some(r => tx - w / 2 < r[2] && r[0] < tx + w / 2 && ty - 12 * z < r[3] && r[1] < ty + 12 * z); n++) ty += 28 * z;
      placed.push([tx - w / 2 - 4, ty - 12 * z - 3, tx + w / 2 + 4, ty + 12 * z + (p.away || p.status ? 34 * z : 3)]);
      let s = `<g class="dk-tag ${p.on ? 'on' : 'off'}" data-uid="${p.uid}" style="cursor:pointer">
        <rect x="${f1(tx - w / 2)}" y="${f1(ty - 12 * z)}" width="${f1(w)}" height="${f1(24 * z)}" rx="${f1(12 * z)}" fill="rgba(255,255,255,.93)" stroke="rgba(38,53,45,.08)"/>
        <circle cx="${f1(tx - w / 2 + 12 * z)}" cy="${f1(ty)}" r="${f1(3.6 * z)}" fill="${p.on ? '#62C27A' : '#B9B4AC'}"/>
        <text x="${f1(tx + 6 * z)}" y="${f1(ty + fs * 0.36)}" text-anchor="middle" font-size="${f1(fs)}" font-weight="600" fill="#2F3A35" translate="no">${esc(nm)}</text>`;
      const A = p.act && People.ACT[p.act.type], ST = p.status && People.STATUS[p.status];
      const note = p.away ? (A ? `${A.e} ${t(A.t)}` : t('暂时离开')) : ST ? t(ST.t) : '';
      if (note) {
        const nw = (window.Office ? Office.textW(note) : note.length * 12) * z * 0.92 + 18 * z, ny = ty + 22 * z;
        s += `<rect class="dk-note" x="${f1(tx - nw / 2)}" y="${f1(ny - 10 * z)}" width="${f1(nw)}" height="${f1(20 * z)}" rx="${f1(10 * z)}" fill="${ST && !p.away ? ST.c : '#FFF7E3'}" opacity=".95"/>
          <text x="${f1(tx)}" y="${f1(ny + 4 * z)}" text-anchor="middle" font-size="${f1(11.5 * z)}" fill="${ST && !p.away ? '#fff' : '#8A6410'}">${esc(note)}</text>`;
      }
      tags.push(s + '</g>');
    });

    items.sort((a, b) => b[0] - a[0]);
    // .dkz = 深度标记（空元素）：宠物（pets.js）按到相机的距离插到对应位置，被近处的家具正确挡住
    const body = items.map(i => `<g class="dkz" data-d="${i[0].toFixed(3)}"></g>${i[1]}`).join('');
    // 夜间：整体压暗 + 暖色环境光 + 壁灯往上打的光 + 屏幕微光
    const night = `<g class="daylight" pointer-events="none">
      <rect class="tint" x="${-VW}" y="${-VH * 2}" width="${VW * 3}" height="${VH * 5}" fill="#1E2A4A" opacity="0" style="mix-blend-mode:multiply"/>
      <rect class="tint" x="${-VW}" y="${-VH * 2}" width="${VW * 3}" height="${VH * 5}" fill="#1E2A4A" opacity="0" style="mix-blend-mode:multiply"/>
      <rect class="warm" x="0" y="0" width="${VW}" height="${VH}" fill="#FFC889" opacity="0" style="mix-blend-mode:soft-light"/>
      <g class="lit" opacity="0" style="mix-blend-mode:screen">${wash}</g></g>`;
    svg.setAttribute('viewBox', `0 0 ${VW} ${VH}`);
    svg.innerHTML = defs + `<g class="dk-scene">${shell}${body}</g>` + night + `<rect width="${VW}" height="${VH}" fill="url(#${P}vig)" pointer-events="none"/><g class="dk-tags">${tags.join('')}</g>`;
    const info = { scene: sc, geo, seat, cam, ms: performance.now() - t0, persons: persons.map(p => ({ uid: p.uid, away: p.away, on: p.on, x: p.x, y: p.y })) };
    svg.__desk = info;
    svg.dataset.face = seat.face;
    svg.dataset.renderMs = info.ms.toFixed(2);
    return info;
  }
  // 世界坐标 → 屏幕：{ x, y, d（到相机的距离，和画家算法同一把尺子）, k（每米多少像素） }；在相机后面返回 null
  function project(info, p) {
    const q = toCam(info.cam, p);
    if (q[2] < NEAR) return null;
    const [x, y] = scr(q);
    return { x, y, d: q[2], k: FOC / q[2] };
  }
  window.DeskView = { render, camera, project, VW, VH };
})();
