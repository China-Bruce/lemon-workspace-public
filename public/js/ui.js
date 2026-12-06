// Lemon Workspace 站内对话框：替代浏览器的 alert / confirm / prompt（样式统一、支持危险操作的红色样式、中英文自动翻译）
//   UI.confirm({ title, body, okText, cancelText, danger })            → Promise<boolean>
//   UI.alert({ title, body, okText }) 或 UI.alert('文字')              → Promise<void>
//   UI.prompt({ title, body, label, value, placeholder, required, match, multiline, danger, okText, maxLength, check }) → Promise<string|null>
//   按钮带有 data-ui-ok / data-ui-cancel，方便自动化测试点击。Esc 取消，Enter 确认。
(function () {
  let root;
  const ensure = () => {
    if (root && document.body.contains(root)) return root;
    root = document.createElement('div'); root.className = 'ui-root'; document.body.appendChild(root); return root;
  };
  const ICON = {
    danger: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>',
    info: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9.5"/><path d="M12 11v6M12 7.5h.01"/></svg>',
    ask: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.5"/><path d="M9.2 9.3a3 3 0 0 1 5.6 1c0 2-3 2.6-3 4.2M12 17.5h.01"/></svg>',
  };
  function open(kind, o) {
    if (typeof o === 'string') o = { body: o };
    o = o || {};
    const r = ensure();
    return new Promise(resolve => {
      const wrap = document.createElement('div');
      wrap.className = 'ui-dlg-wrap';
      const tone = o.danger ? 'danger' : kind === 'alert' ? 'info' : 'ask';
      wrap.innerHTML = `<div class="ui-back"></div>
        <div class="ui-dlg ${o.danger ? 'is-danger' : ''}" role="${kind === 'alert' ? 'alertdialog' : 'dialog'}" aria-modal="true">
          <div class="ui-ico ${tone}">${ICON[tone]}</div>
          <div class="ui-main">
            <h4 class="ui-title"></h4>
            <div class="ui-body"></div>
            ${kind === 'prompt' ? `<label class="ui-lab"></label>${o.multiline ? '<textarea class="input ui-in" rows="3"></textarea>' : '<input class="input ui-in" autocomplete="off">'}<div class="ui-err"></div>` : ''}
          </div>
          <div class="ui-foot">
            ${kind === 'alert' ? '' : '<button class="btn light ui-cancel" data-ui-cancel></button>'}
            <button class="btn ${o.danger ? 'danger-solid' : ''} ui-ok" data-ui-ok></button>
          </div>
        </div>`;
      const $ = s => wrap.querySelector(s);
      $('.ui-title').textContent = o.title || (kind === 'alert' ? '提示' : kind === 'prompt' ? '请输入' : '确认操作');
      if (o.body) $('.ui-body').textContent = o.body; else $('.ui-body').remove();
      $('.ui-ok').textContent = o.okText || (kind === 'alert' ? '知道了' : '确定');
      if ($('.ui-cancel')) $('.ui-cancel').textContent = o.cancelText || '取消';
      const inp = $('.ui-in');
      if (inp) {
        if (o.label) $('.ui-lab').textContent = o.label; else $('.ui-lab').remove();
        inp.value = o.value || ''; if (o.placeholder) inp.placeholder = o.placeholder;
        if (o.maxLength) inp.maxLength = o.maxLength;
      }
      const prev = document.activeElement;
      let done = false;
      const finish = v => {
        if (done) return; done = true;
        document.removeEventListener('keydown', key, true);
        wrap.classList.remove('show');
        setTimeout(() => wrap.remove(), 180);
        try { prev && prev.focus && prev.focus({ preventScroll: true }); } catch (e) {}
        resolve(v);
      };
      const cancelVal = kind === 'confirm' ? false : kind === 'prompt' ? null : undefined;
      const ok = () => {
        if (kind !== 'prompt') return finish(kind === 'confirm' ? true : undefined);
        const v = inp.value.trim();
        const err = $('.ui-err');
        if (o.required && !v) { err.textContent = o.requiredText || '这一项不能为空'; inp.focus(); return; }
        if (o.match != null && v !== o.match) { err.textContent = o.matchText || '输入的内容不一致'; inp.focus(); inp.select(); return; }
        // check(v)：异步校验（比如交给服务器）；返回错误文字就留在对话框里显示，返回空才关闭
        if (o.check) {
          const btn = $('.ui-ok'); btn.disabled = true;
          return Promise.resolve().then(() => o.check(v)).then(msg => { btn.disabled = false; if (msg) { err.textContent = msg; inp.focus(); } else finish(v); },
            e => { btn.disabled = false; err.textContent = (e && e.message) || String(e); inp.focus(); });
        }
        finish(v);
      };
      const key = e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(cancelVal); }
        else if (e.key === 'Enter' && !(inp && inp.tagName === 'TEXTAREA') && !e.isComposing) { e.preventDefault(); e.stopPropagation(); ok(); }
      };
      $('.ui-ok').onclick = ok;
      if ($('.ui-cancel')) $('.ui-cancel').onclick = () => finish(cancelVal);
      $('.ui-back').onclick = () => { if (kind !== 'alert') finish(cancelVal); else { $('.ui-dlg').classList.remove('nudge'); void $('.ui-dlg').offsetWidth; $('.ui-dlg').classList.add('nudge'); } };
      if (inp) inp.oninput = () => { $('.ui-err').textContent = ''; };
      document.addEventListener('keydown', key, true);
      r.appendChild(wrap); void wrap.offsetWidth;
      requestAnimationFrame(() => {
        wrap.classList.add('show');
        if (inp) { inp.focus(); inp.select(); } else (o.danger && $('.ui-cancel') ? $('.ui-cancel') : $('.ui-ok')).focus({ preventScroll: true });
      });
    });
  }
  // 名字：nick = 对外显示的昵称（打开了「显示昵称」且填了昵称），否则显示用户名
  //   UI.dn(u)        → 显示名
  //   UI.full(u)      → 「昵称（@用户名）」，没有昵称时就是用户名；用在举报、管理、确认框等需要认清账号的地方
  //   UI.fullHtml(u)  → 同上的 HTML（@用户名 用浅色小字）
  const escH = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const en = () => !!(window.I18N && I18N.lang === 'en');
  const hasNick = u => !!(u && u.nick && u.nick !== u.username);
  const dn = u => (u ? u.nick || u.username || '' : '');
  const full = u => (hasNick(u) ? (en() ? `${u.nick} (@${u.username})` : `${u.nick}（@${u.username}）`) : (u && u.username) || '');
  const fullHtml = u => (hasNick(u) ? `<span translate="no">${escH(u.nick)}</span><small class="at-name" translate="no">${en() ? ' (' : '（'}@${escH(u.username)}${en() ? ')' : '）'}</small>` : `<span translate="no">${escH(u && u.username)}</span>`);
  // 设备判断（原来在 invite.js 里；邀请脚本改成按需加载后，语音条等常驻界面从这里取）
  const UA = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  const isWeChat = () => /MicroMessenger/i.test(UA);
  const isMobile = () => !!((window.matchMedia && matchMedia('(pointer:coarse)').matches) || /Android|iPhone|iPad|Mobile/i.test(UA));
  // 弹窗底部按钮吸底：最后一个子元素是 .actions / .modal-foot 时（连同紧挨着的 .err），放进 .m-ft（CSS 里 position:sticky）。
  // 内容比弹窗高时（手机上选场景）按钮一直在底部看得到；还有内容没滚到时给吸底栏一条淡淡的分隔阴影（.m-over）
  function stickyFoot(m) {
    const last = m.lastElementChild;
    if (!last || !last.matches('.actions, .modal-foot')) return;
    const ft = document.createElement('div'); ft.className = 'm-ft';
    const prev = last.previousElementSibling;
    if (prev && prev.classList.contains('err')) ft.append(prev);
    ft.append(last); m.append(ft);
    const sync = () => m.classList.toggle('m-over', m.scrollHeight - m.clientHeight - m.scrollTop > 2);
    m.addEventListener('scroll', sync, { passive: true });
    if (window.ResizeObserver) { const ro = new ResizeObserver(sync); ro.observe(m); for (const c of m.children) ro.observe(c); }
    requestAnimationFrame(sync);
  }
  window.UI = {
    isWeChat, isMobile, stickyFoot,
    dn, full, fullHtml, hasNick,
    confirm: o => open('confirm', o),
    alert: o => open('alert', o),
    prompt: o => open('prompt', o),
  };
})();
