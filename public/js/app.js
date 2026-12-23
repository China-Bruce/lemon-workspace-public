(function () {
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const av = u => Icons.face(u);
  // 按需加载：桌面视角（desk.js）、邀请二维码（invite.js + qrcode）、Logo 处理（logo.js）不在首屏用到，第一次用时再下载；
  // 构建后的带哈希文件名从 window.__ASSETS 里查（见 scripts/build.mjs）
  const ASSET = p => (window.__ASSETS && window.__ASSETS[p]) || p;
  const loading = {};
  const loadScript = src => loading[src] || (loading[src] = new Promise((ok, fail) => {
    const el = document.createElement('script'); el.src = ASSET(src); el.async = false;
    el.onload = ok; el.onerror = () => { delete loading[src]; el.remove(); fail(new Error('脚本加载失败，请检查网络后重试')); };
    document.head.appendChild(el);
  }));
  const need = (...srcs) => srcs.reduce((pr, s) => pr.then(() => loadScript(s)), Promise.resolve());
  const NEED_DESK = () => (window.DeskView ? Promise.resolve() : need('/js/desk.js'));
  const NEED_3D = () => (window.Scene3D ? Promise.resolve() : need('/js/scene3d.js'));
  // 宠物（pets.js）：办公室里有人放出了宠物才下载
  const hasPets = () => (state.desks || []).some(d => d.user && (d.decor || []).some(x => x.category === 'pet'));
  const NEED_PETS = () => (window.Pets ? Promise.resolve() : need('/js/pets.js'));
  function petsMount() {
    if (!hasPets()) { if (window.Pets) { Pets.mount(null, null, state); Pets.mountDesk(null, null, state); } return; }
    if (!window.Pets) { NEED_PETS().then(petsMount, () => {}); return; }
    Pets.mount($('#office'), officeInfo, state);
    const dv = $('#deskView'); Pets.mountDesk(deskOn() ? dv : null, deskOn() ? dv.__desk : null, state);
  }
  const NEED_INVITE = () => (window.Invite ? Promise.resolve() : need('/js/vendor/qrcode-generator.js', '/js/invite.js'));
  // 办公室背景音乐（music.js）：点了右下角的音符、或者上次开着「收听」时才下载
  const NEED_TRIAL = () => (window.Trial ? Promise.resolve() : need('/js/trial.js'));
  const NEED_MUSIC = () => (window.Music ? Promise.resolve() : need('/js/music.js'));
  const musicOn = () => !!(state.config.musicEnabled && state.music);
  let musicOff = 0; // 服务器时间 - 本机时间（毫秒），用来让每个人算出同一个播放进度
  const musicCtx = () => ({
    data: () => state.music, setState: st => { if (state.music) state.music.state = st; },
    role: () => { const r = state.office && state.office.role; return r === 'admin' || r === 'member' ? r : null; },
    offset: () => musicOff, post: body => oapi('/music', { body }), toast, inVoice: () => Voice.snapshot().joined, rerender: renderViewCtl,
  });
  function musicBoot() {
    if (!musicOn()) { if (window.Music) Music.stop(); return; }
    let want = false; try { want = localStorage.getItem('lw_music_on') === '1'; } catch { /* */ }
    if (window.Music || want) NEED_MUSIC().then(() => { if (musicOn()) { Music.init(musicCtx()); Music.update(); renderViewCtl(); } }, () => {});
  }
  // 桌上足球（foosball.js）：点办公室里的球桌、或者收到同事的对战邀请时才下载
  const NEED_FOOS = () => (window.Foos ? Promise.resolve() : need('/js/foosball.js'));
  const NEED_PLAZA = () => (window.Plaza ? Promise.resolve() : need('/js/plaza.js')); // 广场：第一次点「广场」才下载
  let liveCid = null;
  const foosCtx = () => ({
    oapi, toast, modal, confirm: o => UI.confirm(o), cid: () => liveCid, me: () => state.me && state.me.id, myName: () => (state.me ? UI.dn(state.me) : ''),
    nameOf: uid => nameOf(uid), now: () => Date.now() + musicOff, setPoints: p => { if (state.me) { state.me.points = p; renderTop(); } },
  });
  const openFoos = () => NEED_FOOS().then(() => Foos.open(foosCtx()), err => toast(err.message));
  const NEED_LOGO = () => (window.LogoProc ? Promise.resolve() : need('/js/logo.js'));
  // 商店扩充的物品图（icons-more.js）：打开商店 / 音乐，或办公室里有人摆了新物品时再下载
  const NEED_ART = () => (Icons.has('succulent') ? Promise.resolve() : need('/js/icons-more.js'));
  const artMissing = () => !Icons.has('succulent') && (['floorlamp', 'purifier', 'foosball'].some(k => ((state.office || {}).facilities || {})[k])
    || (state.desks || []).some(d => (d.decor || []).some(x => !Icons.has(x.slug))));
  let artWait = null;
  const whenArt = redraw => { if (!artMissing() || artWait) return; artWait = NEED_ART().then(() => { artWait = null; redraw(); }, () => { artWait = null; }); };
  const state = { me: null, desks: [], today: '', config: {}, ganttDate: null, gantt: null, live: null, office: null, offices: [] };
  // 路由：/o/<slug> 某个办公室 · /join/<邀请码> 邀请链接 · / 首页（未登录：品牌页；已登录：进入上次的办公室或大厅）
  const mO = location.pathname.match(/^\/o\/([a-z0-9]+)/i), mJ = location.pathname.match(/^\/join\/([A-Za-z0-9]+)/);
  const SLUG = mO ? mO[1].toLowerCase() : null, JOIN = mJ ? mJ[1].toUpperCase() : null;
  const PW_PAGE = location.pathname === '/forgot' ? 'forgot' : location.pathname === '/reset' ? 'reset' : null;
  const goOffice = slug => { localStorage.setItem('lw_last', slug); location.href = '/o/' + slug; };
  const SCENE_LABEL = id => { const sc = Scenes.byId[id]; return sc ? `${sc.name} · ${Scenes.THEMES[sc.theme].name}风格` : ''; };
  const CAT = { facility: '公共设施', plant: '绿植', flower: '花', lamp: '台灯', frame: '相框', cup: '杯子', music: '音乐', pet: '宠物', mine: '我的' }; // 「我的」= 我兑换过的个人物品 + 我为本办公室添置的设施，固定放最后
  const TYPE = { signup: '见面礼', checkin: '登录奖励', purchase: '购买', recharge: '充值', admin: '管理员调整', game: '桌上足球', farm_seed: '种子', farm_harvest: '菜地回收' };
  const COLORS = ['sage', 'sky', 'sand', 'rose', 'lilac', 'slate'];
  const COLOR_HEX = { sage: '#9DB8A4', sky: '#9FB9CF', sand: '#D9BE98', rose: '#DDA8A6', lilac: '#B8AACB', slate: '#8E9AA6' };

  async function api(path, opts = {}) {
    // index.html 头部提前发出的首屏请求（self.__boot）：只用一次，没发 / 失败了就正常请求
    const pre = !opts.method && !opts.body && self.__boot && self.__boot[path];
    if (pre) {
      delete self.__boot[path];
      const x = await pre.catch(() => null);
      if (x) { if (!x.ok) throw Object.assign(new Error(x.d.error || '请求失败'), { status: x.status }); return x.d; }
    }
    const res = await fetch(path, { method: opts.method || (opts.body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json' }, body: opts.body ? JSON.stringify(opts.body) : undefined, credentials: 'same-origin' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || '请求失败'), { status: res.status });
    return data;
  }
  const oapi = (p, opts) => api(`/api/o/${SLUG}${p}`, opts);
  let toastT, claimHintOn = false;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; placeToast(); t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400); }
  // 提示条永远浮在底部语音条上方（留 12px 空隙）：语音条可见时按它的实际高度算，不可见就用 CSS 里的默认位置
  function placeToast() {
    const t = $('#toast'), d = $('#voiceDock'); if (!t) return;
    const prev = t.style.bottom;
    // 提示条的 bottom 带过渡动画：先关掉过渡再读 CSS 默认值，否则读到的是动画中间值
    t.style.transition = 'none'; t.style.bottom = ''; const base = parseFloat(getComputedStyle(t).bottom) || 0;
    let want = '';
    if (d && d.getClientRects().length && getComputedStyle(d).visibility !== 'hidden') {
      const r = d.getBoundingClientRect(), need = Math.ceil(innerHeight - r.top + 12);
      if (r.height && r.top < innerHeight && need > base) want = need + 'px';
    }
    // 右下角的「视图 / 缩放」按钮：提示条横向碰到它们时也往上抬，不压在按钮上
    const tr = t.getBoundingClientRect();
    ['#viewCtl', '#zoomCtl'].forEach(sel => {
      const c = $(sel); if (!c || !c.getClientRects().length) return;
      const r = c.getBoundingClientRect(); if (!r.height || r.top >= innerHeight || r.top < innerHeight / 2 || r.bottom <= tr.top || r.right <= tr.left || r.left >= tr.right) return; // 只管底部那组按钮、且和提示条真的有重叠
      const need = Math.ceil(innerHeight - r.top + 12);
      if (need > base && need > (parseFloat(want) || 0)) want = need + 'px';
    });
    t.style.bottom = prev; void t.offsetWidth; t.style.transition = ''; t.style.bottom = want;
  }
  if (window.ResizeObserver) new ResizeObserver(() => $('#toast').classList.contains('show') && placeToast()).observe($('#voiceDock'));
  addEventListener('resize', () => placeToast());

  // ---------- 弹窗 ----------
  function modal(html, { wide = false, onMount } = {}) {
    const root = $('#modalRoot');
    root.innerHTML = `<div class="backdrop"></div><div class="modal ${wide ? 'wide' : ''}"><button class="close" aria-label="关闭">×</button>${html}</div>`;
    const m = root.querySelector('.modal'), b = root.querySelector('.backdrop');
    if (claimHintOn) { claimHintOn = false; $('#toast').classList.remove('show'); } // 「去商店领积分」的提示别盖在刚打开的窗口上
    void m.offsetWidth; // 先让浏览器算一次「关着」的样式，加 .show 时才会走过渡（配合 CSS 的 @starting-style）
    requestAnimationFrame(() => { b.classList.add('show'); m.classList.add('show'); });
    const close = () => { b.classList.remove('show'); m.classList.remove('show'); setTimeout(() => { if (root.contains(m)) root.innerHTML = ''; }, 140); }; // 关得比开得快：.12s
    b.onclick = close; m.querySelector('.close').onclick = close;
    UI.stickyFoot(m);
    onMount && onMount(m, close);
    return { el: m, close };
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { const c = document.querySelector('.modal .close'); c && c.click(); } });

  // ---------- 顶栏 ----------
  const fmtDate = d => { const dt = new Date(d + 'T00:00:00'); return `${dt.getMonth() + 1}月${dt.getDate()}日 · 周${'日一二三四五六'[dt.getDay()]}`; };
  const ICO = {
    shop: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h16l-1.2 10.2a2 2 0 0 1-2 1.8H7.2a2 2 0 0 1-2-1.8z"/><path d="M9 9V7a3 3 0 0 1 6 0v2"/></svg>',
    coin: '<svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#E9CFA4"/><circle cx="12" cy="12" r="6.2" fill="none" stroke="#C49A62" stroke-width="1.4"/><path d="M12 8.5l1 2.2 2.3.3-1.7 1.6.4 2.3-2-1.1-2 1.1.4-2.3-1.7-1.6 2.3-.3z" fill="#B7864B"/></svg>',
    gift: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="4" y="9" width="16" height="11" rx="2"/><path d="M12 9v11M4 13h16M12 9c-2-4-6-4-6-1.5S10 9 12 9c2 0 6-.5 6-1.5S14 5 12 9z"/></svg>',
    plus: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
    music: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg>',
    invite: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10" cy="8.5" r="3.4"/><path d="M3.8 19.5c.7-3.4 3.2-5.3 6.2-5.3 1.4 0 2.7.4 3.7 1.2"/><path d="M18 13v6M15 16h6"/></svg>',
    people: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19c.6-3.2 2.9-5 5.5-5s4.9 1.8 5.5 5"/><path d="M16 5.6a3 3 0 0 1 0 5.8M17.6 14.3c1.6.6 2.6 2.2 2.9 4.7"/></svg>',
    mic: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>',
    micOff: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/><path d="M4 4l16 16" stroke="#D9534F"/></svg>',
    headset: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3.5" y="13.5" width="4" height="6.5" rx="1.6"/><rect x="16.5" y="13.5" width="4" height="6.5" rx="1.6"/></svg>',
    leave: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 15.5c4.6-4.4 10.4-4.4 15 0l-2.3 2.3-3-1.5v-2.5a8.6 8.6 0 0 0-4.4 0v2.5l-3 1.5z"/></svg>',
  };
  let musicItems = [];
  const TABS = { office: 'officeView', mywork: 'myworkView', plaza: 'plazaView' };
  let tab = location.hash === '#mywork' ? 'mywork' : location.hash === '#plaza' ? 'plaza' : 'office';
  function renderTop() {
    const a = $('#actions'), me = state.me;
    renderSwitcher();
    $('#todayLabel').textContent = state.office ? `${fmtDate(state.today)} · ${state.desks.filter(d => d.user).length}/${state.desks.length} 个工位有人` : state.today ? fmtDate(state.today) : '';
    if (!me) {
      if (!state.office) { a.innerHTML = '<button class="chip primary" data-act="login">登录 / 注册</button>'; return; }
      a.innerHTML = `${onlineChip()}<button class="chip muted" data-act="shop" title="商店">${ICO.shop}<span class="lbl">商店</span></button>
        <button class="chip primary" data-act="login">登录 / 注册</button>`;
      return;
    }
    const mtabs = `<div class="mob-tabs">${[['office', '办公室'], ['mywork', '我的工作'], ['plaza', '广场']].map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${l}${k === 'plaza' && me.notices ? '<i class="badge-dot"></i>' : ''}</button>`).join('')}</div>`;
    plazaDot();
    // 顶栏只留「商店」和「用户名」：积分、领取、充值都在商店里；其余个人设置点用户名打开
    const unclaimed = !me.checkedInToday;
    a.innerHTML = `${mtabs}${inviteChip()}${onlineChip()}${Ambient.current ? `<button class="chip primary" data-act="music" title="工位音乐">${ICO.music}<span class="lbl">播放中</span></button>` : ''}
      <button class="chip muted shop-chip" data-act="shop" title="商店">${ICO.shop}<span class="lbl">商店</span>${unclaimed ? '<i class="badge-dot" title="领取今日积分"></i>' : ''}</button>
      <button class="chip me-chip" data-act="menu"><img loading="lazy" decoding="async" src="${av(me)}" alt=""><span class="lbl" style="padding-right:8px" translate="no">${esc(UI.dn(me))}</span></button>`;
  }
  // 「邀请搭子」：紧挨在「N 人在线」左边，打开「成员与邀请」（链接 + 二维码）。只给能邀请的成员看——
  // 服务端只有在你有邀请权限时才下发 inviteCode（旁观者、设置了「仅管理员可邀请」时的普通成员都拿不到）
  const canInviteHere = () => !!(state.me && state.office && state.office.inviteCode && state.office.role && state.office.role !== 'viewer' && !state.office.frozen);
  const inviteChip = () => canInviteHere() ? `<button class="chip invite-chip" data-act="members" id="inviteChip" title="邀请搭子加入办公室">${ICO.invite}<span class="lbl">邀请搭子</span></button>` : '';
  // 「N 人在线」：全站在线人数（所有办公室里打开着页面的登录用户，去重）。服务端只推一个数字，人数变了才推
  const sceneHidden = () => !!(state.office && state.office.spectate && !state.office.spectate.scene);
  const onlineN = () => (state.live && Number.isFinite(state.live.site) ? state.live.site : 0);
  function onlineChip() {
    if (!state.office || sceneHidden()) return '';
    const n = onlineN();
    return `<span class="chip online-chip" id="onlineChip" title="全站在线人数"><i class="breath ${n ? '' : 'off'}"></i><span class="lbl">${I18N.t('{} 人在线', n)}</span></span>`;
  }
  function updateOnline() {
    const c = $('#onlineChip'); if (!c) return;
    const n = onlineN();
    c.querySelector('.breath').classList.toggle('off', !n);
    c.querySelector('.lbl').textContent = I18N.t('{} 人在线', n);
  }
  $('#actions').addEventListener('click', e => {
    const tb = e.target.closest('[data-tab]'); if (tb) { setTab(tb.dataset.tab); document.body.classList.remove('menu-open'); return; }
    const b = e.target.closest('[data-act]'); if (!b) return;
    ({ login: () => authModal('login'), members: membersModal, shop: shopModal, checkin: checkin, points: pointsModal, recharge: rechargeModal, menu: () => menu(b), music: musicMenu }[b.dataset.act] || (() => {}))();
  });

  // ---------- 用户面板（点右上角用户名）：视角 / 皮肤 / 语言 + 账号与办公室操作 ----------
  const curScene = () => (state.office ? (Scenes.byId[state.office.sceneId] || null) : null);
  async function savePrefs(body) {
    const r = await api('/api/me/prefs', { method: 'PUT', body });
    state.me = r.me;
  }
  function langPref() { return (state.me && state.me.prefLang) || I18N.pref() || ''; }
  async function setLang(l) {
    if (state.me) { try { await savePrefs({ lang: l }); } catch { /* 本地也会记住 */ } }
    if (I18N.setPref(l)) reloadLang(); else if (state.me) menu();
  }
  function userPanelHtml() {
    const me = state.me, o = state.office, role = o && o.role, sc = curScene();
    const seg = (items, cur, attr) => `<div class="seg up-seg">${items.map(([v, l]) => `<button data-${attr}="${v}" class="${v === cur ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    const lang = langPref();
    return `<div class="up-head"><img loading="lazy" decoding="async" src="${av(me)}" alt=""><div class="up-name"><b translate="no">${esc(UI.dn(me))}</b>${UI.hasNick(me) ? `<small class="at-name" translate="no">@${esc(me.username)}</small>` : ''}<small>${me.points} 积分 · 连续 ${me.streak} 天</small></div>
        <button class="btn sm light" data-m="avatar">更换头像</button></div>
      <div class="up-row"><span class="up-lb">邮箱</span><div class="up-email ${me.email ? '' : 'missing'}">${me.email ? `<span class="v" translate="no">${esc(me.email)}</span>` : '<span class="v">还没有填写，忘记密码时无法找回</span>'}<button class="btn sm light" data-m="email">${me.email ? '修改' : '填写'}</button></div></div>
      <div class="up-row"><span class="up-lb">昵称</span><div class="up-email">${me.nickname ? `<span class="v" translate="no">${esc(me.nickname)}</span>` : '<span class="v muted">未设置</span>'}<button class="btn sm light" data-m="nick">修改昵称</button></div></div>
      <label class="up-row up-switch"><span class="up-lb"></span><span class="tx">显示昵称<small>${me.nickname ? '打开后，其他人看到的是你的昵称' : '还没有昵称，打开后仍显示用户名'}</small></span><span class="switch"><input type="checkbox" id="upShowNick" ${me.showNick ? 'checked' : ''}><i></i></span></label>
      <div class="up-row"><span class="up-lb">语言</span>${seg([['', '跟随浏览器'], ['zh', '<span translate="no">中文</span>'], ['en', 'English']], lang, 'lang')}</div>
      <div class="up-list">
        ${musicItems.length ? '<button data-m="music">工位音乐</button>' : ''}
        ${me.deskId ? '<button data-m="leave">离开工位</button>' : ''}
        ${role && role !== 'viewer' && role !== 'trial' ? '<button data-m="members">成员与邀请</button>' : ''}${role === 'admin' ? '<button data-m="office">办公室设置</button>' + (state.config.reportsEnabled ? '<button data-m="reports">本办公室的举报</button>' : '') : ''}
        ${role && role !== 'viewer' && role !== 'trial' && o.owner !== me.id ? '<button data-m="quit">退出这个办公室</button>' : ''}
        ${me.isAdmin ? '<button data-m="admin">管理后台</button>' : ''}<button data-m="logout">退出登录</button>
      </div>${state.config.version ? `<div class="up-ver" translate="no">Lemon Workspace ${esc(state.config.version)}</div>` : ''}`;
  }
  function menu() {
    closeDrop();
    const d = document.createElement('div'); d.className = 'dropdown userpanel'; d.id = 'drop';
    d.innerHTML = userPanelHtml();
    document.body.appendChild(d);
    d.onchange = async e => {
      const cb = e.target; if (cb.id !== 'upShowNick') return;
      cb.disabled = true;
      try {
        const r = await api('/api/me/nick', { method: 'PUT', body: { show: cb.checked } });
        state.me = r.me; renderTop(); d.innerHTML = userPanelHtml();
        toast(r.me.showNick ? (r.me.nickname ? '已显示昵称' : '已打开，设置昵称后生效') : '已改为显示用户名');
        if (state.office) load(false);
      } catch (err) { cb.checked = !cb.checked; cb.disabled = false; toast(err.message); }
    };
    // 指针移到「办公室设置」上就先下载 logo.js（点下去时弹窗不用再等一个往返）
    d.onpointerover = e => { const b = e.target.closest('[data-m="office"]'); if (b) NEED_LOGO().catch(() => {}); };
    d.onclick = async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.lang !== undefined) { setLang(b.dataset.lang); return; }
      const m = b.dataset.m; if (!m) return;
      closeDrop();
      if (m === 'avatar') avatarModal();
      if (m === 'email') emailModal();
      if (m === 'nick') nickModal();
      if (m === 'music') musicMenu();
      if (m === 'admin') location.href = '/admin';
      if (m === 'office') officeSettings();
      if (m === 'reports') officeReports();
      if (m === 'members') membersModal();
      if (m === 'quit') quitOffice();
      if (m === 'leave') { await oapi('/desks/leave', { method: 'POST' }); toast('已离开工位'); load(); }
      if (m === 'logout') { Voice.leave(); await api('/api/logout', { method: 'POST' }); Ambient.stop(); location.href = '/'; }
    };
    setTimeout(() => document.addEventListener('click', function f(ev) { if (!d.isConnected || !ev.composedPath().includes(d)) { closeDrop(); document.removeEventListener('click', f); } }), 0);
  }
  function closeDrop() { const d = $('#drop'); d && d.remove(); }

  async function musicMenu() {
    try { await NEED_ART(); } catch (e) { return toast(e.message); }
    modal(`<h3>工位音乐</h3><p class="desc">在你的工位上播放已购买的环境声，帮你进入专注状态。</p>
      <div class="list">${musicItems.map(i => `<div class="li"><img src="${Icons.uri(Icons.item(i.slug))}" width="34" height="34"><span class="nt" style="color:var(--ink);font-weight:600">${esc(i.name)}</span>
      <button class="btn sm ${Ambient.current === i.slug ? '' : 'light'}" data-play="${i.slug}">${Ambient.current === i.slug ? '暂停' : '播放'}</button></div>`).join('')}</div>`, {
      onMount(m, close) {
        m.onclick = e => { const s = e.target.dataset.play; if (!s) return; if (Ambient.current === s) Ambient.stop(); else Ambient.play(s); close(); renderTop(); };
      },
    });
  }

  // ---------- 办公室 ----------
  let officeInfo = null;
  // 窗外天色按本机真实时间（清晨 / 白天 / 傍晚 / 夜晚），每分钟刷新；__app.setClock('21:30') 可模拟时间（测试、截图用）
  let clockOverride = null;
  const clock = () => (clockOverride ? new Date(clockOverride) : new Date());
  function setClock(t) {
    if (!t) clockOverride = null;
    else if (/^\d{1,2}:\d{2}$/.test(t)) { const d = new Date(); const [h, mi] = t.split(':'); d.setHours(+h, +mi, 0, 0); clockOverride = d.getTime(); }
    else clockOverride = new Date(t).getTime();
    const svg = $('#office'); if (svg && svg.__info) Office.setDaylight(svg, clock());
    const dv = $('#deskView'); if (dv && dv.__desk) Office.setDaylight(dv, clock());
    if (window.Hero) Hero.setClock(clockOverride && clock());
    return svg && svg.dataset.daylight;
  }
  setInterval(() => {
    if (document.hidden) return;
    const svg = $('#office'); if (svg && svg.__info) Office.setDaylight(svg, clock());
    const dv = $('#deskView'); if (dv && dv.__desk && deskOn()) Office.setDaylight(dv, clock());
  }, 60000);
  // 皮肤：自己选的优先；没选时用办公室的（目前只有体验办公室会带皮肤，由网站管理员在后台设置）
  //   skinWant：右下角刚选、还没存完的皮肤（undefined = 没有待存的）。存盘期间 state.me 可能被别的响应整个换掉，画面一律以本地最新选择为准
  let skinWant, skinSeq = 0, skinChain = Promise.resolve();
  const mySkin = () => (skinWant !== undefined ? skinWant : state.me && state.me.prefSkin) || null;
  const skinOf = () => mySkin() || (state.office && state.office.skin) || null;
  // ---------- 今日状态（左墙顶上的一行，大家今天的心情 / 状态；办公室管理员可在设置里关掉） ----------
  const moodOn = () => !!(state.office && state.office.showMoods !== false);
  const moodEditable = () => !!(state.office && ['admin', 'member', 'trial'].includes(state.office.role));
  const reducedMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function moodMount() {
    const svg = $('#office');
    if (!svg || !window.Office || !Office.moodBar) return;
    const items = moodOn() ? ((state.live && state.live.moods) || []) : [];
    const edit = moodOn() && moodEditable();
    // 手机上左上角的视角按钮浮在画面上：要显示对话框时把房间再往下挪一点（CSS .office-wrap.mood-on），先挪好再量尺寸
    const wrap = svg.parentElement, want = !!(svg.__info && svg.__info.view === 'iso' && !deskOn() && (items.length || edit));
    if (wrap && wrap.classList.contains('mood-on') !== want) wrap.classList.toggle('mood-on', want);
    // 画面缩得越小，对话框按比例放得越大（手机上字也要看得清，屏幕上约 10.5px）
    let k = 1;
    try { const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal; const ratio = Math.min(r.width / vb.width, r.height / vb.height); if (ratio > 0) k = 10.5 / (12 * ratio); } catch (e) { k = 1; }
    const mine = state.me && items.find(it => it.uid === state.me.id);
    // 浮在画面上的按钮（顶栏、右上角的视角切换）：换算成 SVG 坐标，对话框会躲开它们
    const avoid = [];
    try {
      const inv = svg.getScreenCTM().inverse();
      document.querySelectorAll('.topbar, #viewCtl, .zoom-ctl, #chatTab').forEach(el => {
        const r = el.getBoundingClientRect(); if (!r.width || !r.height || el.hidden) return;
        const p0 = new DOMPoint(r.left - 4, r.top - 4).matrixTransform(inv), p1 = new DOMPoint(r.right + 4, r.bottom + 4).matrixTransform(inv);
        avoid.push({ x0: Math.min(p0.x, p1.x), y0: Math.min(p0.y, p1.y), x1: Math.max(p0.x, p1.x), y1: Math.max(p0.y, p1.y) });
      });
    } catch (e) { /* 画面还没排版好 */ }
    Office.moodBar(svg, {
      items: moodOn() ? items : [], k, avoid,
      placeholder: edit ? I18N.t('写下今天的状态…') : '',
      editable: edit, reduced: reducedMotion(),
      title: edit ? I18N.t(mine ? '今日状态 · 点击修改我的' : '今日状态 · 点击写下我的') : I18N.t('今日状态'),
      onClick: edit ? () => moodEdit() : null,
    });
  }
  let moodResizeT = 0;
  addEventListener('resize', () => { clearTimeout(moodResizeT); moodResizeT = setTimeout(moodMount, 200); });
  if (window.matchMedia) { try { matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => moodMount()); } catch (e) { /* 老浏览器 */ } }
  const graphemes = s => { try { return [...new Intl.Segmenter('zh', { granularity: 'grapheme' }).segment(s)].length; } catch (e) { return [...s].length; } };
  function moodEdit() {
    const items = (state.live && state.live.moods) || [];
    const mine = state.me && items.find(it => it.uid === state.me.id);
    modal(`<h3>今日状态</h3><p class="desc">写一句今天的心情或状态，办公室里的人都能在左墙上看到；明天零点自动清空。</p>
      <div class="field"><input class="input" id="mdTx" maxlength="80" autocomplete="off" placeholder="例如：今天专注写代码 💻" value="${esc(mine ? mine.text : '')}"><div class="hint" id="mdN"></div></div>
      <div class="err" id="mdErr"></div><div class="actions">${mine ? '<button class="btn light" id="mdClr">清除</button>' : ''}<button class="btn light" id="mdNo">取消</button><button class="btn primary" id="mdGo">保存</button></div>`, {
      onMount(m, close) {
        const inp = m.querySelector('#mdTx'), cnt = m.querySelector('#mdN'), err = m.querySelector('#mdErr');
        const upd = () => { const n = graphemes(inp.value.trim()); cnt.textContent = `${n} / 20`; cnt.classList.toggle('over', n > 20); };
        upd(); inp.oninput = upd; setTimeout(() => inp.focus(), 50);
        const save = async text => {
          try { const r = await oapi('/mood', { method: 'PUT', body: { text } }); if (state.live) state.live.moods = r.moods || []; moodMount(); close(); toast(text && r.text ? '今日状态已更新' : '今日状态已清除'); }
          catch (e) { err.textContent = e.message; }
        };
        m.querySelector('#mdNo').onclick = close;
        m.querySelector('#mdGo').onclick = () => save(inp.value);
        inp.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); save(inp.value); } };
        const clr = m.querySelector('#mdClr'); if (clr) clr.onclick = () => save('');
      },
    });
  }

  // ---------- 3D 自习室 & 室外 16 块公共菜地（仅开启 has3d 的办公室显示） ----------
  const can3d = () => !!(state.office && state.office.has3d && !sceneHidden());
  const mode3dKey = () => 'lw_mode3d:' + (state.me ? state.me.id : '0');
  let mode3d = false, mode3dLoadedUid = null, s3dMounted = false, farmRefreshT = 0, farmPopPlotId = null;
  const CROP_EMOJI = { lettuce: '🥬', radish: '🥕', tomato: '🍅', corn: '🌽', eggplant: '🍆', strawberry: '🍓' };
  const CROP_HOURS = { lettuce: 3, radish: 6, tomato: 12, corn: 16, eggplant: 20, strawberry: 24 };

  function syncMode3dPref() {
    const uid = state.me ? state.me.id : null;
    if (uid === mode3dLoadedUid) return;
    mode3dLoadedUid = uid;
    try { mode3d = localStorage.getItem(mode3dKey()) !== '0'; } catch { mode3d = true; }
  }
  const is3d = () => can3d() && mode3d;

  function setMode3d(on) {
    if (on && !can3d()) return;
    mode3d = !!on;
    try { localStorage.setItem(mode3dKey(), mode3d ? '1' : '0'); } catch { /* */ }
    closeFarmPop();
    renderOffice();
  }

  function closeFarmPop() {
    farmPopPlotId = null;
    const pop = $('#farmPop');
    if (pop) { pop.hidden = true; pop.innerHTML = ''; }
  }

  function fmtRemain(ms) {
    if (ms <= 0) return '即将成熟';
    const sec = Math.ceil(ms / 1000);
    if (sec < 60) return sec + ' 秒';
    const min = Math.ceil(sec / 60);
    if (min < 60) return min + ' 分钟';
    const h = Math.floor(min / 60), m = min % 60;
    return m ? `${h} 小时 ${m} 分` : `${h} 小时`;
  }

  function scheduleFarmTick() {
    clearTimeout(farmRefreshT); farmRefreshT = 0;
    if (!is3d() || !state.farm || !state.farm.plots) return;
    const now = Date.now();
    let soonest = 15000;
    for (const p of state.farm.plots) {
      if (p.crop && !p.mature && p.readyAt) {
        const left = p.readyAt - now + 180;
        if (left > 0 && left < soonest) soonest = left;
      }
    }
    farmRefreshT = setTimeout(() => { if (is3d()) refreshFarm(); }, Math.max(400, soonest));
  }

  async function refreshFarm() {
    if (!can3d()) return null;
    try {
      const f = await oapi('/farm');
      state.farm = f;
      if (s3dMounted && window.Scene3D) Scene3D.update({ state, farm: state.farm, skin: skinOf(), hour: clock(), clockOff: musicOff });
      if (farmPopPlotId) renderFarmPop(farmPopPlotId);
      scheduleFarmTick();
      return f;
    } catch { return null; }
  }

  function openPlotPop(plotId, pt) {
    if (!state.farm || !state.farm.plots) return;
    const plot = state.farm.plots.find(p => p.plotId === plotId);
    if (!plot) return;
    // 点击自己已成熟的菜地：直接采摘并由系统按固定回收价回收
    if (plot.crop && (plot.mature || (plot.readyAt && Date.now() >= plot.readyAt)) && state.me && plot.userId === state.me.id) {
      doHarvest(plotId);
      return;
    }
    farmPopPlotId = plotId;
    renderFarmPop(plotId, pt);
  }

  function renderFarmPop(plotId, pt) {
    const pop = $('#farmPop');
    if (!pop || !state.farm) return;
    const plot = state.farm.plots.find(p => p.plotId === plotId);
    if (!plot) { closeFarmPop(); return; }
    const crops = state.farm.crops || [];
    const seeds = state.farm.seeds || {};
    const isMember = state.office && (state.office.role === 'member' || state.office.role === 'admin');

    if (!plot.crop) {
      pop.innerHTML = `<div class="farm-pop-h"><h4>${I18N.t('菜地 #{}', plotId)}</h4><button class="farm-pop-x" data-fp-close aria-label="关闭">×</button></div>
        <div class="farm-pop-sub">公共菜地，谁先种归谁</div>
        <div class="farm-seeds">${crops.map(c => {
          const own = seeds[c.key] || 0;
          const hrs = CROP_HOURS[c.key] || Math.round(c.growMs / 3600e3);
          return `<div class="farm-seed-row">
            <div class="farm-seed-info">
              <div class="farm-seed-nm"><span class="farm-seed-dot" style="background:${c.color}"></span><span>${CROP_EMOJI[c.key] || ''} ${esc(c.name)}</span>${own > 0 ? `<span class="farm-seed-own">${I18N.t('已有 {} 颗', own)}</span>` : ''}</div>
              <div class="farm-seed-meta">${I18N.t('{} 小时成熟', hrs)} · ${I18N.t('回收 +{} 积分', c.sellPrice)}</div>
            </div>
            ${isMember ? `<button class="btn sm" data-fp-plant="${c.key}" data-autobuy="${own > 0 ? '0' : '1'}">${own > 0 ? '播种' : `${c.price} 积分`}</button>` : ''}
          </div>`;
        }).join('')}</div>`;
    } else {
      const c = crops.find(x => x.key === plot.crop) || { name: plot.crop, sellPrice: 0, color: '#6FB96A' };
      const pct = Math.round((plot.progress || 0) * 100);
      const mine = !!(state.me && plot.userId === state.me.id);
      const remain = plot.mature ? '已成熟' : I18N.t('约 {} 后成熟', fmtRemain(Math.max(0, (plot.readyAt || 0) - Date.now())));
      const waterMeta = plot.waterCount > 0 ? I18N.t('已浇水 {} 次', plot.waterCount) : '';
      const waterBtn = !plot.mature && isMember
        ? (plot.canWater
          ? `<button class="btn sm light" style="width:100%" data-fp-water="${plotId}">💧 浇水（加速生长）</button>`
          : `<button class="btn sm light" style="width:100%" disabled>💧 已浇水 · ${I18N.t('约 {} 后可再浇', fmtRemain(plot.waterCooldownMs || 0))}</button>`)
        : '';
      pop.innerHTML = `<div class="farm-pop-h"><h4>${I18N.t('菜地 #{}', plotId)} · ${CROP_EMOJI[plot.crop] || ''} ${esc(c.name)}</h4><button class="farm-pop-x" data-fp-close aria-label="关闭">×</button></div>
        <div class="farm-pop-sub">${I18N.t('种植者：{}', plot.ownerName || '同事')}${waterMeta ? ' · ' + waterMeta : ''}</div>
        <div class="farm-prog"><i style="width:${pct}%"></i></div>
        <div class="farm-info-meta"><span>${I18N.t('生长进度 {}%', pct)}</span><span>${remain}</span></div>
        ${waterBtn ? `<div class="farm-water-row">${waterBtn}</div>` : ''}
        ${plot.mature && mine ? `<div style="margin-top:10px"><button class="btn sm" style="width:100%" data-fp-harvest="${plotId}">采摘并回收 +${c.sellPrice} 积分</button></div>` : ''}
        ${!mine && plot.mature && isMember ? `<div style="margin-top:10px"><button class="btn sm" style="width:100%" data-fp-harvest="${plotId}">🤝 帮摘 (+${Math.floor(Math.max(0, c.sellPrice - (c.price ?? c.seedPrice ?? 0)) / 2)} 积分)</button></div><div class="farm-pop-sub" style="margin:6px 0 0">成熟的菜大家都能摘，除去成本后收益和种植者一人一半</div>` : ''}`;
    }

    pop.hidden = false;
    if (pt && typeof pt.clientX === 'number') {
      const pw = 280, ph = pop.offsetHeight || 240;
      const left = Math.min(window.innerWidth - pw - 14, Math.max(14, pt.clientX + 14));
      const top = Math.min(window.innerHeight - ph - 14, Math.max(66, pt.clientY - 30));
      pop.style.left = left + 'px';
      pop.style.top = top + 'px';
    }
  }

  async function doPlant(plotId, cropKey, autoBuy) {
    try {
      const r = await oapi('/farm/plant', { body: { plotId, crop: cropKey, autoBuy: !!autoBuy } });
      if (r.me) state.me = r.me;
      if (state.farm) { state.farm.plots = r.plots; state.farm.seeds = r.seeds; }
      closeFarmPop();
      if (s3dMounted && window.Scene3D) {
        Scene3D.update({ state, farm: state.farm, skin: skinOf(), hour: clock(), clockOff: musicOff });
        if (state.me) Scene3D.triggerAction(state.me.id, 'plant', plotId);
      }
      scheduleFarmTick();
      const c = (state.farm && state.farm.crops || []).find(x => x.key === cropKey);
      toast(I18N.t('已在 #{} 号菜地种下「{}」', plotId, c ? c.name : cropKey));
    } catch (err) {
      toast(err.message === '积分不足' ? '积分不足，可以每日领取或充值' : err.message);
    }
  }

  async function doWater(plotId) {
    try {
      const r = await oapi('/farm/water', { body: { plotId } });
      if (state.farm) state.farm.plots = r.plots;
      closeFarmPop();
      if (s3dMounted && window.Scene3D) {
        Scene3D.update({ state, farm: state.farm, skin: skinOf(), hour: clock(), clockOff: musicOff });
        if (state.me) Scene3D.triggerAction(state.me.id, 'water', plotId);
      }
      scheduleFarmTick();
      toast(r.mature ? I18N.t('浇水后「{}」成熟啦，可以采摘了！', r.cropName) : I18N.t('已为 #{} 号菜地浇水，加速生长啦 💧', plotId));
    } catch (err) {
      toast(err.message);
    }
  }

  async function doHarvest(plotId) {
    try {
      const r = await oapi('/farm/harvest', { body: { plotId } });
      if (r.me) state.me = r.me;
      if (state.farm) state.farm.plots = r.plots;
      closeFarmPop();
      if (s3dMounted && window.Scene3D) {
        Scene3D.update({ state, farm: state.farm, skin: skinOf(), hour: clock(), clockOff: musicOff });
        if (state.me) Scene3D.triggerAction(state.me.id, 'harvest', plotId);
      }
      scheduleFarmTick();
      if (r.harvestedByOther) toast(`摘了 ${r.planterName || '同事'} 成熟的${r.cropName}，除去成本收益平分，你得 +${r.pickerEarned} 积分，对方得 +${r.planterEarned} 积分`);
      else toast(I18N.t('收获了「{}」，系统回收获得 +{} 积分', r.cropName, r.earned));
    } catch (err) {
      toast(err.message);
    }
  }

  $('#farmPop').addEventListener('click', e => {
    if (e.target.closest('[data-fp-close]')) return closeFarmPop();
    const pl = e.target.closest('[data-fp-plant]');
    if (pl && farmPopPlotId) return doPlant(farmPopPlotId, pl.dataset.fpPlant, pl.dataset.autobuy === '1');
    const wt = e.target.closest('[data-fp-water]');
    if (wt) return doWater(Number(wt.dataset.fpWater));
    const hv = e.target.closest('[data-fp-harvest]');
    if (hv) return doHarvest(Number(hv.dataset.fpHarvest));
  });
  document.addEventListener('pointerdown', e => {
    if (farmPopPlotId && !e.target.closest('#farmPop') && !e.target.closest('#scene3dWrap')) closeFarmPop();
  }, true);

  async function render3dScene() {
    const wrap = $('#scene3dWrap');
    if (!wrap) return;
    wrap.hidden = false;
    let loadingEl = wrap.querySelector('.s3d-loading');
    if (!s3dMounted) {
      if (!loadingEl) {
        loadingEl = document.createElement('div');
        loadingEl.className = 's3d-loading';
        loadingEl.innerHTML = '<i></i><span>正在加载 3D 场景…</span>';
        wrap.appendChild(loadingEl);
      }
      loadingEl.hidden = false;
    }
    try {
      const [, f] = await Promise.all([NEED_3D(), state.farm ? Promise.resolve(state.farm) : oapi('/farm').catch(() => null)]);
      if (!is3d()) return;
      if (f) state.farm = f;
      if (!s3dMounted) {
        Scene3D.mount(wrap, {
          onPlotClick: (plotId, pt) => openPlotPop(plotId, pt),
          onDeskClick: (deskId, ev) => {
            const d = (state.desks || []).find(x => x.id === deskId);
            if (d && d.user) personMenu(d.user.id, ev);
            else if (state.me && !hasSeat()) claimDesk(deskId);
          },
          onPersonMenu: (uid, ev) => { if (deskOf(uid)) personMenu(uid, ev); },
        });
        s3dMounted = true;
      }
      Scene3D.update({ state, farm: state.farm, skin: skinOf(), hour: clock(), clockOff: musicOff });
      Scene3D.resize();
      if (Scene3D.setPaused) Scene3D.setPaused(false);
      if (loadingEl) loadingEl.hidden = true;
      scheduleFarmTick();
    } catch (err) {
      console.error('Scene3D init failed:', err);
      mode3d = false;
      try { localStorage.setItem(mode3dKey(), '0'); } catch { /* */ }
      if (s3dMounted && window.Scene3D) { Scene3D.unmount(); s3dMounted = false; }
      wrap.hidden = true;
      toast('3D 渲染初始化失败，已切回 2D');
      renderOffice();
    }
  }

  function renderOffice() {
    syncMode3dPref();
    const o = state.office || {};
    const stage = $('#officeView'), wrap3d = $('#scene3dWrap');
    const on3d = is3d();
    stage.classList.toggle('mode-3d', on3d);
    if (on3d) {
      // 3D 模式也要算出 officeInfo（右键人物菜单要知道办公室有哪些公共设施）
      officeInfo = Office.render($('#office'), { sceneId: o.sceneId, desks: state.desks, me: state.me, facilities: o.facilities || {}, logo: o.logo, siteName: state.config.siteName, view: state.me && state.me.prefView, skin: skinOf() });
      renderViewCtl();
      render3dScene();
      return;
    }
    if (s3dMounted && window.Scene3D) { Scene3D.unmount(); s3dMounted = false; }
    clearTimeout(farmRefreshT); farmRefreshT = 0;
    if (wrap3d) wrap3d.hidden = true;
    closeFarmPop();
    officeInfo = Office.render($('#office'), { sceneId: o.sceneId, desks: state.desks, me: state.me, facilities: o.facilities || {}, logo: o.logo, siteName: state.config.siteName, view: state.me && state.me.prefView, skin: skinOf() });
    Office.setDaylight($('#office'), clock());
    People.mount($('#office'), officeInfo, state);
    People.setVoice(Voice.snapshot().members);
    renderDesk(); renderViewCtl(); petsMount();
    moodMount();   // 在 renderViewCtl 之后：要先知道右上角 / 左上角按钮的位置才能躲开
    whenArt(renderOffice);
    $('#legend').innerHTML = `<span><i class="dot" style="background:#62C27A"></i>在线</span><span><i class="dot" style="background:#B9B4AC"></i>离线</span><span><i class="dot ring"></i>空位</span>`;
  }
  // ---------- 右下角：视角（斜视 / 正面 / 桌面）+ 皮肤 ----------
  // 只影响自己看到的画面；「桌面」= 坐在自己工位上的第一人称视角（按办公室数据实时画出来，见 desk.js），没有工位时不可用
  const hasSeat = () => !!(state.me && state.desks && state.desks.some(d => d.user && d.user.id === state.me.id));
  const deskOn = () => !!(state.me && state.me.prefView === 'desk' && hasSeat());
  const deskStats = { renders: 0, lastMs: 0, maxMs: 0, switches: [] };
  function renderDesk() {
    const stage = $('#officeView'), dv = $('#deskView');
    const on = deskOn();
    stage.classList.toggle('desk-mode', on);
    dv.toggleAttribute('hidden', !on);   // SVG 元素没有 .hidden 属性，要直接改 attribute
    if (!on) { dv.__desk = null; dv.innerHTML = ''; return null; }
    if (!window.DeskView) { NEED_DESK().then(() => deskRefresh(), err => toast(err.message)); return null; }
    const o = state.office || {};
    const info = DeskView.render(dv, { sceneId: o.sceneId, desks: state.desks, me: state.me, facilities: o.facilities || {}, logo: o.logo, skin: skinOf(), live: state.live });
    Office.setDaylight(dv, clock());
    // 始终铺满（手机竖屏就裁掉两侧，只看正前方），不留空白条
    dv.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    if (info) { deskStats.renders++; deskStats.lastMs = info.ms; deskStats.maxMs = Math.max(deskStats.maxMs, info.ms); }
    deskSig = sigOf();
    if (window.Pets && hasPets()) Pets.mountDesk(dv, info, state);
    return info;
  }
  // 实时：在线 / 活动 / 状态变化时（SSE）合并到下一帧重画；有人在走动时每秒看一次是否已回到座位
  let deskRaf = 0, deskSig = '';
  function deskRefresh() { if (!deskOn() || deskRaf) return; deskRaf = requestAnimationFrame(() => { deskRaf = 0; renderDesk(); }); }
  const sigOf = () => (state.desks || []).filter(d => d.user).map(d => { const c = People.current(d.user.id); return d.user.id + ':' + (c ? c.mode : '-'); }).join(',');
  setInterval(() => { if (deskOn() && !document.hidden && sigOf() !== deskSig) deskRefresh(); }, 1000);
  window.addEventListener('resize', () => { if (deskOn()) deskRefresh(); });
  function curView() { const sc = curScene(); return deskOn() ? 'desk' : sc ? Scenes.viewFor(sc, state.me && state.me.prefView) : 'iso'; }
  // v0.31：底部语音条如果和左下角图例 / 右下角控件在同一行相碰，就在可用空隙里挪开
  function layoutBottom() {
    const dock = $('#voiceDock'); if (!dock) return;
    dock.classList.remove('vd-shift'); dock.style.removeProperty('--vd-dx');
    if (dock.hidden || !dock.getClientRects().length || innerWidth <= 760) return;
    const stage = $('#officeView'); if (!stage) return;
    const sr = stage.getBoundingClientRect();
    const d = dock.getBoundingClientRect();
    const vis = el => el && !el.hidden && el.getClientRects().length;
    const sameRow = r => Math.min(r.bottom, d.bottom) - Math.max(r.top, d.top) > 1;
    let leftLimit = sr.left + 12, rightLimit = sr.right - 12;
    const legend = $('#legend');
    if (vis(legend)) { const r = legend.getBoundingClientRect(); if (sameRow(r)) leftLimit = Math.max(leftLimit, r.right + 12); }
    for (const sel of ['#viewCtl', '#zoomCtl']) {
      const el = $(sel); if (!vis(el)) continue;
      const r = el.getBoundingClientRect();
      if (sameRow(r) && r.left > d.left) rightLimit = Math.min(rightLimit, r.left - 12);
    }
    const chat = $('#chatCol');
    if (vis(chat) && stage.classList.contains('chat-open')) { const r = chat.getBoundingClientRect(); if (sameRow(r)) rightLimit = Math.min(rightLimit, r.left - 12); }
    let dx = 0;
    if (d.right > rightLimit) dx = rightLimit - d.right;
    if (d.left + dx < leftLimit) dx = leftLimit - d.left;
    if (Math.abs(dx) > 0.5) { dock.style.setProperty('--vd-dx', dx.toFixed(1) + 'px'); dock.classList.add('vd-shift'); }
  }
  let layoutBottomT = 0;
  const scheduleBottom = () => { cancelAnimationFrame(layoutBottomT); layoutBottomT = requestAnimationFrame(layoutBottom); };
  addEventListener('resize', scheduleBottom);

  function renderViewCtl() {
    const el = $('#viewCtl'), sc = curScene();
    if (!el) return;
    if (!sc || !state.me) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    const cur = curView(), seat = hasSeat();
    const views = Scenes.viewsOf(sc).filter(v => v === 'iso' || v === 'front');
    const LB = { iso: '斜视', front: '正面' };
    const vb = v => `<button class="${cur === v ? 'on' : ''}" data-vc="${v}">${LB[v]}</button>`;
    const sk = skinOf() || '', T = Scenes.THEMES[sk] || Scenes.THEMES[sc.theme];
    // 后台重画（每分钟刷新、SSE 办公室变化 / 重连、物品图加载完、音乐）都会走到这里：开着的皮肤弹窗先拿出来，重建后挂回去
    const pop = el.querySelector(':scope > #vcPop');
    const has3 = can3d(), on3 = is3d();
    const seg3d = has3 ? `<div class="vc-seg vc-seg-3d" role="group" aria-label="3D 视图"><button class="${!on3 ? 'on' : ''}" data-mode3d="0">2D</button><button class="${on3 ? 'on' : ''}" data-mode3d="1">3D</button></div>` : '';
    const cam3d = on3 ? `<div class="vc-seg vc-cam" role="group" aria-label="视角"><button data-cam3d="overview">全景</button><button data-cam3d="indoor">室内</button><button data-cam3d="garden">菜地</button></div>` : '';
    el.innerHTML = on3
      ? `${seg3d}${cam3d}${musicOn() ? `<button class="vc-music ${window.Music && Music.listening() ? 'on' : ''}" data-vcmusic aria-label="办公室音乐" data-tip="办公室音乐"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg></button>` : ''}<button class="vc-skin ${sk ? '' : 'def'}" data-vcskin aria-label="皮肤" data-tip="皮肤" style="--a:${T.wallB[0]};--b:${T.floor[1]}"></button>`
      : `${seg3d}<div class="vc-seg" role="group" aria-label="视角">${views.map(vb).join('')}<button class="${cur === 'desk' ? 'on' : ''} ${seat ? '' : 'dis'}" data-vc="desk" aria-disabled="${seat ? 'false' : 'true'}" data-tip="${seat ? '坐在工位上看出去' : '认领工位后才能使用桌面视角'}">桌面</button></div>
      ${musicOn() ? `<button class="vc-music ${window.Music && Music.listening() ? 'on' : ''}" data-vcmusic aria-label="办公室音乐" data-tip="办公室音乐"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg></button>` : ''}
      <button class="vc-skin ${sk ? '' : 'def'}" data-vcskin aria-label="皮肤" data-tip="皮肤" style="--a:${T.wallB[0]};--b:${T.floor[1]}"></button>`;
    if (pop) { el.appendChild(pop); skinPopSync(pop); }
    if (window.Music) Music.reattach(el);
    scheduleBottom();
  }
  const skinPopSync = p => p.querySelectorAll('.sw').forEach(x => x.classList.toggle('on', x.dataset.skin === (mySkin() || '')));
  function skinPop(anchor) {
    const old = $('#vcPop'); if (old) { old.remove(); return; }
    const sc = curScene(); if (!sc) return;
    const def = Scenes.THEMES[(state.office && state.office.skin) || sc.theme];
    const sw = (k, T, title, cls = '') => `<button class="sw ${cls} ${(mySkin() || '') === k ? 'on' : ''}" data-skin="${k}" title="${esc(title)}" style="--a:${T.wallB[0]};--b:${T.floor[1]}"></button>`;
    const p = document.createElement('div'); p.className = 'vc-pop'; p.id = 'vcPop';
    p.innerHTML = `<div class="vc-pop-h">皮肤<small>只影响你自己看到的画面</small></div><div class="sws">${sw('', def, '场景默认', 'def')}${Scenes.SKINS.map(k => sw(k, Scenes.THEMES[k], Scenes.THEMES[k].name)).join('')}</div>`;
    $('#viewCtl').appendChild(p);
    const off = e => { if (!e.target.closest('#vcPop') && !e.target.closest('[data-vcskin]')) { p.remove(); document.removeEventListener('pointerdown', off, true); } };
    document.addEventListener('pointerdown', off, true);
    // 先在本地立刻换（不等服务器），再按顺序存盘：连点多次只存最后一次；失败时回到服务器上的皮肤
    //   以前这里捕获了打开弹窗时的 state.me，第一次存完 state.me 被换成新对象，之后再点改的是旧对象 → 画面不变，要等刷新
    p.onclick = e => {
      const b = e.target.closest('[data-skin]'); if (!b || !state.me) return;
      const k = b.dataset.skin || null, seq = ++skinSeq;
      // 重画会重建 #viewCtl：renderViewCtl 自己会把开着的弹窗挂回去，这里只同步勾选
      const redraw = () => { renderOffice(); skinPopSync(p); };
      skinWant = k; redraw();
      skinChain = skinChain.then(async () => {
        if (seq !== skinSeq) return;           // 后面又选了别的：这次不用存
        try { await savePrefs({ skin: k || '' }); }
        catch (err) { if (seq === skinSeq) { skinWant = undefined; redraw(); toast(err.message); } return; }
        if (seq === skinSeq) { skinWant = undefined; if ((state.me && state.me.prefSkin || null) !== k) redraw(); }
      });
    };
  }
  $('#viewCtl').addEventListener('click', async e => {
    if (e.target.closest('#vcPop') || e.target.closest('#muPop')) return;
    const m3 = e.target.closest('[data-mode3d]');
    if (m3) return setMode3d(m3.dataset.mode3d === '1');
    const c3 = e.target.closest('[data-cam3d]');
    if (c3 && window.Scene3D) return Scene3D.focus(c3.dataset.cam3d);
    if (e.target.closest('[data-vcskin]')) return skinPop();
    if (e.target.closest('[data-vcmusic]')) {
      const old = $('#vcPop'); if (old) old.remove();
      try { await NEED_MUSIC(); } catch (err) { return toast(err.message); }
      if (!musicOn()) return;
      Music.init(musicCtx()); return Music.toggle($('#viewCtl'));
    }
    const b = e.target.closest('[data-vc]'); if (!b || !state.me) return;
    const v = b.dataset.vc;
    if (v === 'desk' && !hasSeat()) return toast('认领工位后才能使用桌面视角');
    if (v === curView()) return;
    if (v === 'desk' && !window.DeskView) { try { await NEED_DESK(); } catch (err) { return toast(err.message); } }
    // 先在本地切过去（立即生效、记录耗时），再把偏好存到服务器
    const prev = state.me.prefView, t0 = performance.now();
    state.me.prefView = v;
    renderOffice();
    requestAnimationFrame(() => { const ms = performance.now() - t0; deskStats.switches.push({ to: v, ms: +ms.toFixed(1) }); if (deskStats.switches.length > 20) deskStats.switches.shift(); });
    try { await savePrefs({ view: v }); } catch (err) { state.me.prefView = prev; renderOffice(); toast(err.message); }
  });
  // 鼠标移到「桌面」按钮上就开始预取 desk.js，点下去时通常已经下载好
  $('#viewCtl').addEventListener('pointerover', e => { if (e.target.closest('[data-vc="desk"]') && hasSeat()) NEED_DESK().catch(() => {}); });
  // 桌面视角里点 / 右键同事：和俯视画面一样弹出互动菜单
  const dvPick = e => { const g = e.target.closest('[data-uid]'); return g ? Number(g.dataset.uid) : null; };
  $('#deskView').addEventListener('click', e => { if (e.target.closest('.dk-foos')) { e.stopPropagation(); return openFoos(); } const uid = dvPick(e); if (uid) { e.stopPropagation(); personMenu(uid, e); } });
  $('#deskView').addEventListener('contextmenu', e => { const uid = dvPick(e); if (uid) { e.preventDefault(); personMenu(uid, e); } });

  const deskOf = uid => state.desks.find(d => d.user && d.user.id === uid);
  const nameOf = uid => { const d = deskOf(uid); return d ? UI.dn(d.user) : '同事'; };

  // 指针移到球桌上就先下载 foosball.js（进办公室时不下载；点下去时少等一个往返）
  $('#office').addEventListener('pointerover', e => { if (!window.Foos && e.target.closest('.pc-foosball')) NEED_FOOS().catch(() => {}); });
  $('#office').addEventListener('click', async e => {
    const person = e.target.closest('.person');
    if (person) { e.stopPropagation(); return personMenu(Number(person.dataset.uid), e); }
    if (e.target.closest('.pc-foosball')) { e.stopPropagation(); return openFoos(); }
    const g = e.target.closest('.desk'); if (!g) return;
    const id = Number(g.dataset.desk), d = state.desks.find(x => x.id === id); if (!d) return;
    if (!state.me) { if (!d.user) authModal('login', '登录后即可认领工位'); return; }
    if (d.user) return personMenu(d.user.id, e);
    try {
      if (state.office.role === 'viewer') return toast('旁观模式只能查看，不能认领工位');
      if (state.me.deskId && !(await UI.confirm({ title: '换工位', body: `要从 ${String(state.me.deskId).padStart(2, '0')} 号工位换到 ${String(id).padStart(2, '0')} 号吗？`, okText: '换过去' }))) return;
      await oapi(`/desks/${id}/claim`, { method: 'POST' });
      toast(`已认领 ${String(id).padStart(2, '0')} 号工位`); load();
    } catch (err) { toast(err.message); }
  });
  $('#office').addEventListener('contextmenu', e => {
    const person = e.target.closest('.person'), g = e.target.closest('.desk.taken');
    const uid = person ? Number(person.dataset.uid) : g ? (state.desks.find(x => x.id === Number(g.dataset.desk)) || {}).user?.id : null;
    if (!uid) return;
    e.preventDefault(); personMenu(uid, e);
  });

  // 3D 模式：菜单操作后立刻把最新状态同步给 3D 场景，人物马上开始做动作
  function sync3dNow() { if (s3dMounted && window.Scene3D) Scene3D.update({ state, farm: state.farm, skin: skinOf(), hour: clock(), clockOff: musicOff }); }

  // ---------- 右键菜单 ----------
  const MY_ACTS = [
    ['coffee', '☕', '倒咖啡', '去咖啡机倒一杯，倒完自动回工位'],
    ['wander', '🚶', '走动一下', '在办公室里随便走走，活动筋骨'],
    ['window', '🌤️', '去窗边放松', '站到窗边看看风景，点「回到工位」再回来'],
    ['water', '💧', '喝水', '去饮水机接杯水'],
    ['read', '📖', '看会儿书', '去书架翻一本书'],
    ['sofa', '🛋️', '沙发小憩', '去沙发坐一会儿'],
    ['meet', '💬', '去会议桌', '到会议桌聊几句'],
  ];
  const FAC_LABEL = { coffee: '咖啡机', water: '饮水机', sofa: '沙发', meeting: '会议桌', bookshelf: '书架' };
  function closeCtx() { const c = $('#ctx'); if (c) c.remove(); document.removeEventListener('pointerdown', ctxOutside, true); }
  function ctxOutside(e) { if (!e.target.closest('#ctx')) closeCtx(); }
  function personMenu(uid, ev) {
    closeCtx(); closeDrop();
    const d = deskOf(uid); if (!d) return;
    const me = state.me, mine = me && uid === me.id;
    const p = People.get(uid) || {}, cur = People.current(uid) || {};
    const st = (state.live && state.live.statuses[uid]) || '';
    const online = state.live && state.live.online.includes(uid);
    let body = '';
    const npc = uid < 0 || !!d.user.npc;
    if (npc) {
      body += `<p class="ctx-note">体验办公室里的示例同事，不是真实用户</p><button class="ctx-it" data-work><span class="ic">📊</span>查看今日工作</button>`;
    } else if (mine) {
      let seated = !cur.mode || cur.mode === 'seat';
      // 一直停在 3D 时 2D 人物层没有挂载，People 不知道位置：改用服务器上的活动和 3D 场景的状态判断是否离开了工位
      if (is3d() && !People.get(uid)) {
        const act = state.live && state.live.activities && state.live.activities[uid];
        const d3 = window.Scene3D && Scene3D.getDebugState && Scene3D.getDebugState();
        const c3 = d3 && d3.characters && d3.characters[uid];
        seated = !act || act.type === 'return' || !!(c3 && c3.mode === 'desk');
      }
      // 先「状态」后「活动」
      body += `<div class="ctx-sec">状态</div><div class="ctx-st">${Object.entries(People.STATUS).map(([k, v]) => `<button data-st="${k}" class="${st === k ? 'on' : ''}" style="--c:${v.c}">${v.t}</button>`).join('')}</div>`
        + (st ? `<button class="ctx-it sm" data-st=""><span class="ic">✕</span>清除状态</button>` : '');
      body += `<div class="ctx-sec">活动</div>` + MY_ACTS.map(([k, ic, t, tip]) => {
        const need = Geo.NEEDS[k], ok = !need || officeInfo.geo.has.has(need);
        return `<button class="ctx-it" data-act="${k}" ${ok ? '' : 'disabled'} title="${ok ? tip : `办公室还没有${FAC_LABEL[need]}，可以去商店「公共设施」添置`}"><span class="ic">${ic}</span>${t}${ok ? '' : '<span class="need">需添置</span>'}</button>`;
      }).join('') + `<button class="ctx-it" data-act="return" ${seated ? 'disabled' : ''}><span class="ic">🪑</span>回到工位</button>`;
    } else {
      body += `<button class="ctx-it" data-wave ${me && me.deskId ? '' : 'disabled title="认领工位后才能打招呼"'}><span class="ic">👋</span>打招呼</button>
        <button class="ctx-it" data-work><span class="ic">📊</span>查看今日工作</button>`;
      body += voiceCtl(uid);
      const o = state.office, inVoice = Voice.snapshot().members.some(x => x.uid === uid);
      if (me && o.role !== 'viewer' && state.config.reportsEnabled) body += `<div class="ctx-sep"></div><button class="ctx-it warn" data-report><span class="ic">🚩</span>举报</button>`;
      if (o.role === 'admin' && uid !== o.owner) body += `<div class="ctx-sec">管理</div>${inVoice ? '<button class="ctx-it warn" data-vkick><span class="ic">🔇</span>移出语音</button>' : ''}${canRemove(memberMap[uid] || { id: uid }) ? '<button class="ctx-it warn" data-remove><span class="ic">🚪</span>移出办公室</button><button class="ctx-it danger" data-remove data-ban><span class="ic">⛔</span>移出并拉黑</button>' : ''}`;
    }
    const actTxt = cur.act && People.ACT[cur.act.type] ? `${People.ACT[cur.act.type].e} ${People.ACT[cur.act.type].t}` : '';
    const c = document.createElement('div'); c.id = 'ctx'; c.className = 'ctx';
    c.innerHTML = `<div class="ctx-hd"><img loading="lazy" decoding="async" src="${av(d.user)}" alt=""><div><div class="nm"><span translate="no">${esc(UI.dn(d.user))}</span>${mine ? ' · 我' : ''}${npc ? '<span class="npc-tag">体验</span>' : ''}${UI.hasNick(d.user) ? `<small class="at-name" translate="no">@${esc(d.user.username)}</small>` : ''}</div>
      <div class="meta"><i class="dot" style="background:${online ? '#62C27A' : '#B9B4AC'}"></i>${online ? '在线' : '离线'} · ${String(d.id).padStart(2, '0')} 号工位${st ? ` · ${People.STATUS[st].t}` : ''}${actTxt ? ` · ${actTxt}` : ''}</div></div></div>${body}`;
    document.body.appendChild(c);
    const r = c.getBoundingClientRect();
    const x = Math.min(ev.clientX + 4, innerWidth - r.width - 10), y = Math.min(ev.clientY + 4, innerHeight - r.height - 10);
    c.style.left = Math.max(8, x) + 'px'; c.style.top = Math.max(8, y) + 'px';
    requestAnimationFrame(() => c.classList.add('show'));
    setTimeout(() => document.addEventListener('pointerdown', ctxOutside, true), 0);
    bindVoiceCtl(c, uid);
    c.onclick = async e => {
      const b = e.target.closest('button'); if (!b || b.disabled || b.closest('.vctl')) return;
      closeCtx();
      try {
        if (b.dataset.act) {
          const r = await oapi('/activity', { body: { type: b.dataset.act, from: People.fromDescriptor(uid) } });
          People.syncClock(r.now);
          if (state.live) { if (r.activity) state.live.activities[uid] = r.activity; else delete state.live.activities[uid]; }
          People.applyActivity(uid, r.activity);
          sync3dNow();
        } else if (b.dataset.st !== undefined) {
          const r = await oapi('/status', { body: { status: b.dataset.st } });
          if (state.live) state.live.statuses[uid] = r.status;
          People.setStatus(uid, r.status);
          sync3dNow();
        } else if (b.hasAttribute('data-wave')) {
          await oapi('/wave', { body: { to: uid } });
          People.wave(uid, UI.dn(me)); if (s3dMounted && window.Scene3D) Scene3D.triggerWave(me.id); toast(`你向 ${UI.dn(d.user)} 打了个招呼 👋`);
        } else if (b.hasAttribute('data-work')) {
          await openGanttFor(uid);
        } else if (b.hasAttribute('data-report')) {
          reportModal(uid, UI.full(d.user));
        } else if (b.hasAttribute('data-vkick')) {
          if (!(await UI.confirm({ title: '移出语音', body: `把 ${UI.full(d.user)} 移出语音？TA 短时间内不能重新加入。`, okText: '移出', danger: true }))) return;
          await oapi('/voice/kick', { body: { uid } }); toast(`已把 ${UI.dn(d.user)} 移出语音`);
        } else if (b.hasAttribute('data-remove')) {
          removeMember(uid, UI.full(d.user), b.hasAttribute('data-ban'));
        }
      } catch (err) { toast(err.message); }
    };
  }
  async function openGanttFor(uid) {
    state.ganttDate = state.today;
    if (!panel.classList.contains('open')) {
      panel.classList.add('open'); toggle.classList.add('open'); panel.setAttribute('aria-hidden', 'false');
      toggle.title = '返回办公室'; toggle.setAttribute('aria-label', toggle.title);
    }
    await loadGantt();
    const row = $(`#gantt .g-name[data-uid="${uid}"]`);
    if (!row) return toast('TA 今天还没有排计划');
    row.scrollIntoView({ block: 'center', behavior: 'smooth' });
    document.querySelectorAll(`#gantt [data-uid="${uid}"]`).forEach(el => { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); });
  }

  // ---------- 办公室聊天栏（右侧窄栏，内容在 chat.js，按需加载；这里只管版面：展开 / 收起 + 记住每个人的选择） ----------
  // 展开 = 办公室整体往左让出位置；收起 = 办公室回到原位，只剩右上角一个小按钮。状态按用户记在 localStorage（lw_chat:<用户 id>），
  // 第一次（没记过）：宽屏（≥ 1100px）默认展开，窄一点默认收起。手机（≤ 760px）是底部抽屉：每次进来都是关着的，也不记。
  const NEED_CHAT = () => (window.Chat ? Promise.resolve() : need('/js/chat.js'));
  const narrowScreen = () => !!(window.matchMedia && matchMedia('(max-width:760px)').matches);
  const chatKey = () => 'lw_chat:' + (state.me ? state.me.id : 0);
  let chatOpen = false, chatOn = false, chatReady = false;
  // 展开 / 收起聊天栏的动画（FLIP）：版面一步切到最终状态，再用 translate / scale 把办公室和浮动控件从「旧位置」滑到「新位置」。
  // 只动合成层属性，不再逐帧改 padding / width / left / right（那样每一帧都要整页重排，低端手机会卡）。
  // 办公室是缩放 + 平移（SVG 等比缩放，所以画面不会变形）；不支持 translate/scale 属性或「减少动态」时，直接一步到位。
  let flipT = 0;
  function chatFlip(mutate) {
    const ok = !narrowScreen() && !reducedMotion() && window.CSS && CSS.supports && CSS.supports('translate', '1px') && CSS.supports('scale', '1');
    const stage = $('#officeView'), wrap = $('.office-wrap');
    const svg = [$('#office'), $('#deskView')].find(e => e && !e.hidden && e.getClientRects().length);
    if (!ok || !stage || stage.hidden || !wrap || !svg || !stage.getClientRects().length) return mutate();
    const els = ['#viewCtl', '#zoomCtl', '#voiceDock', '#legend', '#trialBar'].map(sel => $(sel)).filter(e => e && e.getClientRects().length);
    const before = els.map(e => e.getBoundingClientRect()), m0 = svg.getScreenCTM();
    clearTimeout(flipT);
    [wrap, ...els].forEach(e => { e.style.transition = 'none'; e.style.translate = ''; e.style.scale = ''; });
    mutate();
    const m1 = svg.getScreenCTM(), w1 = wrap.getBoundingClientRect(), moved = [];
    if (m0 && m1 && m1.a > 0) {
      const sc = m0.a / m1.a, tx = m0.e - m1.e * sc - w1.left * (1 - sc), ty = m0.f - m1.f * sc - w1.top * (1 - sc);
      if (Math.abs(sc - 1) > 0.002 || Math.abs(tx) > 0.5 || Math.abs(ty) > 0.5) { wrap.style.transformOrigin = '0 0'; wrap.style.translate = `${tx}px ${ty}px`; wrap.style.scale = String(sc); moved.push(wrap); }
    }
    els.forEach((e, i) => {
      const r = e.getBoundingClientRect(), dx = before[i].left - r.left, dy = before[i].top - r.top;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) { e.style.translate = `${dx}px ${dy}px`; moved.push(e); }
    });
    void stage.offsetWidth; // 把「旧位置」这一帧定下来，下面清掉才会滑过去
    const tr = 'translate .24s var(--ease-out), scale .24s var(--ease-out)';
    moved.forEach(e => { e.style.transition = tr; e.style.translate = ''; e.style.scale = ''; });
    flipT = setTimeout(() => [wrap, ...els].forEach(e => { e.style.transition = ''; e.style.transformOrigin = ''; e.style.translate = ''; e.style.scale = ''; }), 300);
  }
  function chatSetOpen(open, save) {
    chatOpen = !!open && chatOn;
    const apply = () => { $('#officeView').classList.toggle('chat-open', chatOpen); document.body.classList.toggle('chat-open', chatOpen); scheduleBottom(); setTimeout(scheduleBottom, 420); };
    if (save) chatFlip(apply); else apply();
    const tab = $('#chatTab'), tip = I18N.t(chatOpen ? '收起聊天' : '打开聊天'); tab.setAttribute('aria-expanded', String(chatOpen)); tab.title = tip; tab.setAttribute('aria-label', tip);
    if (save && chatOn && !narrowScreen()) { try { localStorage.setItem(chatKey(), chatOpen ? '1' : '0'); } catch (e) { /* 隐私模式 */ } }
    if (window.Chat && chatReady) Chat.setOpen(chatOpen);
    clearTimeout(moodResizeT); moodResizeT = setTimeout(moodMount, 280); // 房间宽度变了：今日状态对话框按新的画面大小重新量
  }
  function chatDefault() {
    if (narrowScreen()) return false;
    let v = null; try { v = localStorage.getItem(chatKey()); } catch (e) { /* */ }
    return v == null ? innerWidth >= 1100 : v === '1';
  }
  function chatSetup() {
    const o = state.office || {}, want = !!o.role && o.role !== 'viewer'; // 成员 / 管理员 / 体验办公室；旁观的人看不到聊天
    const changed = want !== chatOn; chatOn = want;
    $('#chatCol').hidden = $('#chatTab').hidden = !chatOn;
    if (!chatOn) { chatReady = false; return chatSetOpen(false); }
    if (changed) chatSetOpen(chatDefault());
    if (!chatReady && !chatInit) chatInit = NEED_CHAT().then(() => {
      chatInit = null; if (!chatOn) return;
      Chat.init({ api: oapi, me: state.me.id, trial: !!(state.office && state.office.trial), toast }); chatReady = true; Chat.setOpen(chatOpen);
    }, () => { chatInit = null; });
  }
  let chatInit = null;
  $('#chatTab').onclick = () => { chatSetOpen(!chatOpen, true); };
  $('#chatClose').onclick = () => chatSetOpen(false, true);
  if (window.matchMedia) { try { matchMedia('(max-width:760px)').addEventListener('change', () => { if (chatOn) chatSetOpen(chatDefault()); }); } catch (e) { /* 老浏览器 */ } }

  // ---------- 实时（SSE） ----------
  // 断线重连：浏览器的 EventSource 遇到网络错误会自己按 retry（3 秒）重连；但服务器重启时如果
  // Nginx 先回了 502，EventSource 会彻底放弃（readyState=CLOSED），这里补上自己重连（2→15 秒退避）。
  // 重连成功后 hello 会带回最新的在线 / 活动 / 语音快照，并顺手刷新一次办公室数据，不用刷新页面
  let es = null, officeReload = null, liveRetryT = 0, liveRetryMs = 2000, liveLostT = 0, liveLostShown = false, liveHellos = 0;
  function liveLost() {
    if (liveLostT || liveLostShown) return;
    liveLostT = setTimeout(() => { liveLostT = 0; liveLostShown = true; toast('实时连接已断开，正在重连…'); }, 4000);
  }
  function connectLive() {
    if (es) es.close();
    clearTimeout(liveRetryT); liveRetryT = 0;
    if (!window.EventSource) return;
    const me = es = new EventSource(`/api/o/${SLUG}/events`);
    es.onerror = () => {
      if (es !== me) return;
      liveLost();
      if (me.readyState === 2 && !liveRetryT) { liveRetryT = setTimeout(connectLive, liveRetryMs); liveRetryMs = Math.min(15000, liveRetryMs * 1.6); }
    };
    es.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.now) { People.syncClock(m.now); musicOff = m.now - Date.now(); }
      // 背景音乐：有人切歌 / 暂停 / 重连（hello 里带当前状态）→ 对齐；网站管理员关掉 / 打开音乐 → 立即隐藏 / 重新加载
      if ((m.type === 'music' || (m.type === 'hello' && m.music)) && state.music) { state.music.state = m.music; if (window.Music) Music.update(); }
      if (m.type === 'config' && m.config) {
        const was = !!state.config.musicEnabled; state.config = Object.assign({}, state.config, m.config);
        if (was && !state.config.musicEnabled) { state.music = null; if (window.Music) Music.stop(); renderViewCtl(); }
        else if (!was && state.config.musicEnabled) { clearTimeout(officeReload); officeReload = setTimeout(() => load(false), 250); }
      }
      if (m.type === 'foos') { NEED_FOOS().then(() => Foos.onMessage(m, foosCtx()), () => {}); return; }
      if (m.type === 'chat') { if (window.Chat && chatReady) Chat.onMessage(m.msg); return; }
      if (m.type === 'farm') {
        if (!state.farm) state.farm = { plots: m.plots || [], crops: [], seeds: {} };
        else if (m.plots) state.farm.plots = m.plots;
        if (s3dMounted && window.Scene3D) {
          Scene3D.update({ state, farm: state.farm, skin: skinOf(), hour: clock(), clockOff: musicOff });
          if (m.uid && (!state.me || m.uid !== state.me.id) && m.plotId && m.action) {
            Scene3D.triggerAction(m.uid, m.action, m.plotId);
          }
        }
        if (farmPopPlotId) renderFarmPop(farmPopPlotId);
        scheduleFarmTick();
        // 别人摘了我成熟的菜：成本 + 一半收益到账，立即更新积分并提示
        if (m.action === 'harvest' && m.harvestedByOther && state.me && m.planterId === state.me.id && m.uid !== state.me.id) {
          if (typeof m.planterBalance === 'number') state.me.points = m.planterBalance;
          renderTop();
          const bal = $('#shopBal'); if (bal) bal.textContent = state.me.points;
          toast(`${m.pickerName || '同事'} 摘了你成熟的${m.cropName || '菜'}，成本+一半收益共 +${m.planterEarned} 积分已到账`);
        }
        return;
      }
      if (m.type === 'hello') {
        if (m.cid) { liveCid = m.cid; if (window.Foos) Foos.onHello(m.cid, foosCtx()); }
        liveRetryMs = 2000; clearTimeout(liveLostT); liveLostT = 0;
        if (liveHellos++) { clearTimeout(officeReload); officeReload = setTimeout(() => load(false), 250); if (window.Chat && chatReady) Chat.resync(); }
        // 语音会自己弹「语音已重新连接」，就不再重复提示
        if (liveLostShown) { liveLostShown = false; if (!Voice.joined) toast('已重新连接'); }
      }
      if (m.type === 'hello' || /^(voice|vstate|rtc|voice-kicked)$/.test(m.type)) Voice.onMessage(m);
      // 被移出：马上换到自己的另一个办公室（没有就体验办公室 / 大厅），到了再弹提示；自己点「退出」时不提示
      if (m.type === 'removed') { es.close(); Voice.leave(); if (quitting) return; if (localStorage.getItem('lw_last') === SLUG) localStorage.removeItem('lw_last'); try { sessionStorage.setItem('lw_removed', JSON.stringify({ name: state.office ? state.office.name : '', msg: m.reason || '', note: m.note || '' })); } catch { /* */ } location.replace('/'); return; }
      if (m.type === 'banned') { es.close(); Voice.leave(); UI.alert({ title: m.type === 'banned' ? '账号已被封禁' : '你已被移出办公室', body: m.reason || (m.type === 'banned' ? '你的账号已被封禁' : '你已被移出这个办公室'), danger: true }).then(() => { location.href = '/'; }); return; }
      const L = state.live || (state.live = { activities: {}, statuses: {}, online: [] });
      if (m.type === 'hello') { Object.assign(L, { activities: m.activities || {}, statuses: m.statuses || {}, online: m.online || [], site: m.site }); if (m.moods) { L.moods = m.moods; moodMount(); } People.setLive(L); updateOnline(); }
      else if (m.type === 'moods') { L.moods = m.moods || []; moodMount(); }
      else if (m.type === 'site') { L.site = m.online; updateOnline(); }
      else if (m.type === 'activity') { if (m.activity) L.activities[m.uid] = m.activity; else delete L.activities[m.uid]; People.applyActivity(m.uid, m.activity); Voice.refreshZones(); }
      else if (m.type === 'status') { L.statuses[m.uid] = m.status; People.setStatus(m.uid, m.status); }
      else if (m.type === 'presence') { L.online = m.online || []; People.setOnline(L.online); updateOnline(); }
      if (/^(hello|activity|status|presence)$/.test(m.type)) { deskRefresh(); if (s3dMounted && window.Scene3D) Scene3D.update({ state, farm: state.farm, skin: skinOf(), hour: clock(), clockOff: musicOff }); }
      else if (m.type === 'wave') {
        const from = nameOf(m.from);
        if (!(state.me && m.from === state.me.id)) People.wave(m.to, from); if (s3dMounted && window.Scene3D && m.from) Scene3D.triggerWave(m.from);
        if (state.me && m.to === state.me.id) toast(`${from} 向你打了个招呼 👋`);
      } else if (m.type === 'office') { clearTimeout(officeReload); officeReload = setTimeout(() => load(false), 250); }
    };
  }

  // 体验办公室：只连一条「在场」通道——自己计入全站在线人数、收到人数变化；不收也不发任何办公室数据
  let tes = null, tesMs = 2000;
  function connectTrialLive() {
    if (tes) tes.close();
    if (!window.EventSource) return;
    const me = tes = new EventSource('/api/o/trial/events');
    me.onerror = () => { if (tes === me && me.readyState === 2) { setTimeout(() => { if (tes === me) connectTrialLive(); }, tesMs); tesMs = Math.min(15000, tesMs * 1.6); } };
    me.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.type === 'hello') tesMs = 2000;
      if ((m.type === 'hello' || m.type === 'site') && state.live) { const n = m.type === 'site' ? m.online : m.site; if (Number.isFinite(n)) { state.live.site = n; updateOnline(); } }
      else if (m.type === 'config' && m.config) state.config = Object.assign({}, state.config, m.config);
      else if (m.type === 'banned') { me.close(); tes = null; UI.alert({ title: '账号已被封禁', body: m.reason || '你的账号已被封禁', danger: true }).then(() => { location.href = '/'; }); }
    };
  }

  // ---------- 办公室设置（管理员） ----------
  async function officeSettings() {
    try { await NEED_LOGO(); } catch (err) { return toast(err.message); }
    const o = state.office;
    let n = o.deskCount, sceneId = o.sceneId, style = (o.logo && o.logo.style) || 'acrylic';
    let processed = null, srcImg = null, srcOpaque = false;
    const STY = { acrylic: '亚克力', wood: '木质', glow: '发光' };
    modal(`<h3>办公室设置</h3><p class="desc">只影响「${esc(o.name)}」。调小工位数时，多出来的工位上的同事会被请回“未入座”。</p>
      <div class="os-sec"><div class="os-lb">办公室名称</div><input class="input" id="osName" maxlength="24" value="${esc(o.name)}" style="max-width:320px"></div>
      <div class="os-sec"><div class="os-lb">邀请权限</div><label class="check"><input type="checkbox" id="osInvAdm" ${o.inviteAdminOnly ? 'checked' : ''}>仅管理员可邀请（勾选后普通成员看不到邀请码和邀请链接）</label></div>
      <div class="os-sec"><div class="os-lb">加入方式</div><div class="switch-box">
        <label class="switch-row"><span class="tx"><b>允许陌生人加入</b><small>开启后这是一个公开办公室：任何登录用户都能在广场「所有办公室」里直接加入，不用审批；成员数达到工位数时显示「已满」</small></span><span class="switch"><input type="checkbox" id="osOpen" ${o.openJoin ? 'checked' : ''}><i></i></span></label>
      </div></div>
      <div class="os-sec"><div class="os-lb">公开给其他人旁观</div><div class="switch-box">
        <label class="switch-row"><span class="tx"><b>场景公开</b><small>所有登录用户都能看到办公室的布置、工位和谁在线（只读，不能互动或加入语音）</small></span><span class="switch"><input type="checkbox" id="osScenePub" ${o.scenePublic ? 'checked' : ''}><i></i></span></label>
        <label class="switch-row"><span class="tx"><b>工作内容公开</b><small>所有登录用户都能查看这里的工作进度（标为「仅自己看到」的任务显示为 ****）</small></span><span class="switch"><input type="checkbox" id="osWorkPub" ${o.workPublic ? 'checked' : ''}><i></i></span></label>
      </div></div>
      <div class="os-sec"><div class="os-lb">今日状态</div><div class="switch-box">
        <label class="switch-row"><span class="tx"><b>展示今日状态</b><small>在左墙顶上滚动显示大家今天写的一句状态（每天零点清空）；关掉后不显示，成员也不能写</small></span><span class="switch"><input type="checkbox" id="osMoods" ${o.showMoods !== false ? 'checked' : ''}><i></i></span></label>
</div></div>
      <div class="os-sec"><div class="os-lb">工位数量</div><div class="seg" id="osN">${SEATS.map(i => `<button data-n="${i}">${i}</button>`).join('')}</div></div>
      <div class="os-sec"><div class="os-lb">场景风格</div><div class="scene-pick" id="osScenes"></div></div>
      <div class="os-sec"><div class="os-lb">Logo 墙</div>
        <div class="logo-edit">
          <div class="logo-left">
            <label class="btn light sm file-btn">选择图片<input type="file" id="osFile" accept="image/png,image/jpeg,image/svg+xml,image/webp" hidden></label>
            <span class="hint">PNG / JPG / SVG / WebP，≤ 2MB；会自动裁掉空白边并适配铭牌</span>
            <label class="check"><input type="checkbox" id="osWhite">去除白色背景（白底 JPG 推荐勾选）</label>
            <div class="seg sm" id="osStyle">${Object.entries(STY).map(([k, v]) => `<button data-sty="${k}">${v}</button>`).join('')}</div>
            <div class="checker"><canvas id="osCanvas" width="900" height="300"></canvas><span id="osCanvasTip">${o.logo && o.logo.ver ? '当前 Logo 已上传，选择新图片可替换' : '还没有上传 Logo，墙上默认挂 Lemon Workspace 品牌牌匾'}</span></div>
          </div>
          <div class="logo-prev"><svg id="osPrev" xmlns="http://www.w3.org/2000/svg"></svg><div class="hint" style="text-align:center">墙面效果预览</div></div>
        </div>
      </div>
      <div class="err" id="osErr"></div>
      <div class="modal-foot">${o.logo && o.logo.ver ? '<button class="btn danger sm" id="osDelLogo">移除 Logo</button>' : ''}<span class="spacer"></span><button class="btn light" id="osCancel">取消</button><button class="btn" id="osSave">保存设置</button></div>`, {
      wide: true,
      onMount(m, close) {
        const canvas = m.querySelector('#osCanvas');
        const drawScenes = () => {
          m.querySelectorAll('#osN button').forEach(b => b.classList.toggle('on', Number(b.dataset.n) === n));
          const list = Scenes.forSeats(n);
          if (!list.some(s => s.id === sceneId)) sceneId = list[0].id;
          const box = m.querySelector('#osScenes');
          box.innerHTML = scenePickHtml(list, sceneId);
          drawThumbs(box, { siteName: state.config.siteName, logo: o.logo, view: 'iso' });
          drawPreview();
        };
        const drawPreview = () => {
          m.querySelectorAll('#osStyle button').forEach(b => b.classList.toggle('on', b.dataset.sty === style));
          const svg = m.querySelector('#osPrev');
          const logo = processed ? { src: processed, style } : o.logo && o.logo.url ? { url: o.logo.url, style } : { style };
          Office.thumb(svg, sceneId, { siteName: state.config.siteName, logo });
          zoomTo(svg, svg.querySelector('.plaque'), 1.9);
        };
        m.querySelector('#osN').onclick = e => { const b = e.target.closest('[data-n]'); if (b) { n = Number(b.dataset.n); drawScenes(); } };
        m.querySelector('#osScenes').onclick = e => { const b = e.target.closest('[data-sc]'); if (b) { sceneId = b.dataset.sc; m.querySelectorAll('#osScenes .sc').forEach(x => x.classList.toggle('on', x === b)); drawPreview(); } };
        m.querySelector('#osStyle').onclick = e => { const b = e.target.closest('[data-sty]'); if (b) { style = b.dataset.sty; drawPreview(); } };
        const reprocess = () => { if (!srcImg) return; processed = LogoProc.process(srcImg, canvas, { removeWhite: m.querySelector('#osWhite').checked, opaque: srcOpaque }); m.querySelector('#osCanvasTip').textContent = ''; drawPreview(); };
        m.querySelector('#osWhite').onchange = reprocess;
        m.querySelector('#osFile').onchange = async e => {
          const f = e.target.files[0]; m.querySelector('#osErr').textContent = ''; if (!f) return;
          try {
            const r = await LogoProc.load(f);
            srcImg = r.img; srcOpaque = r.opaque;
            m.querySelector('#osWhite').checked = r.opaque && r.whiteBg;
            reprocess();
          } catch (err) { m.querySelector('#osErr').textContent = err.message; }
        };
        m.querySelector('#osCancel').onclick = close;
        const del = m.querySelector('#osDelLogo');
        if (del) del.onclick = async () => { if (!(await UI.confirm({ title: '移除 Logo', body: '移除后墙上会挂默认的品牌牌匾，确定吗？', okText: '移除', danger: true }))) return; await oapi('/logo', { method: 'DELETE' }); close(); toast('已移除 Logo'); load(false); };
        m.querySelector('#osSave').onclick = async () => {
          const err = m.querySelector('#osErr'); err.textContent = '';
          // 从 12 人布局换小：服务端把 9–12 号的同事挪到空位（坐不下会直接报错），不会有人被请离
          const kicked = o.deskCount > 8 ? [] : state.desks.filter(d => d.user && d.id > n).map(d => UI.full(d.user));
          if (kicked.length && !(await UI.confirm({ title: '减少工位', body: `工位减到 ${n} 个后，${kicked.join('、')} 会被请回“未入座”，确定吗？`, okText: '确定减少', danger: true }))) return;
          try {
            await oapi('/settings', { method: 'PUT', body: { name: m.querySelector('#osName').value, deskCount: n, sceneId, logoStyle: style, inviteAdminOnly: m.querySelector('#osInvAdm').checked, scenePublic: m.querySelector('#osScenePub').checked, workPublic: m.querySelector('#osWorkPub').checked, openJoin: m.querySelector('#osOpen').checked, showMoods: m.querySelector('#osMoods').checked } });
            if (processed) await oapi('/logo', { body: { dataUrl: LogoProc.toUpload(canvas), style } });
            close(); toast('办公室设置已保存'); load(false);
          } catch (e2) { err.textContent = e2.message; }
        };
        drawScenes();
      },
    });
  }
  // 把 svg 的 viewBox 放大到某个元素周围
  // 场景选择卡片：每个布局斜视 / 正面都能看（视角是个人设置），所以不再按视角分；
  // 有宽桌的人数（8 / 12 人）按风格分组，每组一张窄桌 + 一张宽桌；其他人数照旧平铺
  const SEATS = [...new Set(Scenes.SCENES.map(s => s.seats))].sort((a, b) => a - b); // 可选工位数：1–8、12
  const DESK_LB = s => Scenes.isWide(s) ? ['宽桌', '桌子 3 × 3 m'] : ['窄桌', '桌子 3 × 1.5 m'];
  // 缩略图一律用斜视（iso）画，不管场景默认视角是什么（调用方给 Office.thumb 传 view: 'iso'）
  // 场景缩略图：选中的那张马上画，其余按帧分批画（一次画完 20 多张会卡住主线程两三百毫秒，弹窗出来得慢）
  function drawThumbs(box, opts) {
    const tok = box.__thumbs = (box.__thumbs || 0) + 1;
    const all = [...box.querySelectorAll('.sc')], rest = all.filter(b => !b.classList.contains('on'));
    const draw = b => Office.thumb(b.querySelector('svg'), b.dataset.sc, opts);
    all.filter(b => b.classList.contains('on')).forEach(draw);
    const step = () => {
      if (box.__thumbs !== tok) return;
      const t0 = performance.now();
      while (rest.length && performance.now() - t0 < 12) draw(rest.shift());
      if (rest.length) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function scenePickHtml(list, sceneId) {
    const card = (s, lb, sub) => `<button class="sc ${s.id === sceneId ? 'on' : ''}" data-sc="${s.id}" data-desk="${Scenes.isWide(s) ? 'wide' : 'narrow'}"><svg xmlns="http://www.w3.org/2000/svg"></svg><span>${esc(lb)}<small>${esc(sub)}</small></span></button>`;
    const G = Scenes.styleGroups(list);
    if (!G) return list.map(s => card(s, s.name, `${Scenes.THEMES[s.theme].name}风格 · ${s.seats} 个工位`)).join('');
    return G.map(g => `<div class="sc-group">${esc(g.name)}</div>` + [g.narrow, g.wide].filter(Boolean).map(s => card(s, ...DESK_LB(s))).join('')).join('');
  }
  function zoomTo(svg, el, k) {
    if (!el) return;
    const vb = svg.viewBox.baseVal, sr = svg.getBoundingClientRect(), er = el.getBoundingClientRect();
    if (!sr.width || !er.width) return;
    const sc = Math.max(vb.width / sr.width, vb.height / sr.height);
    const ox = vb.x + (vb.width - sr.width * sc) / 2, oy = vb.y + (vb.height - sr.height * sc) / 2;
    const cx = ox + (er.left - sr.left + er.width / 2) * sc, cy = oy + (er.top - sr.top + er.height / 2) * sc;
    const w = er.width * sc * k * 1.25, h = w * (sr.height / sr.width);
    svg.setAttribute('viewBox', `${cx - w / 2} ${cy - h / 2 + h * 0.12} ${w} ${h}`);
  }

  // ---------- 登录 / 注册 ----------
  function avatarPicker(sel) {
    return `<div class="avatars">${Icons.avatarKeys.map(k => `<button type="button" data-av="${k}" class="${k === sel ? 'on' : ''}"><img loading="lazy" decoding="async" src="${av(k)}" alt=""></button>`).join('')}</div>`;
  }
  // 未登录时的语言切换（中文 / English 用各自的原文显示，不翻译）
  // 地址里的 ?lang= 优先级最高（给搜索引擎和分享链接用），切换语言后刷新时要把它去掉，否则还是原来的语言
  function reloadLang() { const u = new URL(location.href); if (!u.searchParams.has('lang')) return location.reload(); u.searchParams.delete('lang'); location.replace(u.href); }
  const langSwitch = () => `<div class="auth-lang" translate="no">${[['zh', '中文'], ['en', 'English']].map(([k, l]) => `<a href="?lang=${k}" hreflang="${k === 'zh' ? 'zh-CN' : 'en'}" data-setlang="${k}" class="${I18N.lang === k ? 'on' : ''}">${l}</a>`).join('·')}</div>`;
  document.addEventListener('click', e => { const a = e.target.closest('[data-setlang]'); if (!a) return; e.preventDefault();
    if (I18N.setPref(a.dataset.setlang)) reloadLang(); });
  function authModal(mode = 'login', hint) {
    let avatar = Icons.avatarKeys[Math.floor(Math.random() * Icons.avatarKeys.length)];
    const draw = () => `
      <img class="auth-logo" src="/brand/lemon-workspace-horizontal.svg" alt="Lemon Workspace">
      <h3>${mode === 'login' ? '欢迎回来' : '创建账号'}</h3>
      <p class="desc">${esc(hint || (mode === 'login' ? '登录后认领工位、记录今天的工作。' : `注册即送 ${state.config.signupPoints || 0} 积分，每天登录还能再领。`))}</p>
      <div class="tabs"><button data-mode="login" class="${mode === 'login' ? 'on' : ''}">登录</button><button data-mode="register" class="${mode === 'register' ? 'on' : ''}">注册</button></div>
      <form id="authForm">
        <div class="field"><label>用户名</label><input class="input" name="username" autocomplete="username" maxlength="16" required></div>
        <div class="field"><label>密码</label><input class="input" name="password" type="password" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" required></div>
        ${mode === 'register' ? '<div class="field"><label>邮箱 <small style="color:var(--muted)">用于找回密码，不会公开</small></label><input class="input" name="email" type="email" autocomplete="email" maxlength="254" placeholder="name@example.com" required></div>' : ''}
        ${mode === 'login' ? '<div class="auth-aux"><a class="linkish" href="/forgot" id="forgotLink">忘记密码？</a></div>' : ''}
        ${mode === 'register' ? `<div class="field"><label>选择头像</label>${avatarPicker(avatar)}</div>
        <label class="check agree"><input type="checkbox" id="agree"><span>我已阅读并同意 <a href="/terms" target="_blank">《用户协议》</a>和<a href="/privacy" target="_blank">《隐私政策》</a></span></label>` : ''}
        <div class="err" id="authErr"></div>
        <button class="btn block" type="submit">${mode === 'login' ? '登录' : '注册并进入'}</button>
      </form>${langSwitch()}`;
    modal(draw(), {
      onMount(m, close) {
        const bind = () => {
          m.querySelectorAll('[data-mode]').forEach(b => (b.onclick = () => { mode = b.dataset.mode; m.innerHTML = '<button class="close">×</button>' + draw(); m.querySelector('.close').onclick = close; bind(); }));
          m.querySelectorAll('[data-av]').forEach(b => (b.onclick = () => { avatar = b.dataset.av; m.querySelectorAll('[data-av]').forEach(x => x.classList.toggle('on', x === b)); }));
          m.querySelector('#authForm').onsubmit = async e => {
            e.preventDefault();
            const f = new FormData(e.target), ag = m.querySelector('#agree');
            if (ag && !ag.checked) { m.querySelector('#authErr').textContent = '请先阅读并勾选同意《用户协议》和《隐私政策》'; return; }
            try {
              const r = await api(`/api/${mode}`, { body: { username: f.get('username'), password: f.get('password'), email: mode === 'register' ? String(f.get('email') || '').trim() : undefined, avatar, agree: mode === 'register' ? true : undefined } });
              state.me = r.me; close(); sessionStorage.setItem('lw_welcome', mode);
              if (JOIN) sessionStorage.setItem('lw_autojoin', JOIN);
              location.reload();
            } catch (err) { m.querySelector('#authErr').textContent = err.message; }
          };
        };
        bind();
      },
    });
  }
  // ---------- 邮箱（用于找回密码） ----------
  function nickModal() {
    const me = state.me;
    modal(`<h3>修改昵称</h3><p class="desc">昵称会显示在工位、甘特图和成员列表里，可以和别人重复；登录仍使用用户名。留空保存即清除昵称，24 小时内最多修改 5 次。</p>
      <div class="field"><label>昵称</label><input class="input" id="nkIn" maxlength="32" autocomplete="off" placeholder="1-16 位中英文、数字、下划线、短横线" value="${esc(me.nickname || '')}" translate="no"></div>
      <label class="switch-row" style="border:0;padding:4px 0 2px"><span class="tx"><b>显示昵称</b><small>打开后，其他人在工位、甘特图、成员列表等地方看到的是你的昵称</small></span><span class="switch"><input type="checkbox" id="nkShow" ${me.showNick || !me.nickname ? 'checked' : ''}><i></i></span></label>
      <div class="err" id="nkErr"></div>
      <div class="modal-foot"><button class="btn light" id="nkCancel">取消</button><button class="btn" id="nkSave">保存</button></div>`, {
      onMount(m, close) {
        const inp = m.querySelector('#nkIn'); setTimeout(() => { inp.focus(); inp.select(); }, 50);
        m.querySelector('#nkCancel').onclick = close;
        const save = async () => {
          const err = m.querySelector('#nkErr'); err.textContent = '';
          try {
            const r = await api('/api/me/nick', { method: 'PUT', body: { nickname: inp.value, show: m.querySelector('#nkShow').checked } });
            state.me = r.me; close(); renderTop(); toast(r.me.nickname ? '昵称已保存' : '已清除昵称');
            if (state.office) load(false);
          } catch (e) { err.textContent = e.message; }
        };
        m.querySelector('#nkSave').onclick = save;
        m.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
      },
    });
  }
  function emailModal() {
    const had = !!state.me.email;
    modal(`<h3>${had ? '修改邮箱' : '填写邮箱'}</h3><p class="desc">邮箱只用于找回密码，不会公开给其他人。</p>
      <div class="field"><label>邮箱</label><input class="input" id="emIn" type="email" autocomplete="email" maxlength="254" placeholder="name@example.com" value="${esc(state.me.email || '')}" translate="no"></div>
      ${had ? '<div class="field"><label>当前密码</label><input class="input" id="emPw" type="password" autocomplete="current-password"></div>' : ''}
      <div class="err" id="emErr"></div>
      <div class="modal-foot"><button class="btn light" id="emCancel">取消</button><button class="btn" id="emSave">保存</button></div>`, {
      onMount(m, close) {
        const inp = m.querySelector('#emIn'); setTimeout(() => inp.focus(), 50);
        m.querySelector('#emCancel').onclick = close;
        const save = async () => {
          const err = m.querySelector('#emErr'); err.textContent = '';
          try {
            const r = await api('/api/me/email', { method: 'PUT', body: { email: inp.value.trim(), password: had ? m.querySelector('#emPw').value : undefined } });
            state.me = r.me; close(); toast('邮箱已保存'); const n = $('#mailNudge'); n && n.remove();
          } catch (e) { err.textContent = e.message; }
        };
        m.querySelector('#emSave').onclick = save;
        m.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
      },
    });
  }
  // 老账号没有邮箱：右上角轻提示（不打断操作；「稍后」后 7 天内不再出现）
  function mailNudge() {
    const me = state.me; if (!me || me.email || $('#mailNudge')) return;
    const k = 'lw_mailnudge_' + me.id, t = +localStorage.getItem(k) || 0;
    if (Date.now() - t < 7 * 864e5) return;
    const d = document.createElement('div'); d.className = 'mail-nudge'; d.id = 'mailNudge';
    d.innerHTML = '<div><p>补充一个邮箱，忘记密码时可以用它找回。</p><button class="btn sm" data-go>填写邮箱</button> <button class="btn sm light" data-later>稍后</button></div><button class="x" data-later aria-label="关闭">×</button>';
    d.onclick = e => {
      if (e.target.closest('[data-go]')) { d.remove(); emailModal(); }
      else if (e.target.closest('[data-later]')) { localStorage.setItem(k, Date.now()); d.remove(); }
    };
    setTimeout(() => { if (!$('#mailNudge')) document.body.appendChild(d); }, 1200);
  }
  // 头像：上传自己的照片（浏览器里裁剪、压缩成 256×256），或者选一个预设形象（预设决定衣服颜色和背影）
  const NEED_PHOTO = () => (window.PhotoCrop ? Promise.resolve() : need('/js/photo.js'));
  function avatarModal() {
    let sel = state.me.avatar;
    const ph = Icons.photoUrl(state.me.photo);
    modal(`<h3>更换头像</h3>
      <div class="ph-row"><img class="ph-cur" src="${av(state.me)}" alt=""><div class="ph-act">
        <button class="btn sm" id="phUp">${ph ? '换一张照片' : '上传照片'}</button>${ph ? '<a href="javascript:" id="phDel">移除照片</a>' : ''}
        <small>JPG / PNG / WebP，会裁成方形</small></div><input type="file" id="phFile" accept="image/jpeg,image/png,image/webp" hidden></div>
      <p class="desc" style="margin:14px 0 8px">${ph ? '形象（决定衣服颜色和背影）' : '或者选一个形象'}</p>${avatarPicker(sel)}<div class="modal-foot"><button class="btn" id="saveAv">保存</button></div>`, {
      onMount(m, close) {
        m.querySelectorAll('[data-av]').forEach(b => (b.onclick = () => { sel = b.dataset.av; m.querySelectorAll('[data-av]').forEach(x => x.classList.toggle('on', x === b)); }));
        m.querySelector('#saveAv').onclick = async () => { await api('/api/me/avatar', { method: 'PUT', body: { avatar: sel } }); close(); load(); };
        const file = m.querySelector('#phFile');
        m.querySelector('#phUp').onclick = () => { NEED_PHOTO().catch(() => {}); file.click(); };
        file.onchange = async () => {
          const f = file.files && file.files[0]; if (!f) return;
          close();
          try { await NEED_PHOTO(); } catch { return toast('脚本加载失败，请检查网络后重试'); }
          setTimeout(() => photoCropModal(f), 220);
        };
        const del = m.querySelector('#phDel');
        if (del) del.onclick = async () => {
          if (!(await UI.confirm({ title: '移除照片', body: '移除后恢复成预设形象。', okText: '移除' }))) return;
          try { const r = await api('/api/me/photo', { method: 'DELETE' }); state.me = r.me; close(); toast('已移除照片'); load(); } catch (e) { toast(e.message); }
        };
      },
    });
  }
  function photoCropModal(file) {
    modal(`<h3>调整照片</h3><p class="desc">拖动照片、滚轮或滑块缩放，把脸放进圆圈里。</p><div class="crop-box"></div>
      <input type="range" class="crop-zoom" min="100" max="400" value="100" aria-label="缩放"><div class="err" id="cropErr"></div>
      <div class="modal-foot"><button class="btn light" id="cropCancel">取消</button><button class="btn" id="cropOk" disabled>使用这张</button></div>`, {
      async onMount(m, close) {
        const err = m.querySelector('#cropErr'), ok = m.querySelector('#cropOk');
        m.querySelector('#cropCancel').onclick = close;
        let c;
        try { c = await PhotoCrop.mount(m.querySelector('.crop-box'), m.querySelector('.crop-zoom'), file); ok.disabled = false; }
        catch { err.textContent = '无法读取这张图片，换一张试试'; return; }
        ok.onclick = async () => {
          ok.disabled = true; err.textContent = '';
          try {
            const blob = await c.export();
            const res = await fetch('/api/me/photo', { method: 'PUT', headers: { 'Content-Type': blob.type }, body: blob, credentials: 'same-origin' });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || '请求失败');
            state.me = data.me; close(); toast('头像已更新'); load();
          } catch (e) { err.textContent = e.message; ok.disabled = false; }
        };
      },
    });
  }

  // ---------- 积分 ----------
  async function checkin() {
    try {
      const r = await api('/api/checkin', { method: 'POST' });
      state.me = r.me; renderTop();
      toast(r.bonus ? `+${r.gained} 积分（含连续 ${r.streak} 天奖励 +${r.bonus}）` : `+${r.gained} 积分，今天也要好好工作`);
    } catch (e) { toast(e.message); }
  }
  async function pointsModal() {
    const r = await api('/api/points/logs');
    const fmt = s => s.replace('T', ' ').slice(5, 16);
    modal(`<h3>我的积分</h3><p class="desc">积分可在装饰商店兑换工位装饰物。</p>
      <div class="pt-hero"><div><div class="l">当前余额</div><div class="n">${r.balance}</div></div>
        <div style="text-align:right"><div class="l">连续登录</div><div style="font-size:18px;font-weight:600">${state.me.streak} 天</div></div></div>
      <div class="list">${r.logs.length ? r.logs.map(l => `<div class="li"><span class="ty ${l.type}">${TYPE[l.type] || l.type}</span><span class="nt">${esc(l.note)}</span>
        <span class="dl ${l.delta > 0 ? 'plus' : 'minus'}">${l.delta > 0 ? '+' : ''}${l.delta}</span><span class="tm">${fmt(utc(l.created_at))}</span></div>`).join('') : '<div class="empty-note">还没有积分记录</div>'}</div>
      <div class="modal-foot"><button class="btn light" id="toRecharge">充值积分</button></div>`, {
      onMount(m, close) { m.querySelector('#toRecharge').onclick = () => { close(); setTimeout(rechargeModal, 220); }; },
    });
  }
  // SQLite datetime('now') 是 UTC，转成本地时间显示
  function utc(s) { const d = new Date(s.replace(' ', 'T') + 'Z'); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; }

  // ---------- 商店 ----------
  async function shopModal(startCat) {
    let cat = typeof startCat === 'string' && CAT[startCat] ? startCat : 'facility';
    const DESC = {
      facility: () => `公共设施只属于「${state.office.name}」，每件只需一人购买，本办公室的同事都能使用。`,
      pet: () => '宠物跟着你走：放出来后它们会在办公室的空地上溜达，大家都看得到，多只可以一起放出来。可以给它们起名字。',
      seed: () => '在 3D 室外菜地种植，成熟后由系统按固定价格回收换取积分。',
      mine: () => '你兑换过的物品，以及你为本办公室添置的设施。',
    };
    let farmShop = null;
    const draw = (items, m) => {
      if (cat === 'seed') {
        const crops = (farmShop && farmShop.crops) || [];
        const seeds = (farmShop && farmShop.seeds) || {};
        m.querySelector('.goods').innerHTML = !crops.length ? '<div class="goods-empty">这里还没有商品</div>' : crops.map(c => {
          const own = seeds[c.key] || 0, hrs = CROP_HOURS[c.key] || Math.round(c.growMs / 3600e3);
          return `<div class="good is-seed"><div class="pic"><span class="seed-badge">${CROP_EMOJI[c.key] || '🌱'}</span></div>
            <div class="nm">${esc(c.name)}</div><div class="ds">${I18N.t('{} 小时成熟', hrs)} · ${I18N.t('回收 +{} 积分', c.sellPrice)}</div>
            <div class="ft">${own > 0 ? `<span class="tag-owned">${I18N.t('已有 {} 颗', own)}</span>` : ''}<span class="price">${c.price}<small>积分</small></span><button class="btn sm" data-buy-seed="${c.key}">购买</button></div></div>`;
        }).join('');
        m.querySelectorAll('.cats button').forEach(b => b.classList.toggle('on', b.dataset.cat === cat));
        m.querySelector('#shopDesc').textContent = DESC.seed();
        return;
      }
      const list = items.filter(i => (cat === 'mine' ? i.mine : i.category === cat));
      m.querySelector('.goods').innerHTML = !list.length ? `<div class="goods-empty">${cat === 'mine' ? '还没有兑换过东西，去其他分类逛逛吧' : '这里还没有商品'}</div>` : list.map(i => `<div class="good ${i.category === 'facility' ? 'is-fac' : ''}"><div class="pic"><img src="${Icons.uri(Icons.item(i.slug))}" alt=""></div>
        <div class="nm">${esc(i.name)}</div><div class="ds">${esc(i.description)}</div>
        <div class="ft">${i.category === 'facility' ? (i.owned
          ? `<span class="tag-owned fac">由 ${esc(i.boughtBy || '大家')} 添置</span>${i.placed === false ? '<span class="tag-owned off">未摆放</span>' : ''}${i.mine ? `<button class="btn sm light" data-place="${i.id}" data-on="${i.placed === false ? 1 : 0}">${i.placed === false ? '摆上' : '不摆放'}</button>` : ''}`
          : `<span class="price">${i.price}<small>积分</small></span><button class="btn sm" data-buy="${i.id}">添置</button>`) : i.owned
          ? (i.category === 'pet'
            ? `<span class="tag-owned">${i.petName ? esc(i.petName) : i.equipped ? '溜达中' : '已拥有'}</span><a href="javascript:" class="pet-nm" data-name="${i.id}">起名</a><button class="btn sm light" data-eq="${i.id}" data-on="${i.equipped ? 0 : 1}">${i.equipped ? '收起' : '放出来'}</button>`
            : `<span class="tag-owned">${i.equipped ? '摆放中' : '已拥有'}</span><button class="btn sm light" data-eq="${i.id}" data-on="${i.equipped ? 0 : 1}">${i.equipped ? '收起' : '摆上'}</button>`)
          : `<span class="price">${i.price}<small>积分</small></span><button class="btn sm" data-buy="${i.id}">兑换</button>`}</div></div>`).join('');
      m.querySelectorAll('.cats button').forEach(b => b.classList.toggle('on', b.dataset.cat === cat));
      m.querySelector('#shopDesc').textContent = DESC[cat] ? DESC[cat]() : '个人装饰跟着你走：在你加入的每个办公室，你的工位上都会摆着它（同类只摆一件）。';
    };
    if (!state.office) return toast('先进入一个办公室再逛商店');
    const [r, fShop] = await Promise.all([oapi('/shop'), can3d() ? oapi('/farm').catch(() => null) : null, NEED_ART().catch(() => {})]);
    farmShop = fShop; if (fShop) state.farm = fShop;
    const shopCats = can3d() ? { ...CAT, seed: '种子' } : CAT;
    // 积分区：余额、每日领取、充值、明细都在商店里（顶栏不再显示）
    const wallet = () => {
      const me = state.me; if (!me) return '';
      return `<div class="wallet"><div class="w-bal">${ICO.coin}<b id="shopBal">${me.points}</b><span>积分</span></div>
        ${me.checkedInToday
          ? `<span class="w-claimed" title="连续登录 ${me.streak} 天">${ICO.gift}已领取 · 连续 ${me.streak} 天</span>`
          : `<button class="btn sm glow" id="shopClaim">${ICO.gift}领取今日积分 +${state.config.checkinPoints}</button>`}
        <span class="w-links"><a href="javascript:" id="shopLogs">积分明细</a><a href="javascript:" id="shopRecharge">充值积分</a></span></div>`;
    };
    modal(`<div class="shop-head"><div><h3>商店</h3><p class="desc" style="margin:0" id="shopDesc"></p></div></div>
      <div id="walletBox">${wallet()}</div>
      <div class="cats">${Object.entries(shopCats).map(([k, v]) => `<button data-cat="${k}">${v}</button>`).join('')}</div>
      <div class="goods"></div>`, {
      wide: true,
      onMount(m, close) {
        let items = r.items; draw(items, m);
        m.addEventListener('click', async e => {
          if (e.target.closest('#shopClaim')) { await checkin(); m.querySelector('#walletBox').innerHTML = wallet(); return; }
          if (e.target.closest('#shopLogs')) { close(); setTimeout(pointsModal, 220); return; }
          if (e.target.closest('#shopRecharge')) { close(); setTimeout(rechargeModal, 220); return; }
          const c = e.target.closest('[data-cat]'); if (c) { cat = c.dataset.cat; draw(items, m); return; }
          const nm = e.target.closest('[data-name]');
          if (nm) {
            const it = items.find(i => i.id == nm.dataset.name);
            const v = await UI.prompt({ title: `给「${it.name}」起个名字`, body: '名字会显示在它头顶，大家都看得到（1-12 个字，留空 = 不起名）。', value: it.petName || '', placeholder: '比如：团子', maxLength: 12, okText: '保存',
              check: async s => { try { await api('/api/inventory/name', { body: { itemId: it.id, name: s } }); return null; } catch (err) { return err.message; } } });
            if (v == null) return;
            toast(v ? `它现在叫「${v}」了` : '已清除名字');
            items = (await oapi('/shop')).items; draw(items, m); load(false);
            return;
          }
          const buySeed = e.target.closest('[data-buy-seed]');
          if (buySeed) {
            if (!state.me) { authModal('login', '登录后即可兑换装饰'); return; }
            if (state.office.role === 'viewer') { toast('旁观模式下不能购买'); return; }
            try {
              const res = await oapi('/farm/seeds/buy', { body: { crop: buySeed.dataset.buySeed, qty: 1 } });
              if (res.me) state.me = res.me;
              if (farmShop) farmShop.seeds = res.seeds;
              if (state.farm) state.farm.seeds = res.seeds;
              toast(I18N.t('已购买「{}」种子', res.cropName));
              draw(items, m);
              const bal = m.querySelector('#shopBal'); if (bal) bal.textContent = state.me.points;
            } catch (err) {
              toast(err.message === '积分不足' ? '积分不足，可以每日领取或充值' : err.message);
            }
            return;
          }
          const buy = e.target.closest('[data-buy]'), eq = e.target.closest('[data-eq]'), pl = e.target.closest('[data-place]');
          if (!buy && !eq && !pl) return;
          if (!state.me) { authModal('login', '登录后即可兑换装饰'); return; }
          if (state.office.role === 'viewer') { toast('旁观模式下不能购买'); return; }
          try {
            if (buy) {
              const it = items.find(i => i.id == buy.dataset.buy);
              const fac = it.category === 'facility';
              if (fac && !(await UI.confirm({ title: '添置设施', body: `用 ${it.price} 积分为整个办公室添置「${it.name}」？\n添置后所有同事都能使用，并显示「由 ${UI.dn(state.me)} 添置」。`, okText: '添置' }))) return;
              const res = await oapi('/shop/buy', { body: { itemId: it.id } });
              state.me = res.me || state.me; toast(fac ? `已为办公室添置「${it.name}」，大家都能用啦` : it.category === 'pet' ? `已领养「${it.name}」，它已经在办公室里溜达了，记得给它起个名字` : `已兑换「${it.name}」${state.me.deskId ? '，已摆到你的工位上' : '，认领工位后就能看到它'}`);
            } else if (pl) {
              const it = items.find(i => i.id == pl.dataset.place), on = pl.dataset.on === '1';
              pl.disabled = true;
              await oapi('/shop/place', { body: { itemId: it.id, placed: on } });
              toast(on ? `「${it.name}」已摆回办公室` : `「${it.name}」已收起，随时可以再摆上`);
            } else await api('/api/inventory/equip', { body: { itemId: Number(eq.dataset.eq), equipped: eq.dataset.on === '1' } });
            items = (await oapi('/shop')).items; draw(items, m);
            const bal = m.querySelector('#shopBal'); if (bal) bal.textContent = state.me.points;
            load(false);
          } catch (err) {
            if (err.message === '积分不足') { toast('积分不足，可以每日领取或充值'); } else toast(err.message);
          }
        });
      },
    });
  }

  // ---------- 充值 ----------
  async function rechargeModal() {
    if (!state.me) return authModal('login', '登录后才能充值积分');
    const [cfg, mine] = await Promise.all([api('/api/recharge/config'), api('/api/recharge/mine')]);
    let tier = cfg.tiers[0];
    const base = cfg.tiers[0].points / cfg.tiers[0].yuan;
    const ST = { pending: '待确认', approved: '已到账', rejected: '未通过' };
    modal(`<h3>充值积分</h3><p class="desc">扫码付款后提交申请，管理员核对到账后会为你加上积分。</p>
      <div class="recharge"><div>
        <div class="tiers">${cfg.tiers.map(t => { const b = Math.round(t.points - t.yuan * base); return `<button class="tier" data-tier="${t.id}"><div class="p">${t.points}<span style="font-size:12px;font-weight:400;color:var(--muted)"> 积分</span>${b > 0 ? `<span class="bonus">多送 ${b}</span>` : ''}</div><div class="y">¥${t.yuan}</div></button>`; }).join('')}</div>
        <ol class="steps"><li>选择档位，用微信或支付宝扫右侧收款码</li><li>付款时<b>备注你的用户名「${esc(state.me.username)}」</b></li><li>点击下方「我已付款，提交申请」</li></ol>
        <div class="field"><label>备注（选填，如付款账户昵称、付款时间）</label><textarea class="input" id="rcNote" maxlength="200"></textarea></div>
        <div class="err" id="rcErr"></div>
        <button class="btn block" id="rcSubmit">我已付款，提交申请</button>
      </div>
      <div><div class="qr-box"><picture class="qr-pic"><source type="image/webp" id="rcQrW"${tier.qrcodeWebp ? ` srcset="${esc(tier.qrcodeWebp)}"` : ''}><img id="rcQr" src="${esc(tier.qrcode || cfg.qrcode)}" alt="收款二维码"></picture><div class="amt" id="rcAmt"></div><div class="hint">收款方：${esc(cfg.payee)}<br>付款备注：<b>${esc(state.me.username)}</b></div></div>
        ${mine.requests.length ? `<div style="margin-top:14px;font-size:12.5px;color:var(--ink2);margin-bottom:6px">最近申请</div><div class="list">${mine.requests.slice(0, 4).map(r => `<div class="li" style="padding:8px 12px"><span class="nt">¥${r.amount_yuan} · ${r.points} 积分</span><span class="status ${r.status}">${ST[r.status]}</span></div>`).join('')}</div>` : ''}
      </div></div>`, {
      wide: true,
      onMount(m, close) {
        const sel = () => {
          m.querySelectorAll('.tier').forEach(b => b.classList.toggle('on', b.dataset.tier === tier.id)); m.querySelector('#rcAmt').textContent = `¥${tier.yuan}`;
          // 每个档位有自己的收款码就换成它（public/pay/alipay-<金额>），没有就用统一的收款码
          const img = m.querySelector('#rcQr'), src = m.querySelector('#rcQrW'), url = tier.qrcode || cfg.qrcode;
          if (tier.qrcodeWebp) src.srcset = tier.qrcodeWebp; else src.removeAttribute('srcset');
          if (img.getAttribute('src') !== url) img.src = url;
          img.dataset.tier = tier.id;
        };
        sel();
        m.querySelectorAll('.tier').forEach(b => (b.onclick = () => { tier = cfg.tiers.find(t => t.id === b.dataset.tier); sel(); }));
        m.querySelector('#rcSubmit').onclick = async () => {
          try { await api('/api/recharge', { body: { tierId: tier.id, note: m.querySelector('#rcNote').value } }); close(); toast('申请已提交，管理员确认后积分会自动到账'); }
          catch (e) { m.querySelector('#rcErr').textContent = e.message; }
        };
      },
    });
  }

  // ---------- 甘特图 ----------
  const panel = $('#ganttPanel'), toggle = $('#ganttToggle');
  toggle.onclick = () => {
    const open = !panel.classList.contains('open');
    panel.classList.toggle('open', open); toggle.classList.toggle('open', open);
    panel.setAttribute('aria-hidden', String(!open));
    toggle.title = open ? '返回办公室' : '查看工作进度'; toggle.setAttribute('aria-label', toggle.title);
    if (open) loadGantt();
  };
  const hm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  panel.querySelector('.date-switch').addEventListener('click', e => {
    const b = e.target.closest('[data-shift]'); if (!b) return;
    const s = Number(b.dataset.shift);
    state.ganttDate = s === 0 ? state.today : addDays(state.ganttDate || state.today, s);
    loadGantt();
  });
  $('#ganttDate').onchange = e => { if (e.target.value) { state.ganttDate = e.target.value; loadGantt(); } };

  async function loadGantt() {
    const g = await oapi('/gantt?date=' + (state.ganttDate || state.today));
    state.gantt = g; state.ganttDate = g.date; renderGantt();
  }

  // ---------- 个人设置：「我的工作」标签顺序 / 隐藏、按任务列宽（登录后存在账号上，未登录存本机） ----------
  const WK = window.WorkKit;
  function workPrefs() {
    if (state.me && state.me.prefWork) return WK.normPrefs(state.me.prefWork);
    let p = null; try { p = JSON.parse(localStorage.getItem('lw_work') || 'null'); } catch { p = null; }
    return WK.normPrefs(p);
  }
  async function saveWork(part) {
    const next = WK.normPrefs({ ...workPrefs(), ...part });
    if (!state.me) { localStorage.setItem('lw_work', JSON.stringify(next)); return next; }
    const old = state.me.prefWork; state.me.prefWork = next; // 先在本地生效，失败再退回
    try { const r = await api('/api/me/prefs', { method: 'PUT', body: { work: part } }); state.me.prefWork = r.me.prefWork; return r.me.prefWork; } catch (e) { state.me.prefWork = old; throw e; }
  }
  const tipOf = t => `${t.title}${t.private ? (t.title === '****' ? '' : ' · 仅自己可见') : ''} ${hm(t.start_min)}–${hm(t.end_min)}`;
  /** 时间轴（上班时间 + 有人加班时往后延长）：表头刻度、每行的背景线、「现在」线。axis = 服务端给的 { start, end, defaultEnd } */
  function timeGrid({ start, end, defaultEnd }) {
    const pct = m => ((m - start) / (end - start)) * 100;
    let ticks = '', lines = '';
    for (let m = start; m <= end; m += 60) ticks += `<div class="tick ${m === start ? 'first' : ''} ${m === end ? 'last' : ''}" style="left:${pct(m)}%"><span>${hm(m)}</span></div>`;
    if (end > defaultEnd) ticks += `<div class="ot-label" style="left:${pct(defaultEnd)}%">加班</div>`;
    for (let m = start; m <= end; m += 30) lines += `<div class="g-line ${m % 60 ? 'half' : ''}" style="left:${pct(m)}%"></div>`;
    if (end > defaultEnd) lines += `<div class="g-ot" style="left:${pct(defaultEnd)}%;right:0"></div>`;
    const now = new Date(), nowM = now.getHours() * 60 + now.getMinutes();
    const nowLine = isToday => (isToday && nowM >= start && nowM <= end ? `<div class="g-now" style="left:${pct(nowM)}%"></div>` : '');
    return { pct, ticks, lines, nowLine };
  }
  /** 点在一行的哪个时间（半小时取整） */
  const minuteAt = (axis, row, clientX) => {
    const { start, end } = axis, rect = row.getBoundingClientRect();
    const m = start + ((clientX - rect.left) / rect.width) * (end - start);
    return Math.max(start, Math.floor(m / 30) * 30);
  };

  // 工作进度一个人那一行：同一时间段的几项任务在这一行里分成几道（≤4 道全画，第一道贴着上沿、平均分开，每道都写任务名），更多时右边「+N」
  let popSeq = 0; const popData = {};
  function rowBars(tasks, pct, mine) {
    const groups = WK.stack(tasks);
    const H = WK.rowHeight(Math.max(1, ...groups.map(g => WK.shownLanes(g.lanes))));
    let html = '';
    groups.forEach(g => {
      const n = WK.shownLanes(g.lanes), boxes = n === 1 ? [{ top: (H - 30) / 2, h: 30 }] : WK.laneBoxes(n, H);
      const cls = n === 1 ? '' : 'stk stk' + n;
      g.tasks.forEach(t => {
        if (t.lane >= n) return;
        const b = boxes[t.lane];
        html += `<div class="bar c-${t.color} ${mine ? 'mine' : ''} ${t.overtime ? 'ot' : ''} ${cls}" data-task="${t.id}" ${t.private ? 'data-private' : ''} title="${esc(tipOf(t))}"
          style="left:calc(${pct(t.start_min)}% + 2px);width:calc(${pct(t.end_min) - pct(t.start_min)}% - 4px);top:${b.top.toFixed(1)}px;height:${b.h.toFixed(1)}px"><span class="t" translate="no">${t.private ? LOCK : ''}${esc(t.title)}</span></div>`;
      });
      if (g.lanes > n) {
        const k = 'p' + ++popSeq, more = g.tasks.filter(t => t.lane >= n).length;
        popData[k] = { tasks: g.tasks, mine, title: `${hm(g.start)}–${hm(g.end)} · 共 ${g.tasks.length} 项` };
        html += `<button type="button" class="g-more" data-pop="${k}" style="left:calc(${pct(g.end)}% - 4px);top:4px;height:${H - 8}px" title="${esc(g.tasks.map(tipOf).join('\n'))}">+${more}</button>`;
      }
    });
    return { html, H };
  }

  // 浮层（「+N」的完整列表、标签菜单）
  let floatEl = null;
  function closeFloat() { if (floatEl) { floatEl.remove(); floatEl = null; } }
  function floatPop(anchor, html, onClick, cls = '') {
    closeFloat();
    const el = document.createElement('div'); el.className = 'g-pop ' + cls; el.innerHTML = html; el.dataset.for = anchor.dataset.view || anchor.dataset.pop || '';
    document.body.appendChild(el); floatEl = el;
    const r = anchor.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
    el.style.top = (r.bottom + 6 + h > innerHeight - 8 && r.top - 6 - h > 8 ? r.top - 6 - h : r.bottom + 6) + 'px';
    el.addEventListener('click', e => onClick(e, closeFloat));
    return el;
  }
  document.addEventListener('pointerdown', e => { if (floatEl && !floatEl.contains(e.target) && !e.target.closest('[data-pop],[data-view],[data-tabmore]')) closeFloat(); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeFloat(); });
  window.addEventListener('resize', closeFloat);
  function openTaskList(btn, onEdit) {
    const d = popData[btn.dataset.pop]; if (!d) return;
    if (floatEl && floatEl.dataset.for === btn.dataset.pop) return closeFloat();
    floatPop(btn, `<div class="gp-h">${esc(d.title)}</div>${d.tasks.slice().sort((a, b) => a.start_min - b.start_min).map(t => `<${d.mine ? 'button type="button"' : 'div'} class="gp-it" data-edit="${t.id}"><i class="sw c-${t.color}"></i><span class="t" translate="no">${t.private ? LOCK : ''}${esc(t.title)}</span><span class="tm">${hm(t.start_min)}–${hm(t.end_min)}</span></${d.mine ? 'button' : 'div'}>`).join('')}`,
      (e, close) => { const b = e.target.closest('button[data-edit]'); if (!b) return; close(); onEdit(d.tasks.find(t => t.id == b.dataset.edit)); });
  }

  function renderGantt() {
    const g = state.gantt, { start, end, defaultEnd } = g.axis;
    const rel = g.date === g.today ? '今天' : g.date === addDays(g.today, -1) ? '昨天' : g.date === addDays(g.today, 1) ? '明天' : '';
    $('#ganttDateLabel').textContent = `${rel ? rel + ' · ' : ''}${fmtDate(g.date)}`;
    $('#ganttDate').value = g.date;
    panel.querySelectorAll('[data-shift="0"]').forEach(b => b.classList.toggle('active', g.date === g.today));
    $('#ganttSub').textContent = end > defaultEnd ? `有人加班，时间轴已延长到 ${hm(end)}` : `时间轴 ${hm(start)} – ${hm(end)} · 点击自己那一行添加任务`;
    const { pct, ticks, lines, nowLine } = timeGrid(g.axis), now = nowLine(g.date === g.today);
    let rows = '';
    g.rows.forEach(r => {
      const mine = !!(state.me && r.user.id === state.me.id);
      const total = r.tasks.reduce((s, t) => s + t.end_min - t.start_min, 0);
      const { html, H } = rowBars(r.tasks, pct, mine);
      rows += `<div class="g-name ${mine ? 'mine' : ''}" data-uid="${r.user.id}" style="min-height:${H}px"><img loading="lazy" decoding="async" src="${av(r.user)}" alt="">
        <div style="min-width:0"><div class="nm" ${UI.hasNick(r.user) ? `title="@${esc(r.user.username)}"` : ''}><span translate="no">${esc(UI.dn(r.user))}</span>${mine ? '<span style="color:var(--muted);font-weight:400"> · 我</span>' : ''}</div>
        <div class="meta">${r.user.deskId ? String(r.user.deskId).padStart(2, '0') + ' 号工位' : '未入座'}${total ? ' · ' + (total / 60).toFixed(total % 60 ? 1 : 0) + ' 小时' : ''}</div></div>
        ${mine ? '<button class="add" data-add title="添加任务">＋</button>' : ''}</div>
        <div class="g-row ${mine ? 'mine' : ''}" data-uid="${r.user.id}" style="min-height:${H}px" ${mine ? 'data-myrow' : ''}>${lines}${now}${html}</div>`;
    });
    $('#gantt').innerHTML = `<div class="g-grid"><div class="g-corner">成员 · ${g.rows.length} 人</div><div class="g-axis">${ticks}</div>
      ${rows || '<div class="g-empty">还没有人入座</div>'}</div>
      ${!state.me ? '<div class="empty-note">登录后可以编辑自己的那一行</div>' : ''}`;
  }
  const myGanttTask = id => { const row = state.gantt.rows.find(r => state.me && r.user.id === state.me.id); return row && row.tasks.find(t => t.id == id); };
  $('#gantt').addEventListener('click', e => {
    const pb = e.target.closest('[data-pop]');
    if (pb) return openTaskList(pb, t => taskModal(t));
    if (!state.me) return;
    const bar = e.target.closest('.bar.mine');
    if (bar) return taskModal(myGanttTask(bar.dataset.task));
    if (e.target.closest('[data-add]')) return taskModal();
    const row = e.target.closest('[data-myrow]');
    if (row && !e.target.closest('.bar')) {
      taskModal(null, minuteAt(state.gantt.axis, row, e.clientX));
    }
  });

  const LOCK = '<svg class="lock-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>';
  function taskModal(task, at, date = state.ganttDate || state.today, pre) {
    const DE = (state.config.dayEndHour || 18) * 60;
    pre = pre || {};
    let color = task ? task.color : pre.color || COLORS[Math.floor(Math.random() * COLORS.length)];
    let ot = task ? !!task.overtime : false;
    const startDef = task ? task.start_min : at != null ? Math.min(at, DE - 30) : (state.config.dayStartHour || 8) * 60;
    const endDef = task ? task.end_min : at != null ? Math.min(at + 120, DE) : DE;
    const opts = (from, to, sel) => { let o = ''; for (let m = from; m <= to; m += 30) o += `<option value="${hm(m)}" ${m === sel ? 'selected' : ''}>${hm(m)}</option>`; return o; };
    const title = task ? task.title : pre.title || '', priv = task ? task.private : pre.private;
    modal(`<h3>${task ? '编辑任务' : '添加任务'}</h3><p class="desc">${fmtDate(date)} · 只有你自己能编辑自己的任务</p>
      <div class="field"><label>在做什么</label><input class="input" id="tTitle" maxlength="60" placeholder="例如：远程办公室程序开发" value="${esc(title)}"></div>
      <label class="priv-row switch-row" style="border:0;padding:0"><span class="tx">文字仅自己看到，其他人看到为<span class="mask">****</span><small>时间段对同事照常可见，只隐藏任务内容</small></span><span class="switch"><input type="checkbox" id="tPriv" ${priv ? 'checked' : ''}><i></i></span></label>
      ${task && task.solo ? `<label class="priv-row switch-row" style="border:0;padding:0"><span class="tx">只在「我的工作」里显示<small>这项任务没有归属办公室；关掉后归到当前办公室，同事能在这里的工作进度里看到</small></span><span class="switch"><input type="checkbox" id="tSolo" checked><i></i></span></label>` : ''}
      <div class="row2"><div class="field"><label>开始</label><select class="input" id="tStart">${opts(6 * 60, 23 * 60 + 30, startDef)}</select></div>
        <div class="field"><label>结束</label><select class="input" id="tEnd"></select></div></div>
      <div class="field" style="display:flex;align-items:center;justify-content:space-between">
        <label class="check"><input type="checkbox" id="tOt" ${ot ? 'checked' : ''}>加班，可选${hm(DE)}后</label>
        <div class="swatches">${COLORS.map(c => `<button type="button" data-color="${c}" style="background:${COLOR_HEX[c]}" class="${c === color ? 'on' : ''}"></button>`).join('')}</div></div>
      <div class="err" id="tErr"></div>
      <div class="modal-foot">${task ? '<button class="btn danger" id="tDel">删除</button>' : ''}<span class="spacer"></span><button class="btn light" id="tCancel">取消</button><button class="btn" id="tSave">保存</button></div>`, {
      onMount(m, close) {
        const endSel = m.querySelector('#tEnd');
        const fillEnd = keep => {
          const cur = keep || endSel.value; const max = ot ? 24 * 60 : DE;
          let v = cur ? Number(cur.split(':')[0]) * 60 + Number(cur.split(':')[1]) : endDef;
          if (v > max) v = max;
          if (ot && v <= DE && !keep) v = Math.min(DE + 120, 24 * 60);
          endSel.innerHTML = opts(6 * 60 + 30, max, v);
        };
        fillEnd(hm(endDef));
        m.querySelector('#tOt').onchange = e => { ot = e.target.checked; fillEnd(); };
        m.querySelectorAll('[data-color]').forEach(b => (b.onclick = () => { color = b.dataset.color; m.querySelectorAll('[data-color]').forEach(x => x.classList.toggle('on', x === b)); }));
        m.querySelector('#tCancel').onclick = close;
        m.querySelector('#tSave').onclick = async () => {
          // 新任务归属当前办公室（只在这个办公室显示）；编辑不改归属
          const body = { date, title: m.querySelector('#tTitle').value, start: m.querySelector('#tStart').value, end: endSel.value, overtime: ot, color, private: m.querySelector('#tPriv').checked };
          if (!task) body.office = SLUG;
          const so = m.querySelector('#tSolo'); if (so && !so.checked) body.office = SLUG; // 没有归属办公室的老任务：关掉开关 = 归到当前办公室
          try {
            await api(task ? `/api/tasks/${task.id}` : '/api/tasks', { method: task ? 'PUT' : 'POST', body });
            close(); refreshTasks();
          } catch (e) { m.querySelector('#tErr').textContent = e.message; }
        };
        const del = m.querySelector('#tDel');
        if (del) del.onclick = async () => {
          if (!(await UI.confirm({ title: '删除任务', body: `删除「${task.title}」？删除后不能恢复。`, okText: '删除', danger: true }))) return;
          try { await api(`/api/tasks/${task.id}`, { method: 'DELETE' }); close(); refreshTasks(); } catch (e) { toast(e.message); }
        };
        setTimeout(() => m.querySelector('#tTitle').focus(), 50);
      },
    });
  }

  // ---------- 顶部 Tab：办公室 / 我的工作 ----------
  function setTab(t) {
    if (t === 'office' && !SLUG) { location.href = '/'; return; } // 大厅里点「办公室」：回到上次的办公室 / 大厅
    tab = t; document.body.classList.toggle('off-office-tab', t !== 'office'); // 体验条只属于办公室页（CSS 里据此隐藏）；不用 data-* 属性：点击委托里的 closest('[data-tab]') 会误命中 body
    Object.entries(TABS).forEach(([k, id]) => { $('#' + id).hidden = t !== k; });
    if (!SLUG && $('#lobby')) $('#lobby').hidden = true; // 大厅里切到「我的工作 / 广场」：先把大厅卡片收起来
    if (t !== 'office' && panel.classList.contains('open')) toggle.click();
    document.querySelectorAll('#navTabs [data-tab], #actions [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    history.replaceState(null, '', location.pathname + (t === 'office' ? '' : '#' + t));
    if (t === 'mywork') loadMyWork(true);
    if (t === 'plaza') openPlaza();
  }
  // ---------- 广场（plaza.js 按需加载） ----------
  function plazaDot() {
    const b = $('#navTabs [data-tab="plaza"]'); if (!b) return;
    const n = state.me && state.me.notices, d = b.querySelector('.badge-dot');
    if (n && !d) b.insertAdjacentHTML('beforeend', '<i class="badge-dot"></i>'); else if (!n && d) d.remove();
  }
  function openPlaza() {
    NEED_PLAZA().then(() => Plaza.mount($('#plazaView'), {
      api, toast, modal, av, slug: () => SLUG, siteName: () => state.config && state.config.siteName,
      go: slug => goOffice(slug), welcome: () => sessionStorage.setItem('lw_welcome', 'joined'),
      unread: n => { if (state.me) state.me.notices = n; plazaDot(); document.querySelectorAll('#actions [data-tab="plaza"] .badge-dot').forEach(d => { if (!n) d.remove(); }); },
    }), err => toast(err.message));
  }
  $('#navTabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });

  function refreshTasks() {
    if (panel.classList.contains('open') && SLUG) loadGantt();
    if (tab === 'mywork') loadMyWork();
    if (SLUG) load(false);
  }

  // ---------- 我的工作：只显示在当前办公室添加的任务。三个视图：按日期（纵轴为本月每一天）/ 按时间（转置）/ 按任务（每行一个任务，每列一天） ----------
  let mwMonth = null, mw = null, mwView = null, timeFrom = null;
  const TAB_NAME = { date: '按日期', time: '按时间', task: '按任务' };
  const monthAdd = (m, n) => { const [y, mo] = m.split('-').map(Number); const d = new Date(Date.UTC(y, mo - 1 + n, 1)); return d.toISOString().slice(0, 7); };
  const hrs = m => (m / 60).toFixed(m % 60 ? 1 : 0);
  $('#mwDateNav').addEventListener('click', e => {
    const b = e.target.closest('[data-mshift]'); if (!b) return;
    const n = Number(b.dataset.mshift);
    mwMonth = n === 0 ? (state.today || '').slice(0, 7) : monthAdd(mwMonth || state.today.slice(0, 7), n);
    loadMyWork(n === 0);
  });
  function mwCur() { const v = WK.visibleTabs(workPrefs()); if (!v.includes(mwView)) mwView = v[0]; return mwView; }
  /** 「我的工作」能不能用：要在某个（非体验）办公室里 */
  function mwBlocked() {
    if (!state.me) return 'login';
    if (!SLUG || !state.office) return '先进入一个办公室：这里只显示你在那个办公室里添加的任务';
    if (state.office.trial) return '体验办公室里不能安排工作，创建或加入一个办公室后就可以用了';
    return '';
  }
  function renderTabs() {
    const p = workPrefs(), vis = WK.visibleTabs(p), cur = mwCur(), blocked = mwBlocked();
    const box = $('#mwTabs');
    box.hidden = !!blocked;
    box.innerHTML = vis.map(k => `<button type="button" role="tab" class="mw-tab ${k === cur ? 'on' : ''}" data-view="${k}" aria-selected="${k === cur}">${TAB_NAME[k]}</button>`).join('')
      + (p.tabs.hidden.length ? '<button type="button" class="mw-tab more" data-tabmore title="显示已隐藏" aria-label="显示已隐藏">…</button>' : '');
    $('#mwDateNav').hidden = !!blocked || cur !== 'date';
    $('#timeNav').hidden = !!blocked || cur !== 'time';
    $('#wkNav').hidden = !!blocked || cur !== 'task';
  }
  async function loadMyWork(scrollToday) {
    if (!state.today) return;
    renderTabs();
    const blocked = mwBlocked();
    if (blocked) {
      $('#mwSub').textContent = '只显示你自己的安排';
      $('#mywork').innerHTML = blocked === 'login'
        ? '<div class="mw-login">登录后可以在这里按月份查看、安排自己每天的工作<br><button class="btn" data-mwlogin>登录 / 注册</button></div>'
        : `<div class="mw-login">${esc(blocked)}</div>`;
      return;
    }
    try {
      if (mwCur() === 'task') return await loadByTask(scrollToday);
      if (mwCur() === 'time') return await loadByTime(scrollToday);
      mw = await api(`/api/mywork?month=${mwMonth || (state.today || '').slice(0, 7)}&office=${encodeURIComponent(SLUG)}`);
      mwMonth = mw.month; renderMyWork(scrollToday);
    } catch (e) { $('#mywork').innerHTML = `<div class="mw-login">${esc(e.message)}</div>`; }
  }
  const lanes = tasks => { const ends = []; return tasks.map(t => { let i = ends.findIndex(e => e <= t.start_min); if (i < 0) { i = ends.length; ends.push(0); } ends[i] = t.end_min; return { ...t, lane: i }; }); };
  function renderMyWork(scrollToday) {
    const { end } = mw.axis;
    const [y, mo] = mw.month.split('-').map(Number);
    const isThis = mw.month === mw.today.slice(0, 7);
    $('#mwMonthLabel').textContent = `${y}年${mo}月`;
    document.querySelectorAll('[data-mshift="0"]').forEach(b => b.classList.toggle('active', isThis));
    const all = mw.days.flatMap(d => d.tasks);
    const mins = all.reduce((s, t) => s + t.end_min - t.start_min, 0);
    const busy = mw.days.filter(d => d.tasks.length).length;
    const otDays = mw.days.filter(d => d.tasks.some(t => t.overtime)).length;
    $('#mwSub').textContent = all.length
      ? `本月 ${busy} 天有安排 · 共 ${hrs(mins)} 小时${otDays ? ` · 加班 ${otDays} 天，时间轴已延长到 ${hm(end)}` : ''} · 点击任意一天添加任务`
      : '本月还没有安排 · 点击任意一天的空白处添加任务';
    if (mwCur() === 'time') return renderByTime(scrollToday);
    const { pct, ticks, lines, nowLine } = timeGrid(mw.axis);
    let rows = '';
    mw.days.forEach(d => {
      const dt = new Date(d.date + 'T00:00:00'), wd = dt.getDay();
      const cls = `${d.date === mw.today ? 'today' : ''} ${wd === 0 || wd === 6 ? 'weekend' : ''}`;
      const ts = lanes(d.tasks), nl = Math.max(1, ...ts.map(t => t.lane + 1));
      const h = Math.max(44, 8 + nl * 34);
      const tot = d.tasks.reduce((s, t) => s + t.end_min - t.start_min, 0);
      rows += `<div class="g-name ${cls}" style="min-height:${h}px" data-day="${d.date}"><span class="d-num">${dt.getDate()}</span><span class="d-wk">周${'日一二三四五六'[wd]}</span>${d.date === mw.today ? '<span class="today-tag">今天</span>' : ''}
          ${tot ? `<span class="d-hours">${hrs(tot)}h</span>` : ''}</div>
        <div class="g-row ${cls}" style="min-height:${h}px" data-day="${d.date}">${lines}${nowLine(d.date === mw.today)}
        ${ts.map(t => `<div class="bar mine c-${t.color} ${t.overtime ? 'ot' : ''}" data-task="${t.id}" ${t.private ? 'data-private' : ''} title="${esc(tipOf(t))}"
          style="left:calc(${pct(t.start_min)}% + 2px);width:calc(${pct(t.end_min) - pct(t.start_min)}% - 4px);top:${8 + t.lane * 34}px">
          <span class="t" translate="no">${t.private ? LOCK : ''}${esc(t.title)}</span></div>`).join('')}</div>`;
    });
    const body = $('#mywork'), keep = body.scrollTop;
    body.innerHTML = `<div class="g-grid"><div class="g-corner">${mo} 月 · ${mw.days.length} 天</div><div class="g-axis">${ticks}</div>${rows}</div>`;
    const tr = body.querySelector('.g-name.today');
    if (scrollToday && tr) body.scrollTop = Math.max(0, tr.offsetTop - 52 - 44 * 3);
    else if (!scrollToday) body.scrollTop = keep;
    else body.scrollTop = 0;
  }
  $('#timeNav').addEventListener('click', e => {
    const b = e.target.closest('[data-tshift]'); if (!b) return;
    const n = Number(b.dataset.tshift);
    timeFrom = n === 0 ? mondayOf(state.today) : addDays(timeFrom || mondayOf(state.today), n);
    loadByTime(true).catch(e => toast(e.message));
  });
  async function loadByTime(scrollToday) {
    const from = timeFrom || mondayOf(state.today); timeFrom = from;
    const r = await api(`/api/mywork/range?office=${encodeURIComponent(SLUG)}&from=${from}&days=7`);
    if (mwCur() !== 'time' || timeFrom !== from) return;
    mw = { ...r, days: Array.from({ length: 7 }, (_, i) => { const date = addDays(from, i); return { date, tasks: r.tasks.filter(t => t.date === date) }; }) };
    $('#timeLabel').textContent = I18N.t('周：{} – {}', from, addDays(from, 6));
    $('#timeNav [data-tshift="0"]').classList.toggle('active', from === mondayOf(r.today));
    const mins = r.tasks.reduce((sum, t) => sum + t.end_min - t.start_min, 0), busy = mw.days.filter(d => d.tasks.length).length;
    const otDays = mw.days.filter(d => d.tasks.some(t => t.overtime)).length;
    const overtime = otDays ? ' ' + I18N.t('· 加班 {} 天，时间轴已延长到 {}', otDays, hm(r.axis.end)) : '';
    $('#mwSub').textContent = r.tasks.length ? I18N.t('本周 {} 天有安排 · 共 {} 小时{} · 点击任意一天添加任务', busy, hrs(mins), overtime) : I18N.t('本周还没有安排 · 点击任意一天的空白处添加任务');
    renderByTime(scrollToday);
  }
  // 按日期的转置：日期列独立使用 cols.time，时间不压缩（每半小时 30px）。
  // 用实际的按日期 CSS 布局测量一小时宽度（包括响应式日期列及最小网格宽度），避免复制断点算法。
  function timeColumnWidth() {
    const custom = workPrefs().cols.time;
    if (custom !== null) return custom;
    const body = $('#mywork'), probe = document.createElement('div');
    probe.className = 'g-grid';
    probe.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;width:${body.clientWidth}px;`;
    probe.innerHTML = '<div></div><div></div>';
    body.appendChild(probe);
    const width = probe.lastElementChild.getBoundingClientRect().width / ((mw.axis.end - mw.axis.start) / 60);
    probe.remove();
    return width;
  }
  new ResizeObserver(() => {
    const grid = $('#mywork .wt-grid');
    if (grid && mw && workPrefs().cols.time === null && !document.body.classList.contains('col-resizing')) grid.style.setProperty('--wk-time', timeColumnWidth() + 'px');
  }).observe($('#mywork'));
  function renderByTime(scrollToday) {
    const body = $('#mywork'), keepX = body.scrollLeft, keepY = body.scrollTop;
    const { start, end, defaultEnd } = mw.axis, height = end - start;
    const now = new Date(), minute = now.getHours() * 60 + now.getMinutes();
    let ticks = '', lines = '';
    for (let m = start; m <= end; m += 30) {
      lines += `<i class="wt-line ${m % 60 ? 'half' : ''}" style="top:${m - start}px"></i>`;
      if ((m - start) % 60 === 0) ticks += `<span style="top:${m - start}px">${hm(m)}</span>`;
    }
    const headers = mw.days.map(d => `<div class="wk-dh wt-head ${d.date === mw.today ? 'today' : ''}" data-day="${d.date}">${d.date.slice(5)}${d.date === mw.today ? '<span>今天</span>' : ''}<i class="wk-rs" data-rs="time" title="拖动调整列宽"></i></div>`).join('');
    const columns = mw.days.map(d => {
      const ts = lanes(d.tasks), count = Math.max(1, ...ts.map(t => t.lane + 1));
      return `<div class="wt-col ${d.date === mw.today ? 'today' : ''}" data-day="${d.date}" style="height:${height}px">${lines}
        ${end > defaultEnd ? `<div class="wt-ot" style="top:${defaultEnd - start}px"></div>` : ''}
        ${d.date === mw.today && minute >= start && minute <= end ? `<div class="wt-now" style="top:${minute - start}px"></div>` : ''}
        ${ts.map(t => `<div class="bar mine c-${t.color} wt-bar" data-task="${t.id}" ${t.private ? 'data-private' : ''} title="${esc(tipOf(t))}" style="top:${t.start_min - start}px;height:${t.end_min - t.start_min}px;left:calc(${t.lane * 100 / count}% + 2px);width:calc(${100 / count}% - 4px)"><span class="t" translate="no">${t.private ? LOCK : ''}${esc(t.title)}</span></div>`).join('')}</div>`;
    }).join('');
    body.innerHTML = `<div class="wk-grid wt-grid" style="--wk-axis:${workPrefs().cols.timeAxis ?? 64}px;--wk-time:${timeColumnWidth()}px;grid-template-columns:var(--wk-axis) repeat(${mw.days.length},var(--wk-time))"><div class="g-corner">${mw.from.slice(5)}<i class="wk-rs" data-rs="timeAxis" title="拖动调整列宽"></i></div>${headers}<div class="wt-axis" style="height:${height}px">${ticks}${end > defaultEnd ? `<small style="top:${defaultEnd - start}px">加班</small>` : ''}</div>${columns}</div>`;
    body.scrollTop = scrollToday ? 0 : keepY;
    const today = body.querySelector('.wt-head.today');
    body.scrollLeft = scrollToday && today ? Math.max(0, today.offsetLeft - (workPrefs().cols.timeAxis ?? 64)) : keepX;
  }
  $('#mywork').addEventListener('click', e => {
    if (e.target.closest('[data-mwlogin]')) return authModal('login', '登录后查看我的工作');
    if (!state.me) return;
    if (mwCur() === 'task') return byTaskClick(e);
    if (!mw) return;
    const bar = e.target.closest('.bar');
    const day = e.target.closest('[data-day]'); if (!day) return;
    const date = day.dataset.day, d = mw.days.find(x => x.date === date);
    if (bar) return taskModal(d.tasks.find(t => t.id == bar.dataset.task), null, date);
    if (mwCur() === 'time') {
      const col = e.target.closest('.wt-col');
      if (!col || e.target.closest('[data-rs]')) return;
      const r = col.getBoundingClientRect();
      return taskModal(null, Math.min(mw.axis.end - 30, minuteAt(mw.axis, { getBoundingClientRect: () => ({ left: r.top, width: r.height }) }, e.clientY)), date);
    }
    const row = e.target.closest('.g-row');
    if (!row) return taskModal(null, null, date);
    taskModal(null, minuteAt(mw.axis, row, e.clientX), date);
  });

  // ---------- 标签：拖动排序（第一个 = 默认视图）、右键 / 长按「不再显示」、「…」找回 ----------
  async function saveTabs(order, hidden) {
    try { await saveWork({ tabs: { order, hidden } }); } catch (e) { toast(e.message); }
    renderTabs();
  }
  function switchView(v) { if (v === mwCur()) return; if (v === 'time') timeFrom = null; mwView = v; closeFloat(); loadMyWork(true); }
  function tabMenu(b) {
    const v = b.dataset.view, p = workPrefs(), vis = WK.visibleTabs(p);
    if (floatEl && floatEl.dataset.for === v) return;
    floatPop(b, `<button type="button" class="gp-it" data-act="first" ${vis[0] === v ? 'disabled' : ''}>设为默认视图</button>
      <button type="button" class="gp-it" data-act="hide" ${vis.length < 2 ? 'disabled title="至少保留一个视图"' : ''}>不再显示</button>`, (e, close) => {
      const a = e.target.closest('[data-act]:not([disabled])'); if (!a) return; close();
      if (a.dataset.act === 'first') return saveTabs([v, ...p.tabs.order.filter(k => k !== v)], p.tabs.hidden);
      if (mwView === v) mwView = null;
      saveTabs(p.tabs.order, [...p.tabs.hidden, v]).then(() => loadMyWork(true));
    }, 'menu');
  }
  (function () {
    const box = $('#mwTabs'); let drag = null, lp = null, swallow = false;
    box.addEventListener('pointerdown', e => {
      swallow = false;
      const b = e.target.closest('[data-view]'); if (!b || e.button > 0) return;
      drag = { b, id: e.pointerId, x0: e.clientX, on: false };
      clearTimeout(lp);
      lp = setTimeout(() => { if (drag && !drag.on) { const t = drag.b; drag = null; swallow = true; tabMenu(t); } }, 500);
    });
    box.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x0;
      if (!drag.on && Math.abs(dx) > 6) { drag.on = true; clearTimeout(lp); try { drag.b.setPointerCapture(e.pointerId); } catch { /* 已松开 */ } drag.b.classList.add('dragging'); }
      if (drag.on) drag.b.style.transform = `translateX(${dx}px)`;
    });
    const end = (e, cancel) => {
      clearTimeout(lp); if (!drag) return;
      const d = drag; drag = null; if (!d.on) return;
      swallow = true; d.b.classList.remove('dragging'); d.b.style.transform = '';
      if (cancel) return;
      const others = [...box.querySelectorAll('[data-view]')].filter(x => x !== d.b);
      let i = others.findIndex(x => { const r = x.getBoundingClientRect(); return e.clientX < r.left + r.width / 2; });
      if (i < 0) i = others.length;
      const vis = others.map(x => x.dataset.view); vis.splice(i, 0, d.b.dataset.view);
      const p = workPrefs(), order = [...vis, ...p.tabs.order.filter(k => !vis.includes(k))];
      if (order.join() !== p.tabs.order.join()) saveTabs(order, p.tabs.hidden);
    };
    box.addEventListener('pointerup', e => end(e));
    box.addEventListener('pointercancel', e => end(e, true));
    box.addEventListener('contextmenu', e => {
      const b = e.target.closest('[data-view]'); if (!b) return;
      e.preventDefault(); clearTimeout(lp); drag = null; tabMenu(b);
    });
    box.addEventListener('click', e => {
      if (swallow) { swallow = false; return; }
      const b = e.target.closest('[data-view]'); if (b) return switchView(b.dataset.view);
      const more = e.target.closest('[data-tabmore]');
      if (more) {
        if (floatEl && floatEl.dataset.for === 'more') return closeFloat();
        const p = workPrefs();
        const el = floatPop(more, `<div class="gp-h">显示已隐藏</div>${p.tabs.hidden.map(k => `<button type="button" class="gp-it" data-show="${k}">＋ ${TAB_NAME[k]}</button>`).join('')}`, (ev, close) => {
          const s = ev.target.closest('[data-show]'); if (!s) return; close();
          saveTabs(p.tabs.order, p.tabs.hidden.filter(k => k !== s.dataset.show));
        }, 'menu');
        el.dataset.for = 'more';
      }
    });
  })();

  // ---------- 按任务：一行 = 一项任务（可以跨好几天），之后每列一天。默认 20 天，往右滚动时再加载后面的日子；列宽可拖动 ----------
  let wk = null, wkFrom = null, wkDays = 0, wkBusy = false, wkRows = [], wkHold = 0, wkPend = null; // wkHold：正在拖（两端 / ⋮⋮），后台刷新先不重画，松手后再画
  const WK_FIRST = WK.DAYS, WK_MORE = 14, WK_MAX = 182;
  const mondayOf = d => addDays(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
  const md = d => { const [, m, dd] = d.split('-').map(Number); return `${m}月${dd}日`; };
  const dayGap = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
  async function fetchRange(from, n) {
    let tasks = [], titles = null, today = null, rank = null;
    for (let i = 0; i < n; i += 62) {
      const r = await api(`/api/mywork/range?office=${encodeURIComponent(SLUG)}&from=${addDays(from, i)}&days=${Math.min(62, n - i)}`);
      tasks = tasks.concat(r.tasks); if (!titles) titles = r.titles; today = r.today; if (!rank) rank = r.rank;
    }
    return { tasks, titles: titles || [], today, rank: rank || [] };
  }
  async function loadByTask(reset) {
    if (reset || !wkFrom) { wkFrom = mondayOf(state.today); wkDays = WK_FIRST; }
    const r = await fetchRange(wkFrom, wkDays);
    wk = { ...r, from: wkFrom }; renderByTask(reset ? 'start' : 'keep');
  }
  async function moreDays() {
    if (wkBusy || !wk || wkDays >= WK_MAX || mwCur() !== 'task') return;
    wkBusy = true;
    try {
      const r = await fetchRange(addDays(wkFrom, wkDays), WK_MORE);
      wk.tasks = wk.tasks.concat(r.tasks); wkDays += WK_MORE; renderByTask('keep');
    } catch (e) { toast(e.message); } finally { wkBusy = false; }
  }
  // 往前一周 / 今天 / 往后一周：整体移动 7 天（往前时多加载 7 天，保证原来看到的日子还在）
  $('#wkNav').addEventListener('click', e => {
    const b = e.target.closest('[data-wshift]'); if (!b) return;
    const n = Number(b.dataset.wshift);
    if (n === 0) { wkFrom = mondayOf(state.today); wkDays = WK_FIRST; } else { wkFrom = addDays(wkFrom || mondayOf(state.today), n); wkDays = Math.max(WK_FIRST, Math.min(WK_MAX, wkDays - n)); }
    loadByTask(false).then(() => { $('#mywork').scrollLeft = 0; }, err => toast(err.message));
  });
  function renderByTask(scroll) {
    if (wkHold && Date.now() - wkHold < 15000) { wkPend = wkPend === 'keep' || scroll === 'keep' ? 'keep' : scroll || 'keep'; return; }
    wkPend = null;
    const p = workPrefs(), body = $('#mywork'), keepL = body.scrollLeft, keepT = body.scrollTop;
    const rows = WK.byTask(wk.tasks, wk.titles, wk.rank);
    const dates = Array.from({ length: wkDays }, (_, i) => addDays(wkFrom, i));
    $('#wkLabel').textContent = `${md(dates[0])} 起`;
    document.querySelectorAll('[data-wshift="0"]').forEach(b => b.classList.toggle('active', wkFrom === mondayOf(state.today)));
    const mins = wk.tasks.reduce((s, t) => s + t.end_min - t.start_min, 0), busyRows = rows.filter(r => r.mins).length;
    $('#mwSub').textContent = rows.length ? `${busyRows} 项任务有安排 · 共 ${hrs(mins)} 小时 · 点一行修改日期，拖 ⋮⋮ 调整上下顺序` : '还没有任务 · 点击「＋ 新任务」这一行添加';
    const dcls = d => { const wd = new Date(d + 'T00:00:00').getDay(); return `${d === wk.today ? 'today' : ''} ${wd === 0 || wd === 6 ? 'weekend' : ''} ${wd === 1 ? 'mon' : ''}`; };
    const head = dates.map(d => { const dt = new Date(d + 'T00:00:00'); return `<div class="wk-dh ${dcls(d)}" data-date="${d}"><b>${dt.getMonth() + 1}/${dt.getDate()}</b><span>周${'日一二三四五六'[dt.getDay()]}</span><i class="wk-rs" data-rs="day" title="拖动调整列宽"></i></div>`; }).join('');
    // 一项任务从开始日期到结束日期画成一整条（中间的周末 / 空着的日子也连着），和「按日期」的进度条一个样子；看不到的那头截掉、没有手柄
    const d0 = dates[0], d1 = dates[dates.length - 1];
    const barOf = (r, ri) => {
      if (!r || !r.tasks.length || r.to < d0 || r.from > d1) return null;
      const s = r.from < d0 ? d0 : r.from, e = r.to > d1 ? d1 : r.to, n = dayGap(s, e) + 1;
      const hl = r.from >= d0 ? '<i class="wk-h l" data-h="l" title="拖动改开始日期"></i>' : '', hr = r.to <= d1 ? '<i class="wk-h r" data-h="r" title="拖动改结束日期"></i>' : '';
      const tip = `${r.title} · ${md(r.from)}${r.to !== r.from ? ' – ' + md(r.to) : ''} · ${hrs(r.mins)}h`;
      return { s, html: `<div class="bar mine wk-bar c-${r.color} ${r.tasks.every(t => t.overtime) ? 'ot' : ''} ${hl ? '' : 'cut-l'} ${hr ? '' : 'cut-r'}" data-ri="${ri}" data-from="${r.from}" data-to="${r.to}" title="${esc(tip)}" style="width:calc(var(--wk-day) * ${n} - 8px)">${hl}<span class="t" translate="no">${r.priv ? LOCK : ''}${esc(r.title)}</span>${hr}</div>` };
    };
    const cells = (r, ri) => { const b = barOf(r, ri); return dates.map(d => `<div class="wk-c ${dcls(d)}" data-date="${d}" data-ri="${ri}">${b && d === b.s ? b.html : ''}</div>`).join(''); };
    const rowsHtml = rows.map((r, ri) => `<div class="wk-tn ${r.mins ? '' : 'idle'}" data-ri="${ri}" title="${esc(r.title)}${r.from ? ` · ${md(r.from)}${r.to !== r.from ? ' – ' + md(r.to) : ''}` : ''}"><i class="wk-grip" data-grip title="拖动调整上下顺序">⋮⋮</i><i class="sw c-${r.color}"></i><span class="t" translate="no">${r.priv ? LOCK : ''}${esc(r.title)}</span>${r.mins ? `<span class="h">${hrs(r.mins)}h</span>` : ''}</div>${cells(r, ri)}`).join('');
    body.innerHTML = `<div class="wk-grid" style="--wk-task:min(${p.cols.task}px,46vw);--wk-day:${p.cols.day}px;grid-template-columns:var(--wk-task) repeat(${dates.length},var(--wk-day))">
      <div class="wk-corner">任务 · ${rows.length} 项<i class="wk-rs" data-rs="task" title="拖动调整列宽"></i></div>${head}
      ${rowsHtml}<div class="wk-tn add" data-ri="new">＋ 新任务</div>${cells(null, 'new')}</div>`;
    wkRows = rows;
    if (scroll === 'keep') { body.scrollLeft = keepL; body.scrollTop = keepT; } else { body.scrollLeft = 0; body.scrollTop = 0; }
    requestAnimationFrame(wkMaybeMore);
  }
  function wkMaybeMore() {
    const b = $('#mywork');
    if (tab === 'mywork' && mwCur() === 'task' && wk && b.scrollLeft + b.clientWidth > b.scrollWidth - workPrefs().cols.day * 4) moreDays();
  }
  $('#mywork').addEventListener('scroll', () => { if (mwCur() === 'task') wkMaybeMore(); }, { passive: true });
  // 拖动任务条两端改日期：左端改开始、右端改结束，按整天吸附，松手保存（鼠标 / 触摸都用 pointer 事件）
  let wkDragEnd = 0;
  const wkRelease = () => { wkHold = 0; if (wkPend && wk) renderByTask(wkPend); };
  $('#mywork').addEventListener('pointerdown', e => {
    const h = e.target.closest('[data-h]'); if (!h || !wk || (e.button && e.pointerType === 'mouse')) return;
    const cell = h.closest('.wk-c'), r = wkRows[Number(cell.dataset.ri)]; if (!r || !r.tasks.length) return;
    e.preventDefault(); e.stopPropagation();
    const side = h.dataset.h, x0 = e.clientX, dw = cell.getBoundingClientRect().width, grid = $('#mywork .wk-grid');
    let n = 0, moved = false;
    try { h.setPointerCapture(e.pointerId); } catch {}
    wkHold = Date.now();
    document.body.classList.add('col-resizing');
    const range = () => {
      let from = r.from, to = r.to;
      if (side === 'l') from = addDays(r.from, n); else to = addDays(r.to, n);
      if (from > to) { if (side === 'l') from = to; else to = from; }
      return { from, to };
    };
    const bar = h.closest('.wk-bar'), first = grid.querySelector('.wk-dh').dataset.date, last = [...grid.querySelectorAll('.wk-dh')].pop().dataset.date;
    const paint = () => { // 预览：格子高亮 + 条子跟着伸缩
      const { from, to } = range(), s = from < first ? first : from, e = to > last ? last : to;
      grid.querySelectorAll('.wk-c.wk-prev').forEach(c => c.classList.remove('wk-prev'));
      grid.querySelectorAll(`.wk-c[data-ri="${cell.dataset.ri}"]`).forEach(c => { if (c.dataset.date >= from && c.dataset.date <= to) c.classList.add('wk-prev'); });
      bar.style.left = `calc(var(--wk-day) * ${dayGap(cell.dataset.date, s)} + 4px)`; bar.style.width = `calc(var(--wk-day) * ${dayGap(s, e) + 1} - 8px)`;
    };
    const move = ev => {
      const k = Math.round((ev.clientX - x0) / dw);
      if (Math.abs(ev.clientX - x0) > 4) moved = true;
      if (k !== n) { n = k; paint(); }
    };
    const up = async () => {
      h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up);
      document.body.classList.remove('col-resizing');
      if (moved) wkDragEnd = Date.now();
      const { from, to } = range();
      if (!moved || (from === r.from && to === r.to)) { grid.querySelectorAll('.wk-prev').forEach(c => c.classList.remove('wk-prev')); bar.style.left = bar.style.width = ''; if (moved && !wkPend) wkPend = 'keep'; wkRelease(); return; }
      wkHold = 0; wkPend = null; // 没拖动 = 点击，交给 click 打开编辑
      // 原来有周末的任务、或者拖到了周末那天：包括周末；否则新加的日子跳过周末
      const weekends = r.tasks.some(t => WK.weekend(t.date)) || WK.weekend(side === 'l' ? from : to);
      try { await api('/api/tasks/span', { method: 'PUT', body: { office: SLUG, ids: r.tasks.map(t => t.id), from, to, weekends, title: r.title, color: r.color, private: r.priv } }); }
      catch (err) { toast(err.message); }
      refreshTasks();
    };
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
  });
  // 拖动 ⋮⋮ 调整上下顺序：鼠标按住就拖；手机上长按 ⋮⋮ 一下（0.3 秒）再拖。松手保存到自己的个人设置（按办公室分开），同名的几行一起挪
  $('#mywork').addEventListener('pointerdown', e => {
    const g = e.target.closest('[data-grip]'); if (!g || !wk || (e.button && e.pointerType === 'mouse')) return;
    const tn = g.closest('.wk-tn'), r = wkRows[Number(tn.dataset.ri)]; if (!r) return;
    e.preventDefault(); e.stopPropagation();
    const body = $('#mywork'), touch = e.pointerType !== 'mouse', x0 = e.clientX, y0 = e.clientY;
    let on = !touch, target = null, timer = null;
    try { g.setPointerCapture(e.pointerId); } catch {}
    wkHold = Date.now();
    const start = () => { on = true; body.classList.add('wk-sorting'); body.querySelectorAll(`.wk-tn[data-ri]`).forEach(x => { const w = wkRows[Number(x.dataset.ri)]; if (w && w.title === r.title) x.classList.add('wk-drag'); }); if (navigator.vibrate) try { navigator.vibrate(10); } catch {} };
    if (touch) timer = setTimeout(start, 300); else start();
    const mark = y => {
      body.querySelectorAll('.wk-drop-b, .wk-drop-a').forEach(x => x.classList.remove('wk-drop-b', 'wk-drop-a'));
      const tns = [...body.querySelectorAll('.wk-tn[data-ri]:not(.add)')];
      if (!tns.length) return (target = null);
      let el = tns.find(x => { const b = x.getBoundingClientRect(); return y >= b.top && y < b.bottom; });
      let after = false;
      if (!el) { const f = tns[0].getBoundingClientRect(); el = y < f.top ? tns[0] : tns[tns.length - 1]; after = y >= f.top; }
      else { const b = el.getBoundingClientRect(); after = y > b.top + b.height / 2; }
      const w = wkRows[Number(el.dataset.ri)];
      target = w && w.title !== r.title ? { title: w.title, after } : null;
      if (target) el.classList.add(after ? 'wk-drop-a' : 'wk-drop-b');
    };
    const move = ev => {
      if (!on) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 10) { clearTimeout(timer); timer = null; } return; }
      const b = body.getBoundingClientRect(); // 拖到上下边缘时自动滚动
      if (ev.clientY < b.top + 64) body.scrollTop -= 12; else if (ev.clientY > b.bottom - 24) body.scrollTop += 12;
      mark(ev.clientY);
    };
    const up = async () => {
      clearTimeout(timer);
      g.removeEventListener('pointermove', move); g.removeEventListener('pointerup', up); g.removeEventListener('pointercancel', up);
      body.classList.remove('wk-sorting');
      body.querySelectorAll('.wk-drag, .wk-drop-b, .wk-drop-a').forEach(x => x.classList.remove('wk-drag', 'wk-drop-b', 'wk-drop-a'));
      if (!on || !target) { if (on) wkDragEnd = Date.now(); wkRelease(); return; }
      wkDragEnd = Date.now(); wkHold = 0;
      const old = wk.rank;
      wk.rank = WK.moveTitle(wk.rank, r.title, target.title, target.after, wkRows.map(w => w.title));
      renderByTask('keep');
      try { wk.rank = (await api(`/api/mywork/order?office=${encodeURIComponent(SLUG)}`, { method: 'PUT', body: { order: wk.rank } })).rank; }
      catch (err) { wk.rank = old; toast(err.message); }
      renderByTask('keep');
    };
    g.addEventListener('pointermove', move); g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up);
  });
  /** 点一行的任何地方（任务名或任意一天的格子）都一样：已有任务 → 改日期；最后一行 → 添加 */
  function byTaskClick(e) {
    if (!wk || e.target.closest('[data-rs], [data-grip]')) return;
    if (wkDragEnd && Date.now() - wkDragEnd < 400) return; // 刚拖完两端 / 刚调完顺序：不当成点击
    const el = e.target.closest('.wk-c[data-ri], .wk-tn[data-ri]'); if (!el) return;
    const ri = el.dataset.ri; let date = el.dataset.date || null;
    const bar = e.target.closest('.wk-bar');
    if (bar && date) { const b = el.getBoundingClientRect(); date = addDays(date, Math.max(0, Math.floor((e.clientX - b.left) / b.width))); } // 点在条上的哪一天
    const r = ri === 'new' ? null : wkRows[Number(ri)];
    if (r && r.tasks.length) return spanModal(r, date);
    spanModal(null, date, r ? { title: r.title, color: r.color, private: r.priv } : {});
  }
  /** 按任务的编辑 / 添加：改的是日期（几日到几日），不是时间。时间在「按日期」里按天改 */
  function spanModal(row, at, pre = {}) {
    const DE = (state.config.dayEndHour || 18) * 60, DS = (state.config.dayStartHour || 8) * 60;
    const first = row ? row.tasks.slice().sort((a, b) => (a.date < b.date ? -1 : 1))[0] : null;
    const from0 = row ? row.from : at || state.today, to0 = row ? row.to : at || state.today;
    const wkEnd0 = row ? row.tasks.some(t => WK.weekend(t.date)) : WK.weekend(from0);
    let color = row ? row.color : pre.color || COLORS[Math.floor(Math.random() * COLORS.length)], ot = false;
    const title = row ? row.title : pre.title || '', priv = row ? row.priv : !!pre.private;
    const opts = (from, to, sel) => { let o = ''; for (let m = from; m <= to; m += 30) o += `<option value="${hm(m)}" ${m === sel ? 'selected' : ''}>${hm(m)}</option>`; return o; };
    const dayTask = row && at && row.days[at];
    modal(`<h3>${row ? '编辑任务' : '添加任务'}</h3><p class="desc">一行是一项任务，可以跨好几天 · 只有你自己能编辑自己的任务</p>
      <div class="field"><label>在做什么</label><input class="input" id="sTitle" maxlength="60" placeholder="例如：远程办公室程序开发" value="${esc(title)}"></div>
      <div class="row2"><div class="field"><label>从</label><input class="input" type="date" id="sFrom" value="${from0}"></div>
        <div class="field"><label>到</label><input class="input" type="date" id="sTo" value="${to0}"></div></div>
      ${row ? `<p class="span-tm">每天 ${hm(first.start_min)}–${hm(first.end_min)}，延长出来的日子也用这个时间<small>某一天的时间请在「按日期」里改</small></p>`
        : `<div class="row2"><div class="field"><label>开始</label><select class="input" id="sStart">${opts(6 * 60, 23 * 60 + 30, DS)}</select></div>
        <div class="field"><label>结束</label><select class="input" id="sEnd"></select></div></div>`}
      <label class="priv-row switch-row" style="border:0;padding:0"><span class="tx">包括周六、周日<small>关掉后新加的日子跳过周末</small></span><span class="switch"><input type="checkbox" id="sWkEnd" ${wkEnd0 ? 'checked' : ''}><i></i></span></label>
      <label class="priv-row switch-row" style="border:0;padding:0"><span class="tx">文字仅自己看到，其他人看到为<span class="mask">****</span><small>时间段对同事照常可见，只隐藏任务内容</small></span><span class="switch"><input type="checkbox" id="sPriv" ${priv ? 'checked' : ''}><i></i></span></label>
      <div class="field" style="display:flex;align-items:center;justify-content:space-between">
        ${row ? '<span class="span-n" id="sCount"></span>' : `<label class="check"><input type="checkbox" id="sOt">加班，可选${hm(DE)}后</label>`}
        <div class="swatches">${COLORS.map(c => `<button type="button" data-color="${c}" style="background:${COLOR_HEX[c]}" class="${c === color ? 'on' : ''}"></button>`).join('')}</div></div>
      ${row ? '' : '<p class="span-n" id="sCount"></p>'}
      <div class="err" id="sErr"></div>
      <div class="modal-foot">${row ? '<button class="btn danger" id="sDel">删除</button>' : ''}${dayTask ? '<button class="btn light" id="sDay">只改这一天</button>' : ''}<span class="spacer"></span><button class="btn light" id="sCancel">取消</button><button class="btn" id="sSave">保存</button></div>`, {
      onMount(m, close) {
        const $m = q => m.querySelector(q), err = $m('#sErr');
        const count = () => {
          err.textContent = '';
          try {
            const pl = WK.spanPlan(row ? row.tasks : [], $m('#sFrom').value, $m('#sTo').value, $m('#sWkEnd').checked);
            const n = pl.keep.length + pl.add.length;
            $m('#sCount').textContent = `共 ${n} 天${pl.add.length && row ? ` · 新加 ${pl.add.length} 天` : ''}${pl.del.length ? ` · 去掉 ${pl.del.length} 天` : ''}`;
            return true;
          } catch (e) { $m('#sCount').textContent = ''; err.textContent = e.message; return false; }
        };
        ['#sFrom', '#sTo', '#sWkEnd'].forEach(k => $m(k).addEventListener('change', count));
        $m('#sFrom').addEventListener('change', () => { if ($m('#sTo').value < $m('#sFrom').value) { $m('#sTo').value = $m('#sFrom').value; count(); } });
        count();
        const endSel = $m('#sEnd');
        const fillEnd = () => {
          if (!endSel) return;
          const max = ot ? 24 * 60 : DE, cur = endSel.value ? Number(endSel.value.slice(0, 2)) * 60 + Number(endSel.value.slice(3)) : DE;
          let v = Math.min(cur, max); if (ot && v <= DE) v = Math.min(DE + 120, 24 * 60);
          endSel.innerHTML = opts(6 * 60 + 30, max, v);
        };
        fillEnd();
        if ($m('#sOt')) $m('#sOt').onchange = e => { ot = e.target.checked; fillEnd(); };
        m.querySelectorAll('[data-color]').forEach(b => (b.onclick = () => { color = b.dataset.color; m.querySelectorAll('[data-color]').forEach(x => x.classList.toggle('on', x === b)); }));
        $m('#sCancel').onclick = close;
        if ($m('#sDay')) $m('#sDay').onclick = () => { close(); taskModal(dayTask, null, dayTask.date); };
        $m('#sSave').onclick = async () => {
          if (!count()) return;
          const body = { office: SLUG, ids: row ? row.tasks.map(t => t.id) : [], from: $m('#sFrom').value, to: $m('#sTo').value, weekends: $m('#sWkEnd').checked, title: $m('#sTitle').value, color, private: $m('#sPriv').checked };
          if (!row) Object.assign(body, { start: $m('#sStart').value, end: endSel.value, overtime: ot });
          try { await api('/api/tasks/span', { method: 'PUT', body }); close(); refreshTasks(); } catch (e) { err.textContent = e.message; }
        };
        const del = $m('#sDel');
        if (del) del.onclick = async () => {
          if (!(await UI.confirm({ title: '删除任务', body: `删除「${row.title}」这一行的 ${row.tasks.length} 天安排？删除后不能恢复。`, okText: '删除', danger: true }))) return;
          try { for (const t of row.tasks) await api(`/api/tasks/${t.id}`, { method: 'DELETE' }); close(); refreshTasks(); } catch (e) { toast(e.message); }
        };
        setTimeout(() => $m('#sTitle').focus(), 50);
      },
    });
  }
  // 拖动列宽：任务列 / 时间轴列（左上角右边缘）/ 每个日期表头右边缘（该视图所有日期列一起变）
  $('#mywork').addEventListener('pointerdown', e => {
    const h = e.target.closest('[data-rs]'); if (!h) return;
    e.preventDefault(); e.stopPropagation();
    const grid = h.closest('.wk-grid'), k = h.dataset.rs, [mn, mx0] = WK.COLS[k], x0 = e.clientX;
    const mx = k === 'task' ? Math.max(mn, Math.min(mx0, Math.floor(innerWidth * 0.46))) : mx0;
    const w0 = Math.max(mn, Math.min(mx, Math.round(h.parentElement.getBoundingClientRect().width))); // 手机上任务列最宽 46vw，从看到的宽度开始拖
    let w = w0, moved = false;
    try { h.setPointerCapture(e.pointerId); } catch { /* 无所谓 */ }
    h.classList.add('on'); document.body.classList.add('col-resizing');
    const mv = ev => { moved = true; w = Math.max(mn, Math.min(mx, Math.round(w0 + ev.clientX - x0))); grid.style.setProperty(k === 'task' ? '--wk-task' : k === 'time' ? '--wk-time' : k === 'timeAxis' ? '--wk-axis' : '--wk-day', w + 'px'); };
    const up = () => {
      h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up);
      h.classList.remove('on'); document.body.classList.remove('col-resizing');
      if (moved && w !== workPrefs().cols[k]) saveWork({ cols: { ...workPrefs().cols, [k]: w } }).catch(err => toast(err.message));
    };
    h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
  });

  // ---------- 加载 ----------
  // ---------- 办公室切换 ----------
  function renderSwitcher() {
    const b = $('#officeSwitch'); if (!b) return;
    const o = state.office;
    b.hidden = !state.me;
    b.innerHTML = `${o ? `<span class="os-name" translate="no">${esc(o.name)}</span>` : '<span class="os-name">选择办公室</span>'}${o && o.role === 'viewer' ? '<span class="rb v">旁观</span>' : ''}<svg viewBox="0 0 12 12" width="11" height="11"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;
  }
  const ROLE = { admin: '管理员', member: '成员', viewer: '旁观' };
  $('#officeSwitch').onclick = e => {
    e.stopPropagation();
    if ($('#osMenu')) { $('#osMenu').remove(); return; }
    const d = document.createElement('div'); d.id = 'osMenu'; d.className = 'dropdown os-menu os-pop';
    const offs = (state.officials || []).filter(o => !state.offices.some(x => x.slug === o.slug));
    d.innerHTML = `<div class="dd-h">我的办公室</div>${state.offices.map(o => `<button data-slug="${esc(o.slug)}" class="${o.slug === SLUG ? 'cur' : ''}">
        <span class="oi">${esc(o.name.slice(0, 1))}</span><span class="on"><span translate="no">${esc(o.name)}</span><small>${o.members} 人 · ${o.deskCount} 个工位</small></span><span class="rb ${o.role === 'admin' ? 'a' : ''}">${ROLE[o.role]}</span>${o.slug === SLUG ? '<span class="ck">✓</span>' : ''}</button>`).join('') || '<div class="dd-empty">还没有加入任何办公室</div>'}
      ${offs.length ? `<div class="dd-h os-off-h">官方办公室</div>${offs.map(o => `<button data-slug="${esc(o.slug)}" class="os-off ${o.slug === SLUG ? 'cur' : ''}">
        <span class="oi off">${esc(o.name.slice(0, 1))}</span><span class="on"><span translate="no">${esc(o.name)}</span><small>${o.members} 人 · ${o.deskCount} 个工位</small></span>${o.open ? `<span class="rb ${o.full ? '' : 'op'}">${o.full ? '已满' : '可加入'}</span>` : ''}</button>`).join('')}` : ''}
      ${state.me && state.me.isAdmin && state.config.trialEnabled !== false ? `<div class="dd-h os-off-h">网站管理员</div><button data-a="trial" class="os-off os-trial ${SLUG === 'trial' ? 'cur' : ''}">
        <span class="oi off">体</span><span class="on"><span>体验办公室</span><small>新人还没有办公室时先坐这里 · 只能查看</small></span>${SLUG === 'trial' ? '<span class="ck">✓</span>' : ''}</button>` : ''}
      <hr><button data-a="create">＋ 创建办公室</button><button data-a="join">用邀请码加入</button>
      ${state.office && state.office.role !== 'viewer' && !state.office.trial ? '<button data-a="members">成员与邀请</button>' : ''}<button data-a="all" class="os-all">浏览所有办公室 ›</button>`;
    $('#officeSwitch').after(d);
    d.onclick = ev => {
      ev.stopPropagation();
      const t = ev.target.closest('button'); if (!t || t.disabled) return;
      d.remove();
      if (t.dataset.a === 'all') return browseAll();
      if (t.dataset.slug) { if (t.dataset.slug !== SLUG) goOffice(t.dataset.slug); return; }
      if (t.dataset.a === 'trial') { if (SLUG !== 'trial') location.href = '/o/trial'; return; } // 不记成「上次的办公室」
      ({ create: createOfficeModal, join: () => joinModal(), members: membersModal })[t.dataset.a]();
    };
    setTimeout(() => document.addEventListener('click', function f(ev) { if (!d.contains(ev.target)) { d.remove(); document.removeEventListener('click', f); } }), 0);
  };

  // 「浏览所有办公室」：打开 广场 → 所有办公室（官方 / 公开 / 仅参观 / 私密）
  function browseAll() {
    try { localStorage.setItem('lw_pz_kind', 'offices'); } catch { /* */ }
    if (window.Plaza) Plaza.setKind('offices');
    // 办公室里 / 大厅里：直接切到「广场」；申请页等其他页面：回首页的广场
    if ((SLUG && state.office) || (!SLUG && !$('#navTabs').hidden)) return setTab('plaza');
    location.href = '/#plaza';
  }
  function createOfficeModal() {
    let n = 6, sceneId = null;
    modal(`<h3>创建办公室</h3><p class="desc">你会成为这个办公室的管理员。不同办公室之间的工位、甘特图、设施、实时状态和语音完全隔离。</p>
      <div class="field"><label>办公室名称</label><input class="input" id="coName" maxlength="24" placeholder="例如：柠檬设计部" title="名称会显示在顶栏和墙上，全站唯一"></div>
      <div class="os-sec"><div class="os-lb">工位数量</div><div class="seg" id="coN">${SEATS.map(i => `<button data-n="${i}">${i}</button>`).join('')}</div></div>
      <div class="os-sec"><div class="os-lb">场景</div><div class="scene-pick" id="coScenes"></div></div>
      <div class="err" id="coErr"></div><div class="actions"><button class="btn primary" id="coGo">创建并进入</button></div>`, {
      onMount(m) {
        const draw = () => {
          m.querySelectorAll('#coN button').forEach(b => b.classList.toggle('on', +b.dataset.n === n));
          const list = Scenes.forSeats(n); if (!list.some(s => s.id === sceneId)) sceneId = list[0].id;
          const box = m.querySelector('#coScenes');
          box.innerHTML = scenePickHtml(list, sceneId);
          drawThumbs(box, { view: 'iso' });
        };
        m.querySelector('#coN').onclick = e => { const b = e.target.closest('button'); if (b) { n = +b.dataset.n; draw(); } };
        m.querySelector('#coScenes').onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.sc) { sceneId = b.dataset.sc; draw(); } };
        draw(); m.querySelector('#coName').focus();
        m.querySelector('#coGo').onclick = async () => {
          try { const r = await api('/api/offices', { body: { name: m.querySelector('#coName').value, deskCount: n, sceneId } }); goOffice(r.office.slug); }
          catch (err) { m.querySelector('#coErr').textContent = err.message; }
        };
      },
    });
  }
  function joinModal(code = '') {
    modal(`<h3>加入办公室</h3><p class="desc">向办公室里的同事要一个邀请码或邀请链接。</p>
      <div class="field"><label>邀请码 / 邀请链接</label><input class="input" id="jnCode" value="${esc(code)}" placeholder="例如 7KQ2MX9A"></div>
      <div class="jn-prev" id="jnPrev"></div><div class="err" id="jnErr"></div><div class="actions"><button class="btn primary" id="jnGo">加入</button></div>`, {
      onMount(m) {
        const inp = m.querySelector('#jnCode'), parse = () => { const v = inp.value.trim(); const mm = v.match(/join\/([A-Za-z0-9]+)/); return (mm ? mm[1] : v).toUpperCase(); };
        let t; inp.oninput = () => { clearTimeout(t); t = setTimeout(async () => {
          const c = parse(); if (c.length < 4) { m.querySelector('#jnPrev').innerHTML = ''; return; }
          try { const r = await api('/api/invite/' + encodeURIComponent(c)); m.querySelector('#jnPrev').innerHTML = `将加入「<b>${esc(r.office.name)}</b>」· ${r.office.members} 位成员${r.office.joined ? '（你已经是成员）' : ''}`; m.querySelector('#jnErr').textContent = ''; }
          catch (err) { m.querySelector('#jnPrev').innerHTML = ''; m.querySelector('#jnErr').textContent = err.message; }
        }, 250); };
        inp.focus(); if (code) inp.oninput();
        m.querySelector('#jnGo').onclick = async () => {
          try { const r = await api('/api/join', { body: { code: parse() } }); goOffice(r.office.slug); }
          catch (err) { m.querySelector('#jnErr').textContent = err.message; }
        };
      },
    });
  }
  // ---------- 成员与邀请：链接 + 一键复制 + 二维码 + 邀请卡片；管理员能移出 / 拉黑 / 解除 ----------
  const invLink = c => Invite.link(c, state.config.publicUrl);
  async function membersModal() {
    try { await NEED_INVITE(); } catch (err) { return toast(err.message); }
    const o = state.office; if (!o) return;
    const r = await oapi('/members');
    const isAdm = r.role === 'admin';
    let bans = r.bans || [];
    const banHtml = () => !isAdm ? '' : `<div class="os-lb" style="margin-top:18px">黑名单（${bans.length}）<small>被移出并拉黑的人不能再用邀请链接或邀请码加入</small></div>
      ${bans.length ? `<div class="mem-list">${bans.map(u => `<div class="mem" data-uid="${u.id}"><img loading="lazy" decoding="async" src="${av(u)}" alt=""><span class="mn">${UI.fullHtml(u)}</span><span class="md">${esc(u.reason || '未填写原因')} · ${fmtTime(u.created_at)}${u.by_name ? ` · <span translate="no">${esc(UI.full({ nick: u.by_nick, username: u.by_name }))}</span>` : ''}</span><button class="btn light sm" data-unban>解除</button></div>`).join('')}</div>` : '<div class="hint">暂无</div>'}`;
    const invite = r.inviteCode ? `<div class="invite" id="ivBox">
        <div class="iv-qr" id="ivQr" title="扫码加入">${Invite.svg(invLink(r.inviteCode), { size: 168 })}</div>
        <div class="iv-main"><div class="iv-lb">邀请链接 <small>只发给你想邀请的人；打开后登录或注册即可加入</small></div>
          <div class="iv-row"><input class="input" id="ivLink" readonly value="${esc(invLink(r.inviteCode))}"><button class="btn primary sm" id="ivCopy">复制链接</button></div>
          <div class="iv-code">邀请码 <b id="ivCode">${esc(r.inviteCode)}</b><button class="btn light sm" id="ivCard">保存二维码图片</button>${isAdm ? '<button class="btn light sm" id="ivReset">重置邀请码</button>' : ''}</div>
          <div class="hint">${r.inviteAdminOnly ? '本办公室设置了「仅管理员可邀请」。' : ''}重置邀请码后，旧链接和旧二维码会立刻失效。</div></div></div>`
      : `<div class="invite none">本办公室设置了「仅管理员可邀请」，请联系管理员获取邀请链接。</div>`;
    const { el: m, close } = modal(`<h3>成员与邀请 · ${esc(o.name)}</h3>${invite}
      <div class="mem-list">${r.members.map(u => `<div class="mem" data-uid="${u.id}"><img loading="lazy" decoding="async" src="${av(u)}" alt=""><span class="mn">${isAdm ? UI.fullHtml(u) : `<span translate="no" ${UI.hasNick(u) ? `title="@${esc(u.username)}"` : ''}>${esc(UI.dn(u))}</span>`}${u.id === state.me.id ? '<small>（你）</small>' : ''}</span>
        <span class="md">${u.desk ? `${u.desk} 号工位` : '未入座'}${(r.voice || []).includes(u.id) ? ' · 语音中' : ''}</span><span class="rb ${u.role === 'admin' ? 'a' : ''}">${ROLE[u.role]}${u.id === o.owner ? ' · 创建者' : ''}</span>
        ${isAdm && canRemove(u) ? '<span class="mem-a"><button class="btn light sm" data-kick>移出</button><button class="btn light sm danger" data-kick data-ban>移出并拉黑</button></span>' : ''}</div>`).join('')}</div>
      <div id="banBox">${banHtml()}</div>
      <div class="actions">${r.role !== 'viewer' && o.owner !== state.me.id ? '<button class="btn light" id="mmQuit">退出这个办公室</button>' : ''}<button class="btn primary" id="mmOk">好的</button></div>`, { wide: true });
    m.querySelector('#mmOk').onclick = close;
    const q = m.querySelector('#mmQuit'); if (q) q.onclick = () => { close(); quitOffice(); };
    const cp = m.querySelector('#ivCopy');
    if (cp) cp.onclick = async () => { const i = m.querySelector('#ivLink'); let ok = false; try { await navigator.clipboard.writeText(i.value); ok = true; } catch { i.select(); i.setSelectionRange(0, 999); try { ok = document.execCommand('copy'); } catch {} } toast(ok ? '邀请链接已复制' : '已选中链接，长按即可复制'); };
    const cd = m.querySelector('#ivCard');
    if (cd) cd.onclick = () => inviteCard(o.name, m.querySelector('#ivCode').textContent);
    const rs = m.querySelector('#ivReset');
    if (rs) rs.onclick = async () => {
      if (!(await UI.confirm({ title: '重置邀请', body: '重置后，旧的邀请码、链接和二维码立刻失效，确定吗？', okText: '重置', danger: true }))) return;
      const x = await oapi('/invite/reset', { method: 'POST' });
      m.querySelector('#ivCode').textContent = x.inviteCode; m.querySelector('#ivLink').value = invLink(x.inviteCode);
      m.querySelector('#ivQr').innerHTML = Invite.svg(invLink(x.inviteCode), { size: 168 });
      state.office.inviteCode = x.inviteCode; toast('邀请码已重置，旧链接和二维码已失效');
    };
    m.querySelectorAll('[data-kick]').forEach(b => b.onclick = async () => {
      const row = b.closest('.mem');
      if (await removeMember(Number(row.dataset.uid), row.querySelector('.mn').textContent, b.hasAttribute('data-ban'))) membersModal();
    });
    const bindUnban = () => m.querySelectorAll('[data-unban]').forEach(b => b.onclick = async () => {
      const row = b.closest('.mem'), name = row.querySelector('.mn').textContent;
      if (!(await UI.confirm({ title: '解除拉黑', body: `把 ${name} 移出黑名单？之后 TA 可以再用邀请链接加入。`, okText: '解除' }))) return;
      try { const x = await oapi('/bans/' + row.dataset.uid, { method: 'DELETE' }); bans = x.bans; m.querySelector('#banBox').innerHTML = banHtml(); bindUnban(); toast('已解除'); } catch (err) { toast(err.message); }
    });
    bindUnban();
  }
  function fmtTime(ms) { const d = new Date(ms), p = n => String(n).padStart(2, '0'); return `${d.getMonth() + 1}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; }
  /** 邀请卡片：生成 PNG，桌面直接下载；手机 / 微信里显示大图，提示长按保存 */
  async function inviteCard(officeName, code) {
    let url;
    try { url = await Invite.card({ officeName, inviter: state.me && UI.dn(state.me), url: invLink(code) }); } catch (err) { return toast('生成图片失败：' + err.message); }
    const name = window.I18N ? I18N.t('Lemon-Workspace-邀请-{}.png', officeName) : `Lemon-Workspace-邀请-${officeName}.png`;
    const mobile = UI.isMobile() || UI.isWeChat();
    if (!mobile && Invite.download(url, name)) return toast('邀请卡片已保存');
    modal(`<h3>邀请卡片</h3><p class="desc">${UI.isWeChat() ? '长按图片，选择「保存图片」或「发送给朋友」。' : '长按图片保存到相册，或点下面的按钮下载。'}</p>
      <img class="iv-card" src="${url}" alt="邀请卡片">
      <div class="actions"><button class="btn light" id="cdBack">返回</button>${UI.isWeChat() ? '' : '<button class="btn primary" id="cdDl">下载图片</button>'}</div>`, {
      onMount(m) { const b = m.querySelector('#cdDl'); if (b) b.onclick = () => Invite.download(url, name); m.querySelector('#cdBack').onclick = () => membersModal(); },
    });
  }
  // 能不能移出：管理员才有入口；不能移出自己和创建者；其他管理员只有创建者能移出（服务端同样检查）
  const canRemove = u => { const o = state.office; return !!(o && state.me && o.role === 'admin' && u.id !== state.me.id && u.id !== o.owner && (u.role !== 'admin' || state.me.id === o.owner)); };
  /** 移出办公室：ban = false 只移出（之后还能再加入）；ban = true 移出并拉黑（可在成员弹窗里解除）。返回 { members, bans } 或 null */
  function removeMember(uid, name, ban) {
    return new Promise(resolve => {
      const o = state.office;
      const desc = ban ? `TA 会立刻被移出「${esc(o.name)}」（包括语音），工位被释放，并加入本办公室黑名单，不能再用邀请链接、申请或公开加入的方式回来。之后可以在「成员与邀请」里解除。`
        : `TA 会立刻被移出「${esc(o.name)}」（包括语音），工位被释放。不会拉黑：之后 TA 仍可以通过邀请链接、申请或公开加入再回来。`;
      modal(`<h3>${ban ? '移出并拉黑' : '移出办公室'} · ${esc(name)}</h3><p class="desc">${desc}</p>
        <div class="field"><label>原因（可不填；会告诉对方，并记录在操作日志里）</label><input class="input" id="rmWhy" maxlength="100" placeholder="${ban ? '例如：多次辱骂同事' : '例如：项目结束'}"></div>
        <div class="err" id="rmErr"></div><div class="actions"><button class="btn light" id="rmNo">取消</button><button class="btn ${ban ? 'danger' : 'primary'}" id="rmGo">${ban ? '移出并拉黑' : '移出办公室'}</button></div>`, {
        onMount(m, close) {
          let done = null;
          const fin = () => { close(); resolve(done); };
          m.querySelector('#rmNo').onclick = fin; m.querySelector('.close').onclick = fin; $('#modalRoot .backdrop').onclick = fin;
          m.querySelector('#rmGo').onclick = async () => {
            try { done = await oapi('/members/' + uid, { method: 'DELETE', body: { reason: m.querySelector('#rmWhy').value.trim(), ban: !!ban } }); toast(ban ? `已移出并拉黑 ${name}` : `已移出 ${name}`); load(false); fin(); }
            catch (err) { m.querySelector('#rmErr').textContent = err.message; }
          };
        },
      });
    });
  }
  let quitting = false;
  // 被管理员移出后跳到这里：弹一次提示
  function removedNote() {
    let n = null; try { n = JSON.parse(sessionStorage.getItem('lw_removed') || 'null'); sessionStorage.removeItem('lw_removed'); } catch { /* */ }
    if (n) UI.alert({ title: '你已被移出办公室', body: [n.name && I18N.t('已离开「{}」。', n.name), n.msg && I18N.t(n.msg), n.note && I18N.t('原因：{}', n.note)].filter(Boolean).join(' '), danger: true });
  }
  async function quitOffice() {
    if (!(await UI.confirm({ title: '退出办公室', body: `确定退出「${state.office.name}」吗？你的工位会被释放，之后需要邀请码才能重新加入。`, okText: '退出', danger: true }))) return;
    try { quitting = true; Voice.leave(); await oapi('/members/leave', { method: 'POST' }); localStorage.removeItem('lw_last'); location.href = '/'; } catch (err) { toast(err.message); }
  }

  // ---------- 语音 ----------
  let memberMap = {};
  const personOf = uid => memberMap[uid] || (deskOf(uid) || {}).user || { username: '同事', avatar: '' };
  function voiceCtl(uid) {
    const v = Voice.snapshot(); if (!v.joined) return '';
    const p = v.members.find(x => x.uid === uid); if (!p || p.self) return '';
    return `<div class="vctl"><div class="vc-h">${ICO.headset}语音音量</div><input type="range" min="0" max="150" value="${Math.round(p.volume * 100)}" data-vvol><button class="ctx-it" data-vmute><span class="ic">${p.userMuted ? '🔈' : '🔇'}</span>${p.userMuted ? '取消静音 TA' : '只对我静音 TA'}</button></div>`;
  }
  function bindVoiceCtl(root, uid) {
    const r = root.querySelector('[data-vvol]'); if (r) r.oninput = () => Voice.setVolume(uid, r.value / 100);
    const b = root.querySelector('[data-vmute]'); if (b) b.onclick = e => { e.stopPropagation(); const p = Voice.snapshot().members.find(x => x.uid === uid); Voice.setUserMuted(uid, !(p && p.userMuted)); closeCtx(); };
  }
  // 微信内置浏览器经常拿不到麦克风 / 不支持 WebRTC：提示用系统浏览器打开
  const wxHint = base => UI.isWeChat() ? `${base}，点右上角「···」选「在浏览器打开」` : base;
  function renderDock(v = Voice.snapshot()) {
    const d = $('#voiceDock'); if (!d) return;
    People.setVoice(v.members);
    if (!state.office || !state.me || state.office.trial) { d.hidden = true; return; }
    d.hidden = false;
    const viewer = state.office.role === 'viewer';
    // 说话光圈不写进 HTML：只有说话状态变了时，下面直接切 class，不重建整条（否则每次有人开口 / 停顿都重画、动画重来）
    const avs = v.members.map(p => { const u = personOf(p.uid); return `<button class="va ${p.muted ? 'mu' : ''} ${p.userMuted ? 'um' : ''} ${p.self ? 'me' : ''} ${p.zone === 'meet' ? 'meet' : ''}" data-vuid="${p.uid}" title="${esc(UI.dn(u))}${p.self ? '（你）' : ''}${p.muted ? ' · 已闭麦' : ''}${p.state && !p.self && p.state !== 'connected' ? ' · 连接中…' : ''}">
      <img loading="lazy" decoding="async" src="${av(u)}" alt=""><i class="vm">${p.muted ? ICO.micOff : ''}</i>${p.state && !p.self && p.state !== 'connected' ? '<i class="vw"></i>' : ''}</button>`; }).join('');
    let cls, html;
    if (!v.joined) {
      cls = 'voice-dock';
      html = `<span class="vd-t">${ICO.headset}<b>办公室语音</b><small>${v.members.length ? `${v.members.length}/${v.max} 人在聊` : '还没人，来开个头'}</small></span>
        <div class="vd-avs">${avs}</div>
        <button class="btn primary sm" id="vJoin" ${viewer || state.office.frozen || v.joining || !v.hasRTC || v.members.length >= v.max ? 'disabled' : ''}>${v.joining ? '连接中…' : v.members.length >= v.max ? `已满 ${v.max} 人` : '加入语音'}</button>
        ${!v.hasRTC ? `<small class="vd-warn">${wxHint('当前浏览器不支持语音')}</small>` : state.office.frozen ? '<small class="vd-warn">办公室已冻结</small>' : viewer ? '<small class="vd-warn">旁观模式不能加入</small>' : v.members.length >= v.max ? `<small class="vd-warn vd-full">语音已满 ${v.max} 人，有人离开后就能加入</small>` : ''}`;
    } else {
      const micState = !v.canMic ? 'none' : v.muted ? 'off' : 'on';
      cls = 'voice-dock joined';
      html = `<button class="vd-mic ${micState}" id="vMic" ${!v.canMic ? 'disabled' : ''} title="${!v.canMic ? '没有麦克风权限，只能收听' : v.muted ? '点击开麦，或按住空格说话' : '点击闭麦'}">${micState === 'on' ? ICO.mic : ICO.micOff}</button>
        <span class="vd-t"><b>${!v.canMic ? '仅收听' : v.ptt ? '正在说话…' : v.muted ? '已闭麦' : '麦克风已开'}</b><small>${!v.canMic ? (v.secure ? '未获得麦克风权限' : '需要 HTTPS 才能用麦克风') : v.muted || v.ptt ? (UI.isMobile() ? '点左边按钮开麦' : '按住空格说话') : `${v.members.length}/${v.max} 人`}</small></span>
        <div class="vd-avs">${avs}</div>
        ${v.needUnlock ? '<button class="btn light sm" id="vUnlock">🔊 点击收听</button>' : ''}
        ${(v.mic === 'denied' || v.mic === 'unavailable') && UI.isWeChat() ? `<small class="vd-warn">${wxHint('微信里拿不到麦克风')}</small>` : ''}
        ${v.myZone === 'meet' ? '<span class="vd-zone" title="会议桌上的人只彼此听得到">会议桌私聊中</span>' : ''}
        <button class="vd-leave" id="vLeave" title="离开语音">${ICO.leave}</button>`;
    }
    const spk = () => { const on = new Set(v.members.filter(p => p.speaking).map(p => p.uid)); d.querySelectorAll('.va').forEach(b => b.classList.toggle('spk', on.has(+b.dataset.vuid))); };
    const key = cls + '\n' + html + '\n' + (window.I18N ? I18N.lang : '');
    if (d._key === key) return spk();
    d._key = key; d.className = cls; d.innerHTML = html; spk(); scheduleBottom();
    const j = d.querySelector('#vJoin'); if (j) j.onclick = () => Voice.join();
    const mi = d.querySelector('#vMic'); if (mi) mi.onclick = () => Voice.toggleMute();
    const lv = d.querySelector('#vLeave'); if (lv) lv.onclick = () => Voice.leave();
    const un = d.querySelector('#vUnlock'); if (un) un.onclick = () => Voice.unlock();
    d.querySelectorAll('.va').forEach(b => b.onclick = e => {
      e.stopPropagation(); const uid = +b.dataset.vuid; const vv = Voice.snapshot(); const p = vv.members.find(x => x.uid === uid);
      document.querySelectorAll('.vpop').forEach(x => x.remove());
      if (!vv.joined || !p || p.self) return;
      const pop = document.createElement('div'); pop.className = 'vpop';
      pop.innerHTML = `<b translate="no">${esc(UI.dn(personOf(uid)))}</b>${voiceCtl(uid)}`;
      d.appendChild(pop); pop.style.left = (b.offsetLeft + b.offsetWidth / 2) + 'px';
      bindVoiceCtl(pop, uid);
      const bt = pop.querySelector('[data-vmute]'); if (bt) bt.onclick = ev => { ev.stopPropagation(); Voice.setUserMuted(uid, !p.userMuted); pop.remove(); };
      setTimeout(() => document.addEventListener('pointerdown', function f(ev) { if (!pop.contains(ev.target)) { pop.remove(); document.removeEventListener('pointerdown', f, true); } }, true), 0);
    });
  }
  let dockT = 0;
  const scheduleDock = v => { if (document.querySelector('.vpop')) { People.setVoice(v.members); return; } cancelAnimationFrame(dockT); dockT = requestAnimationFrame(() => renderDock(v)); };

  // ---------- 首页 / 大厅 ----------
  function showView(name) {
    if (name !== 'landing' && window.Hero) Hero.stop();
    ['landing', 'lobby'].forEach(id => { const el = $('#' + id); if (el) el.hidden = id !== name; });
    document.body.classList.toggle('no-office', name !== 'office');
    $('#menuBtn').hidden = !state.me; if (name !== 'office') { $('#officeView').hidden = true; $('#myworkView').hidden = true; $('#plazaView').hidden = true; $('#navTabs').hidden = name !== 'lobby' || !state.me; }
  }
  // 品牌首页（未登录、没有邀请）
  async function showLanding() {
    if (JOIN) {
      try { const r = await api('/api/invite/' + JOIN); return showJoinPage(r.office, JOIN); }
      catch (err) { return showJoinPage(null, JOIN, err.message); }
    }
    showView('landing');
    // 未登录访问首页时服务端已经输出了同样的品牌页（lib/seo.js，方便搜索引擎抓取、首屏更快），语言一致就直接用
    const ld = $('#landing');
    if (ld.dataset.ssr === I18N.lang && ld.querySelector('.ld-card')) { delete ld.dataset.ssr; ld.dataset.hydrated = '1'; ld.onclick = e => { const b = e.target.closest('[data-l]'); if (b) authModal(b.dataset.l); }; return startHero(); }
    delete ld.dataset.ssr;
    $('#landing').innerHTML = `<div class="ld-card ld-home"><h1 class="ld-h1"><img class="ld-logo" src="/brand/lemon-workspace-horizontal.svg" alt="Lemon Workspace" width="320" height="65" fetchpriority="high"></h1>
      <p class="ld-sub">一间看得见彼此的 2.5D 远程办公室：认领工位、同步进度、随手开个语音。</p>
      <div class="ld-btns"><button class="btn primary" data-l="register">注册账号</button><button class="btn light" data-l="login">登录</button></div>
      <figure class="ld-hero" role="img" aria-label="一间 8 人的 Lemon Workspace 远程办公室：几位同事在工位上忙，一位起身去倒咖啡"><svg class="ld-scene" xmlns="http://www.w3.org/2000/svg" viewBox="-367 -174 869 664" aria-hidden="true" focusable="false"></svg></figure>
      <ul class="ld-feat"><li><b>多个办公室</b>每个团队一间，彼此完全隔离</li><li><b>工位与进度</b>谁在、在忙什么，一眼看到</li><li><b>办公室语音</b>最多 8 人，点一下就能聊</li></ul>
      <p class="ld-legal"><a href="/terms" target="_blank">用户协议</a> · <a href="/privacy" target="_blank">隐私政策</a></p>${langSwitch()}</div>`;
    $('#landing').onclick = e => { const b = e.target.closest('[data-l]'); if (b) authModal(b.dataset.l); };
    startHero();
  }
  // 首页主视觉（hero.js）：等页面 load 完、浏览器空闲时再加载和绘制，不占首屏（LCP）；离开首页时清掉
  function startHero() {
    const go = () => {
      const fig = $('#landing:not([hidden]) .ld-hero'); if (!fig) return;
      need('/js/hero.js').then(() => { if (!$('#landing').hidden && window.Hero) { Hero.mount(fig); if (clockOverride) Hero.setClock(clock()); } }).catch(() => {});
    };
    const idle = () => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 1200 }) : setTimeout(go, 200));
    if (document.readyState === 'complete') idle(); else addEventListener('load', idle, { once: true });
  }
  /** 邀请落地页 /join/<邀请码>：先看到办公室名和邀请人；未登录 → 登录 / 注册后自动加入；已登录 → 点「加入」 */
  function showJoinPage(inv, code, errMsg) {
    showView('landing');
    document.body.classList.add('join-page');
    const me = state.me;
    let body;
    if (!inv) {
      body = `<div class="jp-bad"><div class="jp-ic">!</div><b>${esc(errMsg || '邀请链接无效')}</b><small>邀请码可能已被管理员重置，请向同事要一个新的邀请链接。</small></div>
        <div class="ld-btns">${me ? '<a class="btn primary" href="/">回到我的办公室</a>' : '<button class="btn primary" data-l="register">注册账号</button><button class="btn light" data-l="login">登录</button>'}</div>`;
    } else {
      const blocked = inv.blocked || /移出|拉黑/.test(errMsg || '');
      body = `<div class="jp-inviter"><img loading="lazy" decoding="async" src="${av({ avatar: inv.inviterAvatar, photo: inv.inviterPhoto })}" alt=""><span><b translate="no">${esc(inv.inviterNick || inv.inviter || '同事')}</b> 邀请你加入</span></div>
        <div class="jp-office"><svg class="jp-scene" xmlns="http://www.w3.org/2000/svg"></svg><div class="jp-name">${esc(inv.name)}</div>
        <div class="jp-meta">${inv.members} 位成员 · ${inv.deskCount} 个工位 · ${esc((Scenes.byId[inv.sceneId] && Scenes.THEMES[Scenes.byId[inv.sceneId].theme].name + '风格') || '')}</div></div>
        ${blocked ? `<div class="jp-err">${esc(errMsg || '你已被这个办公室的管理员移出，不能再通过邀请链接加入')}</div>` : errMsg ? `<div class="jp-err">${esc(errMsg)}</div>` : ''}
        ${blocked ? '<div class="ld-btns"><a class="btn light" href="/">回到首页</a></div>'
          : me ? `<div class="jp-as">当前账号：<img loading="lazy" decoding="async" src="${av(me)}" alt=""><b>${UI.fullHtml(me)}</b></div><div class="ld-btns"><button class="btn primary big" id="jpJoin">加入</button></div>`
          : `<div class="ld-btns"><button class="btn primary big" data-l="register">注册并加入</button><button class="btn light big" data-l="login">已有账号，登录</button></div><p class="jp-tip">登录或注册完成后会自动进入这个办公室</p>`}`;
    }
    $('#landing').innerHTML = `<div class="ld-card jp-card"><img class="ld-logo sm" src="/brand/lemon-workspace-horizontal.svg" alt="Lemon Workspace">${body}
      <p class="ld-legal"><a href="/terms" target="_blank">用户协议</a> · <a href="/privacy" target="_blank">隐私政策</a></p>${langSwitch()}</div>`;
    const sc = $('#landing .jp-scene'); if (sc && inv) try { Office.thumb(sc, inv.sceneId, { siteName: state.config.siteName }); } catch {}
    if (!me && inv) sessionStorage.setItem('lw_join', code);
    $('#landing').onclick = async e => {
      const b = e.target.closest('[data-l]'); if (b) return authModal(b.dataset.l, inv ? `${b.dataset.l === 'login' ? '登录' : '注册'}后自动加入「${inv.name}」` : undefined);
      if (e.target.closest('#jpJoin')) {
        const btn = $('#jpJoin'); btn.disabled = true; btn.textContent = '加入中…';
        try { const j = await api('/api/join', { body: { code } }); sessionStorage.setItem('lw_welcome', 'joined'); goOffice(j.office.slug); }
        catch (err) { showJoinPage(inv, code, err.message); }
      }
    };
  }
  // 从广场点进不是自己的私密办公室：办公室简介卡 + 「申请加入」（服务端只给能申请的人看这张卡）
  function showApplyPage(o, errMsg) {
    showView('landing');
    document.body.classList.add('join-page');
    const btn = o.joined ? `<a class="btn primary big" href="/o/${esc(o.slug)}">进入</a>` : o.open ? (o.full ? '<button class="btn light big" disabled>已满</button>' : '<button class="btn primary big" id="apJoin">加入</button>')
      : o.applied ? '<button class="btn light big" disabled>已申请，等管理员同意</button>' : '<button class="btn primary big" id="apJoin">申请加入</button>';
    $('#landing').innerHTML = `<div class="ld-card jp-card"><img class="ld-logo sm" src="/brand/lemon-workspace-horizontal.svg" alt="Lemon Workspace">
      <div class="jp-office">${o.sceneId ? '<svg class="jp-scene" xmlns="http://www.w3.org/2000/svg"></svg>' : ''}<div class="jp-name"><span translate="no">${esc(o.name)}</span>${o.official ? ' <span class="off-badge">官方</span>' : ''}</div>
      <div class="jp-meta">${esc(I18N.t('工位 {}/{}', o.seated, o.deskCount))} · ${esc(I18N.t('{} 人在线', o.online))} · ${esc(I18N.t('{} 位成员', o.members))}</div></div>
      ${errMsg ? `<div class="jp-err">${esc(errMsg)}</div>` : ''}
      <p class="jp-tip">${o.open ? (o.full ? '这个办公室的工位已经坐满了' : '这是一个公开办公室，点「加入」就能进来') : o.applied ? '管理员同意后会在「广场」通知你' : '这是一个私密办公室，管理员同意后就能进来'}</p>
      <div class="ld-btns">${btn}<a class="btn light big" href="/#plaza">回到广场</a></div>${langSwitch()}</div>`;
    const sc = $('#landing .jp-scene'); if (sc && o.sceneId) try { Office.thumb(sc, o.sceneId, { siteName: state.config.siteName }); } catch {}
    $('#landing').onclick = async e => {
      const b = e.target.closest('#apJoin'); if (!b) return;
      b.disabled = true;
      try { const x = await api(`/api/plaza/office/${o.slug}/apply`, { body: {} }); if (x.joined) { sessionStorage.setItem('lw_welcome', 'joined'); return goOffice(o.slug); } showApplyPage({ ...o, applied: true }); toast('已申请，等管理员同意后会通知你'); }
      catch (err) { showApplyPage(o, err.message); }
    };
  }
  // ---------- 忘记密码 /forgot、重设密码 /reset?token=… ----------
  function pwCard(inner) {
    showView('landing');
    $('#landing').innerHTML = `<div class="ld-card pw-card"><img class="ld-logo sm" src="/brand/lemon-workspace-horizontal.svg" alt="Lemon Workspace">${inner}${langSwitch()}</div>`;
  }
  function showForgot(done) {
    document.title = '找回密码 · Lemon Workspace';
    pwCard(done ? `<h3>请查收邮件</h3><div class="ok-box">${esc(done)}</div><div class="ld-btns"><a class="btn light" href="/">返回首页</a></div>`
      : `<h3>找回密码</h3><p class="desc">输入注册时填写的邮箱，我们会发一封重设密码的邮件，链接 30 分钟内有效。</p>
        <form id="fgForm"><div class="field"><label>邮箱</label><input class="input" name="email" type="email" autocomplete="email" maxlength="254" placeholder="name@example.com" required></div>
        <div class="err" id="fgErr"></div><button class="btn block" type="submit">发送重设邮件</button></form>
        <p class="pw-foot">想起来了？<a class="linkish" href="/" data-l="login">返回登录</a></p>`);
    const f = $('#fgForm'); if (!f) return;
    setTimeout(() => f.email.focus(), 50);
    f.onsubmit = async e => {
      e.preventDefault();
      const btn = f.querySelector('button[type=submit]'); btn.disabled = true; $('#fgErr').textContent = '';
      try { const r = await api('/api/password/forgot', { body: { email: f.email.value.trim() } }); showForgot(r.message); }
      catch (err) { $('#fgErr').textContent = err.message; btn.disabled = false; }
    };
  }
  async function showReset() {
    document.title = '重设密码 · Lemon Workspace';
    const token = new URLSearchParams(location.search).get('token') || '';
    let valid = false; try { valid = token && (await api('/api/password/reset?token=' + encodeURIComponent(token))).valid; } catch { valid = false; }
    if (!valid) return pwCard(`<h3>链接已失效</h3><p class="desc">重设链接无效或已过期（有效期 30 分钟，且只能使用一次），请重新申请。</p><div class="ld-btns"><a class="btn primary" href="/forgot">重新申请</a><a class="btn light" href="/">返回首页</a></div>`);
    pwCard(`<h3>设置新密码</h3><p class="desc">设置完成后，所有设备上的登录都会失效，需要用新密码重新登录。</p>
      <form id="rsForm"><div class="field"><label>新密码</label><input class="input" name="pw" type="password" autocomplete="new-password" minlength="6" required placeholder="至少 6 位"></div>
      <div class="field"><label>再输入一次</label><input class="input" name="pw2" type="password" autocomplete="new-password" required></div>
      <div class="err" id="rsErr"></div><button class="btn block" type="submit">保存新密码</button></form>`);
    const f = $('#rsForm'); setTimeout(() => f.pw.focus(), 50);
    f.onsubmit = async e => {
      e.preventDefault(); const err = $('#rsErr'); err.textContent = '';
      if (f.pw.value !== f.pw2.value) { err.textContent = '两次输入的密码不一致'; return; }
      try {
        const r = await api('/api/password/reset', { body: { token, password: f.pw.value } });
        history.replaceState(null, '', '/');
        pwCard(`<h3>密码已重设</h3><div class="ok-box">新密码已生效，请用新密码登录。</div><div class="ld-btns"><button class="btn primary" data-l="login">去登录</button></div>`);
        $('#landing').onclick = ev => { if (ev.target.closest('[data-l]')) authModal('login', `账号：${r.username}`); };
      } catch (e2) { err.textContent = e2.message; }
    };
  }
  function showLobby(msg) {
    showView('lobby'); removedNote();
    renderTop();
    $('#lobby').innerHTML = `<div class="lb-wrap">${msg ? `<div class="lb-msg">${esc(msg)}</div>` : ''}
      <h2>${state.offices.length ? '选择一个办公室' : `你好，${esc(UI.dn(state.me))}！先来一间办公室吧`}</h2>
      ${state.offices.length ? `<div class="lb-list">${state.offices.map(o => `<a class="lb-off" href="/o/${esc(o.slug)}"><span class="oi">${esc(o.name.slice(0, 1))}</span><span class="on"><b>${esc(o.name)}</b><small>${o.members} 人 · ${o.deskCount} 个工位 · ${esc(SCENE_LABEL(o.sceneId))}</small></span><span class="rb ${o.role === 'admin' ? 'a' : ''}">${ROLE[o.role]}</span></a>`).join('')}</div>` : ''}
      <div class="lb-cards"><button class="lb-card" data-a="create"><span class="lc-i">＋</span><b>创建办公室</b><small>给团队开一间新的，你来当管理员</small></button>
        <button class="lb-card" data-a="join"><span class="lc-i">#</span><b>用邀请码加入</b><small>同事发给你的邀请码或链接</small></button></div></div>`;
    $('#lobby').onclick = e => { const b = e.target.closest('[data-a]'); if (b) (b.dataset.a === 'create' ? createOfficeModal : joinModal)(); };
  }

  // ---------- 举报 ----------
  const REPORT_REASONS = [['abuse', '辱骂、人身攻击'], ['illegal', '反动或违法言论'], ['porn', '色情低俗'], ['harass', '骚扰'], ['spam', '广告、诈骗'], ['violence', '暴力、威胁'], ['other', '其他']];
  function reportModal(uid, name) {
    let reason = '';
    modal(`<h3>举报 ${esc(name)}</h3><p class="desc">举报会发给平台管理员处理。为了核实，系统会附上你们两人在本办公室最近 24 小时的语音进出时间（不含任何语音内容，我们不录音）。</p>
      <div class="rp-reasons" id="rpR">${REPORT_REASONS.map(([k, t]) => `<button type="button" data-r="${k}">${t}</button>`).join('')}</div>
      <div class="field"><label id="rpLb">补充说明（选填）</label><textarea class="input" id="rpTxt" rows="3" maxlength="500" placeholder="发生了什么？大概什么时间？"></textarea></div>
      <div class="err" id="rpErr"></div><div class="actions"><button class="btn light" id="rpNo">取消</button><button class="btn danger" id="rpGo">提交举报</button></div>`, {
      onMount(m, close) {
        m.querySelector('#rpR').onclick = e => {
          const b = e.target.closest('[data-r]'); if (!b) return; reason = b.dataset.r; m.querySelector('#rpErr').textContent = '';
          m.querySelectorAll('#rpR button').forEach(x => x.classList.toggle('on', x === b));
          m.querySelector('#rpLb').textContent = reason === 'other' ? '说明（必填）' : '补充说明（选填）';
        };
        m.querySelector('#rpNo').onclick = close;
        m.querySelector('#rpGo').onclick = async () => {
          const err = m.querySelector('#rpErr'), detail = m.querySelector('#rpTxt').value.trim();
          if (!reason) return (err.textContent = '请选择举报原因');
          if (reason === 'other' && detail.length < 2) return (err.textContent = '选择「其他」时请填写说明');
          try { await oapi('/reports', { body: { targetId: uid, reason, detail } }); close(); toast('举报已提交，感谢你的反馈'); }
          catch (e2) { err.textContent = e2.message; }
        };
      },
    });
  }
  /** 办公室管理员：看本办公室收到的举报（不显示举报人、不显示 IP） */
  async function officeReports() {
    let r; try { r = await oapi('/reports'); } catch (err) { return toast(err.message); }
    const ST = { pending: '待处理', resolved: '已处理', rejected: '已驳回' };
    modal(`<h3>本办公室的举报 · ${esc(state.office.name)}</h3><p class="desc">举报由平台管理员统一处理；这里只供你了解情况，不显示举报人。需要时可以在成员列表里把人移出并拉黑。</p>
      ${r.reports.length ? `<div class="rp-list">${r.reports.map(x => `<div class="rp-it"><div class="rp-h"><b>${x.target.username ? UI.fullHtml(x.target) : '已注销用户'}</b><span class="tag">${esc(x.reasonText)}</span><span class="st ${x.status}">${ST[x.status] || x.status}</span><small>${fmtTime(x.createdAt)}</small></div>
        ${x.detail ? `<div class="rp-d">${esc(x.detail)}</div>` : ''}${x.handleNote ? `<div class="rp-n">处理结果：${esc(x.handleNote)}</div>` : ''}</div>`).join('')}</div>` : '<div class="empty">还没有收到举报</div>'}
      <div class="actions"><button class="btn primary" id="orOk">好的</button></div>`, { wide: true, onMount(m, close) { m.querySelector('#orOk').onclick = close; } });
  }

  // ---------- 冻结提示 ----------
  function renderFrozen() {
    const b = $('#frozenBar'); if (!b) return;
    const f = state.office && state.office.frozen;
    b.hidden = !f;
    if (f) b.textContent = `这个办公室已被平台冻结${f.reason ? `（${f.reason}）` : ''}：只能查看，不能认领工位、编辑或加入语音。`;
    document.body.classList.toggle('frozen', !!f);
  }

  // ---------- 手机：顶栏折叠成菜单 ----------
  $('#menuBtn').onclick = e => { e.stopPropagation(); document.body.classList.toggle('menu-open'); };
  document.addEventListener('click', e => { if (document.body.classList.contains('menu-open') && !e.target.closest('#actions,#menuBtn')) document.body.classList.remove('menu-open'); });
  $('#actions').addEventListener('click', e => { if (e.target.closest('[data-tab]') || (e.target.closest('[data-act]') && e.target.closest('[data-act]').dataset.act !== 'menu')) document.body.classList.remove('menu-open'); });

  // ---------- 手机：长按人物 = 右键菜单 ----------
  let lpT = 0, lpFired = false, lpStart = null;
  $('#office').addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    lpFired = false; lpStart = { x: e.clientX, y: e.clientY };
    const person = e.target.closest('.person'), g = e.target.closest('.desk.taken');
    const uid = person ? Number(person.dataset.uid) : g ? (state.desks.find(x => x.id === Number(g.dataset.desk)) || {}).user?.id : null;
    clearTimeout(lpT); if (!uid) return;
    lpT = setTimeout(() => { if (Zoom.pinching()) return; lpFired = true; navigator.vibrate && navigator.vibrate(12); personMenu(uid, { clientX: lpStart.x, clientY: lpStart.y }); }, 480);
  });
  $('#office').addEventListener('pointermove', e => { if (lpStart && Math.hypot(e.clientX - lpStart.x, e.clientY - lpStart.y) > 10) clearTimeout(lpT); });
  ['pointerup', 'pointercancel'].forEach(t => $('#office').addEventListener(t, () => clearTimeout(lpT)));
  // 长按触发后，吞掉随后的 click / 系统 contextmenu，避免菜单马上被关掉或重复打开
  $('#office').addEventListener('click', e => { if (lpFired || Zoom.dragged()) { e.stopImmediatePropagation(); e.preventDefault(); lpFired = false; } }, true);
  $('#office').addEventListener('contextmenu', e => { if (lpFired) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);

  // ---------- 手机：场景双指缩放 + 拖动 ----------
  const Zoom = (() => {
    const wrap = $('#office').parentElement, pts = new Map();
    let k = 1, x = 0, y = 0, start = null, moved = false, pinch = false;
    const apply = () => {
      const r = wrap.getBoundingClientRect();
      k = Math.min(4, Math.max(1, k));
      x = Math.min(0, Math.max(r.width * (1 - k), x)); y = Math.min(0, Math.max(r.height * (1 - k), y));
      if (k === 1) { x = 0; y = 0; }
      const svg = $('#office'); if (svg) { svg.style.transformOrigin = '0 0'; svg.style.transform = k === 1 ? '' : `translate(${x}px,${y}px) scale(${k})`; }
      wrap.classList.toggle('zoomed', k > 1);
    };
    const zoomAt = (nk, cx, cy) => { const r = wrap.getBoundingClientRect(), px = cx - r.left, py = cy - r.top; x = px - (px - x) * (nk / k); y = py - (py - y) * (nk / k); k = nk; apply(); };
    wrap.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = false;
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = true; clearTimeout(lpT); start = { d: Math.hypot(a.x - b.x, a.y - b.y), k, x, y, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; }
      else start = { px: e.clientX, py: e.clientY, x, y };
    });
    wrap.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size >= 2 && start && start.d) {
        const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), nk = Math.min(4, Math.max(1, start.k * d / start.d));
        const r = wrap.getBoundingClientRect(), px = start.cx - r.left, py = start.cy - r.top, cx = (a.x + b.x) / 2 - r.left, cy = (a.y + b.y) / 2 - r.top;
        x = cx - (px - start.x) * (nk / start.k); y = cy - (py - start.y) * (nk / start.k); k = nk; moved = true; apply();
      } else if (pts.size === 1 && start && start.px != null && k > 1) {
        const dx = e.clientX - start.px, dy = e.clientY - start.py;
        if (Math.hypot(dx, dy) > 8) { moved = true; x = start.x + dx; y = start.y + dy; apply(); }
      }
    });
    const up = e => { pts.delete(e.pointerId); if (pts.size < 2) { if (pinch) setTimeout(() => { pinch = false; }, 50); start = null; } };
    wrap.addEventListener('pointerup', up); wrap.addEventListener('pointercancel', up);
    wrap.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); zoomAt(k * (e.deltaY < 0 ? 1.12 : 1 / 1.12), e.clientX, e.clientY); }, { passive: false });
    $('#zoomCtl').onclick = e => {
      const b = e.target.closest('[data-z]'); if (!b) return; const z = +b.dataset.z, r = wrap.getBoundingClientRect();
      if (z === 0) { k = 1; apply(); } else zoomAt(k * (z > 0 ? 1.4 : 1 / 1.4), r.left + r.width / 2, r.top + r.height / 2);
    };
    return { apply, set: (nk, nx = 0, ny = 0) => { k = nk; x = nx; y = ny; apply(); }, get: () => ({ k, x, y }), pinching: () => pinch, dragged: () => { const m = moved; moved = false; return m; } };
  })();

  // ---------- 加载 ----------
  let booted = false;
  // 账号里存了语言偏好（在别的设备上选过）时，以账号为准
  function syncLang(me) { return !!(me && me.prefLang && me.prefLang !== I18N.pref() && I18N.setPref(me.prefLang) && (reloadLang(), true)); }
  async function load(full = true) {
    if (!SLUG) return boot();
    let r;
    try { r = await oapi('/'); }
    catch (err) {
      if (err.status === 401) { state.me = null; if (!booted) { booted = true; await api('/api/site').then(s => { state.config = Object.assign({}, state.config, s); }).catch(() => {}); showLanding(); renderTop(); } return; }
      if (!booted) { booted = true; const me = await api('/api/me'); state.me = me.me; state.offices = me.offices; state.officials = me.officials || []; if (!state.me) return showLanding(); if (localStorage.getItem('lw_last') === SLUG) localStorage.removeItem('lw_last'); if (err.status === 403) { const b = await api('/api/plaza/office/' + SLUG).catch(() => null); if (b) { renderTop(); return showApplyPage(b.office); } } return showLobby(err.status === 404 ? '这个办公室不存在（可能链接写错了）' : err.message); }
      return;
    }
    const first = !booted; booted = true;
    const trial = !!r.office.trial;
    // 体验办公室：示例同事的走动只在本机，定时刷新时保留
    if (trial && state.live && state.office && state.office.trial) r.live.activities = state.live.activities;
    Object.assign(state, { me: r.me, desks: r.desks, today: r.today, config: r.config, live: r.live, office: r.office, offices: r.offices, officials: r.officials || [], music: r.music || null });
    if (r.live && r.live.now) musicOff = r.live.now - Date.now();
    if (syncLang(state.me)) return;
    if (first) {
      showView('office'); $('#navTabs').hidden = false; $('#' + TABS[tab]).hidden = false;
      if (r.office.role !== 'viewer' && !trial) localStorage.setItem('lw_last', SLUG);
      document.body.classList.toggle('trial', trial);
      if (trial) NEED_TRIAL().then(() => Trial.mount({ office: () => state.office, live: () => state.live, create: createOfficeModal, join: () => joinModal(), api, toast, go: slug => goOffice(slug), all: browseAll }), () => {});
      if (!trial) Voice.init({ oapi, me: r.me.id, onChange: scheduleDock, toast, zoneOf: uid => { const a = state.live && state.live.activities[uid]; return a && a.type === 'meet' ? 'meet' : 'main'; } });
      if (!sceneHidden() && !trial) connectLive();
      if (trial) connectTrialLive();
      mailNudge();
      removedNote();
      const w = sessionStorage.getItem('lw_welcome'); if (w) { sessionStorage.removeItem('lw_welcome'); toast(w === 'joined' ? `已加入「${r.office.name}」，点一个空工位坐下吧` : w === 'login' ? `欢迎回来，${r.me.username}` : trial ? '注册成功，送你一些积分，先在体验办公室里逛逛吧' : '注册成功，送你一些积分，去认领一个工位吧'); }
    }
    if (!state.ganttDate) state.ganttDate = r.today;
    applyBrand(r.config.siteName);
    document.title = `${r.office.name} · ${r.config.siteName || 'Lemon Workspace'}`;
    if (artMissing()) NEED_ART().catch(() => {}); // 有人摆了新物品：物品图和成员 / 商店一起下载，不等第一次绘制
    // 开启 3D 的办公室：一拿到办公室信息就开始下载 3D 脚本，和成员 / 商店请求并行，不等 2D 画完
    syncMode3dPref();
    if (is3d() && !window.Scene3D) NEED_3D().catch(() => {});
    const [ms, shop] = await Promise.all([oapi('/members').catch(() => null), r.office.role !== 'viewer' ? oapi('/shop') : null]); // 两个请求并行
    if (ms) memberMap = Object.fromEntries(ms.members.map(u => [u.id, u]));
    musicItems = shop ? shop.items.filter(i => i.category === 'music' && i.owned) : [];
    chatSetup();
    renderTop(); renderOffice(); renderDock(); renderFrozen(); applySpectate(first); musicBoot();
    if (full && first && !state.me.checkedInToday && !sessionStorage.getItem('ckHint')) { sessionStorage.setItem('ckHint', 1); setTimeout(() => { if (document.querySelector('#modalRoot .modal, .ui-dlg-wrap')) return; toast(`今天还没领积分，打开「商店」即可领取 +${state.config.checkinPoints}`); claimHintOn = true; setTimeout(() => { claimHintOn = false; }, 2600); }, 600); }
    if (panel.classList.contains('open')) loadGantt();
    if (tab === 'mywork') loadMyWork();
  }
  // 旁观：顶部提示条；没公开场景时显示占位卡片（并直接打开工作进度）；没公开工作内容时隐藏甘特图按钮
  function applySpectate(first) {
    const o = state.office || {}, sp = o.role === 'viewer' ? (o.spectate || { scene: true, work: true, full: true }) : null;
    document.body.classList.toggle('spec-no-work', !!(sp && !sp.work));
    document.body.classList.toggle('spec-no-scene', !!(sp && !sp.scene));
    let ban = $('#specBanner');
    if (sp) {
      if (!ban) { ban = document.createElement('div'); ban.id = 'specBanner'; ban.className = 'spec-banner'; document.body.appendChild(ban); }
      ban.innerHTML = `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg><span>${sp.full ? '平台管理员旁观中' : '旁观模式 · 只能查看'}</span>${!o.apply ? '' : o.apply.open && o.apply.can ? (o.apply.full ? '<button class="btn sm light" disabled>已满</button>' : '<button class="btn sm" id="specApply">加入</button>') : o.apply.pending ? '<button class="btn sm light" disabled>已申请</button>' : o.apply.can ? '<button class="btn sm" id="specApply">申请加入</button>' : ''}`;
      const ap = ban.querySelector('#specApply');
      if (ap) ap.onclick = async () => { ap.disabled = true; try { const x = await api(`/api/plaza/office/${SLUG}/apply`, { body: {} }); if (x.joined) { sessionStorage.setItem('lw_welcome', 'joined'); return location.reload(); } state.office.apply = { can: true, pending: true }; applySpectate(); toast('已申请，等管理员同意后会通知你'); } catch (err) { ap.disabled = false; toast(err.message); } };
    } else if (ban) ban.remove();
    let ph = $('#specHidden');
    if (sp && !sp.scene) {
      if (!ph) { ph = document.createElement('div'); ph.id = 'specHidden'; ph.className = 'spec-hidden'; $('#officeView').appendChild(ph); }
      ph.innerHTML = `<div class="card"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10.5" width="16" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>
        <h4>这个办公室没有公开场景</h4><p>${sp.work ? '管理员只公开了工作内容，可以查看大家的工作进度。' : '管理员没有公开任何内容。'}</p>${sp.work ? '<button class="btn sm" id="specGantt">查看工作进度</button>' : ''}</div>`;
      const g = ph.querySelector('#specGantt'); if (g) g.onclick = () => { if (!panel.classList.contains('open')) toggle.click(); };
      if (first && sp.work && !panel.classList.contains('open')) toggle.click();
    } else if (ph) ph.remove();
  }
  function applyBrand(siteName) {
    const name = siteName || 'Lemon Workspace', isLemon = name === 'Lemon Workspace';
    Office.brand = isLemon ? Office.brand || { dark: '/brand/lemon-workspace-horizontal.svg', light: '/brand/lemon-workspace-horizontal-on-dark-transparent.svg' } : null;
    $('#siteName').innerHTML = isLemon ? '<b>Lemon</b> Workspace' : esc(name);
  }
  // 没有 /o/<slug>：已登录 → 处理邀请 / 进上次的办公室 / 大厅；未登录 → 品牌首页
  async function boot() {
    if (booted) return; booted = true;
    const r = await api('/api/me');
    state.me = r.me; state.offices = r.offices || []; state.officials = r.officials || []; applyBrand(r.siteName);
    if (syncLang(state.me)) return;
    state.config = Object.assign({}, state.config, { publicUrl: r.publicUrl, siteName: r.siteName, version: r.version, trialEnabled: !!r.trial }, r.signupPoints != null ? { signupPoints: r.signupPoints, checkinPoints: r.checkinPoints } : {});
    document.title = r.siteName || 'Lemon Workspace';
    if (PW_PAGE) { renderTop(); return PW_PAGE === 'forgot' ? showForgot() : showReset(); }
    if (!state.me) { renderTop(); return showLanding(); }
    mailNudge();
    const code = JOIN || sessionStorage.getItem('lw_join');
    if (code) {
      sessionStorage.removeItem('lw_join');
      try {
        const inv = await api('/api/invite/' + code);
        if (inv.office.joined) { sessionStorage.removeItem('lw_autojoin'); return goOffice(inv.office.slug); }
        // 从邀请页登录 / 注册回来：直接加入，不再多点一次
        if (sessionStorage.getItem('lw_autojoin') === code && !inv.office.blocked) {
          sessionStorage.removeItem('lw_autojoin');
          try { const j = await api('/api/join', { body: { code } }); sessionStorage.setItem('lw_welcome', 'joined'); return goOffice(j.office.slug); }
          catch (err) { return showJoinPage(inv.office, code, err.message); }
        }
        sessionStorage.removeItem('lw_autojoin');
        if (JOIN) { renderTop(); return showJoinPage(inv.office, code); }
      } catch (err) { if (JOIN) { renderTop(); return showJoinPage(null, code, err.message); } return showLobby(err.message); }
    }
    if (location.hash === '#mywork' || location.hash === '#plaza') { showView('lobby'); $('#lobby').hidden = true; $('#navTabs').hidden = false; renderTop(); setTab(location.hash.slice(1)); return; }
    const last = localStorage.getItem('lw_last');
    const pick = state.offices.find(o => o.slug === last) || state.offices[0];
    if (pick) return goOffice(pick.slug);
    // 还没有任何办公室的新人：先坐进体验办公室（网站管理员在后台布置）；不记成「上次的办公室」
    if (r.trial) return location.replace('/o/trial');
    showLobby();
  }
  load().then(() => { if (tab !== 'office' && SLUG && state.office) setTab(tab); });
  setInterval(() => { if (SLUG && state.office && !document.hidden && !document.querySelector('.modal')) load(false); }, 60000);
  window.__app = { avatarModal, deskStats, renderDesk, state, setClock, menu, checkin, reportModal, officeReports, showJoinPage, zoom: Zoom, load, loadGantt, loadMyWork, setTab, officeSettings, personMenu, shopModal, rechargeModal, membersModal, createOfficeModal, joinModal, renderDock };
})();
