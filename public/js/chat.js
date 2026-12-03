// 办公室聊天栏（v0.26）：右侧窄栏的内容和行为；版面（展开 / 收起、办公室往左让位）由 app.js 负责。按需加载：进入办公室后才下载。
// - 历史：打开栏时取最近 60 条（GET /api/o/<slug>/chat）；新消息走办公室实时通道（type: 'chat'，只推给成员），自己发的也从这里回来，按 id 去重
// - 体验办公室：只显示示例对话，输入框不可用
// - 文字一律按纯文本显示（textContent / 转义），名字和内容都标 translate="no"，不会被界面翻译改写
(function () {
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tr = s => (window.I18N ? I18N.t(s) : s);
  const p2 = n => String(n).padStart(2, '0');
  const fmt = ms => { const d = new Date(ms), n = new Date(), hm = `${p2(d.getHours())}:${p2(d.getMinutes())}`; return d.toDateString() === n.toDateString() ? hm : `${d.getMonth() + 1}-${p2(d.getDate())} ${hm}`; };
  const KEEP = 200; // 页面上最多留 200 条
  let ctx = null, msgs = [], pending = [], seen = new Set(), loaded = false, loading = null, open = false, unread = 0, sending = false, bound = false;
  const el = () => ({ col: $('#chatCol'), list: $('#chatList'), form: $('#chatForm'), inp: $('#chatIn'), btn: $('#chatForm .chat-send'), pill: $('#chatNew'), badge: $('#chatBadge'), sub: $('#chatSub') });
  const nearBottom = l => l.scrollHeight - l.scrollTop - l.clientHeight < 48;
  const toBottom = () => { const { list, pill } = el(); list.scrollTop = list.scrollHeight; pill.hidden = true; };

  function itemHtml(m, prev) {
    const grp = prev && prev.uid === m.uid && !!prev.npc === !!m.npc && m.at - prev.at < 5 * 60e3 && m.at >= prev.at;
    return `<div class="cm${m.uid === ctx.me ? ' me' : ''}${m.npc ? ' npc' : ''}${grp ? ' grp' : ''}" data-id="${m.id}">${grp ? '' : `<div class="cm-h"><b translate="no">${esc(m.name)}</b><time>${fmt(m.at)}</time></div>`}<div class="cm-t" translate="no" title="${fmt(m.at)}">${esc(m.text)}</div></div>`;
  }
  function renderAll() {
    const { list } = el();
    list.innerHTML = msgs.length ? msgs.map((m, i) => itemHtml(m, msgs[i - 1])).join('') : `<div class="chat-empty">${esc(tr(ctx.trial ? '' : '还没有消息，打个招呼吧'))}</div>`;
    toBottom();
  }
  function badge() {
    const { badge } = el();
    badge.hidden = !unread; badge.textContent = unread > 9 ? '9+' : String(unread);
  }
  function add(m, live) {
    if (!m || m.id == null || seen.has(m.id)) return;
    seen.add(m.id);
    const mine = m.uid === ctx.me;
    if (!loaded) { pending.push(m); if (!mine) { unread++; badge(); } return; } // 还没取过历史：打开时会一并取回来，这里只记未读
    const { list, pill } = el(), stick = nearBottom(list) || mine;
    const prev = msgs[msgs.length - 1];
    msgs.push(m);
    if (list.querySelector('.chat-empty')) list.innerHTML = '';
    list.insertAdjacentHTML('beforeend', itemHtml(m, prev));
    while (msgs.length > KEEP) { msgs.shift(); list.removeChild(list.firstElementChild); }
    if (stick) toBottom(); else if (!mine) pill.hidden = false;
    if (live && !mine && (!open || document.hidden)) { unread++; badge(); }
  }
  async function fetchAll() {
    if (loading) return loading;
    loading = (async () => {
      try {
        const r = await ctx.api('/chat');
        const have = new Map(msgs.map(m => [m.id, m]));
        for (const m of [...(r.messages || []), ...pending]) have.set(m.id, m);
        pending = [];
        msgs = [...have.values()].sort((a, b) => (a.at - b.at) || (a.id - b.id)).slice(-KEEP);
        seen = new Set(msgs.map(m => m.id)); loaded = true;
        renderAll();
      } catch (e) { if (!loaded) el().list.innerHTML = `<div class="chat-empty">${esc(tr('聊天暂时打不开，稍后再试'))}</div>`; }
      finally { loading = null; }
    })();
    return loading;
  }
  async function send() {
    const { inp, btn } = el(), text = inp.value.trim();
    if (!text || sending || ctx.trial) return;
    sending = true; btn.disabled = true;
    try {
      const r = await ctx.api('/chat', { body: { text } });
      inp.value = '';
      if (loaded) add(r.message, false); else { loaded = false; fetchAll(); }
    } catch (e) { ctx.toast(e.message); }
    finally { sending = false; btn.disabled = false; if (!matchMedia('(max-width:760px)').matches) inp.focus(); }
  }
  function bind() {
    if (bound) return; bound = true;
    const { form, list, pill, inp } = el();
    form.addEventListener('submit', e => { e.preventDefault(); send(); });
    inp.addEventListener('keydown', e => { if (e.key === 'Escape') inp.blur(); });
    list.addEventListener('scroll', () => { if (nearBottom(list)) pill.hidden = true; });
    pill.addEventListener('click', toBottom);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && open) { unread = 0; badge(); } });
  }
  /** ctx: { api(path, opts), me, trial, toast, members() } */
  function init(c) {
    ctx = c; bind();
    const { inp, btn, sub } = el();
    inp.disabled = btn.disabled = !!c.trial;
    inp.placeholder = tr(c.trial ? '创建或加入办公室后才能聊天' : '说点什么…');
    sub.textContent = '';
    msgs = []; pending = []; seen = new Set(); loaded = false; unread = 0; badge();
    if (open) fetchAll();
  }
  function setOpen(v) {
    open = !!v;
    if (!ctx) return;
    if (open) { unread = 0; badge(); if (!loaded) fetchAll(); else toBottom(); }
  }
  function onMessage(m) { if (ctx && !ctx.trial) add(m, true); }
  function resync() { if (ctx && !ctx.trial && loaded) fetchAll(); }
  window.Chat = { init, setOpen, onMessage, resync, state: () => ({ loaded, open, unread, count: msgs.length }) };
})();
