// 广场（v0.12，按需加载：第一次点「广场」才下载）：招募搭子 / 求办公室收留、给别人推荐自己的办公室、申请加入与审批、站内通知。
// 规则都在服务端（lib/plaza.js）；这里只负责画和点。用户写的内容一律 translate="no"，英文界面不去翻译它们。
// v0.13：「所有办公室」tab：官方 → 公开 → 仅参观 → 私密，每组分页（加载更多）+ 名称搜索；场景缩略图进入视口才画。
(function () {
  let ctx = null, root = null, data = null, kind = localStorage.getItem('lw_pz_kind') || '', busy = false;
  let dir = null, dirQ = '', dirTok = 0, io = null, qTimer = 0;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const T = (s, ...v) => I18N.t(s, ...v);
  const nameOf = u => (u ? u.nick || u.username : '');
  const ago = v => { const m = Math.max(0, Math.floor((Date.now() - v) / 60000)); return m < 1 ? T('刚刚') : m < 60 ? T('{} 分钟前', m) : m < 1440 ? T('{} 小时前', Math.floor(m / 60)) : T('{} 天前', Math.floor(m / 1440)); };
  const stats = o => `<span class="pz-stats">${esc(T('工位 {}/{}', o.seated, o.deskCount))} · <i class="breath ${o.online ? '' : 'off'}"></i>${esc(T('{} 人在线', o.online))} · ${esc(T('{} 位成员', o.members))}</span>`;
  const officeLink = o => `<a class="pz-office" href="/o/${esc(o.slug)}" data-go="${esc(o.slug)}" translate="no">${esc(o.name)}</a>`;

  function officeAction(o) {
    if (o.joined) return `<a class="btn sm light" href="/o/${esc(o.slug)}" data-go="${esc(o.slug)}">进入</a>`;
    if (o.applied) return '<button class="btn sm light" disabled>已申请</button>';
    return `<button class="btn sm" data-apply="${esc(o.slug)}">申请加入</button>`;
  }
  // ---------- 所有办公室 ----------
  const SEC = { official: ['官方办公室', '网站推荐的办公室'], open: ['公开办公室', '可以直接加入'], view: ['仅参观办公室', '可以参观，申请后才能加入'], private: ['私密办公室', '申请后由管理员同意'] };
  function dirAction(o) {
    if (o.joined) return `<a class="btn sm light" href="/o/${esc(o.slug)}" data-go="${esc(o.slug)}">进入</a>`;
    if (o.open) return o.full ? '<button class="btn sm light" disabled>已满</button>' : `<button class="btn sm" data-join="${esc(o.slug)}">加入</button>`;
    if (o.tier === 'view') return `<a class="btn sm light" href="/o/${esc(o.slug)}" data-go="${esc(o.slug)}">参观</a>`;
    return o.applied ? '<button class="btn sm light" disabled>已申请</button>' : `<button class="btn sm" data-apply="${esc(o.slug)}">申请加入</button>`;
  }
  function dirCard(o) {
    const enter = o.joined || o.open || o.tier === 'view';
    const tag = o.tier === 'open' ? '<span class="pz-tier open">公开</span>' : o.tier === 'view' ? '<span class="pz-tier view">仅参观</span>' : '<span class="pz-tier">私密</span>';
    return `<div class="pz-oc">${o.sceneId ? `<svg class="pz-th" data-sc="${esc(o.sceneId)}" xmlns="http://www.w3.org/2000/svg"></svg>` : `<span class="pz-th oi">${esc(o.name.slice(0, 1))}</span>`}
      <div class="pz-oc-m"><div class="pz-oc-n">${enter ? officeLink(o) : `<b translate="no">${esc(o.name)}</b>`}${o.official ? '<span class="off-badge">官方</span>' : ''}${tag}</div><span class="pz-stats">${esc(T('工位 {}/{}', o.seated, o.deskCount))} · <i class="breath ${o.online ? '' : 'off'}"></i>${esc(T('{} 人在线', o.online))}</span></div>
      ${dirAction(o)}</div>`;
  }
  function dirSec(sec) {
    const [t, sub] = SEC[sec.tier];
    return `<section class="pz-sec" data-tier="${sec.tier}"><div class="pz-sec-h"><b>${t}</b><small>${esc(T('{} 个', sec.total))} · ${sub}</small></div>
      <div class="pz-ocs">${sec.items.map(dirCard).join('')}</div>${sec.more ? `<button class="btn sm light pz-more" data-more="${sec.tier}">加载更多</button>` : ''}</section>`;
  }
  function dirInner() {
    if (!dir) return '<div class="pz-empty">加载中…</div>';
    const secs = dir.sections.filter(x => x.items.length);
    return secs.length ? secs.map(dirSec).join('') : `<div class="pz-empty">${dirQ ? '没有找到办公室' : '还没有办公室'}</div>`;
  }
  function drawDir() {
    const box = root.querySelector('#pzDir'); if (!box) return;
    box.innerHTML = dirInner(); thumbs(box);
  }
  // 缩略图：进入视口才画（每张都是完整的场景 SVG，一次画一屏）
  function thumbs(box) {
    if (!window.Office || !Office.thumb) return;
    const els = [...box.querySelectorAll('svg.pz-th:not([data-done])')];
    const draw = el => { el.dataset.done = '1'; try { Office.thumb(el, el.dataset.sc, { siteName: ctx.siteName && ctx.siteName() }); } catch { /* */ } };
    if (!('IntersectionObserver' in window)) return els.forEach(draw);
    if (!io) io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); requestAnimationFrame(() => draw(e.target)); } }), { rootMargin: '120px' });
    els.forEach(el => io.observe(el));
  }
  async function loadDir() {
    const tok = ++dirTok;
    try { const r = await ctx.api('/api/plaza/offices' + (dirQ ? '?q=' + encodeURIComponent(dirQ) : '')); if (tok !== dirTok) return; dir = r; }
    catch (err) { if (tok === dirTok) { dir = { sections: [] }; ctx.toast(err.message); } }
    drawDir();
  }
  async function moreDir(btn) {
    const tier = btn.dataset.more, sec = dir.sections.find(x => x.tier === tier); if (!sec) return;
    btn.disabled = true;
    const r = await ctx.api(`/api/plaza/offices?tier=${tier}&offset=${sec.items.length}${dirQ ? '&q=' + encodeURIComponent(dirQ) : ''}`);
    const n = r.sections[0]; sec.items.push(...n.items); sec.more = n.more; sec.total = n.total;
    drawDir();
  }
  function card(p) {
    const head = `<div class="pz-top"><img loading="lazy" decoding="async" src="${ctx.av(p.user || {})}" alt=""><b class="pz-who" translate="no">${esc(nameOf(p.user))}</b>
      <span class="pz-tag ${p.kind}">${p.kind === 'recruit' ? '招募' : '求收留'}</span><span class="pz-time">${esc(ago(p.createdAt))}</span>
      ${p.canDelete ? `<button class="pz-del" data-del="${p.id}" title="删除" aria-label="删除">×</button>` : ''}</div>`;
    if (p.kind === 'recruit') {
      return `<article class="pz-card" data-id="${p.id}">${head}
        <div class="pz-body"><span class="pz-pre">办公室</span>${officeLink(p.office)}<span class="pz-text" translate="no">${esc(p.body)}</span></div>
        <div class="pz-foot">${stats(p.office)}${officeAction(p.office)}</div></article>`;
    }
    let foot = '';
    if (p.mine) {
      foot = p.recs.length ? `<div class="pz-recs"><div class="pz-recs-h">收到的推荐</div>${p.recs.map(r => `<div class="pz-rec">
          <div class="pz-rec-m">${officeLink(r.office)}<small><span translate="no">${esc(T('来自 {}', nameOf(r.from)))}</span> · ${stats(r.office)}</small></div>
          ${r.office.joined ? `<a class="btn sm light" href="/o/${esc(r.office.slug)}" data-go="${esc(r.office.slug)}">进入</a>` : r.office.applied ? '<button class="btn sm light" disabled>已申请</button>'
            : `<button class="btn sm" data-accept="${r.id}">${r.invite ? '加入' : '申请加入'}</button>`}</div>`).join('')}</div>`
        : '<div class="pz-foot"><span class="pz-stats">还没有人推荐，有推荐时会通知你</span></div>';
    } else {
      foot = `<div class="pz-foot"><span class="pz-stats">${p.recCount ? esc(T('{} 个推荐', p.recCount)) : ''}</span>
        ${(data.offices || []).length ? `<button class="btn sm light" data-rec="${p.id}">推荐办公室</button>` : ''}</div>`;
    }
    return `<article class="pz-card" data-id="${p.id}">${head}<div class="pz-body"><span class="pz-text" translate="no">${esc(p.body)}</span></div>${foot}</article>`;
  }
  function noticeHtml(n) {
    const o = n.office || {}, cls = `pz-note${n.read ? '' : ' new'}`;
    if (n.kind === 'request') {
      const act = n.status === 'pending' ? `<span class="pz-note-a"><button class="btn sm" data-req="${n.reqId}" data-act="approve">同意</button><button class="btn sm light" data-req="${n.reqId}" data-act="decline">拒绝</button></span>`
        : `<small class="pz-st">${n.status === 'approved' ? '已同意' : n.status === 'declined' ? '已拒绝' : '已失效'}</small>`;
      return `<div class="${cls}"><span translate="no">${esc(T('{} 申请加入「{}」', nameOf(n.user), o.name))}</span>${act}</div>`;
    }
    const msg = n.kind === 'rec' ? T('{} 给你推荐了办公室「{}」', nameOf(n.from), o.name)
      : n.kind === 'recJoined' ? T('{} 通过你的推荐加入了「{}」', nameOf(n.user), o.name)
      : n.kind === 'approved' ? T('「{}」同意了你的加入申请', o.name)
      : n.kind === 'removed' ? (n.ban ? T('你已被移出「{}」，并被加入黑名单', o.name) : T('你已被移出「{}」，之后仍可以重新加入', o.name)) + (n.reason ? ' ' + T('原因：{}', n.reason) : '')
      : T('「{}」没有通过你的加入申请', o.name);
    const go = n.kind === 'declined' || n.kind === 'removed' ? '' : `<a class="btn sm light" href="/o/${esc(o.slug)}" data-go="${esc(o.slug)}">${n.kind === 'rec' ? '去看看' : '进入'}</a>`;
    return `<div class="${cls}"><span translate="no">${esc(msg)}</span><small class="pz-st">${esc(ago(n.createdAt))}</small>${go}</div>`;
  }
  function render() {
    if (!data) { root.innerHTML = '<div class="pz-wrap"><div class="pz-empty">加载中…</div></div>'; return; }
    const posts = data.posts, notes = data.notices.slice(0, 8), offs = kind === 'offices';
    const left = Math.max(0, data.limits.daily - data.limits.used);
    root.innerHTML = `<div class="pz-wrap">
      <div class="pz-head"><div><div class="gantt-title">广场</div><div class="sub">${esc(T('招募搭子，或者找个办公室落脚 · 帖子 {} 天后自动归档', data.limits.days))}</div></div>
        <button class="btn" data-new ${left ? '' : 'disabled'} title="${esc(T('今天还能发 {} 条', left))}">发帖</button></div>
      <div class="pz-bar"><div class="seg pz-filter">${[['', '全部'], ['recruit', '招募'], ['seek', '求收留'], ['offices', '所有办公室']].map(([k, l]) => `<button data-kind="${k}" class="${kind === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        ${offs ? `<input class="input pz-search" id="pzQ" type="search" maxlength="24" placeholder="${esc(T('搜索办公室名称'))}" value="${esc(dirQ)}" autocomplete="off">` : ''}</div>
      ${notes.length ? `<section class="pz-notes"><div class="pz-recs-h">通知</div>${notes.map(noticeHtml).join('')}</section>` : ''}
      ${offs ? `<div class="pz-dir" id="pzDir">${dirInner()}</div>` : `<div class="pz-list">${posts.length ? posts.map(card).join('') : `<div class="pz-empty">${kind === 'seek' ? '还没有人求收留' : kind === 'recruit' ? '还没有办公室在招募' : '广场上还没有帖子，来发第一条吧'}</div>`}</div>`}
    </div>`;
    if (offs) {
      thumbs(root);
      const q = root.querySelector('#pzQ');
      q.oninput = () => { clearTimeout(qTimer); qTimer = setTimeout(() => { dirQ = q.value.trim(); loadDir(); }, 300); };
    }
  }
  async function refresh() {
    if (kind === 'offices') loadDir();
    try { data = await ctx.api('/api/plaza' + (kind ? '?kind=' + kind : '')); }
    catch (err) { root.innerHTML = `<div class="pz-wrap"><div class="pz-empty">${esc(err.message)}</div></div>`; return; }
    render();
    if (data.unread) { ctx.api('/api/notices/read', { body: {} }).then(() => ctx.unread(0), () => {}); } else ctx.unread(0);
  }
  const run = async (btn, fn) => { if (busy) return; busy = true; if (btn) btn.disabled = true; try { await fn(); } catch (err) { ctx.toast(err.message); if (btn) btn.disabled = false; } finally { busy = false; } };

  function pickOffice(list, sel) {
    return list.length > 1 ? `<div class="pz-pick" role="radiogroup">${list.map(o => `<button type="button" data-o="${esc(o.slug)}" class="${o.slug === sel ? 'on' : ''}" translate="no">${esc(o.name)}</button>`).join('')}</div>` : '';
  }
  function composeModal() {
    const offs = data.offices || [];
    let k = offs.length ? 'recruit' : 'seek', sel = (offs.find(o => o.slug === (ctx.slug && ctx.slug())) || offs[0] || {}).slug;
    const max = data.limits.max;
    ctx.modal(`<h3>发帖</h3><div class="pz-form">
      <div class="seg pz-kind"><button type="button" data-k="recruit" ${offs.length ? '' : 'disabled'}>招募搭子</button><button type="button" data-k="seek">求办公室</button></div>
      <div id="pzOff"></div>
      <label class="pz-input"><span id="pzPre" translate="no"></span><input id="pzBody" maxlength="${max}" autocomplete="off"></label>
      <div class="pz-hint"><span id="pzHint"></span><span id="pzCount">0/${max}</span></div>
      <div class="err" id="pzErr"></div>
      <button class="btn block" id="pzSend">发布</button></div>`, {
      onMount(m, close) {
        const body = m.querySelector('#pzBody');
        const draw = () => {
          m.querySelectorAll('[data-k]').forEach(b => b.classList.toggle('on', b.dataset.k === k));
          const o = offs.find(x => x.slug === sel);
          m.querySelector('#pzOff').innerHTML = k === 'recruit' ? pickOffice(offs, sel) : '';
          m.querySelector('#pzPre').textContent = k === 'recruit' && o ? o.name : '';
          m.querySelector('#pzPre').hidden = k !== 'recruit';
          body.placeholder = T(k === 'recruit' ? '例如：招募考研搭子' : '例如：求远程办公室收留');
          m.querySelector('#pzHint').textContent = T(k === 'recruit' ? '办公室名会自动带上，点它就能进来' : '别人可以把自己的办公室推荐给你');
        };
        m.onclick = e => {
          const a = e.target.closest('[data-k]'); if (a && !a.disabled) { k = a.dataset.k; draw(); body.focus(); }
          const b = e.target.closest('[data-o]'); if (b) { sel = b.dataset.o; draw(); }
        };
        body.oninput = () => { m.querySelector('#pzCount').textContent = `${[...body.value].length}/${max}`; };
        body.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) m.querySelector('#pzSend').click(); };
        m.querySelector('#pzSend').onclick = e => run(e.target, async () => {
          try { await ctx.api('/api/plaza', { body: { kind: k, body: body.value, office: k === 'recruit' ? sel : undefined } }); }
          catch (err) { m.querySelector('#pzErr').textContent = err.message; e.target.disabled = false; return; }
          close(); ctx.toast('已发布'); if (kind && kind !== k) kind = ''; await refresh();
        });
        draw(); setTimeout(() => body.focus(), 60);
      },
    });
  }
  function recModal(post) {
    const offs = (data.offices || []).filter(o => !post.myRecs.includes(o.slug));
    if (!offs.length) return ctx.toast('你的办公室都推荐过了');
    let sel = offs[0].slug;
    ctx.modal(`<h3>推荐办公室</h3><p class="sub pz-q" translate="no">${esc(post.body)}</p>
      <div class="pz-pick col">${offs.map(o => `<button type="button" data-o="${esc(o.slug)}" class="${o.slug === sel ? 'on' : ''}"><b translate="no">${esc(o.name)}</b><small>${esc(T('{} 人 · {} 个工位', o.members, o.deskCount))}</small></button>`).join('')}</div>
      <p class="pz-hint">对方点推荐时：你有邀请权限就直接加入，否则需要管理员同意</p>
      <div class="err" id="pzErr"></div><button class="btn block" id="pzSend">推荐</button>`, {
      onMount(m, close) {
        m.onclick = e => { const b = e.target.closest('[data-o]'); if (b) { sel = b.dataset.o; m.querySelectorAll('[data-o]').forEach(x => x.classList.toggle('on', x === b)); } };
        m.querySelector('#pzSend').onclick = e => run(e.target, async () => {
          try { await ctx.api(`/api/plaza/${post.id}/recommend`, { body: { office: sel } }); }
          catch (err) { m.querySelector('#pzErr').textContent = err.message; e.target.disabled = false; return; }
          close(); ctx.toast('已推荐，对方会收到通知'); await refresh();
        });
      },
    });
  }
  function bind() {
    root.onclick = e => {
      const t = e.target;
      const g = t.closest('[data-go]'); if (g) { e.preventDefault(); return ctx.go(g.dataset.go); }
      const k = t.closest('[data-kind]'); if (k) { kind = k.dataset.kind; try { localStorage.setItem('lw_pz_kind', kind); } catch { /* */ } root.querySelectorAll('[data-kind]').forEach(b => b.classList.toggle('on', b === k)); return refresh(); }
      if (t.closest('[data-new]')) return composeModal();
      const r = t.closest('[data-rec]'); if (r) return recModal(data.posts.find(p => p.id === +r.dataset.rec));
      const d = t.closest('[data-del]');
      if (d) return UI.confirm({ title: '删除帖子', body: '删除后不能恢复。', okText: '删除', danger: true }).then(yes => yes && run(d, async () => { await ctx.api('/api/plaza/' + d.dataset.del, { method: 'DELETE' }); ctx.toast('已删除'); await refresh(); }));
      const mo = t.closest('[data-more]'); if (mo) return run(mo, () => moreDir(mo));
      const j = t.closest('[data-join]');
      if (j) return run(j, async () => { const x = await ctx.api(`/api/plaza/office/${j.dataset.join}/apply`, { body: {} }); if (x.joined) { ctx.welcome(); return ctx.go(j.dataset.join); } await refresh(); });
      const a = t.closest('[data-apply]');
      if (a) return run(a, async () => { const x = await ctx.api(`/api/plaza/office/${a.dataset.apply}/apply`, { body: {} }); if (x.joined) return ctx.go(a.dataset.apply); ctx.toast('已申请，等管理员同意后会通知你'); await refresh(); });
      const c = t.closest('[data-accept]');
      if (c) return run(c, async () => { const x = await ctx.api(`/api/plaza/recs/${c.dataset.accept}/accept`, { body: {} }); if (x.joined) { ctx.welcome(); return ctx.go(x.slug); } ctx.toast('已申请，等管理员同意后会通知你'); await refresh(); });
      const q = t.closest('[data-req]');
      if (q) return run(q, async () => { await ctx.api('/api/join-requests/' + q.dataset.req, { body: { action: q.dataset.act } }); ctx.toast(q.dataset.act === 'approve' ? '已同意，TA 已加入办公室' : '已拒绝'); await refresh(); });
    };
  }
  window.Plaza = {
    mount(el, c) { ctx = c; if (root !== el) { root = el; bind(); } render(); return refresh(); },
    refresh: () => root && refresh(),
    setKind(k) { kind = k; try { localStorage.setItem('lw_pz_kind', k); } catch { /* */ } },
  };
})();
