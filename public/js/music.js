/* 办公室背景音乐：全办公室同步播放（同一首、同一秒），每个人自己决定听不听、音量多大。
 * - Seq：按服务器状态算「现在该放哪首的第几秒」，服务器（lib/music.js）和浏览器共用这一份逻辑。
 * - 浏览器：右下角视角控件旁的音符按钮 + 小面板。打开「收听」后才创建 <audio preload="none"> 并下载当前这首（支持 Range、长期缓存），
 *   音频直接从本站静态文件下载，不经过实时连接 / WebRTC；进语音时自动把音量压低。 */
(function (root, factory) {
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m.Seq;
  else root.Music = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // ---------- 播放顺序（服务器和浏览器共用） ----------
  const mulberry = a => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const idxOf = (tracks, id) => Math.max(0, tracks.findIndex(t => t.id === id));
  /** 从 st.track 开始的一轮播放顺序（下标数组）。one = 只有这一首；list = 列表从这首转一圈；shuffle = 按种子打乱后从这首开始 */
  function order(tracks, st) {
    const n = tracks.length, cur = idxOf(tracks, st.track);
    if (st.mode === 'one') return [cur];
    let arr = tracks.map((_, i) => i);
    if (st.mode === 'shuffle') { const r = mulberry(st.seed || 1); for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } }
    const k = arr.indexOf(cur);
    return arr.slice(k).concat(arr.slice(0, k));
  }
  /** now（服务器时间，毫秒）时在放：{ k: 在顺序里的第几个, idx, id, offset: 这首的第几秒, left: 这首还剩几秒, paused } */
  function at(tracks, st, now) {
    const ord = order(tracks, st);
    if (st.pausedPos != null) { const t = tracks[ord[0]]; return { k: 0, idx: ord[0], id: t.id, offset: Math.min(Math.max(0, st.pausedPos), Math.max(0, t.duration - 0.5)), left: t.duration, paused: true, order: ord }; }
    const cycle = ord.reduce((s, i) => s + tracks[i].duration, 0);
    let e = ((now - st.startedAt) / 1000) % cycle; if (e < 0) e += cycle;
    for (let k = 0; k < ord.length; k++) { const d = tracks[ord[k]].duration; if (e < d) return { k, idx: ord[k], id: tracks[ord[k]].id, offset: e, left: d - e, paused: false, order: ord }; e -= d; }
    return { k: 0, idx: ord[0], id: tracks[ord[0]].id, offset: 0, left: tracks[ord[0]].duration, paused: false, order: ord };
  }
  /** 下一首 / 上一首的 id（单曲循环时按列表顺序切） */
  function step(tracks, st, pos, dir) {
    if (st.mode === 'one') return tracks[(pos.idx + dir + tracks.length) % tracks.length].id;
    const o = pos.order; return tracks[o[(pos.k + dir + o.length) % o.length]].id;
  }
  const Seq = { order, at, step };
  if (typeof document === 'undefined') return { Seq };

  // ---------- 浏览器 ----------
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LS = { on: 'lw_music_on', vol: 'lw_music_vol' };
  const get = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch { return d; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 隐私模式 */ } };
  const KIND = { piano: '钢琴', lofi: 'Lo-fi', ambient: '氛围' };
  const MODE = [['list', '顺序'], ['one', '单曲'], ['shuffle', '随机']];
  const I = {
    note: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><rect x="6.5" y="5" width="4" height="14" rx="1.2"/><rect x="13.5" y="5" width="4" height="14" rx="1.2"/></svg>',
    next: '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M5 6.2v11.6a.9.9 0 0 0 1.4.75L15 12.75a.9.9 0 0 0 0-1.5L6.4 5.45A.9.9 0 0 0 5 6.2z"/><rect x="16.5" y="5" width="2.6" height="14" rx="1"/></svg>',
    vol: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>',
  };
  let ctx = null, audio = null, pop = null, view = 'list', timer = 0, gestureArmed = false, duck = false, srcOf = '';
  const S = () => (ctx && ctx.data()) || null;            // { tracks, state }
  const listening = () => get(LS.on, '0') === '1';
  const vol = () => Math.min(1, Math.max(0, +get(LS.vol, '0.5') || 0));
  const ext = () => { const a = document.createElement('audio'); return a.canPlayType('audio/webm; codecs="opus"') ? 'webm' : 'm4a'; };
  const now = () => Date.now() + ((ctx && ctx.offset()) || 0);
  const pos = () => { const d = S(); return d && d.tracks.length ? Seq.at(d.tracks, d.state, now()) : null; };
  const trackOf = id => S().tracks.find(t => t.id === id);
  const canEdit = () => { const d = S(); return ctx.role() && (!d.state.adminOnly || ctx.role() === 'admin'); };

  function applyVol() { if (audio) audio.volume = vol() * (duck ? 0.3 : 1); }
  /** 让本地播放器对齐办公室进度：换曲目、偏差超过 1.5 秒就跳过去 */
  function sync() {
    if (!audio || !listening() || !S()) return;
    const p = pos(); if (!p) return;
    const t = trackOf(p.id), src = t[ext()];
    if (srcOf !== src) { srcOf = src; audio.src = src; }
    if (p.paused) { if (!audio.paused) audio.pause(); return; }
    if (audio.readyState >= 1 && Math.abs(audio.currentTime - p.offset) > 1.5) { try { audio.currentTime = p.offset; } catch { /* 还没拿到时长 */ } }
    if (audio.paused) {
      const pr = audio.play();
      if (pr && pr.catch) pr.catch(() => armGesture());   // 浏览器要求先有一次点击才能出声
    }
  }
  function ensureAudio() {
    if (audio) return;
    audio = new Audio(); audio.preload = 'none';
    audio.addEventListener('loadedmetadata', () => { const p = pos(); if (p && !p.paused) { try { audio.currentTime = p.offset; } catch { /* */ } } });
    audio.addEventListener('ended', sync);
    applyVol();
  }
  function stopAudio() { if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); audio = null; srcOf = ''; } }
  function armGesture() {
    if (gestureArmed) return; gestureArmed = true;
    const go = () => { gestureArmed = false; document.removeEventListener('pointerdown', go, true); document.removeEventListener('keydown', go, true); if (listening()) { ensureAudio(); sync(); } };
    document.addEventListener('pointerdown', go, true); document.addEventListener('keydown', go, true);
  }
  function setListening(on) {
    put(LS.on, on ? '1' : '0');
    if (on) { ensureAudio(); sync(); } else stopAudio();
    ctx.rerender(); render();
  }
  function tick() {
    if (!ctx || !S()) return;
    const d2 = !!(ctx.inVoice && ctx.inVoice());
    if (d2 !== duck) { duck = d2; applyVol(); }
    sync();
    if (pop && view === 'list') { const b = pop.querySelector('.mu-bar i'); const p = pos(); if (b && p) b.style.width = (100 * p.offset / trackOf(p.id).duration).toFixed(1) + '%'; }
  }

  // ---------- 面板 ----------
  function render() {
    if (!pop || !S()) return;
    const d = S(), st = d.state, p = pos(), t = trackOf(p.id), ed = canEdit(), on = listening();
    const lockNote = !ctx.role() ? '旁观模式只能收听' : st.adminOnly && ctx.role() !== 'admin' ? '管理员已设为仅管理员可以切换' : '';
    if (view === 'credits') {
      pop.innerHTML = `<div class="vc-pop-h">音乐来源<small>全部为 CC0 / 公有领域，可自由使用</small></div>
        <div class="mu-cred">${d.tracks.map(x => `<div><b>${esc(x.title)}</b><span>${esc(x.author)}</span><a href="${esc(x.source)}" target="_blank" rel="noopener">${esc(x.license)} · Wikimedia Commons</a></div>`).join('')}</div>
        <div class="mu-foot"><button class="mu-link" data-mu="back">返回</button></div>`;
      return;
    }
    pop.innerHTML = `<div class="vc-pop-h">办公室音乐<small>全办公室同步播放，听不听、音量大小只影响你自己</small></div>
      <div class="mu-now"><div class="mu-t">${esc(t.title)}</div><div class="mu-s">${p.paused ? '已暂停' : '正在播放'} · ${KIND[t.kind] || ''}${st.by ? ` · 由 ${esc(st.by)} 切换` : ''}</div><div class="mu-bar"><i style="width:${(100 * p.offset / t.duration).toFixed(1)}%"></i></div></div>
      <label class="mu-listen"><span>收听</span><input type="checkbox" data-mu="listen" ${on ? 'checked' : ''}><i class="mu-sw"></i></label>
      <div class="mu-ctl">
        <button class="mu-b" data-mu="${p.paused ? 'play' : 'pause'}" ${ed ? '' : 'disabled'} aria-label="${p.paused ? '播放' : '暂停'}" title="${p.paused ? '播放' : '暂停'}">${p.paused ? I.play : I.pause}</button>
        <button class="mu-b" data-mu="next" ${ed ? '' : 'disabled'} aria-label="下一首" title="下一首">${I.next}</button>
        <div class="mu-mode" role="group" aria-label="播放方式">${MODE.map(([k, n]) => `<button data-mode="${k}" class="${st.mode === k ? 'on' : ''}" ${ed ? '' : 'disabled'}>${n}</button>`).join('')}</div>
      </div>
      <div class="mu-vol">${I.vol}<input type="range" min="0" max="100" value="${Math.round(vol() * 100)}" data-mu="vol" aria-label="音量"></div>
      <div class="mu-list">${d.tracks.map(x => `<button data-pick="${x.id}" class="${x.id === t.id ? 'on' : ''}" ${ed ? '' : 'disabled'}><span>${esc(x.title)}</span><em>${KIND[x.kind] || ''}</em></button>`).join('')}</div>
      ${lockNote ? `<div class="mu-note">${lockNote}</div>` : ''}
      <div class="mu-foot">${ctx.role() === 'admin' ? `<label class="mu-lock"><input type="checkbox" data-mu="lock" ${st.adminOnly ? 'checked' : ''}> 仅管理员可以切换</label>` : '<span></span>'}<button class="mu-link" data-mu="credits">音乐来源</button></div>`;
  }
  async function send(body) {
    try { const r = await ctx.post(body); if (r && r.music) ctx.setState(r.music); render(); ctx.rerender(); }
    catch (e) { ctx.toast(e.message); }
  }
  function onClick(e) {
    const b = e.target.closest('[data-mu],[data-mode],[data-pick]'); if (!b || b.disabled) return;
    if (b.dataset.pick) return send({ action: 'pick', track: b.dataset.pick });
    if (b.dataset.mode) return send({ action: 'mode', mode: b.dataset.mode });
    const a = b.dataset.mu;
    if (a === 'credits' || a === 'back') { view = a === 'credits' ? 'credits' : 'list'; return render(); }
    if (/^(play|pause|next)$/.test(a)) return send({ action: a });
  }
  function onChange(e) {
    const a = e.target.dataset.mu;
    if (a === 'listen') setListening(e.target.checked);
    if (a === 'lock') send({ action: 'lock', adminOnly: e.target.checked });
  }
  function close() { if (pop) { pop.remove(); pop = null; document.removeEventListener('pointerdown', outside, true); } }
  function outside(e) { if (!e.target.closest('#muPop') && !e.target.closest('[data-vcmusic]')) close(); }
  function toggle(host) {
    if (pop) return close();
    view = 'list';
    pop = document.createElement('div'); pop.className = 'vc-pop mu-pop'; pop.id = 'muPop';
    pop.addEventListener('click', onClick); pop.addEventListener('change', onChange);
    pop.addEventListener('input', e => { if (e.target.dataset.mu === 'vol') { put(LS.vol, String(e.target.value / 100)); applyVol(); } });
    host.appendChild(pop); render();
    document.addEventListener('pointerdown', outside, true);
  }

  return {
    Seq,
    /** c = { data(), setState(st), role(), offset(), post(body), toast(msg), inVoice(), rerender() } */
    init(c) {
      ctx = c;
      if (!timer) timer = setInterval(tick, 1000);
      if (listening()) { ensureAudio(); sync(); }
    },
    toggle,
    listening,
    /** 测试用：本地播放器状态 */
    _debug: () => ({ audio: !!audio, paused: audio ? audio.paused : true, src: srcOf, t: audio ? audio.currentTime : 0, volume: audio ? audio.volume : null, pos: pos(), open: !!pop }),
    /** 办公室的音乐状态变了（SSE / 自己操作）：对齐播放、刷新面板 */
    update() { sync(); render(); },
    /** renderViewCtl 重画了控件：把打开着的面板放回去 */
    reattach(host) { if (pop && host && pop.parentNode !== host) host.appendChild(pop); },
    /** 整站关闭音乐 / 离开办公室：停止播放、关掉面板 */
    stop() { close(); stopAudio(); clearInterval(timer); timer = 0; },
  };
});
