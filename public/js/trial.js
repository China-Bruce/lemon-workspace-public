// 体验办公室（/o/trial）：只有还没有办公室的新人会进来，所以按需加载。
// 顶部一条提示（名称 + 「体验」标签 + 创建 / 加入），第一次进来时附带欢迎语；示例同事时不时起身走一走（只在本机画面里）。
// v0.13：左下角「可以加入的办公室」小卡片（官方 → 公开，最多 5 个）；可以收起成一个小按钮，收起 / 展开记在本机。网站管理员可以在后台关掉。
(function () {
  let bar = null, timer = 0, ctx = null;
  const TIP = 'lw_trial_tip';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  function seen() { try { return localStorage.getItem(TIP) === '1'; } catch { return false; } }
  // 手机矮屏（宽 ≤ 760 且高 < 720）和横屏（高 ≤ 500）欢迎语默认收起，点「?」再看——不然整条提示会压住房间
  let tipOpen = null;
  const small = () => innerHeight < (innerWidth <= 760 ? 720 : 501);
  function draw() {
    const o = ctx.office(), open = !!(o.trial && o.trial.welcome) && (tipOpen != null ? tipOpen : !seen() && !small());
    bar.className = 'trial-bar' + (open ? ' open' : '');
    bar.innerHTML = `<div class="tb-row"><span class="tb-tag">体验</span><b class="tb-name" translate="no">${esc(o.name)}</b>
      <span class="tb-sub">同事都是示例角色</span>
      <button class="btn sm primary" data-t="create">创建办公室</button><button class="btn sm light" data-t="join">用邀请码加入</button>
      ${o.trial && o.trial.welcome ? `<button class="tb-i" data-t="tip" aria-label="说明" aria-expanded="${open ? 'true' : 'false'}">?</button>` : ''}</div>
      ${open ? `<p class="tb-w">${esc(o.trial.welcome)}</p>` : ''}`;
  }
  function mount(c) {
    ctx = c;
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'trialBar';
      bar.onclick = e => {
        const b = e.target.closest('[data-t]'); if (!b) return;
        if (b.dataset.t === 'create') ctx.create();
        else if (b.dataset.t === 'join') ctx.join();
        else { tipOpen = !bar.classList.contains('open'); try { if (tipOpen) localStorage.removeItem(TIP); else localStorage.setItem(TIP, '1'); } catch { /* */ } draw(); }
      };
      document.body.appendChild(bar);
      // 手机上提示条在底部，「可以加入的办公室」小卡片放在提示条和图例的上方（CSS 变量 --tb-h / --lg-h）
      const rs = () => {
        if (!bar) return;
        const de = document.documentElement, lg = document.querySelector('.legend'), r = lg && lg.getBoundingClientRect();
        de.style.setProperty('--tb-h', bar.offsetHeight + 'px');
        de.style.setProperty('--lg-h', (r && r.height ? Math.max(0, Math.round(innerHeight - r.top)) : 0) + 'px');
      };
      if (window.ResizeObserver) { const ro = new ResizeObserver(rs); ro.observe(bar); const w = document.querySelector('.office-wrap'); if (w) ro.observe(w); }
      addEventListener('resize', rs);
    }
    draw();
    if (!timer) walk(4000);
    if (!card) (window.requestIdleCallback || setTimeout)(() => ctx && mountCard(), { timeout: 1500 });
  }
  // 示例同事轮流去倒咖啡 / 接水 / 翻书 / 随便走走（只用办公室里有的设施），标签页在后台时不走
  function walk(delay) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = 0;
      if (!ctx || !bar || !bar.isConnected) return;
      const o = ctx.office(), live = ctx.live();
      if (document.hidden || !o || !o.trial || document.querySelector('.modal')) return walk(3000);
      const ids = (o.trial.npcs || []).filter(id => !(live.activities[id]) || People.now() - live.activities[id].startedAt > 30000);
      const f = o.facilities || {};
      const acts = ['coffee', 'wander', f.water && 'water', f.bookshelf && 'read'].filter(Boolean);
      if (ids.length && window.People) {
        const uid = ids[Math.floor(Math.random() * ids.length)], type = acts[Math.floor(Math.random() * acts.length)];
        const a = { type, from: 'seat', arg: Math.floor(Math.random() * 1e6), startedAt: People.now() };
        live.activities[uid] = a; People.applyActivity(uid, a);
      }
      walk(12000 + Math.random() * 10000);
    }, delay);
  }
  // ---------- 可以加入的办公室 ----------
  const JC = 'lw_trial_join';
  let card = null, list = null, loading = false;
  function collapsed() { try { const v = localStorage.getItem(JC); return v ? v === 'min' : innerWidth <= 640 || innerHeight <= 500; } catch { return false; } }
  function act(o) {
    if (o.joined) return `<button class="btn sm light" data-go="${esc(o.slug)}">进入</button>`;
    if (o.open) return o.full ? '<button class="btn sm light" disabled>已满</button>' : `<button class="btn sm" data-jn="${esc(o.slug)}">加入</button>`;
    if (o.tier === 'view') return `<button class="btn sm light" data-go="${esc(o.slug)}">参观</button>`;
    return o.applied ? '<button class="btn sm light" disabled>已申请</button>' : `<button class="btn sm" data-ap="${esc(o.slug)}">申请加入</button>`;
  }
  function drawCard() {
    if (!card) return;
    const min = collapsed();
    card.className = 'trial-join' + (min ? ' min' : '');
    card.innerHTML = min
      ? `<button class="tj-pill" data-tj="toggle" aria-expanded="false"><b>可以加入的办公室</b><span class="tj-n">${list.length}</span></button>`
      : `<div class="tj-h"><b>可以加入的办公室</b><button class="tj-x" data-tj="toggle" aria-label="收起" title="收起" aria-expanded="true">–</button></div>
        <div class="tj-list">${list.map(o => `<div class="tj-it"><span class="tj-m"><span class="tj-n1"><span translate="no">${esc(o.name)}</span>${o.official ? '<span class="off-badge">官方</span>' : ''}</span>
          <small>${esc(I18N.t('工位 {}/{}', o.seated, o.deskCount))} · ${esc(I18N.t('{} 人在线', o.online))}</small></span>${act(o)}</div>`).join('')}</div>
        <button class="tj-all" data-tj="all">查看全部 ›</button>`;
  }
  async function mountCard() {
    const o = ctx.office();
    if (!o.trial || o.trial.joinCard === false || !ctx.api || loading || card) return;
    loading = true;
    try { list = (await ctx.api('/api/plaza/joinable')).offices; } catch { list = []; } finally { loading = false; }
    if (!ctx || !list.length || card) return;
    card = document.createElement('div'); card.id = 'trialJoin';
    card.onclick = async e => {
      const b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.tj === 'toggle') { try { localStorage.setItem(JC, collapsed() ? 'open' : 'min'); } catch { /* */ } return drawCard(); }
      if (b.dataset.tj === 'all') return ctx.all();
      if (b.dataset.go) return ctx.go(b.dataset.go);
      const slug = b.dataset.jn || b.dataset.ap; if (!slug) return;
      b.disabled = true;
      try {
        const x = await ctx.api(`/api/plaza/office/${slug}/apply`, { body: {} });
        if (x.joined) { sessionStorage.setItem('lw_welcome', 'joined'); return ctx.go(slug); }
        const it = list.find(i => i.slug === slug); if (it) it.applied = true; drawCard(); ctx.toast('已申请，等管理员同意后会通知你');
      } catch (err) { b.disabled = false; ctx.toast(err.message); }
    };
    document.body.appendChild(card);
    drawCard();
  }
  function stop() { clearTimeout(timer); timer = 0; if (bar) bar.remove(); if (card) card.remove(); document.documentElement.style.removeProperty('--tb-h'); document.documentElement.style.removeProperty('--lg-h'); tipOpen = null; bar = null; card = null; ctx = null; }
  window.Trial = { mount, stop, get bar() { return bar; } };
})();
