// 2.5D 等距办公室渲染（纯 SVG，数据驱动：场景见 scenes.js，几何见 geo.js）
// 结构：<g bg>（墙、地板、窗、墙上物件、Logo 牌匾、地毯） + <g scene>（按深度排序的家具 / 人物） + <g ovl>（名牌、状态、气泡）
(function () {
  const S = 46, C = 0.866, H = 3.1;
  const isoP = (x, y, z = 0) => [(x - y) * C * S, (x + y) * 0.5 * S - z * S];
  // 当前视角：null = 斜视等距；front = 正面 2.5D（镜头正对后墙、略俯视、轻微透视，后窄前宽）
  // render() 期间切换，所有家具 / 墙面绘制都走 iso()，因此两种视角共用同一套家具代码
  let V = null;
  const iso = (x, y, z = 0) => (V ? V.p(x, y, z) : isoP(x, y, z));
  function frontView(sc) {
    const W = sc.W, D = sc.D, s0 = 0.86, KY = 0.62;
    const k = y => s0 + (1 - s0) * y / D;                       // 该深度的缩放（后墙 0.86 → 前沿 1）
    const yf = y => S * KY * (s0 * y + (1 - s0) * y * y / (2 * D)); // 地面纵向位置（k 的积分 → 透视一致）
    return { kind: 'front', W, D, s0, KY, k, cx: W / 2, p: (x, y, z = 0) => { const q = k(y); return [(x - W / 2) * S * q, yf(y) - z * S * q]; } };
  }
  /** 地面上半径 r 的圆投影后的椭圆半轴 */
  const ellR = (r, y) => V ? [r * S * V.k(y), r * S * V.KY * V.k(y)] : [r * S * 1.2247, r * S * 0.7071];
  const f1 = v => (Math.round(v * 10) / 10);
  const pt = p => f1(p[0]) + ',' + f1(p[1]);
  const poly = (pts, fill, extra = '') => `<polygon points="${pts.map(p => pt(iso(...p))).join(' ')}" fill="${fill}" ${extra}/>`;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // c: [top, right(+x), front(+y)]
  function box(x, y, z, w, d, h, c, extra = '') {
    if (V) { // 正面：可见 = 侧面（在镜头左 / 右时）+ 正面 + 顶面
      let s = '';
      if (x > V.cx + 1e-6) s += poly([[x, y, z], [x, y + d, z], [x, y + d, z + h], [x, y, z + h]], c[1], extra);
      if (x + w < V.cx - 1e-6) s += poly([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]], c[1], extra);
      return s + poly([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]], c[2], extra) +
        poly([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]], c[0], extra);
    }
    return poly([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]], c[2], extra) +
      poly([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]], c[1], extra) +
      poly([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]], c[0], extra);
  }
  const textW = s => { let w = 0; for (const ch of String(s)) w += /[\u0000-\u00ff]/.test(ch) ? 7.2 : 12.5; return w; };
  function icon(slug, x, y, z, size, extra = '') {
    const [sx, sy] = iso(x, y, z), px = size * S * (V ? V.k(y) : 1);
    return `<image href="${Icons.uri(Icons.item(slug))}" x="${f1(sx - px / 2)}" y="${f1(sy - px * 0.97)}" width="${f1(px)}" height="${f1(px)}" ${extra}/>`;
  }
  // 墙面局部坐标：u 沿墙（像素，向右），v 从 zTop 往下（像素）
  function wallM(wall, a0, a1, zTop, depth = 0) {
    if (V) { // 通用：用投影求墙面的局部仿射（正面视角的后墙 = 纯缩放，不切变）
      const L = wall === 'left', o = L ? iso(depth, a1, zTop) : iso(a0, depth, zTop);
      const u = L ? iso(depth, a1 - 1 / S, zTop) : iso(a0 + 1 / S, depth, zTop), v = L ? iso(depth, a1, zTop - 1 / S) : iso(a0, depth, zTop - 1 / S);
      return `matrix(${+(u[0] - o[0]).toFixed(4)},${+(u[1] - o[1]).toFixed(4)},${+(v[0] - o[0]).toFixed(4)},${+(v[1] - o[1]).toFixed(4)},${f1(o[0])},${f1(o[1])})`;
    }
    if (wall === 'left') { const [ox, oy] = iso(depth, a1, zTop); return `matrix(${C},-0.5,0,1,${f1(ox)},${f1(oy)})`; }
    const [ox, oy] = iso(a0, depth, zTop); return `matrix(${C},0.5,0,1,${f1(ox)},${f1(oy)})`;
  }
  const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); const f = c => Math.max(0, Math.min(255, Math.round(c * k))); return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(c => f(c).toString(16).padStart(2, '0')).join(''); };
  const tri = hex => [hex, shade(hex, 0.86), shade(hex, 0.93)];
  const METAL = ['#EEF0F1', '#C9CDD1', '#DADDE0'];

  let uid = 0;
  // ---------- 房间（静态背景） ----------
  function room(sc, T, P, o) {
    const { W, D } = sc;
    let s = `<defs>
      <linearGradient id="${P}fl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${T.floor[0]}"/><stop offset="1" stop-color="${T.floor[1]}"/></linearGradient>
      <linearGradient id="${P}wl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.wallL[0]}"/><stop offset="1" stop-color="${T.wallL[1]}"/></linearGradient>
      <linearGradient id="${P}wb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.wallB[0]}"/><stop offset="1" stop-color="${T.wallB[1]}"/></linearGradient>
      <linearGradient id="${P}sky" class="skygrad" x1="0" y1="0" x2="0" y2="1"><stop class="sky0" offset="0" stop-color="#C6DCE9"/><stop class="sky1" offset="1" stop-color="#EEF3F1"/></linearGradient>
      <radialGradient id="${P}warm"><stop offset="0" stop-color="#FFD58C" stop-opacity=".9"/><stop offset=".55" stop-color="#FFC56E" stop-opacity=".35"/><stop offset="1" stop-color="#FFC56E" stop-opacity="0"/></radialGradient>
      <linearGradient id="${P}wood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#D2A979"/><stop offset="1" stop-color="#A97C52"/></linearGradient>
      <radialGradient id="${P}glow"><stop offset="0" stop-color="${T.accent}" stop-opacity=".45"/><stop offset="1" stop-color="${T.accent}" stop-opacity="0"/></radialGradient>
      <radialGradient id="${P}mon"><stop offset="0" stop-color="#D8E9FF" stop-opacity=".85"/><stop offset=".5" stop-color="#B9D4F5" stop-opacity=".3"/><stop offset="1" stop-color="#B9D4F5" stop-opacity="0"/></radialGradient>
      <radialGradient id="${P}ceil"><stop offset="0" stop-color="#FFF1D2" stop-opacity=".88"/><stop offset=".6" stop-color="#FFE2A8" stop-opacity=".3"/><stop offset="1" stop-color="#FFE2A8" stop-opacity="0"/></radialGradient>
      <linearGradient id="${P}wash" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#FFF1D2" stop-opacity=".97"/><stop offset="1" stop-color="#FFE2A8" stop-opacity="0"/></linearGradient>
      <radialGradient id="${P}bulb"><stop offset="0" stop-color="#FFF8E6" stop-opacity="1"/><stop offset=".35" stop-color="#FFE7B0" stop-opacity=".7"/><stop offset="1" stop-color="#FFD98A" stop-opacity="0"/></radialGradient>
      <radialGradient id="${P}lamp"><stop offset="0" stop-color="#FFE7B0" stop-opacity=".55"/><stop offset="1" stop-color="#FFE7B0" stop-opacity="0"/></radialGradient>
      <filter id="${P}soft" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#4a3a2a" flood-opacity=".16"/></filter>
      <filter id="${P}plq" x="-20%" y="-30%" width="140%" height="170%"><feDropShadow dx="3" dy="5" stdDeviation="3" flood-color="#3a2a1a" flood-opacity=".22"/></filter>
      <filter id="${P}neon" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur in="SourceGraphic" stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      ${floorPattern(T, P)}
      ${T.brick ? `<pattern id="${P}brick" width="${S * 0.62}" height="${S * 0.36}" patternUnits="userSpaceOnUse"><rect width="${S * 0.62}" height="${S * 0.36}" fill="none"/>
        <path d="M0 ${S * 0.18}H${S * 0.62}M0 ${S * 0.36}H${S * 0.62}M${S * 0.31} 0V${S * 0.18}M0 ${S * 0.18}V${S * 0.36}M${S * 0.62} ${S * 0.18}V${S * 0.36}" stroke="#A9775F" stroke-width="1.3" opacity=".55"/></pattern>` : ''}
    </defs>`;
    if (V) return s + roomFront(sc, T, P, o);
    const Tk = 0.18;
    s += poly([[0, 0, 0], [W, 0, 0], [W, 0, H], [0, 0, H]], `url(#${P}wb)`);
    if (T.brick) s += `<g transform="${wallM('back', 0, W, H)}"><rect width="${f1(W * S)}" height="${f1(H * S)}" fill="url(#${P}brick)"/></g>`;
    s += poly([[0, 0, 0], [0, D, 0], [0, D, H], [0, 0, H]], `url(#${P}wl)`);
    s += poly([[0, 0, 0], [0, D, 0], [0, D, H], [0, 0, H]], 'rgba(0,0,0,.025)');
    s += poly([[-Tk, -Tk, H], [W, -Tk, H], [W, 0, H], [0, 0, H], [0, D, H], [-Tk, D, H]], '#FBFAF7');
    s += poly([[W, -Tk, 0], [W, 0, 0], [W, 0, H], [W, -Tk, H]], shade(T.wallB[1], 0.9));
    s += poly([[-Tk, D, 0], [0, D, 0], [0, D, H], [-Tk, D, H]], shade(T.wallL[1], 0.9));
    // 地板
    s += poly([[0, 0, 0], [W, 0, 0], [W, D, 0], [0, D, 0]], `url(#${P}fl)`);
    s += `<g transform="matrix(${C},0.5,${-C},0.5,0,0)"><rect width="${f1(W * S)}" height="${f1(D * S)}" fill="url(#${P}fp)" opacity=".85"/></g>`;
    // 墙角阴影 + 踢脚线
    s += poly([[0, 0, 0], [W, 0, 0], [W, 0.35, 0], [0.35, 0.35, 0], [0.35, D, 0], [0, D, 0]], 'rgba(60,40,20,.04)');
    s += poly([[0, 0, 0], [W, 0, 0], [W, 0, 0.12], [0, 0, 0.12]], T.trim);
    s += poly([[0, 0, 0], [0, D, 0], [0, D, 0.12], [0, 0, 0.12]], shade(T.trim, 0.95));
    // 窗户
    (sc.windows || []).forEach((w, i) => (s += windowSvg(w, T, P + 'w' + i)));
    // 墙上物件
    (sc.props || []).forEach(pr => { if (pr.type === 'clock') s += clock(pr); if (pr.type === 'art') s += art(pr, T); if (pr.type === 'shelf') s += shelf(pr); });
    if (o.has.has('whiteboard') && sc.fac.whiteboard) s += whiteboard(sc.fac.whiteboard);
    // Logo 牌匾
    if (sc.logo) s += plaque(sc.logo, o, T, P);
    // 地毯
    (sc.props || []).filter(p => p.type === 'rug').forEach(r => (s += rug(r, T)));
    // 窗户投在地上的光
    (sc.windows || []).forEach(w => {
      const a = w.at + 0.1, b = w.at + w.w - 0.1;
      s += w.wall === 'left'
        ? poly([[0.05, a, 0.003], [0.05, b, 0.003], [1.9, b + 0.9, 0.003], [1.9, a + 0.9, 0.003]], '#FFFFFF', 'opacity=".16"')
        : poly([[a, 0.05, 0.003], [b, 0.05, 0.003], [b + 0.9, 1.9, 0.003], [a + 0.9, 1.9, 0.003]], '#FFFFFF', 'opacity=".2"');
    });
    return s;
  }

  // ---------- 正面视角的房间：后墙正对镜头（Logo / 窗 / 白板平贴），左右墙是透视收窄的薄侧墙，地面是略带透视的梯形，像一个立体模型 ---------
  function roomFront(sc, T, P, o) {
    const { W, D } = sc, Tk = 0.16, hf = 0.42, slab = 0.32;
    let s = '';
    // 整个模型的落地阴影 + 地台厚度（前沿）
    const [ax, ay] = iso(0, D, -slab), [bx] = iso(W, D, -slab);
    s += `<ellipse cx="${f1((ax + bx) / 2)}" cy="${f1(ay + 6)}" rx="${f1((bx - ax) / 2 + 18)}" ry="14" fill="rgba(60,40,20,.13)"/>`;
    const fl = T.floor[1];
    s += poly([[-Tk, D, 0], [W + Tk, D, 0], [W + Tk, D, -slab], [-Tk, D, -slab]], shade(fl, 0.8));
    s += poly([[-Tk, D, 0], [W + Tk, D, 0], [W + Tk, D, -0.05], [-Tk, D, -0.05]], shade(fl, 0.92));
    // 后墙
    s += poly([[0, 0, 0], [W, 0, 0], [W, 0, H], [0, 0, H]], `url(#${P}wb)`);
    if (T.brick) s += `<g transform="${wallM('back', 0, W, H)}"><rect width="${f1(W * S)}" height="${f1(H * S)}" fill="url(#${P}brick)"/></g>`;
    if (T.slats) { // 胡桃木竖条墙板（下半截）
      s += poly([[0, 0, 0], [W, 0, 0], [W, 0, 1.25], [0, 0, 1.25]], T.slats);
      let l = '';
      for (let x = 0.16; x < W; x += 0.16) l += `M${pt(iso(x, 0, 0.1))}L${pt(iso(x, 0, 1.22))}`;
      s += `<path d="${l}" stroke="#000" stroke-opacity=".22" stroke-width="1.2"/>`;
      s += box(0, 0, 1.22, W, 0.05, 0.05, ['#7A5B45', '#3B2B21', '#5E4434']);
    }
    if (T.wainscot) { // 柠檬：白色护墙板 + 一条柠檬黄腰线
      s += poly([[0, 0, 0], [W, 0, 0], [W, 0, 1.0], [0, 0, 1.0]], T.wainscot);
      let l = '';
      for (let x = 0.9; x < W - 0.3; x += 0.9) l += `M${pt(iso(x, 0, 0.2))}L${pt(iso(x, 0, 0.88))}`;
      s += `<path d="${l}" stroke="#E9E1D2" stroke-width="1"/>`;
      s += poly([[0, 0, 1.0], [W, 0, 1.0], [W, 0, 1.07], [0, 0, 1.07]], T.stripe);
    }
    // 左右侧墙：靠后墙满高，往镜头方向斜切成矮墙（剖面模型的感觉）
    const side = (x, gid, dk) => poly([[x, 0, 0], [x, D, 0], [x, D, hf], [x, 0, H]], `url(#${gid})`) + poly([[x, 0, 0], [x, D, 0], [x, D, hf], [x, 0, H]], `rgba(0,0,0,${dk})`);
    s += side(0, P + 'wl', 0.0) + side(W, P + 'wl', 0.05);
    // 墙顶（厚度）+ 侧墙切面
    const cap = '#FBFAF7';
    s += poly([[-Tk, -Tk, H], [W + Tk, -Tk, H], [W + Tk, 0, H], [-Tk, 0, H]], cap);
    s += poly([[-Tk, 0, H], [0, 0, H], [0, D, hf], [-Tk, D, hf]], cap) + poly([[W, 0, H], [W + Tk, 0, H], [W + Tk, D, hf], [W, D, hf]], cap);
    s += poly([[-Tk, D, 0], [0, D, 0], [0, D, hf], [-Tk, D, hf]], shade(T.wallL[1], 0.78)) + poly([[W, D, 0], [W + Tk, D, 0], [W + Tk, D, hf], [W, D, hf]], shade(T.wallL[1], 0.78));
    // 地板（梯形）+ 纹理
    const floorPts = [[0, 0, 0], [W, 0, 0], [W, D, 0], [0, D, 0]];
    s += poly(floorPts, `url(#${P}fl)`);
    s += `<defs><clipPath id="${P}flc"><polygon points="${floorPts.map(p => pt(iso(...p))).join(' ')}"/></clipPath></defs>`;
    let tex = '';
    if (T.pattern === 'planks') { // 长条木地板：纵向板缝向远处汇聚，错缝
      for (let x = 0.55; x < W; x += 0.55) tex += `M${pt(iso(x, 0))}L${pt(iso(x, D))}`;
      let r = 0;
      for (let x = 0; x < W; x += 0.55, r++) for (let y = (r % 3) * 0.9 + 0.5; y < D; y += 2.7) tex += `M${pt(iso(x, y))}L${pt(iso(x + 0.55, y))}`;
      s += `<path d="${tex}" stroke="${T.line}" stroke-width="1" fill="none" clip-path="url(#${P}flc)" opacity=".9"/>`;
    } else if (T.pattern === 'herring') { // 人字拼：按行画 V 形，随深度缩放
      const u = 0.42;
      for (let y = 0; y < D + u; y += u) {
        for (let x = 0; x < W + u; x += u * 2) tex += `M${pt(iso(x, y + u))}L${pt(iso(x + u, y))}L${pt(iso(x + 2 * u, y + u))}`;
        tex += `M${pt(iso(0, y))}L${pt(iso(W, y))}`;
      }
      s += `<path d="${tex}" stroke="${T.line}" stroke-width="1" fill="none" clip-path="url(#${P}flc)" opacity=".75"/>`;
    } else {
      for (let x = 1; x < W; x += 1) tex += `M${pt(iso(x, 0))}L${pt(iso(x, D))}`;
      for (let y = 1; y < D; y += 1) tex += `M${pt(iso(0, y))}L${pt(iso(W, y))}`;
      s += `<path d="${tex}" stroke="${T.line}" stroke-width="1" fill="none" clip-path="url(#${P}flc)"/>`;
    }
    // 由远到近的明暗（远处略暗，增加纵深）
    s += `<defs><linearGradient id="${P}fdk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2a1a" stop-opacity=".1"/><stop offset=".45" stop-color="#3a2a1a" stop-opacity="0"/></linearGradient></defs>`;
    s += poly(floorPts, `url(#${P}fdk)`);
    // 墙角阴影 + 踢脚线
    s += poly([[0, 0, 0], [W, 0, 0], [W, 0.3, 0], [0, 0.3, 0]], 'rgba(60,40,20,.06)');
    s += poly([[0, 0, 0], [0.25, 0, 0], [0.25, D, 0], [0, D, 0]], 'rgba(60,40,20,.05)') + poly([[W - 0.25, 0, 0], [W, 0, 0], [W, D, 0], [W - 0.25, D, 0]], 'rgba(60,40,20,.05)');
    s += poly([[0, 0, 0], [W, 0, 0], [W, 0, 0.12], [0, 0, 0.12]], T.trim);
    s += poly([[0, 0, 0], [0, D, 0], [0, D, 0.1], [0, 0, 0.1]], shade(T.trim, 0.92)) + poly([[W, 0, 0], [W, D, 0], [W, D, 0.1], [W, 0, 0.1]], shade(T.trim, 0.92));
    (sc.windows || []).forEach((w, i) => (s += windowSvg(w, T, P + 'w' + i)));
    (sc.props || []).forEach(pr => { if (pr.type === 'clock') s += clock(pr); if (pr.type === 'art') s += art(pr, T); if (pr.type === 'shelf') s += shelf(pr); });
    if (o.has.has('whiteboard') && sc.fac.whiteboard) s += whiteboard(sc.fac.whiteboard);
    if (sc.logo) s += plaque(sc.logo, o, T, P);
    (sc.props || []).filter(p => p.type === 'rug').forEach(r => (s += rug(r, T)));
    // 窗户的光：从后墙往镜头方向铺开
    (sc.windows || []).forEach(w => {
      const a = w.at + 0.1, b = w.at + w.w - 0.1;
      s += w.wall === 'left' ? poly([[0.05, a, 0.003], [0.05, b, 0.003], [1.9, b + 0.9, 0.003], [1.9, a + 0.9, 0.003]], '#FFFFFF', 'opacity=".16"')
        : poly([[a, 0.05, 0.003], [b, 0.05, 0.003], [b + 0.35, 2.3, 0.003], [a - 0.35, 2.3, 0.003]], '#FFFFFF', 'opacity=".2"');
    });
    return s;
  }
  function floorPattern(T, P) {
    const l = T.line;
    switch (T.pattern) {
      case 'tiles': return `<pattern id="${P}fp" width="${S}" height="${S}" patternUnits="userSpaceOnUse"><path d="M0 0H${S}M0 0V${S}" stroke="${l}" stroke-width="1.2"/></pattern>`;
      case 'concrete': return `<pattern id="${P}fp" width="${S * 2}" height="${S * 2}" patternUnits="userSpaceOnUse"><path d="M0 0H${S * 2}M0 0V${S * 2}" stroke="${l}" stroke-width="1"/>
        <g fill="${l}" opacity=".6"><circle cx="${S * 0.4}" cy="${S * 0.7}" r="1"/><circle cx="${S * 1.3}" cy="${S * 0.3}" r="0.8"/><circle cx="${S * 1.6}" cy="${S * 1.4}" r="1.1"/><circle cx="${S * 0.7}" cy="${S * 1.6}" r="0.7"/></g></pattern>`;
      case 'herring': { const u = S * 0.5; return `<pattern id="${P}fp" width="${u * 2}" height="${u * 2}" patternUnits="userSpaceOnUse"><path d="M0 ${u}L${u} 0L${u * 2} ${u}M0 ${u * 2}L${u} ${u}L${u * 2} ${u * 2}M${u} 0V${u}M0 ${u}V${u * 2}M${u * 2} ${u}V${u * 2}" stroke="${l}" stroke-width="1" fill="none"/></pattern>`; }
      default: return `<pattern id="${P}fp" width="${S * 1.2}" height="${S * 2.4}" patternUnits="userSpaceOnUse"><path d="M0 0V${S * 2.4}M${S * 0.6} 0V${S * 2.4}M0 0H${S * 0.6}M${S * 0.6} ${S * 1.2}H${S * 1.2}" stroke="${l}" stroke-width="1" fill="none"/></pattern>`;
    }
  }
  function windowSvg(w, T, id) {
    const st = T.window, tall = st === 'tall' || st === 'arch';
    const z0 = tall ? 0.62 : 1.05, z1 = tall ? 2.72 : 2.6;
    const ww = w.w * S, hh = (z1 - z0) * S, fr = T.frame;
    let inner = `<rect x="-4" y="-4" width="${f1(ww + 8)}" height="${f1(hh + 8)}" fill="${fr}" rx="${st === 'arch' ? 0 : 1}"/>`;
    let clip = '';
    if (st === 'arch') {
      const ry = Math.min(ww / 2, hh * 0.42);
      clip = `<clipPath id="${id}c"><path d="M0 ${f1(hh)}V${f1(ry)}A${f1(ww / 2)} ${f1(ry)} 0 0 1 ${f1(ww)} ${f1(ry)}V${f1(hh)}Z"/></clipPath>`;
      inner = `<path d="M-4 ${f1(hh + 4)}V${f1(ry)}A${f1(ww / 2 + 4)} ${f1(ry + 4)} 0 0 1 ${f1(ww + 4)} ${f1(ry)}V${f1(hh + 4)}Z" fill="${fr}"/>`;
    }
    let pane = `<rect width="${f1(ww)}" height="${f1(hh)}" fill="url(#${id.replace(/w\d+$/, '')}sky)"/>
      <path d="M0 ${f1(hh)}L${f1(ww * 0.3)} ${f1(hh * 0.62)}L${f1(ww * 0.52)} ${f1(hh * 0.8)}L${f1(ww * 0.8)} ${f1(hh * 0.55)}L${f1(ww)} ${f1(hh * 0.74)}V${f1(hh)}Z" fill="#BFD2C9" opacity=".85" class="hill"/>
      <path d="M0 ${f1(hh)}L${f1(ww * 0.22)} ${f1(hh * 0.82)}L${f1(ww * 0.6)} ${f1(hh * 0.92)}L${f1(ww)} ${f1(hh * 0.84)}V${f1(hh)}Z" fill="#A9C1B4" opacity=".8" class="hill"/>
      <ellipse cx="${f1(ww * 0.25)}" cy="${f1(hh * 0.25)}" rx="${f1(ww * 0.12)}" ry="${f1(hh * 0.05)}" fill="#fff" opacity=".7" class="cloud"/>
      <g class="stars" opacity="0"><circle cx="${f1(ww * 0.72)}" cy="${f1(hh * 0.2)}" r="${f1(Math.min(ww, hh) * 0.07)}" fill="#F6EFD6"/><circle cx="${f1(ww * 0.75)}" cy="${f1(hh * 0.18)}" r="${f1(Math.min(ww, hh) * 0.06)}" fill="url(#${id.replace(/w\d+$/, '')}sky)"/>
        ${[[0.15, 0.12], [0.34, 0.28], [0.48, 0.1], [0.9, 0.36], [0.6, 0.4], [0.22, 0.45]].map(([a, b]) => `<circle cx="${f1(ww * a)}" cy="${f1(hh * b)}" r="1.1" fill="#fff" opacity=".85"/>`).join('')}</g>
      <path class="sunray" d="M${f1(ww * 0.1)} ${f1(hh)}L${f1(ww * 0.55)} 0H${f1(ww * 0.72)}L${f1(ww * 0.27)} ${f1(hh)}Z" fill="#fff" opacity=".12"/>`;
    const L = (x1, y1, x2, y2, sw) => `<path d="M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}" stroke="${fr}" stroke-width="${sw}"/>`;
    if (st === 'grid') pane += L(ww / 2, 0, ww / 2, hh, 3) + L(0, hh * 0.38, ww, hh * 0.38, 2.5);
    if (st === 'tall' || st === 'arch') pane += L(ww / 2, 0, ww / 2, hh, 2.5) + L(0, hh * 0.55, ww, hh * 0.55, 2);
    if (st === 'factory') { for (let i = 1; i < 4; i++) pane += L(ww * i / 4, 0, ww * i / 4, hh, 2); for (let j = 1; j < 3; j++) pane += L(0, hh * j / 3, ww, hh * j / 3, 2); }
    if (st === 'shoji') {
      pane += `<rect width="${f1(ww)}" height="${f1(hh)}" fill="#F7F0E1" opacity=".72"/>`;
      for (let i = 1; i < 4; i++) pane += L(ww * i / 4, 0, ww * i / 4, hh, 1.6);
      for (let j = 1; j < 5; j++) pane += L(0, hh * j / 5, ww, hh * j / 5, 1.4);
      pane += L(ww / 2, 0, ww / 2, hh, 3.2);
    }
    let s = `<g transform="${wallM(w.wall, w.at, w.at + w.w, z1)}">${clip ? `<defs>${clip}</defs>` : ''}${inner}<g ${clip ? `clip-path="url(#${id}c)"` : ''}>${pane}</g></g>`;
    // 窗台
    s += w.wall === 'left' ? box(0, w.at - 0.1, z0 - 0.08, 0.17, w.w + 0.2, 0.05, tri(fr === '#FFFFFF' ? '#FBFAF8' : fr))
      : box(w.at - 0.1, 0, z0 - 0.08, w.w + 0.2, 0.17, 0.05, tri(fr === '#FFFFFF' ? '#FBFAF8' : fr));
    return s;
  }
  function clock(pr) {
    const now = new Date(), hA = ((now.getHours() % 12) + now.getMinutes() / 60) * 30, mA = now.getMinutes() * 6;
    const [kx, ky] = pr.wall === 'left' ? iso(0, pr.at, pr.z || 2.3) : iso(pr.at, 0, pr.z || 2.3);
    const m = V ? wallM(pr.wall, pr.at, pr.at, pr.z || 2.3).replace(/,[^,]+,[^,]+\)$/, ',0,0)') : pr.wall === 'left' ? 'matrix(0.866,-0.5,0,1,0,0)' : 'matrix(0.866,0.5,0,1,0,0)';
    return `<g transform="translate(${f1(kx)},${f1(ky)}) ${m}"><circle r="17" fill="#FFFFFF" stroke="#D5CCBF" stroke-width="2"/>${[0, 90, 180, 270].map(a => `<line y1="-14" y2="-11" stroke="#B9AE9F" stroke-width="1.6" stroke-linecap="round" transform="rotate(${a})"/>`).join('')}<circle r="1.6" fill="#3E4448"/>
      <line y2="-8" stroke="#3E4448" stroke-width="2" stroke-linecap="round" transform="rotate(${hA})"/><line y2="-12" stroke="#7E9A86" stroke-width="1.4" stroke-linecap="round" transform="rotate(${mA})"/></g>`;
  }
  function art(pr, T) {
    const w = 1.0, h = 0.75;
    return `<g transform="${wallM(pr.wall, pr.at, pr.at + w, 2.2)}"><rect x="-3" y="-3" width="${w * S + 6}" height="${h * S + 6}" fill="${shade(T.desk[1], 0.9)}" rx="1.5"/><rect width="${w * S}" height="${h * S}" fill="#F6F2EA"/>
      <circle cx="${w * S * 0.68}" cy="${h * S * 0.38}" r="${h * S * 0.2}" fill="${T.accent}" opacity=".75"/><path d="M0 ${h * S}L${w * S * 0.35} ${h * S * 0.45}L${w * S * 0.6} ${h * S * 0.75}L${w * S} ${h * S * 0.5}V${h * S}Z" fill="${shade(T.accent, 1.25)}" opacity=".55"/></g>`;
  }
  function shelf(pr) {
    const left = pr.wall === 'left', a = pr.at, L = 2.2;
    const B = (u, d, z, du, dd, h, c) => left ? box(d, u, z, dd, du, h, c) : box(u, d, z, du, dd, h, c);
    let s = B(a, 0, 1.7, L, 0.42, 0.06, ['#F7F3EC', '#DDD4C7', '#E9E1D6']);
    const books = ['#9DB2A1', '#D8B4A0', '#A7B5C6', '#E5D3B3', '#B8A3B8'];
    let u = a + 0.2;
    books.forEach((c, i) => { const h = 0.42 + (i % 3) * 0.08; s += B(u, 0.06, 1.76, 0.16, 0.3, h, [c, shade(c, 0.88), shade(c, 0.94)]); u += 0.2; });
    s += left ? icon('cactus', 0.22, a + L - 0.35, 1.76, 0.62) : icon('cactus', a + L - 0.35, 0.22, 1.76, 0.62);
    return s;
  }
  function whiteboard(f) {
    const w = 1.5, h = 1.05, W = w * S, Hh = h * S;
    return `<g transform="${wallM(f.wall, f.at, f.at + w, 2.2)}"><rect x="-3" y="-3" width="${W + 6}" height="${Hh + 6}" rx="2" fill="#B6BCC1"/><rect width="${W}" height="${Hh}" fill="#FCFDFD"/>
      <path d="M8 ${Hh * 0.28}c8-7 14 4 22-1s12 3 18-1" stroke="#6F87A6" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M8 ${Hh * 0.55}h26M8 ${Hh * 0.72}h18" stroke="#C48C7E" stroke-width="2" stroke-linecap="round"/>
      <rect x="${W * 0.62}" y="${Hh * 0.18}" width="13" height="13" fill="#F3D98B" transform="rotate(-4 ${W * 0.62} ${Hh * 0.18})"/><rect x="${W * 0.8}" y="${Hh * 0.22}" width="12" height="12" fill="#BFD7C4"/><rect x="${W * 0.7}" y="${Hh * 0.55}" width="13" height="13" fill="#F2C3C0"/>
      <rect x="4" y="${Hh + 3}" width="${W - 8}" height="4" rx="1" fill="#A3A9AE"/><rect x="${W * 0.3}" y="${Hh}" width="10" height="3" rx="1" fill="#3E7CB1"/></g>`;
  }
  function plaque(lg, o, T, P) {
    const w = lg.w, h = 0.72, W = w * S, Hh = h * S, style = (o.logo && o.logo.style) || 'acrylic';
    const zTop = lg.z || 2.78;
    let s = `<g class="plaque" transform="${wallM(lg.wall, lg.at, lg.at + w, zTop)}">`;
    if (style === 'wood') {
      s += `<g filter="url(#${P}plq)"><rect width="${W}" height="${Hh}" rx="4" fill="url(#${P}wood)"/></g>
        <path d="M6 ${Hh * 0.3}C${W * 0.3} ${Hh * 0.2} ${W * 0.6} ${Hh * 0.42} ${W - 6} ${Hh * 0.3}M6 ${Hh * 0.72}C${W * 0.4} ${Hh * 0.62} ${W * 0.7} ${Hh * 0.8} ${W - 6} ${Hh * 0.7}" stroke="#8C6440" stroke-width=".8" fill="none" opacity=".5"/>
        <rect x="2" y="2" width="${W - 4}" height="${Hh - 4}" rx="3" fill="none" stroke="#E8C79C" stroke-width="1" opacity=".6"/>`;
    } else if (style === 'glow') {
      s += `<g filter="url(#${P}plq)"><rect width="${W}" height="${Hh}" rx="5" fill="#262B30"/></g><rect x="1.5" y="1.5" width="${W - 3}" height="${Hh - 3}" rx="4" fill="none" stroke="${T.accent}" stroke-opacity=".5"/>`;
    } else {
      s += `<g filter="url(#${P}plq)"><rect width="${W}" height="${Hh}" rx="5" fill="rgba(255,255,255,.62)" stroke="rgba(255,255,255,.95)" stroke-width="1.5"/></g>
        <path d="M4 3H${W * 0.45}L${W * 0.3} ${Hh - 3}H4Z" fill="#fff" opacity=".28"/>
        ${[[5, 5], [W - 5, 5], [5, Hh - 5], [W - 5, Hh - 5]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.1" fill="#D9DDE0" stroke="#AEB4B9" stroke-width=".6"/>`).join('')}`;
    }
    const pad = 7;
    const brand = o.brand && (style === 'acrylic' ? o.brand.dark : o.brand.light);
    if (o.logo && (o.logo.url || o.logo.src)) {
      s += `<image href="${esc(o.logo.src || o.logo.url)}" x="${pad + 3}" y="${pad - 1}" width="${W - 2 * pad - 6}" height="${Hh - 2 * pad + 2}" preserveAspectRatio="xMidYMid meet" ${style === 'glow' ? `filter="url(#${P}neon)"` : ''}/>`;
    } else if (brand) { // 没上传 Logo：默认挂站点品牌 Logo（柠檬 + 文字）
      s += `<image class="brand-logo" href="${esc(brand)}" x="${pad + 4}" y="${pad + 1}" width="${W - 2 * pad - 8}" height="${Hh - 2 * pad - 2}" preserveAspectRatio="xMidYMid meet" ${style === 'glow' ? `filter="url(#${P}neon)"` : ''}/>`;
    } else {
      const name = o.siteName || 'Lemon Workspace';
      const fs = Math.min(17, (W - 22) / Math.max(2, textW(name) / 12.5) * 0.95);
      const fill = style === 'glow' ? '#FFF3D6' : style === 'wood' ? '#FFF6EA' : '#2F3A35';
      s += `<text x="${W / 2}" y="${Hh / 2 + fs * 0.36}" text-anchor="middle" font-size="${f1(fs)}" font-weight="700" letter-spacing="2" fill="${fill}" ${style === 'glow' ? `filter="url(#${P}neon)"` : ''}>${esc(name)}</text>`;
    }
    return s + '</g>';
  }
  function rug(r, T) {
    const z = 0.004;
    if (T.skin) r = { ...r, color: null }; // 有皮肤：地毯用皮肤的配色
    if (r.color === 'tatami') {
      let s = poly([[r.x, r.y, z], [r.x + r.w, r.y, z], [r.x + r.w, r.y + r.d, z], [r.x, r.y + r.d, z]], '#D8D09F', 'opacity=".9"');
      for (let u = r.x + 0.9; u < r.x + r.w - 0.1; u += 0.9) s += `<polyline points="${pt(iso(u, r.y, z))} ${pt(iso(u, r.y + r.d, z))}" stroke="#A89E68" stroke-width="1.4" fill="none" opacity=".55"/>`;
      s += `<polygon points="${[[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.d], [r.x, r.y + r.d]].map(p => pt(iso(p[0], p[1], z))).join(' ')}" fill="none" stroke="#6E6A4B" stroke-width="2.2" opacity=".55"/>`;
      return s;
    }
    const c = r.color || T.rug;
    return poly([[r.x, r.y, z], [r.x + r.w, r.y, z], [r.x + r.w, r.y + r.d, z], [r.x, r.y + r.d, z]], c, 'opacity=".75"') +
      poly([[r.x + 0.18, r.y + 0.18, z], [r.x + r.w - 0.18, r.y + 0.18, z], [r.x + r.w - 0.18, r.y + r.d - 0.18, z], [r.x + 0.18, r.y + r.d - 0.18, z]], 'none', `stroke="${shade(c, 0.88)}" stroke-width="1.2" stroke-dasharray="4 4" opacity=".8"`);
  }

  // ---------- 家具（可排序的片段） ----------
  const piece = (b, html, kind, extra = {}) => ({ x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, html, kind, ...extra });
  function chair(x, y, face, T) {
    const c = T.chair;
    const base = `<ellipse cx="${f1(iso(x, y)[0])}" cy="${f1(iso(x, y)[1])}" rx="${0.36 * S}" ry="${0.18 * S}" fill="${c[2]}" opacity=".75"/>` +
      box(x - 0.03, y - 0.03, 0.05, 0.06, 0.06, 0.36, c) + box(x - 0.31, y - 0.31, 0.4, 0.62, 0.62, 0.08, c);
    const bk = { down: [x - 0.31, y - 0.42, 0.62, 0.1], up: [x - 0.31, y + 0.32, 0.62, 0.1], right: [x - 0.42, y - 0.31, 0.1, 0.62], left: [x + 0.32, y - 0.31, 0.1, 0.62] }[face];
    const back = box(bk[0], bk[1], 0.44, bk[2], bk[3], 0.6, c);
    return { base, back, backFirst: face === 'down' || face === 'right' };
  }
  function podPiece(pod, pi, geo, ctx) {
    const { T } = ctx, h = pod.dir === 'h', top = 0.72, Tz = top + 0.06;
    const tb = pod.table, seats = geo.seats.filter(s => s.pod === pi);
    let s = poly([[tb.x0 - 0.1, tb.y0 - 0.1, 0], [tb.x1 + 0.15, tb.y0 - 0.1, 0], [tb.x1 + 0.15, tb.y1 + 0.15, 0], [tb.x0 - 0.1, tb.y1 + 0.15, 0]], 'rgba(90,70,50,.08)');
    const seatG = (st, part) => {
      const d = ctx.desks[st.idx] || {}, user = d.user, mine = ctx.me && user && user.id === ctx.me.id;
      const ch = chair(st.x, st.y, st.face, T);
      const slot = `<g class="slot" data-slot="${st.idx}"></g>`;
      const ph = !user && !ctx.thumb ? placeholder(st) : '';
      const body = ch.backFirst ? ch.base + ch.back + ph + slot : ch.base + ph + slot + ch.back;
      return `<g class="desk ${user ? 'taken' : 'empty'} ${mine ? 'mine' : ''} ${ctx.me && !user ? 'claimable' : ''}" data-desk="${d.id || st.idx + 1}" data-seat="${st.idx}">${body}</g>`;
    };
    const A = seats.filter(x => x.side === 'A'), B = seats.filter(x => x.side === 'B');
    A.forEach(st => (s += seatG(st)));
    // 桌腿 + 桌面
    const L = T.leg, lw = 0.07;
    [[tb.x0 + 0.04, tb.y0 + 0.04], [tb.x1 - 0.04 - lw, tb.y0 + 0.04], [tb.x0 + 0.04, tb.y1 - 0.04 - lw], [tb.x1 - 0.04 - lw, tb.y1 - 0.04 - lw]].forEach(([x, y]) => (s += box(x, y, 0, lw, lw, top, L)));
    s += h ? box(tb.x0 + 0.1, (tb.y0 + tb.y1) / 2 - 0.02, 0.25, tb.x1 - tb.x0 - 0.2, 0.04, 0.35, L) : box((tb.x0 + tb.x1) / 2 - 0.02, tb.y0 + 0.1, 0.25, 0.04, tb.y1 - tb.y0 - 0.2, 0.35, L);
    s += box(tb.x0, tb.y0, top, tb.x1 - tb.x0, tb.y1 - tb.y0, 0.06, T.desk);
    const half = (st) => {
      const d = ctx.desks[st.idx] || {}, dec = Object.fromEntries((d.decor || []).map(x => [x.category, x.slug]));
      const sideA = st.side === 'A', k1 = pod.k === 1;
      const hd = k1 ? pod.dep : pod.dep / 2;
      // 笔记本贴着坐的人这一侧（宽桌也够得着）；多出来的深度留给后排的装饰（默认桌深时 ex = 0，和原来一样）
      const zh = Math.min(hd, 0.75) / 2, ex = Math.max(0, hd - 0.75) * 0.5;
      const c0 = h ? (sideA ? tb.y0 + zh : tb.y1 - zh) : (sideA ? tb.x0 + zh : tb.x1 - zh);
      const dir = sideA ? 1 : -1;
      const at = (u, a) => h ? [st.x + u, c0 + a * dir] : [c0 + a * dir, st.y + u];
      const items = [];
      const add = (u, a, f) => { const [x, y] = at(u, a); items.push([x + y, f(x, y)]); };
      // 笔记本：屏幕立在靠隔板一侧
      add(0, 0, () => {
        let l;
        const used = !!d.user, lid = used ? ['#E2E5E8', '#C3C8CD', '#D3D7DB'] : ['#E9EBED', '#D0D3D6', '#DDE0E2'];
        const scr = used ? '#3A4752' : '#59636B';
        // 屏幕立在靠隔板一侧、正对坐着的人；键盘底座在屏幕和人之间；屏幕背面（带灯标）朝向对面的同事
        // A 侧的人在 y（或 x）小的一边，屏幕朝 -y / -x；B 侧相反
        const scrBand = (pt, a, b) => poly(pt(a, Tz + 0.36, Tz + 0.31, -0.24, 0.1), '#7FB3C8', 'opacity=".55"') + poly(pt(a, Tz + 0.24, Tz + 0.2, -0.24, 0.2), '#A9C9A0', 'opacity=".5"');
        if (h) {
          const sy = sideA ? c0 + 0.19 : c0 - 0.22;                       // 屏幕（厚 0.03）
          const base = box(st.x - 0.3, sideA ? sy - 0.36 : sy + 0.03, Tz, 0.6, 0.36, 0.022, METAL);
          // 斜视 / 正面都只看得到 +y 面：A 侧看到的是背面，B 侧看到的是屏幕
          const lidBox = box(st.x - 0.3, sy, Tz + 0.02, 0.6, 0.03, 0.4, sideA ? lid : [lid[0], lid[1], scr]);
          const fy = sy + 0.031, pt = (_, z0, z1, u0, u1) => [[st.x + u0, fy, z0], [st.x + u1, fy, z0], [st.x + u1, fy, z1], [st.x + u0, fy, z1]];
          let deco = '';
          if (sideA) { const [lx, ly] = iso(st.x, sy + 0.03, Tz + 0.22); deco = `<circle cx="${f1(lx)}" cy="${f1(ly)}" r="2.4" fill="#F4F6F7"/>`; }
          else if (used) deco = scrBand(pt);
          l = sideA ? base + lidBox + deco : lidBox + deco + base;      // 离镜头近的后画
        } else {
          const sx = sideA ? c0 + 0.19 : c0 - 0.22;
          const base = box(sideA ? sx - 0.36 : sx + 0.03, st.y - 0.3, Tz, 0.36, 0.6, 0.022, METAL);
          // 斜视看到 +x 面；正面视角看到靠镜头中线那一侧的面（在镜头右边时是 -x 面）
          const seeMinus = !!V && sx > V.cx, seePlus = !V || sx + 0.03 < V.cx;
          const showScr = sideA ? seeMinus : seePlus;                    // A 的屏幕在 -x 面，B 的在 +x 面
          const lidBox = box(sx, st.y - 0.3, Tz + 0.02, 0.03, 0.6, 0.4, [lid[0], showScr ? scr : lid[1], lid[2]]);
          const fx = seeMinus ? sx - 0.001 : sx + 0.031, pt = (_, z0, z1, u0, u1) => [[fx, st.y + u0, z0], [fx, st.y + u1, z0], [fx, st.y + u1, z1], [fx, st.y + u0, z1]];
          let deco = '';
          if (seeMinus || seePlus) {
            if (!showScr) { const [lx, ly] = iso(fx, st.y, Tz + 0.22); deco = `<circle cx="${f1(lx)}" cy="${f1(ly)}" r="2.4" fill="#F4F6F7"/>`; }
            else if (used) deco = scrBand(pt);
          }
          l = sideA ? base + lidBox + deco : lidBox + deco + base;
        }
        return l;
      });
      const lb = dec.plant || dec.frame, lf = dec.plant ? (dec.flower || dec.frame) : dec.flower;
      if (lb) add(-0.52, 0.12 + ex, (x, y) => icon(lb, x, y, Tz, dec.plant === lb ? 0.78 : 0.62));
      if (lf) add(-0.5, -0.18, (x, y) => icon(lf, x, y, Tz, 0.62));
      if (dec.lamp) add(0.54, 0.14 + ex, (x, y) => icon(dec.lamp, x, y, Tz, 0.8)); // 台灯只摆着，不再往桌面 / 人身上打光
      if (dec.cup) add(0.46, -0.18, (x, y) => icon(dec.cup, x, y, Tz, 0.42));
      if (dec.music) add(0.66, -0.12, (x, y) => icon(dec.music, x, y, Tz, 0.4) + (() => { const [nx, ny] = iso(x, y, Tz + 0.55); return `<text class="note" x="${f1(nx)}" y="${f1(ny)}" font-size="13" fill="#8FA9B9">♪</text>`; })());
      return items.sort((a, b) => a[0] - b[0]).map(i => i[1]).join('');
    };
    const wrapHalf = st => `<g class="desk-top" data-desk="${(ctx.desks[st.idx] || {}).id || st.idx + 1}">${half(st)}</g>`;
    A.forEach(st => (s += wrapHalf(st)));
    if (B.length || pod.k > 1) {
      const mid = h ? (tb.y0 + tb.y1) / 2 : (tb.x0 + tb.x1) / 2, dv = T.divider;
      s += h ? box(tb.x0 + 0.06, mid - 0.025, Tz, tb.x1 - tb.x0 - 0.12, 0.05, 0.34, [shade(dv, 1.04), shade(dv, 0.88), dv], 'opacity=".92"')
        : box(mid - 0.025, tb.y0 + 0.06, Tz, 0.05, tb.y1 - tb.y0 - 0.12, 0.34, [shade(dv, 1.04), dv, shade(dv, 0.9)], 'opacity=".92"');
    }
    B.forEach(st => (s += wrapHalf(st)));
    B.forEach(st => (s += seatG(st)));
    return piece(pod.foot, s, 'pod');
  }
  function placeholder(st) {
    const [hx, hy] = iso(st.x, st.y, 1.25), r = 0.34 * S;
    return `<circle class="seat-ph" cx="${f1(hx)}" cy="${f1(hy)}" r="${f1(r)}" fill="rgba(255,255,255,.55)" stroke="#BDB3A6" stroke-width="1.4" stroke-dasharray="3.5 3"/>
      <path class="plus" d="M${f1(hx - 6)},${f1(hy)} h12 M${f1(hx)},${f1(hy - 6)} v12" stroke="#A99E91" stroke-width="1.6" stroke-linecap="round"/>`;
  }
  // 靠墙设施的坐标换算：u 沿墙，d 离墙
  function wallKit(f) {
    const left = f.wall === 'left';
    return {
      B: (u, d, z, du, dd, h, c, ex) => left ? box(d, u, z, dd, du, h, [c[0], c[2], c[1]], ex) : box(u, d, z, du, dd, h, c, ex),
      Pt: (u, d, z) => left ? [d, u, z] : [u, d, z],
      left,
    };
  }
  function coffeePiece(f, ctx) {
    const { B, Pt } = wallKit(f), a = f.at, pro = ctx.has.has('coffee_pro');
    const cab = ['#EDE7DE', '#D5CCC0', '#E3DBD0'];
    let s = B(a, 0, 0, 1.7, 0.62, 0.86, cab);
    // 柜门缝
    [a + 0.57, a + 1.14].forEach(u => (s += `<polyline points="${pt(iso(...Pt(u, 0.621, 0.08)))} ${pt(iso(...Pt(u, 0.621, 0.8)))}" stroke="#C9BFB2" stroke-width="1"/>`));
    [a + 0.5, a + 0.64, a + 1.07, a + 1.21].forEach(u => (s += `<polyline points="${pt(iso(...Pt(u, 0.622, 0.58)))} ${pt(iso(...Pt(u, 0.622, 0.66)))}" stroke="#A99E91" stroke-width="2" stroke-linecap="round"/>`));
    s += B(a - 0.03, -0.0, 0.86, 1.76, 0.66, 0.05, ['#F7F5F1', '#D9D5CE', '#E8E4DE']);
    const z = 0.91;
    if (pro) {
      s += B(a + 0.12, 0.08, z, 0.25, 0.3, 0.5, ['#4A5055', '#33383C', '#3E4448']); // 磨豆机
      s += poly([Pt(a + 0.16, 0.14, z + 0.5), Pt(a + 0.33, 0.14, z + 0.5), Pt(a + 0.3, 0.34, z + 0.68), Pt(a + 0.19, 0.34, z + 0.68)].map(p => p), 'rgba(140,100,70,.55)');
      s += B(a + 0.5, 0.06, z, 0.85, 0.42, 0.46, ['#3E4448', '#AEB5BB', '#C9CED3']);
      s += B(a + 0.5, 0.06, z + 0.46, 0.85, 0.42, 0.04, ['#ECEFF1', '#9FA6AC', '#B8BEC3']);
      [a + 0.66, a + 1.0].forEach(u => { s += B(u, 0.44, z + 0.26, 0.14, 0.08, 0.06, ['#2E3236', '#25282B', '#2B2F33']); s += B(u + 0.02, 0.36, z, 0.1, 0.1, 0.08, ['#FFFFFF', '#E3E3E3', '#F0F0F0']); });
      [a + 0.62, a + 0.84].forEach(u => (s += B(u, 0.12, z + 0.5, 0.12, 0.12, 0.08, ['#FFFFFF', '#E3E3E3', '#F0F0F0'])));
      const [lx, ly] = iso(...Pt(a + 1.25, 0.49, z + 0.38)); s += `<circle cx="${f1(lx)}" cy="${f1(ly)}" r="2" fill="#7FD18A"/>`;
    } else {
      s += B(a + 0.35, 0.1, z, 0.42, 0.36, 0.5, ['#5B636B', '#474E55', '#525A61']);
      s += B(a + 0.4, 0.3, z, 0.32, 0.18, 0.2, ['rgba(220,235,245,.55)', 'rgba(160,190,210,.6)', 'rgba(190,210,225,.6)']);
      s += B(a + 0.44, 0.34, z, 0.24, 0.12, 0.08, ['#6B4A35', '#5A3E2C', '#634431']);
    }
    // 杯架 + 小牌子
    [0, 1, 2].forEach(i => (s += B(a + 1.45 - i * 0.0, 0.18 + i * 0.13, z, 0.11, 0.11, 0.1, ['#FFFFFF', '#E5E0D8', '#F1EDE7'])));
    s += B(a + 1.42, 0.02, z, 0.24, 0.12, 0.3, ['#FFFFFF', '#D6CEC2', '#EAE4DB']);
    return piece(geoFoot(ctx, 'coffee'), s, 'coffee');
  }
  const geoFoot = (ctx, k) => ctx.geo.fac[k].foot;
  function waterPiece(f, ctx) {
    const { B } = wallKit(f), a = f.at;
    let s = B(a, 0.08, 0, 0.5, 0.48, 0.98, ['#F6F7F8', '#D7DCE0', '#E8EBEE']);
    s += B(a + 0.06, 0.48, 0.12, 0.38, 0.09, 0.05, ['#C7CDD2', '#AAB1B7', '#B9C0C5']);
    s += B(a + 0.1, 0.5, 0.55, 0.08, 0.08, 0.07, ['#E07A5F', '#C9654B', '#D76E54']);
    s += B(a + 0.32, 0.5, 0.55, 0.08, 0.08, 0.07, ['#5F8FB8', '#4C7CA4', '#5585AE']);
    s += B(a + 0.06, 0.13, 0.98, 0.38, 0.38, 0.5, ['rgba(175,210,235,.85)', 'rgba(130,175,210,.85)', 'rgba(150,192,222,.85)']);
    s += B(a + 0.18, 0.25, 1.48, 0.14, 0.14, 0.05, ['#5F8FB8', '#4C7CA4', '#5585AE']);
    s += B(a + 0.06, 0.25, 1.22, 0.38, 0.0, 0.0, ['#fff', '#fff', '#fff']);
    return piece(geoFoot(ctx, 'water'), s, 'water');
  }
  function bookshelfPiece(f, ctx) {
    const { B, left } = wallKit(f), a = f.at, T = ctx.T, w = 1.4, d = 0.4, h = 1.9;
    const wood = tri(shade(T.desk[1], 0.95));
    let s = B(a, 0, 0, w, d, h, wood);
    const W = w * S, Hh = h * S, rows = 4, cols = ['#9DB2A1', '#D8B4A0', '#A7B5C6', '#E5D3B3', '#B8A3B8', '#C9A27E', '#8FA6B9', '#D9C7A0'];
    let inner = `<rect x="4" y="4" width="${W - 8}" height="${Hh - 8}" fill="${shade(T.desk[1], 0.62)}"/>`;
    for (let r = 0; r < rows; r++) {
      const y1 = 4 + (r + 1) * (Hh - 8) / rows, y0 = y1 - (Hh - 8) / rows;
      inner += `<rect x="4" y="${f1(y1 - 3)}" width="${W - 8}" height="3" fill="${wood[2]}"/>`;
      let x = 7, k = r * 3;
      while (x < W - 14) {
        const bw = 4 + ((k * 7) % 4), bh = (y1 - y0 - 6) * (0.65 + ((k * 13) % 5) * 0.07);
        if ((k + r) % 7 === 5) { x += 9; k++; continue; }
        inner += `<rect x="${f1(x)}" y="${f1(y1 - 3 - bh)}" width="${bw}" height="${f1(bh)}" fill="${cols[k % cols.length]}"/>`;
        x += bw + 1; k++;
      }
    }
    s += `<g transform="${wallM(f.wall, a, a + w, h, d + 0.001)}">${inner}</g>`;
    s += left ? icon('cactus', 0.2, a + 0.25, h, 0.55) : icon('cactus', a + 1.15, 0.2, h, 0.55);
    return piece(geoFoot(ctx, 'bookshelf'), s, 'bookshelf');
  }
  function sofaPieces(f, ctx) {
    const g = ctx.geo.fac.sofa, T = ctx.T, c = T.sofa, x = g.x, y = g.y, down = g.dir === 'down';
    const light = [shade(c[0], 1.08), shade(c[1], 1.06), shade(c[2], 1.07)];
    let s = '';
    if (down) {
      s += box(x, y, 0.06, 2.3, 0.9, 0.36, c) + box(x, y, 0.42, 2.3, 0.26, 0.5, c);
      s += box(x + 0.22, y + 0.26, 0.42, 0.92, 0.64, 0.1, light) + box(x + 1.16, y + 0.26, 0.42, 0.92, 0.64, 0.1, light);
      s += box(x + 1.7, y + 0.26, 0.52, 0.32, 0.12, 0.3, ['#9DB8A4', '#87A390', '#93AE9A']);
      s += box(x, y, 0.42, 0.22, 0.9, 0.24, c);
    } else {
      s += box(x, y, 0.06, 0.9, 2.3, 0.36, c) + box(x, y, 0.42, 0.26, 2.3, 0.5, c);
      s += box(x + 0.26, y + 0.22, 0.42, 0.64, 0.92, 0.1, light) + box(x + 0.26, y + 1.16, 0.42, 0.64, 0.92, 0.1, light);
      s += box(x + 0.26, y + 1.7, 0.52, 0.12, 0.32, 0.3, ['#9DB8A4', '#87A390', '#93AE9A']);
      s += box(x, y, 0.42, 0.9, 0.22, 0.24, c);
    }
    const armEnd = down ? box(x + 2.08, y, 0.42, 0.22, 0.9, 0.24, c) : box(x, y + 2.08, 0.42, 0.9, 0.22, 0.24, c);
    const legs = down ? [[x + 0.05, y + 0.8], [x + 2.2, y + 0.8]] : [[x + 0.8, y + 0.05], [x + 0.8, y + 2.2]];
    legs.forEach(([lx, ly]) => (s = box(lx, ly, 0, 0.06, 0.06, 0.06, ['#6B5A47', '#5A4A39', '#624F3F']) + s));
    const t = g.table, tw = T.desk;
    let ts = '';
    [[t.x0 + 0.06, t.y0 + 0.06], [t.x1 - 0.1, t.y0 + 0.06], [t.x0 + 0.06, t.y1 - 0.1], [t.x1 - 0.1, t.y1 - 0.1]].forEach(([lx, ly]) => (ts += box(lx, ly, 0, 0.04, 0.04, 0.36, T.leg)));
    ts += box(t.x0, t.y0, 0.36, t.x1 - t.x0, t.y1 - t.y0, 0.05, tw);
    const cx = (t.x0 + t.x1) / 2, cy = (t.y0 + t.y1) / 2;
    ts += box(cx - 0.32, cy - 0.12, 0.41, 0.3, 0.22, 0.04, ['#E8A3A6', '#C98A8D', '#D99597']) + icon('latte', cx + 0.22, cy + 0.05, 0.41, 0.32);
    return [piece(g.foot, s, 'sofa', { tail: armEnd }), piece(t, ts, 'sofaTable')];
  }
  function meetingPieces(f, ctx) {
    const g = ctx.geo.fac.meeting, T = ctx.T, { x, y } = g, r = 0.62;
    const ell = (cx, cy, z, rr, fill, ex = '') => { const [ex0, ey0] = iso(cx, cy, z), [erx, ery] = ellR(rr, cy); return `<ellipse cx="${f1(ex0)}" cy="${f1(ey0)}" rx="${f1(erx)}" ry="${f1(ery)}" fill="${fill}" ${ex}/>`; };
    let s = ell(x, y, 0, 0.45, 'rgba(90,70,50,.1)') + ell(x, y, 0.01, 0.26, T.leg[1]) + box(x - 0.05, y - 0.05, 0, 0.1, 0.1, 0.7, T.leg);
    s += ell(x, y, 0.69, r, T.desk[1]) + ell(x, y, 0.74, r, T.desk[0]);
    s += box(x - 0.25, y - 0.12, 0.74, 0.32, 0.24, 0.01, ['#FFFFFF', '#E6E6E6', '#F2F2F2']) + icon('latte', x + 0.25, y + 0.15, 0.74, 0.34);
    const out = [piece(g.foot, s, 'meeting')];
    g.stools.forEach(([sx, sy], i) => {
      const st = ell(sx, sy, 0, 0.2, 'rgba(90,70,50,.1)') + box(sx - 0.03, sy - 0.03, 0, 0.06, 0.06, 0.42, T.leg) + ell(sx, sy, 0.4, 0.2, shade(T.chair[0], 0.85)) + ell(sx, sy, 0.45, 0.2, T.chair[0]);
      out.push(piece({ x0: sx - 0.2, y0: sy - 0.2, x1: sx + 0.2, y1: sy + 0.2 }, st, 'stool', { stool: i }));
    });
    return out;
  }
  function plantPiece(x, y, slug, size, kind = 'plant') {
    return piece({ x0: x - 0.3, y0: y - 0.3, x1: x + 0.3, y1: y + 0.3 }, `<ellipse cx="${f1(iso(x, y)[0])}" cy="${f1(iso(x, y)[1])}" rx="${0.36 * S * size}" ry="${0.18 * S * size}" fill="rgba(60,50,40,.1)"/>` + icon(slug, x, y, 0, size), kind);
  }
  // 桌上足球机（v0.10）：木箱体 + 四条腿 + 下沉的绿色球场（白线、球门）+ 8 根金属摇杆（黄队 / 蓝队交替，一侧带手柄）
  const FOOS_RODS = [[0, 1], [0, 2], [1, 3], [0, 4], [1, 4], [0, 3], [1, 2], [1, 1]]; // [队, 人数]，从左球门到右球门
  function foosPiece(ctx) {
    const g = ctx.geo.fac.foosball, t = g.table, h = g.dir === 'h';
    const L = h ? t.x1 - t.x0 : t.y1 - t.y0, Wd = h ? t.y1 - t.y0 : t.x1 - t.x0;
    // 局部坐标 (u 沿长边 0..L, v 沿短边 0..Wd) → 场景坐标
    const P = (u, v, z) => (h ? [t.x0 + u, t.y0 + v, z] : [t.x0 + v, t.y0 + u, z]);
    const rect = (u0, v0, u1, v1, z, fill, ex = '') => poly([P(u0, v0, z), P(u1, v0, z), P(u1, v1, z), P(u0, v1, z)], fill, ex);
    const bx = (u, v, z, du, dv, dz, c) => { const [x, y] = P(u, v, 0), w = h ? du : dv, d = h ? dv : du; return box(x, y, z, w, d, dz, c); };
    const seg = (a, b, stroke, w, ex = '') => { const p = iso(...a), q = iso(...b); return `<line x1="${f1(p[0])}" y1="${f1(p[1])}" x2="${f1(q[0])}" y2="${f1(q[1])}" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" ${ex}/>`; };
    const WOOD = ['#B07A4A', '#7E5432', '#946340'], DARK = ['#5B3B22', '#3F2814', '#4B311B'], ZT = 0.9, ZF = 0.82;
    const TEAM = ['#F5C518', '#4A78B8'], TEAMD = ['#C99C0C', '#33598E'];
    let s = rect(-0.12, -0.18, L + 0.12, Wd + 0.18, 0, 'rgba(60,45,30,.13)');
    [[0.05, 0.05], [L - 0.13, 0.05], [0.05, Wd - 0.13], [L - 0.13, Wd - 0.13]].forEach(([u, v]) => (s += bx(u, v, 0, 0.08, 0.08, 0.52, DARK)));
    s += bx(0.02, 0.02, 0.1, L - 0.04, Wd - 0.04, 0.03, DARK); // 腿之间的横撑
    s += bx(0, 0, 0.52, L, Wd, ZT - 0.52, [shade(WOOD[0], 0.82), WOOD[1], WOOD[2]]);
    // 球场：内框下沉，绿色条纹 + 白线 + 两端球门
    const m = 0.06;
    s += rect(m, m, L - m, Wd - m, ZF, '#2E8B4E');
    for (let i = 0; i < 6; i += 2) s += rect(m + (L - 2 * m) * i / 6, m, m + (L - 2 * m) * (i + 1) / 6, Wd - m, ZF + 0.001, '#33975A');
    const W1 = 'rgba(255,255,255,.85)';
    s += seg(P(m + 0.02, m + 0.02, ZF + 0.002), P(L - m - 0.02, m + 0.02, ZF + 0.002), W1, 1) + seg(P(m + 0.02, Wd - m - 0.02, ZF + 0.002), P(L - m - 0.02, Wd - m - 0.02, ZF + 0.002), W1, 1);
    s += seg(P(L / 2, m + 0.02, ZF + 0.002), P(L / 2, Wd - m - 0.02, ZF + 0.002), W1, 1);
    const [cx0, cy0] = iso(...P(L / 2, Wd / 2, ZF + 0.002)), [rx, ry] = ellR(0.11, P(L / 2, Wd / 2, 0)[1]);
    s += `<ellipse cx="${f1(cx0)}" cy="${f1(cy0)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="none" stroke="${W1}" stroke-width="1"/>`;
    [[m, m + 0.12], [L - m - 0.12, L - m]].forEach(([u0, u1]) => (s += rect(u0, Wd / 2 - 0.16, u1, Wd / 2 + 0.16, ZF + 0.002, 'none', `stroke="${W1}" stroke-width="1"`)));
    s += rect(0, Wd / 2 - 0.1, m, Wd / 2 + 0.1, ZF, '#1E1A16') + rect(L - m, Wd / 2 - 0.1, L, Wd / 2 + 0.1, ZF, '#1E1A16'); // 球门口
    s += rect(0, 0, L, m, ZT, WOOD[0]) + rect(0, Wd - m, L, Wd, ZT, WOOD[0]) + rect(0, m, m, Wd - m, ZT, WOOD[0]) + rect(L - m, m, L, Wd - m, ZT, WOOD[0]); // 木框顶面
    // 球
    const [bx0, by0] = iso(...P(L * 0.56, Wd * 0.4, ZF + 0.03));
    s += `<circle cx="${f1(bx0)}" cy="${f1(by0)}" r="${f1(2.6 * (V ? V.k(P(0, 0, 0)[1]) : 1))}" fill="#FFFFFF" stroke="#BBB" stroke-width=".5"/>`;
    // 摇杆：从深到浅画（斜视按 x+y、正面按 y）
    const RZ = ZT + 0.04, ext = 0.2;
    const rods = FOOS_RODS.map(([team, n], i) => ({ team, n, u: m + 0.06 + (L - 2 * m - 0.12) * i / 7 }));
    const dep = r => { const [x, y] = P(r.u, Wd / 2, 0); return V ? y : x + y; };
    rods.sort((a, b) => dep(a) - dep(b)).forEach(r => {
      let rs = seg(P(r.u, -ext, RZ), P(r.u, Wd + ext, RZ), '#C9CED3', 1.6) + seg(P(r.u, -ext, RZ), P(r.u, Wd + ext, RZ), 'rgba(255,255,255,.6)', 0.6);
      // 手柄：黄队在 v=0 一侧，蓝队在 v=Wd 一侧
      const hv = r.team ? Wd + ext : -ext;
      rs += seg(P(r.u, hv - 0.04, RZ), P(r.u, hv + 0.04, RZ), '#26221F', 4);
      for (let k = 0; k < r.n; k++) {
        const v = m + (Wd - 2 * m) * (k + 0.5) / r.n;
        rs += bx(r.u - 0.018, v - 0.03, ZF + 0.02, 0.036, 0.06, RZ - ZF + 0.02, [TEAM[r.team], TEAMD[r.team], shade(TEAM[r.team], 0.92)]);
        const [hx, hy] = iso(...P(r.u, v, RZ + 0.05));
        rs += `<circle cx="${f1(hx)}" cy="${f1(hy)}" r="2.2" fill="#F1D3B3" stroke="${TEAMD[r.team]}" stroke-width=".5"/>`;
      }
      s += rs;
    });
    return piece(g.foot, `<g class="foos-table" style="cursor:pointer"><title>${esc(t_('桌上足球机 · 点我开一局'))}</title>${s}</g>`, 'foosball');
  }
  const t_ = s => (window.I18N ? I18N.t(s) : s);
  function lampPiece(x, y) {
    const [bx, by] = iso(x, y), [tx, ty] = iso(x, y, 1.75);
    const s = `<ellipse cx="${f1(bx)}" cy="${f1(by)}" rx="11" ry="5" fill="#3F4448"/><line x1="${f1(bx)}" y1="${f1(by)}" x2="${f1(tx)}" y2="${f1(ty)}" stroke="#4A5055" stroke-width="2.2"/>
      <path d="M${f1(tx - 12)},${f1(ty + 4)} L${f1(tx - 7)},${f1(ty - 12)} H${f1(tx + 7)} L${f1(tx + 12)},${f1(ty + 4)} Z" fill="#F3EBDD" stroke="#D9CDB9"/>
      <ellipse cx="${f1(bx)}" cy="${f1(by - 4)}" rx="${1.1 * S}" ry="${0.55 * S}" fill="rgba(255,231,176,.28)" class="lampglow" pointer-events="none"/>`;
    return piece({ x0: x - 0.25, y0: y - 0.25, x1: x + 0.25, y1: y + 0.25 }, s, 'lamp');
  }

  // ---------- 深度排序 ----------
  // a 在 b 后面（先画）？
  function behindFront(a, b) { // 正面视角：按 y（离后墙的距离）画，越靠近镜头越后画
    if (a.y1 <= b.y0 + 1e-6) return true;
    if (b.y1 <= a.y0 + 1e-6) return false;
    const sa = a.y0 + a.y1, sb = b.y0 + b.y1;
    return sa < sb - 1e-6 || (Math.abs(sa - sb) <= 1e-6 && a.x0 < b.x0);
  }
  const behind = (a, b) => (V ? behindFront(a, b) : behindIso(a, b));
  function behindIso(a, b) {
    if (a.x1 <= b.x0 + 1e-6 && !(b.y1 <= a.y0 + 1e-6)) return true;
    if (a.y1 <= b.y0 + 1e-6 && !(b.x1 <= a.x0 + 1e-6)) return true;
    if (b.x1 <= a.x0 + 1e-6 || b.y1 <= a.y0 + 1e-6) return false;
    if (a.x1 <= b.x0 + 1e-6 || a.y1 <= b.y0 + 1e-6) return true;
    return (a.x0 + a.x1 + a.y0 + a.y1) < (b.x0 + b.x1 + b.y0 + b.y1);
  }
  function depthSort(list) {
    const n = list.length, deg = new Array(n).fill(0), adj = list.map(() => []);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j && behind(list[i], list[j]) && !behind(list[j], list[i])) { adj[i].push(j); deg[j]++; }
    const out = [], used = new Array(n).fill(false), key = p => V ? (p.y0 + p.y1) * 100 + p.x0 : p.x0 + p.y0 + p.x1 + p.y1;
    while (out.length < n) {
      let pick = -1;
      for (let i = 0; i < n; i++) if (!used[i] && deg[i] === 0 && (pick < 0 || key(list[i]) < key(list[pick]))) pick = i;
      if (pick < 0) for (let i = 0; i < n; i++) if (!used[i] && (pick < 0 || key(list[i]) < key(list[pick]))) pick = i;
      used[pick] = true; out.push(list[pick]);
      adj[pick].forEach(j => deg[j]--);
    }
    return out;
  }

  // ---------- 主渲染 ----------
  const geoCache = new Map();
  function geoFor(sc, owned) {
    const key = sc.id + '|' + [...owned].sort().join(',');
    if (!geoCache.has(key)) { if (geoCache.size > 40) geoCache.clear(); geoCache.set(key, Geo.build(sc, owned)); }
    return geoCache.get(key);
  }
  /**
   * opts: { sceneId, desks, me, facilities, logo, siteName, thumb }
   * 返回 { geo, scene, theme, pieces }
   */
  function render(svgEl, opts) {
    const sc = Scenes.byId[opts.sceneId] || Scenes.defaultFor(Math.max(1, (opts.desks || []).length || 8));
    // 视角：个人偏好（opts.view）优先，但只在这个布局支持该视角时生效；皮肤：只换墙面 / 地面配色，只影响自己的画面
    const view = Scenes.viewFor(sc, opts.view);
    const T = Scenes.skinned(Scenes.THEMES[sc.theme], opts.skin);
    const prevV = V; V = view === 'front' ? frontView(sc) : null;
    try { const info = renderIn(svgEl, opts, sc, T); svgEl.__info = info; return info; } finally { V = prevV; }
  }
  function renderIn(svgEl, opts, sc, T) {
    const owned = new Set(Object.keys(opts.facilities || {}));
    const geo = geoFor(sc, owned);
    const P = 'o' + (++uid) + '_';
    const ctx = { T, P, geo, has: geo.has, desks: opts.desks || [], me: opts.me, thumb: !!opts.thumb };
    const o = { has: geo.has, logo: opts.logo, siteName: opts.siteName, brand: opts.brand || Office.brand };
    o.has = new Set([...geo.has, ...owned]);
    ctx.has = o.has;
    const pad = opts.thumb ? 6 : 16;
    let minX, maxX, minY, maxY;
    if (V) {
      minX = iso(-0.3, sc.D)[0] - pad; maxX = iso(sc.W + 0.3, sc.D)[0] + pad;
      minY = iso(0, -0.2, H)[1] - pad - (opts.thumb ? 0 : 10); maxY = iso(0, sc.D, -0.32)[1] + pad + (opts.thumb ? 0 : 8);
    } else {
      minX = iso(-0.2, sc.D)[0] - pad; maxX = iso(sc.W, -0.2)[0] + pad;
      minY = iso(-0.2, -0.2, H)[1] - pad - (opts.thumb ? 0 : 6); maxY = iso(sc.W, sc.D)[1] + pad;
    }
    svgEl.setAttribute('viewBox', `${minX.toFixed(0)} ${minY.toFixed(0)} ${(maxX - minX).toFixed(0)} ${(maxY - minY).toFixed(0)}`);
    let bg = room(sc, T, P, o);
    // 自己工位的光晕
    if (opts.me && !opts.thumb) {
      const i = ctx.desks.findIndex(d => d.user && d.user.id === opts.me.id), st = geo.seats[i];
      if (st) { const [gx, gy] = iso(st.x, st.y), [hrx, hry] = V ? ellR(1.15, st.y) : [1.3 * S, 0.65 * S]; bg += `<ellipse class="halo" cx="${f1(gx)}" cy="${f1(gy)}" rx="${f1(hrx)}" ry="${f1(hry)}" fill="url(#${P}glow)"/>`; }
    }
    let pieces = [];
    geo.pods.forEach((p, i) => pieces.push(podPiece(p, i, geo, ctx)));
    const F = sc.fac;
    if (geo.fac.coffee) pieces.push(coffeePiece(F.coffee, ctx));
    if (geo.fac.water) pieces.push(waterPiece(F.water, ctx));
    if (geo.fac.bookshelf) pieces.push(bookshelfPiece(F.bookshelf, ctx));
    if (geo.fac.sofa) pieces.push(...sofaPieces(F.sofa, ctx));
    if (geo.fac.meeting) pieces.push(...meetingPieces(F.meeting, ctx));
    if (geo.fac.plant) pieces.push(plantPiece(F.plant.x, F.plant.y, 'f_plant', 2.0, 'bigplant'));
    if (geo.fac.floorlamp) pieces.push(lampPiece(F.floorlamp.x, F.floorlamp.y));
    if (geo.fac.purifier) pieces.push(plantPiece(F.purifier.x, F.purifier.y, 'f_purifier', 1.15, 'purifier'));
    if (geo.fac.foosball) pieces.push(foosPiece(ctx));
    (sc.props || []).forEach(pr => {
      if (pr.type === 'plant') pieces.push(plantPiece(pr.x, pr.y, pr.slug, pr.size || 1.3));
      if (pr.type === 'floorlamp') pieces.push(lampPiece(pr.x, pr.y));
    });
    pieces = depthSort(pieces);
    let sceneHtml = '';
    pieces.forEach((p, i) => { sceneHtml += `<g class="piece pc-${p.kind}" data-i="${i}">${p.html}</g>`; if (p.tail) sceneHtml += `<g class="piece-tail" data-tail="${i}">${p.tail}</g>`; });
    // 空位名牌（静态覆盖层）
    let tags = '';
    if (!opts.thumb) geo.seats.forEach((st, i) => {
      const d = ctx.desks[i]; if (!d || d.user) return;
      const label = '空位', tw = textW(label) + 20;
      const [nx, ny] = iso(st.x, st.y, 1.25), ly = ny - 0.34 * S - 20;
      tags += `<g class="tag empty-tag desk" data-desk="${d.id}"><rect x="${f1(nx - tw / 2)}" y="${f1(ly - 12)}" width="${f1(tw)}" height="24" rx="12" fill="rgba(255,255,255,.72)" stroke="#D9D1C6" filter="url(#${P}soft)"/>
        <text x="${f1(nx)}" y="${f1(ly + 4.5)}" text-anchor="middle" font-size="12.5" fill="#9A9085">${label}</text><title>${opts.me ? '点击认领这个工位' : '登录后可认领'}</title></g>`;
    });
    // 昼夜层：整体色调 + 桌面 / 会客区的暖光（由 setDaylight 按本地时间调节透明度，缩略图不需要）
    let day = '';
    if (!opts.thumb) {
      // 只保留落地灯自己的光斑；办公桌、会议桌、沙发上不再叠暖光（会照在人身上）
      const pools = [];
      (sc.props || []).filter(pr => pr.type === 'floorlamp').forEach(pr => pools.push([pr.x, pr.y, 1.2]));
      if (geo.fac.floorlamp) pools.push([geo.fac.floorlamp.x, geo.fac.floorlamp.y, 1.2]);
      // 压暗层只盖住房间本身（8 个角点投影后的凸包），不染到页面背景
      const pts = [];
      [-0.2, sc.W + 0.2].forEach(x => [-0.2, sc.D + 0.05].forEach(y => [-0.32, H + 0.05].forEach(z => { if (!(V && y > 0 && z > 0)) pts.push(iso(x, y, z)); })));
      pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const half = arr => { const h = []; arr.forEach(q => { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); }); h.pop(); return h; };
      const hull = [...half(pts), ...half([...pts].reverse())];
      day = `<path class="tint" d="M${hull.map(q => f1(q[0]) + ' ' + f1(q[1])).join('L')}Z" fill="#26335C" opacity="0" style="mix-blend-mode:multiply"/>
        <g class="lit" opacity="0">${nightLights(sc, geo, ctx, hull, P)}</g>
        <g class="warm" opacity="0" style="mix-blend-mode:screen">${pools.map(([x, y, r]) => { const [cx, cy] = iso(x, y, 0.75), [rx, ry] = ellR(r, y); return `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(rx)}" ry="${f1(ry * 1.15)}" fill="url(#${P}warm)"/>`; }).join('')}</g>`;
    }
    svgEl.innerHTML = `<g class="bg">${bg}</g><g class="scene">${sceneHtml}</g><g class="daylight" pointer-events="none">${day}</g>${opts.thumb ? '' : '<g class="moodbar"></g>'}<g class="ovl-static">${tags}</g><g class="ovl"></g>`;
    svgEl.dataset.pfx = P;
    svgEl.dataset.view = V ? 'front' : 'iso';
    const view = V;
    return { geo, scene: sc, theme: T, pieces, P, view: view ? 'front' : 'iso', proj: view ? view.p : isoP, scale: view ? view.k : () => 1,
      behind: view ? behindFront : behindIso };
  }
  // 夜间灯光（只在天黑后淡入）：整体暖色环境光 + 贴墙的壁灯（装在靠近天花板的位置，光往上打在墙面上）
  // 只装在后墙 / 侧墙上，避开窗户、Logo、挂钟等墙面物品；不在办公区上方吊灯，也不往桌面 / 人身上打光
  function sconceSpots(sc) {
    const { W, D } = sc, spots = [], gap = 0.35;
    const used = { back: [], left: [], right: [] };
    const add = (wall, at, w) => used[wall] && used[wall].push([at - w / 2 - gap, at + w / 2 + gap]);
    (sc.windows || []).forEach(w => add(w.wall, w.at + w.w / 2, w.w));
    if (sc.logo) { const w = sc.logo.w || 1.8; add(sc.logo.wall, sc.logo.at + w / 2, w); }
    (sc.props || []).forEach(pr => { if (pr.wall && pr.at != null) pr.type === 'clock' ? add(pr.wall, pr.at, 0.6) : add(pr.wall, pr.at + 0.6, 1.2); });
    const free = (wall, at) => !used[wall].some(([a, b]) => at > a && at < b);
    const pick = (wall, a0, a1, n) => { // 在 [a0, a1] 上均匀取 n 个，被占的位置左右挪一点再试
      for (let i = 0; i < n; i++) {
        const base = a0 + (a1 - a0) * (i + 0.5) / n;
        const at = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2].map(d => base + d).find(t => t > a0 - 0.01 && t < a1 + 0.01 && free(wall, t));
        if (at != null) spots.push({ wall, at });
      }
    };
    pick('back', 0.8, W - 0.8, Math.max(2, Math.round(W / 3.2)));
    if (V) { pick('left', 0.5, 1.3, 1); pick('right', 0.5, 1.3, 1); } // 正面视角：侧墙往前越来越矮，只在靠后墙的那一段装
    else pick('left', 1.0, D - 1.0, Math.max(1, Math.round(D / 3.4)));
    return spots;
  }
  const SCONCE_Z = H - 0.32; // 灯罩中心离地高度（天花板 H）
  function nightLights(sc, geo, ctx, hull, P) {
    const { W, D } = sc;
    let s = `<path d="M${hull.map(q => f1(q[0]) + ' ' + f1(q[1])).join('L')}Z" fill="#FFC889" opacity=".32" style="mix-blend-mode:screen"/>`;
    let wash = '', fix = '';
    sconceSpots(sc).forEach(({ wall, at }) => {
      const side = wall !== 'back', depth = wall === 'right' ? W : 0;
      // 正面视角侧墙顶是斜的：按这一点的墙高往下量
      const top = side && V ? H - (H - 0.42) * at / D : H;
      const z = Math.min(SCONCE_Z, top - 0.3);
      const M = side ? wallM('left', 0, D, top, depth) : wallM('back', 0, W, H);
      const u = (side ? D - at : at) * S, v = (top - z) * S, cw = 0.2 * S, ch = 0.11 * S;
      wash += `<g transform="${M}"><path d="M${f1(u - cw * 0.7)} ${f1(v - ch * 0.5)}L${f1(u - cw * 2.4)} ${f1(0)}H${f1(u + cw * 2.4)}L${f1(u + cw * 0.7)} ${f1(v - ch * 0.5)}Z" fill="url(#${P}wash)"/>
        <ellipse cx="${f1(u)}" cy="${f1(v - ch * 0.6)}" rx="${f1(cw * 2.2)}" ry="${f1(v * 0.75)}" fill="url(#${P}ceil)" opacity=".55"/></g>`;
      fix += `<g class="sconce" data-wall="${wall}" transform="${M}"><rect x="${f1(u - 1.2)}" y="${f1(v - ch * 0.5)}" width="2.4" height="${f1(ch * 0.9)}" rx="1" fill="#6B5A44" opacity=".55"/>
        <path d="M${f1(u - cw / 2)} ${f1(v - ch / 2)}H${f1(u + cw / 2)}Q${f1(u + cw / 2)} ${f1(v + ch / 2)} ${f1(u)} ${f1(v + ch / 2)}Q${f1(u - cw / 2)} ${f1(v + ch / 2)} ${f1(u - cw / 2)} ${f1(v - ch / 2)}Z" fill="#E9C98E"/>
        <ellipse cx="${f1(u)}" cy="${f1(v - ch / 2)}" rx="${f1(cw / 2)}" ry="${f1(ch * 0.22)}" fill="#FFF6DD"/></g>`;
    });
    return s + `<g class="wash" style="mix-blend-mode:screen">${wash}</g>${fix}`;
  }
  // ---------- 昼夜：按「看的人」本地时间，窗外天色 / 室内亮度 / 开灯 ----------
  // v0.10 夜间整体调亮一点：压暗 0.17 → 0.14，暖色环境光 .24 → .32，壁灯往上打的光更亮（灯仍只在墙上高处，桌上 / 人身上不加灯）
  // 关键帧（小时）：天空上 / 下色、室内压暗、暖灯强度、星月；之间线性插值，每分钟调用一次即可平滑过渡
  const DAY_KEYS = [
    [0, '#141D38', '#2C3A60', 0.14, 1, 1], [5, '#141D38', '#2C3A60', 0.14, 1, 1], [6, '#7C8DB8', '#F3C39E', 0.13, 0.7, 0.3],
    [7.5, '#B9D2E6', '#F4E6D3', 0.04, 0.1, 0], [9, '#C6DCE9', '#EEF3F1', 0, 0, 0], [16.5, '#C6DCE9', '#EEF3F1', 0, 0, 0],
    [18, '#8C94C2', '#F2A57A', 0.1, 0.6, 0.1], [19.5, '#2F3A68', '#7D6A8E', 0.135, 1, 0.7], [21, '#141D38', '#2C3A60', 0.14, 1, 1], [24, '#141D38', '#2C3A60', 0.14, 1, 1],
  ];
  const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
  function daylightAt(date) {
    const d = date || new Date(), h = d.getHours() + d.getMinutes() / 60;
    let i = 0; while (i < DAY_KEYS.length - 2 && h >= DAY_KEYS[i + 1][0]) i++;
    const a = DAY_KEYS[i], b = DAY_KEYS[i + 1], t = (h - a[0]) / ((b[0] - a[0]) || 1);
    const n = k => a[k] + (b[k] - a[k]) * t;
    const phase = h < 5 || h >= 19.5 ? 'night' : h < 7.5 ? 'dawn' : h < 17 ? 'day' : 'dusk';
    return { h, phase, sky0: mix(a[1], b[1], t), sky1: mix(a[2], b[2], t), tint: n(3), lights: n(4), stars: n(5) };
  }
  function setDaylight(svgEl, date) {
    if (!svgEl) return null;
    const L = daylightAt(date);
    svgEl.querySelectorAll('.sky0').forEach(e => e.setAttribute('stop-color', L.sky0));
    svgEl.querySelectorAll('.sky1').forEach(e => e.setAttribute('stop-color', L.sky1));
    svgEl.querySelectorAll('.stars').forEach(e => e.setAttribute('opacity', L.stars.toFixed(2)));
    svgEl.querySelectorAll('.cloud,.sunray').forEach(e => { e.style.opacity = String(1 - L.stars); });
    svgEl.querySelectorAll('.hill').forEach(e => { const k = Math.max(L.tint * 1.3, L.stars * 0.39); e.style.filter = k > 0.01 ? `brightness(${(1 - k).toFixed(2)})` : ''; });
    svgEl.querySelectorAll('.daylight .tint').forEach(e => e.setAttribute('opacity', L.tint.toFixed(3)));
    svgEl.querySelectorAll('.daylight .warm').forEach(e => e.setAttribute('opacity', Math.min(1, L.lights * 1.0).toFixed(3)));
    svgEl.querySelectorAll('.daylight .lit').forEach(e => e.setAttribute('opacity', Math.max(0, (L.lights - 0.15) / 0.85).toFixed(3)));
    svgEl.dataset.daylight = L.phase;
    return L;
  }
  function thumb(svgEl, sceneId, extra = {}) {
    const sc = Scenes.byId[sceneId];
    return render(svgEl, { sceneId, desks: [], thumb: true, facilities: Object.fromEntries(['water', 'sofa', 'meeting', 'bookshelf', 'plant', 'whiteboard', 'floorlamp', 'purifier', 'foosball'].filter(k => sc.fac[k]).map(k => [k, {}])), ...extra });
  }
  // 默认品牌 Logo（墙上没上传 Logo 时使用）：dark = 深色文字（浅色牌匾），light = 浅色文字（木质 / 发光牌匾）
  const brand = { dark: '/brand/lemon-workspace-horizontal.svg', light: '/brand/lemon-workspace-horizontal-on-dark-transparent.svg' };
  // 壁灯位置（桌面视角也用同一套）：按斜视的墙面规则取
  const sconces = sc => { const pv = V; V = null; try { return sconceSpots(sc); } finally { V = pv; } };
  // ---------- 今日状态：左墙顶沿上方的一条对话框，沿墙的斜度排一行「昵称：内容」，放不下时沿墙方向慢慢滚动 ----------
  // 只在斜视视角里画（正面视角后墙上方没有空位，桌面视角看不到左墙）；画面缩得很小（手机）时按比例放大，保证字看得清
  // opts: { items: [{ name, text }], placeholder, editable, title, onClick, reduced, k, avoid }
  const MB = { sig: '', t0: 0, timer: 0 };
  function moodBar(svgEl, opts = {}) {
    const g = svgEl && svgEl.querySelector('g.moodbar'), info = svgEl && svgEl.__info;
    clearInterval(MB.timer); MB.timer = 0;
    if (!g) return null;
    g.innerHTML = ''; g.__anim = null; g.onmouseenter = g.onmouseleave = g.onkeydown = null;
    g.removeAttribute('data-mode'); g.removeAttribute('tabindex'); g.removeAttribute('role');
    const items = (opts.items || []).filter(it => it && it.text);
    if (!info || info.view !== 'iso' || (!items.length && !opts.placeholder)) { g.removeAttribute('data-on'); return null; }
    const sc = info.scene, D = sc.D, vb = svgEl.viewBox.baseVal;
    const k = Math.max(1, Math.min(2.4, opts.k || 1));
    const h = 22 * k, gap = 9 * k, fs = 12 * k, padX = 11 * k, dep = -0.09;
    const rimY = a => isoP(dep, a, H)[1];
    // 摆放：前端固定在靠近墙角前沿处，后端往墙角方向延伸；不能顶出画面上沿（viewBox 顶部），
    // 也不能被浮在画面上的按钮挡住（opts.avoid：SVG 坐标里的矩形，比如手机上左上角的「斜视 / 正面 / 桌面」）
    const avoid = (opts.avoid || []).filter(r => r && r.x1 > r.x0 && r.y1 > r.y0);
    const a1 = D - 0.3, MAXL = 7.5, MINL = 1.6;
    const hits = (b0, b1) => {
      const [ox, oy] = isoP(dep, b1, H), w = (b1 - b0) * S, hiX = ox + C * w;
      const top = x => oy - 0.5 * (x - ox) / C - gap - h - 2 * k, bot = x => oy - 0.5 * (x - ox) / C;
      if (top(hiX) < vb.y + 1) return true;
      return avoid.some(r => {
        const lo = Math.max(r.x0, ox), hi = Math.min(r.x1, hiX);
        if (lo >= hi) return false;
        // 框的上沿、下沿都是往右上斜的直线：在 [lo, hi] 里找一个 x 同时满足 上沿 < 矩形底 且 下沿 > 矩形顶
        const xa = ox + C * 2 * (oy - gap - h - 2 * k - r.y1), xb = ox + C * 2 * (oy - r.y0); // top(x) < y1 ⇔ x > xa；bot(x) > y0 ⇔ x < xb
        return Math.max(lo, xa) < Math.min(hi, xb);
      });
    };
    let a0 = 0.4;
    while (a0 < a1 - MINL && hits(Math.max(a0, (a0 + a1) / 2 - MAXL / 2), a1)) a0 += 0.05;
    const s0 = Math.max(a0, (a0 + a1) / 2 - MAXL / 2), s1 = Math.min(a1, s0 + MAXL);
    if (s1 - s0 < MINL || hits(s0, s1)) { g.removeAttribute('data-on'); return null; } // 实在放不下（极窄的画面）就不画
    const wPx = (s1 - s0) * S;
    const [ox, oy] = isoP(dep, s1, H);
    const P = info.P + 'mb', NS = 'http://www.w3.org/2000/svg';
    const sep = '\u2002\u2002·\u2002\u2002';
    const line = items.map(it => (window.I18N ? I18N.t('{}：{}', it.name, it.text) : it.name + '：' + it.text)).join(sep);
    const tx = (x, str, cls) => `<text class="${cls}" x="${f1(x)}" y="${f1(-gap - h / 2 + fs * 0.36)}" font-size="${f1(fs)}" fill="${items.length ? '#3B352E' : '#A39A8F'}">${esc(str)}</text>`;
    const tx0 = Math.min(wPx * 0.18, 34 * k), tb = -gap, tw = 5 * k;
    const tailFill = `M${f1(tx0 - tw)},${f1(tb - 1.2 * k)} L${f1(tx0)},${f1(tb + 6 * k)} L${f1(tx0 + tw)},${f1(tb - 1.2 * k)}Z`;
    const tailLine = `M${f1(tx0 - tw)},${f1(tb)} L${f1(tx0)},${f1(tb + 6 * k)} L${f1(tx0 + tw)},${f1(tb)}`;
    g.setAttribute('transform', `matrix(${C},-0.5,0,1,${f1(ox)},${f1(oy)})`);
    g.setAttribute('data-on', '1');
    g.setAttribute('translate', 'no'); // 内容是大家自己写的话，不让界面翻译去「翻」它（占位文字和提示由调用方翻好再传进来）
    g.setAttribute('data-k', k.toFixed(2));
    g.classList.toggle('editable', !!opts.editable);
    const fr = Math.min(0.2, 16 * k / Math.max(1, wPx - padX)).toFixed(3); // 两头淡出（滚动时字从边上「流」进来，不是被一刀切开）
    g.innerHTML = `<defs><clipPath id="${P}c"><rect x="${f1(padX * 0.5)}" y="${f1(-gap - h)}" width="${f1(Math.max(4, wPx - padX))}" height="${f1(h)}"/></clipPath>
      <linearGradient id="${P}f" gradientUnits="userSpaceOnUse" x1="${f1(padX * 0.5)}" y1="0" x2="${f1(wPx - padX * 0.5)}" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="${fr}" stop-color="#fff"/><stop offset="${(1 - fr).toFixed(3)}" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <mask id="${P}m" maskUnits="userSpaceOnUse" x="0" y="${f1(-gap - h)}" width="${f1(wPx)}" height="${f1(h)}"><rect x="0" y="${f1(-gap - h)}" width="${f1(wPx)}" height="${f1(h)}" fill="url(#${P}f)"/></mask></defs>
      <g class="mb-box" opacity=".93"><rect class="mb-bg" x="0" y="${f1(-gap - h)}" width="${f1(wPx)}" height="${f1(h)}" rx="${f1(8 * k)}" fill="#FFFFFF" stroke="#E2DACF" stroke-width="${f1(k)}"/>
      <path d="${tailFill}" fill="#FFFFFF"/><path d="${tailLine}" fill="none" stroke="#E2DACF" stroke-width="${f1(k)}" stroke-linejoin="round"/></g>
      <g clip-path="url(#${P}c)" mask="url(#${P}m)"><g class="mb-run">${tx(padX, items.length ? line : opts.placeholder, 'mb-t')}</g></g>
      ${opts.title ? `<title>${esc(opts.title)}</title>` : ''}`;
    const run = g.querySelector('.mb-run'), t1 = run.querySelector('text');
    const inner = wPx - padX * 2;
    let cw = 0; try { cw = t1.getComputedTextLength(); } catch (e) { cw = 0; }
    if (!cw) cw = textW(items.length ? line : opts.placeholder) * k;
    if (opts.onClick) {
      g.onclick = e => { e.stopPropagation(); opts.onClick(e); };
      g.setAttribute('role', 'button'); g.setAttribute('tabindex', '0'); if (opts.title) g.setAttribute('aria-label', opts.title);
      g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); opts.onClick(e); } };
    } else { g.onclick = null; g.removeAttribute('aria-label'); }
    const sig = line + '|' + f1(fs) + '|' + f1(wPx);
    if (cw <= inner) { t1.setAttribute('x', f1(padX + (inner - cw) / 2)); MB.sig = sig; g.setAttribute('data-mode', 'static'); return { mode: 'static', k, width: wPx }; }
    if (opts.reduced || typeof run.animate !== 'function') {
      // 减少动态效果：不滚动，几秒换一条（单条太长就截断）
      const one = items.map(it => (window.I18N ? I18N.t('{}：{}', it.name, it.text) : it.name + '：' + it.text));
      let i = 0;
      const show = () => {
        let str = one[i % one.length]; t1.textContent = str; t1.setAttribute('x', f1(padX));
        while (str.length > 1 && t1.getComputedTextLength() > inner) { str = str.slice(0, -1); t1.textContent = str + '…'; }
        i++;
      };
      show();
      if (one.length > 1) MB.timer = setInterval(() => { if (!g.isConnected) { clearInterval(MB.timer); return; } show(); }, 5000);
      MB.sig = sig; g.setAttribute('data-mode', 'cycle'); return { mode: 'cycle', k, width: wPx };
    }
    t1.textContent = line + sep;
    let step = 0; try { step = t1.getComputedTextLength(); } catch (e) { step = 0; }
    if (!step) step = textW(line + sep) * k;
    const t2 = document.createElementNS(NS, 'text');
    t2.setAttribute('class', 'mb-t'); t2.setAttribute('x', f1(padX + step)); t2.setAttribute('y', t1.getAttribute('y'));
    t2.setAttribute('font-size', f1(fs)); t2.setAttribute('fill', t1.getAttribute('fill')); t2.setAttribute('aria-hidden', 'true'); t2.textContent = line + sep;
    run.appendChild(t2);
    const dur = Math.max(6000, step / (34 * k) * 1000); // 每秒约 34px（随放大倍数）
    if (MB.sig !== sig || !MB.t0) MB.t0 = performance.now();
    MB.sig = sig;
    const anim = run.animate([{ transform: 'translateX(0px)' }, { transform: `translateX(${-step.toFixed(1)}px)` }], { duration: dur, iterations: Infinity });
    anim.currentTime = (performance.now() - MB.t0) % dur; // 重新画办公室（每分钟刷新、有人改布置）时接着滚，不从头开始
    g.onmouseenter = () => anim.pause();
    g.onmouseleave = () => anim.play();
    g.__anim = anim; g.setAttribute('data-mode', 'marquee');
    return { mode: 'marquee', k, width: wPx, dur };
  }
  window.Office = { brand, moodBar, render, thumb, setDaylight, daylightAt, sconces, iso: isoP, S, C, H, behind: behindIso, behindFront, textW, esc, box, poly, icon };
})();
