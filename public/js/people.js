// 人物层：坐着的半身像 / 走动的小人 / 名牌 + 状态 + 活动气泡。时间线由 Geo.plan/evaluate 计算，所有人看到的一致。
(function () {
  const { S, textW, esc } = Office;
  // 投影随场景视角变化（斜视 / 正面），由 Office.render 返回的 info.proj 提供
  const iso = (x, y, z) => (info && info.proj ? info.proj(x, y, z) : Office.iso(x, y, z));
  const kOf = y => (info && info.scale ? info.scale(y) : 1);
  const FRONT = () => !!info && info.view === 'front';
  const BACK_ACTS = { coffee: 1, water: 1, window: 1 }; // 正面视角里面朝后墙做的事 → 显示背影
  const f1 = v => Math.round(v * 10) / 10;
  const ACT = {
    coffee: { e: '☕', t: '倒咖啡' }, water: { e: '💧', t: '接水' }, read: { e: '📖', t: '看书' }, wander: { e: '🚶', t: '走动一下' },
    window: { e: '🌤️', t: '窗边放松' }, sofa: { e: '🛋️', t: '沙发小憩' }, meet: { e: '💬', t: '小会议' }, return: { e: '🪑', t: '回工位' },
  };
  const STATUS = { focus: { t: '专注中', c: '#6F9A7B' }, rest: { t: '休息中', c: '#D4A35A' }, meeting: { t: '开会中', c: '#8C7BA6' } };
  const PANTS = ['#4A5560', '#5B5249', '#3F4A57', '#62584F'];
  const NS = 'http://www.w3.org/2000/svg';
  let svg, info, st, people = new Map(), off = 0, raf = 0, idle = 0, lastOrder = '';
  const now = () => Date.now() + off;
  const R = 0.34 * S;

  function el(html) { const g = document.createElementNS(NS, 'g'); g.innerHTML = html; return g; }

  function bustHtml(p, hx, hy, back) {
    const shirt = Icons.shirt(p.avatar), r = R;
    return `<path d="M${f1(hx - r * 1.05)},${f1(hy + r * 2.1)} q0,${f1(-r * 1.25)} ${f1(r * 1.05)},${f1(-r * 1.25)} t${f1(r * 1.05)},${f1(r * 1.25)} z" fill="${shirt}"/>
      <circle cx="${f1(hx)}" cy="${f1(hy + 1.5)}" r="${f1(r + 2.5)}" fill="rgba(60,40,20,.14)"/><circle cx="${f1(hx)}" cy="${f1(hy)}" r="${f1(r + 2.5)}" fill="#fff"/>
      ${Icons.head(p, hx, hy, r, back)}
      ${p.planned && !back ? `<circle cx="${f1(hx + r * 0.78)}" cy="${f1(hy + r * 0.72)}" r="5" fill="#7FB08A" stroke="#fff" stroke-width="2"/>` : ''}`;
  }
  // 走路的小人（原点 = 脚底）
  function walkerHtml(p) {
    const shirt = Icons.shirt(p.avatar), pants = PANTS[p.uid % PANTS.length], r = R * 0.92;
    return `<ellipse class="shd" cx="0" cy="0" rx="13" ry="5.5" fill="rgba(50,35,20,.18)"/>
      <g class="bob">
        <g class="legL"><rect x="-6.5" y="-29" width="6" height="29" rx="3" fill="${pants}"/><ellipse cx="-3.5" cy="-1" rx="4.2" ry="2.4" fill="#3A3330"/></g>
        <g class="legR"><rect x="0.5" y="-29" width="6" height="29" rx="3" fill="${pants}"/><ellipse cx="3.5" cy="-1" rx="4.2" ry="2.4" fill="#3A3330"/></g>
        <g class="armL"><rect x="-15" y="-52" width="5.5" height="22" rx="2.75" fill="${shirt}"/></g>
        <g class="armR"><rect x="9.5" y="-52" width="5.5" height="22" rx="2.75" fill="${shirt}"/></g>
        <path d="M-11,-27 L-11,-46 Q-11,-55 0,-55 Q11,-55 11,-46 L11,-27 Q0,-23 -11,-27 Z" fill="${shirt}"/>
        <g class="cup" style="display:none"><rect x="10" y="-33" width="8" height="9" rx="2" fill="#F4F0EA" stroke="#D9D1C6"/><rect x="10" y="-33" width="8" height="2.4" fill="#B98A5E"/></g>
        <circle cx="0" cy="${f1(-58 - r + 1.5)}" r="${f1(r + 2.3)}" fill="rgba(60,40,20,.14)"/><circle cx="0" cy="${f1(-58 - r)}" r="${f1(r + 2.3)}" fill="#fff"/>
        ${Icons.head(p, 0, -58 - r, r, false, 'fc')}
        ${Icons.head(p, 0, -58 - r, r, true, 'bk')}
      </g>`;
  }
  // 坐在沙发 / 圆凳上（原点 = 座面）
  function sitterHtml(p) {
    const shirt = Icons.shirt(p.avatar), pants = PANTS[p.uid % PANTS.length], r = R * 0.92;
    return `<rect x="-8" y="-4" width="7" height="14" rx="3.5" fill="${pants}"/><rect x="1" y="-4" width="7" height="14" rx="3.5" fill="${pants}"/>
      <path d="M-11,0 L-11,-20 Q-11,-29 0,-29 Q11,-29 11,-20 L11,0 Q0,4 -11,0 Z" fill="${shirt}"/>
      <circle cx="0" cy="${f1(-32 - r)}" r="${f1(r + 2.3)}" fill="#fff"/>
      ${Icons.head(p, 0, -32 - r, r, false, 'fc')}
      ${Icons.head(p, 0, -32 - r, r, true, 'bk')}`;
  }

  function mount(svgEl, renderInfo, state) {
    svg = svgEl; info = renderInfo; st = state;
    if (state.live) syncClock(state.live.now);
    const prev = people; people = new Map(); lastOrder = '';
    (state.desks || []).forEach((d, idx) => {
      if (!d.user || !info.geo.seats[idx]) return;
      const u = d.user, old = prev.get(u.id) || {};
      const p = {
        uid: u.id, name: u.nick || u.username, username: u.username, avatar: u.avatar, photo: u.photo || null, planned: u.planned, seat: idx, mine: !!(state.me && state.me.id === u.id),
        act: old.act !== undefined ? old.act : null, status: old.status || '', online: old.online, wave: old.wave,
      };
      if (state.live) { p.act = state.live.activities[u.id] || null; p.status = state.live.statuses[u.id] || ''; p.online = state.live.online.includes(u.id); }
      build(p);
      people.set(u.id, p);
    });
    kick();
  }
  function build(p) {
    const seat = info.geo.seats[p.seat];
    const slot = svg.querySelector(`.slot[data-slot="${p.seat}"]`);
    const [hx, hy] = iso(seat.x, seat.y + (seat.face === 'down' ? 0.02 : 0), 1.32);
    const bk = FRONT() && seat.face === 'up', k = kOf(seat.y); // 正面视角：B 侧背对镜头 → 背影
    p.head = [hx, hy]; p.k0 = k;
    p.bust = el(bustHtml(p, hx, hy, bk)); p.bust.setAttribute('class', 'person bust' + (bk ? ' back' : '')); p.bust.dataset.uid = p.uid;
    if (k !== 1) p.bust.setAttribute('transform', `translate(${f1(hx)},${f1(hy)}) scale(${k.toFixed(3)}) translate(${f1(-hx)},${f1(-hy)})`);
    slot && slot.appendChild(p.bust);
    p.walker = el(walkerHtml(p)); p.walker.setAttribute('class', 'person walker'); p.walker.dataset.uid = p.uid; p.walker.style.display = 'none';
    p.sitter = el(sitterHtml(p)); p.sitter.setAttribute('class', 'person sitter'); p.sitter.dataset.uid = p.uid; p.sitter.style.display = 'none';
    p.faces = [p.walker, p.sitter].map(n => [n.querySelector('.fc'), n.querySelector('.bk')]);
    p.parts = { bob: p.walker.querySelector('.bob'), legL: p.walker.querySelector('.legL'), legR: p.walker.querySelector('.legR'), armL: p.walker.querySelector('.armL'), armR: p.walker.querySelector('.armR'), cup: p.walker.querySelector('.cup') };
    p.ovl = el(''); p.ovl.setAttribute('class', 'ptag'); p.ovl.dataset.uid = p.uid;
    svg.querySelector('.ovl').appendChild(p.ovl);
    p.planKey = null; p.tagKey = null;
    applyClasses(p);
  }
  function applyClasses(p) {
    const off = p.online === false;
    [p.bust, p.walker, p.sitter].forEach(n => n.classList.toggle('off', off));
    p.tagKey = null;
  }
  function planFor(p) {
    const key = p.act ? `${p.act.type}|${p.act.startedAt}|${JSON.stringify(p.act.from)}|${p.seat}|${info.scene.id}|${[...info.geo.has].join()}` : null;
    if (key !== p.planKey) { p.planKey = key; p.plan = p.act ? Geo.plan(info.geo, p.uid, p.seat, p.act) : null; }
    return p.plan;
  }
  function stateOf(p) {
    const pl = planFor(p);
    if (!pl) return { mode: 'seat' };
    return Geo.evaluate(pl, now() - p.act.startedAt);
  }

  // 语音状态：uid -> { muted, speaking }（只包含在语音房间里的人）
  let voice = new Map();
  const MIC = '<path d="M-2.4,-5.2 a2.4,2.4 0 0 1 4.8,0 v4.2 a2.4,2.4 0 0 1 -4.8,0 z"/><path d="M-4.6,-1.6 a4.6,4.6 0 0 0 9.2,0 M0,3 v2.6" fill="none" stroke-width="1.5" stroke-linecap="round"/>';
  function voiceHtml(p, ev, ax, ay, tw, y) {
    const v = voice.get(p.uid); if (!v) return '';
    const r = (ev.mode === 'seat' ? R : R * 0.92) * (p.k || 1), cx = ax, cy = ay + r;
    let s = '';
    if (v.speaking && !v.muted) {
      s += `<g class="spk"><circle class="spk-wave" cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r + 4)}" fill="none" stroke="#F5C518" stroke-width="3"/>
        <circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r + 4)}" fill="none" stroke="#F5C518" stroke-width="3.2"/></g>`;
    }
    const bx = ax - tw / 2 - 12, col = v.muted ? '#A69C92' : v.speaking ? '#2F3A35' : '#4E9E66';
    s += `<g class="vbadge ${v.muted ? 'muted' : ''} ${v.speaking && !v.muted ? 'on' : ''}" transform="translate(${f1(bx)},${f1(y)})">
      <circle r="10" fill="${v.speaking && !v.muted ? '#FFD84D' : '#fff'}" stroke="${v.muted ? '#E2D9CE' : '#9CCBA8'}" stroke-width="1.4"/>
      <g fill="${col}" stroke="${col}">${MIC}</g>${v.muted ? '<path d="M-5.2,-6.2 L5.2,5.6" stroke="#D9534F" stroke-width="1.8" stroke-linecap="round"/>' : ''}</g>`;
    return s;
  }
  function setVoice(list) {
    const next = new Map((list || []).map(m => [m.uid, { muted: !!m.muted, speaking: !!m.speaking }]));
    for (const p of people.values()) { const a = voice.get(p.uid), b = next.get(p.uid); if (JSON.stringify(a) !== JSON.stringify(b)) p.tagKey = null; }
    voice = next; kick();
  }

  function tagHtml(p, ev, ax, ay) {
    const label = p.name, tw = textW(label) + 30, y = ay - 22;
    let s = (p.name !== p.username ? `<title>@${esc(p.username)}</title>` : '') + voiceHtml(p, ev, ax, ay, tw, y) + `<g class="tagbox" filter="url(#${info.P}soft)"><rect x="${f1(ax - tw / 2)}" y="${f1(y - 12)}" width="${f1(tw)}" height="24" rx="12" fill="${p.mine ? '#2F3A35' : 'rgba(255,255,255,.95)'}"/></g>
      <circle cx="${f1(ax - tw / 2 + 12)}" cy="${f1(y)}" r="3.6" fill="${p.online === false ? '#C3BBB1' : '#62C27A'}" stroke="${p.mine ? '#2F3A35' : '#fff'}" stroke-width="1.5"/>
      <text x="${f1(ax + 5)}" y="${f1(y + 4.5)}" text-anchor="middle" font-size="12.5" font-weight="600" fill="${p.mine ? '#fff' : '#2F3437'}">${esc(label)}</text>`;
    let top = y - 12;
    const stt = STATUS[p.status];
    if (stt) {
      const sl = (window.I18N && I18N.t) ? I18N.t(stt.t) : stt.t, w = textW(sl) * 0.9 + 18; // 先翻译再量宽，英文标签（如 In a meeting）才不会被截断
      s += `<g class="status"><rect x="${f1(ax - w / 2)}" y="${f1(top - 21)}" width="${f1(w)}" height="18" rx="9" fill="${stt.c}"/><text x="${f1(ax)}" y="${f1(top - 8)}" text-anchor="middle" font-size="11" font-weight="600" fill="#fff">${sl}</text></g>`;
      top -= 22;
    }
    const a = ev.act || (ev.mode === 'walk' && ev.heading ? null : null);
    if (ev.mode !== 'seat' && ev.mode !== 'walk' && ev.act && ACT[ev.act]) {
      const bx = ax + tw / 2 + 16, by = y - 14, A = ACT[ev.act];
      s += `<g class="bubble"><circle cx="${f1(bx)}" cy="${f1(by)}" r="15" fill="#fff" stroke="#EEE6DB"/>
        ${ev.progress != null ? `<circle class="ring" cx="${f1(bx)}" cy="${f1(by)}" r="15" fill="none" stroke="#C49A6C" stroke-width="3" stroke-linecap="round" stroke-dasharray="${f1(2 * Math.PI * 15 * Math.min(1, ev.progress))} 200" transform="rotate(-90 ${f1(bx)} ${f1(by)})"/>` : ''}
        <text x="${f1(bx)}" y="${f1(by + 5.5)}" text-anchor="middle" font-size="15">${A.e}</text></g>`;
    } else if (ev.mode === 'walk' && ev.heading && ACT[ev.heading] && ev.heading !== 'wander') {
      const bx = ax + tw / 2 + 12, by = y - 10, A = ev.carry ? ACT[ev.carry] : ACT[ev.heading];
      s += `<g class="bubble small"><circle cx="${f1(bx)}" cy="${f1(by)}" r="11" fill="rgba(255,255,255,.92)"/><text x="${f1(bx)}" y="${f1(by + 4)}" text-anchor="middle" font-size="11">${ev.carry ? A.e : '→' + ''}</text></g>`;
    }
    if (p.wave && p.wave.until > Date.now()) {
      s += `<g class="wave"><text x="${f1(ax)}" y="${f1(top - 6)}" text-anchor="middle" font-size="24">👋</text>${p.wave.from ? `<text x="${f1(ax)}" y="${f1(top - 32)}" text-anchor="middle" font-size="11" fill="#7A7066">${esc(p.wave.from)}</text>` : ''}</g>`;
    }
    void a;
    return s;
  }

  // 把人物节点放到正确的深度位置
  function placeNode(node, b, after) {
    const scene = svg.querySelector('.scene');
    if (after) { // 紧跟某个家具（沙发 / 圆凳）
      const ref = after.nextSibling;
      if (node.previousSibling !== after) scene.insertBefore(node, ref);
      return;
    }
    const pcs = info.pieces, bh = info.behind || Office.behind;
    let lo = -1, hi = pcs.length;
    for (let i = 0; i < pcs.length; i++) {
      if (bh(pcs[i], b) && !bh(b, pcs[i])) lo = i;
    }
    for (let i = pcs.length - 1; i >= 0; i--) if (i > lo && bh(b, pcs[i]) && !bh(pcs[i], b)) hi = i;
    const idx = Math.min(lo + 1, hi);
    node._idx = idx; node._key = FRONT() ? b.y0 * 100 + b.x0 : b.x0 + b.y0;
    const ref = idx < pcs.length ? scene.querySelector(`.piece[data-i="${idx}"]`) : null;
    return ref;
  }
  function tick() {
    raf = 0;
    if (!svg || !svg.isConnected) return;
    let moving = false;
    const groups = new Map();
    for (const p of people.values()) {
      const ev = stateOf(p);
      p.ev = ev;
      let ax, ay;
      if (ev.mode === 'seat') {
        p.bust.style.display = ''; p.walker.style.display = 'none'; p.sitter.style.display = 'none';
        [ax, ay] = p.head; p.k = p.k0 || 1; ay -= R * p.k;
      } else if (ev.mode === 'sofa' || ev.mode === 'stool') {
        p.bust.style.display = 'none'; p.walker.style.display = 'none'; p.sitter.style.display = '';
        const z = ev.mode === 'sofa' ? 0.52 : 0.47;
        const [sx, sy] = iso(ev.x, ev.y, z), k = p.k = kOf(ev.y);
        p.sitter.setAttribute('transform', `translate(${f1(sx)},${f1(sy)})` + (k !== 1 ? ` scale(${k.toFixed(3)})` : ''));
        const mt = info.geo.fac.meeting;
        face(p, 1, FRONT() && ev.mode === 'stool' && mt && ev.y > mt.y + 0.3);
        let anchor = null;
        if (ev.mode === 'sofa') anchor = svg.querySelector('.pc-sofa');
        else { const i = info.geo.fac.meeting ? info.geo.fac.meeting.stools.findIndex(([x, y]) => Math.abs(x - ev.x) < 0.01 && Math.abs(y - ev.y) < 0.01) : -1; anchor = [...svg.querySelectorAll('.pc-stool')][stoolDom(i)]; }
        if (anchor) placeNode(p.sitter, null, anchor);
        ax = sx; ay = sy - (32 + 2 * R * 0.92) * k;
        if (ev.progress != null) moving = true;
      } else {
        p.bust.style.display = 'none'; p.sitter.style.display = 'none'; p.walker.style.display = '';
        const walking = ev.mode === 'walk';
        const ph = walking ? ev.dist * 5.2 : 0;
        const sw = walking ? Math.sin(ph) * 22 : 0, bob = walking ? Math.abs(Math.sin(ph)) * 2.2 : 0;
        const [sx, sy] = iso(ev.x, ev.y, 0), k = p.k = kOf(ev.y);
        p.walker.setAttribute('transform', `translate(${f1(sx)},${f1(sy)})` + (k !== 1 ? ` scale(${k.toFixed(3)})` : ''));
        if (FRONT()) { // 朝向：往后墙方向走 / 在后墙设施前操作 → 背影
          const dx = p.lx == null ? 0 : ev.x - p.lx, dy = p.ly == null ? 0 : ev.y - p.ly;
          if (walking) { if (Math.abs(dx) + Math.abs(dy) > 1e-4) p.bk = dy < 0 && -dy > Math.abs(dx) * 0.6; }
          else p.bk = !!BACK_ACTS[ev.act];
          face(p, 0, p.bk);
        } else face(p, 0, false);
        p.lx = ev.x; p.ly = ev.y;
        p.parts.bob.setAttribute('transform', `translate(0,${f1(-bob)})`);
        p.parts.legL.setAttribute('transform', `rotate(${f1(sw)} -3.5 -27)`);
        p.parts.legR.setAttribute('transform', `rotate(${f1(-sw)} 3.5 -27)`);
        const carry = ev.carry;
        p.parts.armL.setAttribute('transform', `rotate(${f1(-sw * 0.8)} -12 -50)`);
        p.parts.armR.setAttribute('transform', carry ? 'rotate(-35 12 -50)' : `rotate(${f1(sw * 0.8)} 12 -50)`);
        p.parts.cup.style.display = carry ? '' : 'none';
        if (carry === 'water') p.parts.cup.querySelector('rect:last-child').setAttribute('fill', '#9FC6E2'); 
        const b = { x0: ev.x - 0.15, y0: ev.y - 0.15, x1: ev.x + 0.15, y1: ev.y + 0.15 };
        const ref = placeNode(p.walker, b);
        const gk = p.walker._idx;
        if (!groups.has(gk)) groups.set(gk, { ref, list: [] });
        groups.get(gk).list.push(p.walker);
        ax = sx; ay = sy - (58 + 2 * R * 0.92 + bob) * k;
        if (walking || ev.progress != null) moving = true;
      }
      const key = `${f1(ax)}|${f1(ay)}|${ev.mode}|${ev.act}|${ev.progress != null ? Math.round(ev.progress * 60) : ''}|${p.status}|${p.online}|${p.wave && p.wave.until > Date.now() ? 1 : 0}|${ev.carry}|${JSON.stringify(voice.get(p.uid) || 0)}`;
      if (key !== p.tagKey) {
        p.tagKey = key; const h = tagHtml(p, ev, ax, ay);
        // 正面视角镜头更近，名牌缩小一点，免得相邻工位的名牌挤在一起
        p.ovl.innerHTML = FRONT() ? `<g transform="translate(${f1(ax)},${f1(ay)}) scale(0.82) translate(${f1(-ax)},${f1(-ay)})">${h}</g>` : h;
      }
      if (p.wave && p.wave.until > Date.now()) moving = true;
    }
    // 同一深度区间内的走路的人按 x+y 排序
    const scene = svg.querySelector('.scene');
    const order = [...groups.entries()].map(([k, g]) => k + ':' + g.list.sort((a, b) => a._key - b._key).map(n => n.dataset.uid).join(',')).join(';');
    if (order !== lastOrder) {
      lastOrder = order;
      for (const g of groups.values()) for (const n of g.list) scene.insertBefore(n, g.ref);
    }
    // 名牌层：自己的名牌在最上面
    if (moving) raf = requestAnimationFrame(tick);
    // 没人走动时每 1.5 秒看一次（名牌 / 状态到期等）；标签页在后台时完全停下，回到前台再继续
    else { clearTimeout(idle); if (!document.hidden) idle = setTimeout(kick, 1500); }
  }
  function face(p, i, back) { const [f, b] = p.faces[i]; if (!!p['_bk' + i] === !!back) return; p['_bk' + i] = !!back; f.style.display = back ? 'none' : ''; b.style.display = back ? '' : 'none'; }
  // 圆凳 DOM 顺序与 geo.stools 顺序映射
  function stoolDom(i) {
    const list = info.pieces.filter(p => p.kind === 'stool');
    const want = info.pieces.find(p => p.kind === 'stool' && p.stool === i);
    return list.indexOf(want);
  }
  // 暂停（首页演示滚出视口时用）：停掉逐帧刷新，恢复时按当前时间继续
  let paused = false;
  function setPaused(v) { paused = !!v; if (paused) { cancelAnimationFrame(raf); raf = 0; clearTimeout(idle); } else kick(); }
  function kick() { if (paused) return; clearTimeout(idle); if (!raf) raf = requestAnimationFrame(tick); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && svg) kick(); });

  function syncClock(serverNow) { if (serverNow) off = serverNow - Date.now(); }
  function applyActivity(uid, act) { const p = people.get(uid); if (p) { p.act = act; kick(); } }
  function setStatus(uid, s) { const p = people.get(uid); if (p) { p.status = s || ''; p.tagKey = null; kick(); } }
  function setOnline(ids) { for (const p of people.values()) { const o = ids.includes(p.uid); if (o !== p.online) { p.online = o; applyClasses(p); } } kick(); }
  function wave(uid, from) { const p = people.get(uid); if (p) { p.wave = { until: Date.now() + 2800, from }; kick(); } }
  function setLive(live) {
    syncClock(live.now);
    for (const p of people.values()) { p.act = live.activities[p.uid] || null; p.status = live.statuses[p.uid] || ''; p.online = live.online.includes(p.uid); applyClasses(p); }
    kick();
  }
  /** 当前所在位置，作为下一个活动的出发点 */
  function fromDescriptor(uid) {
    const p = people.get(uid); if (!p) return 'seat';
    const ev = stateOf(p);
    if (ev.mode === 'seat') return 'seat';
    if (ev.mode !== 'walk' && p.act && Geo.AUTO[p.act.type] === undefined && p.act.type !== 'return') return { spot: p.act.type };
    return { x: +ev.x.toFixed(2), y: +ev.y.toFixed(2) };
  }
  const get = uid => people.get(uid);
  const current = uid => { const p = people.get(uid); return p ? stateOf(p) : null; };
  // pets.js 用：同一套深度排序和服务器时钟
  const place = (node, b) => (svg ? placeNode(node, b) : null);
  window.People = { place, now, mount, setPaused, setVoice, setLive, applyActivity, setStatus, setOnline, wave, syncClock, fromDescriptor, get, current, ACT, STATUS };
})();
