// 办公室语音：WebRTC mesh（每两人之间一条 RTCPeerConnection），只传音频。
// - 信令：上行 POST /api/o/:slug/voice/*，下行走本办公室的 SSE（type: rtc / voice / vstate / voice-kicked）
// - 点「加入语音」才申请麦克风；默认静音；拿不到麦克风也能「只听」
// - 每条连接一开始就建一个 sendrecv 的音频 transceiver，之后拿到麦克风只需 replaceTrack，不用重新协商
// - 会议桌私聊：坐在会议桌（活动 meet）的人和其他人互相听不到（发送端直接不发音频轨道）
(function () {
  const S = {
    oapi: null, me: 0, cid: null, joined: false, joining: false, members: [], ice: [], max: 8,
    peers: new Map(), stream: null, track: null, muted: true, ptt: false, mic: 'none', // none | pending | ok | denied | unavailable
    ctx: null, localAn: null, localSpeaking: false, lastSent: 0, sentSpeaking: false,
    vol: JSON.parse(localStorage.getItem('lw_vol') || '{}'), userMuted: JSON.parse(localStorage.getItem('lw_umute') || '{}'),
    zoneOf: () => 'main', needUnlock: false, onChange: () => {}, toast: () => {}, loop: 0, rejoining: false,
  };
  const secure = window.isSecureContext !== false;
  const canMic = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const hasRTC = !!window.RTCPeerConnection;

  function init(o) { Object.assign(S, o); emit(); }
  const post = (p, body) => S.oapi('/voice/' + p, { body });
  // sid：每条点对点连接一个随机 id。服务器重启后双方会重建连接，对方收到新 sid 的 offer 就丢掉旧连接重来
  const sig = (to, data) => { const p = S.peers.get(to); return post('signal', { to, data: p && p.sid ? { ...data, sid: p.sid } : data }).catch(e => console.warn('[voice] signal', e.message)); };
  const newSid = () => Math.random().toString(36).slice(2, 10);
  const myJoinedAt = () => (S.members.find(m => m.uid === S.me) || {}).joinedAt || 0;
  // 先到的人等着，后到的人主动发 offer（时间相同用 uid 决定），双方算出的结果一致，不会「撞车」
  const iInitiate = m => { const a = myJoinedAt(); return a > m.joinedAt || (a === m.joinedAt && S.me > m.uid); };
  const sameZone = uid => S.zoneOf(uid) === S.zoneOf(S.me);
  const gate = uid => (S.track && sameZone(uid) ? S.track : null);

  // ---------- 状态快照（给界面 / 人物层用） ----------
  function snapshot() {
    return {
      joined: S.joined, joining: S.joining, muted: S.muted && !S.ptt, ptt: S.ptt, mic: S.mic, max: S.max, secure, canMic, hasRTC,
      needUnlock: S.needUnlock, myZone: S.zoneOf(S.me),
      members: S.members.map(m => {
        const p = S.peers.get(m.uid), self = m.uid === S.me;
        const speaking = self ? (S.joined ? S.localSpeaking : m.speaking) : p && p.an ? p.speaking && sameZone(m.uid) : m.speaking;
        return { uid: m.uid, joinedAt: m.joinedAt, muted: self && S.joined ? S.muted && !S.ptt : m.muted, speaking: !!speaking, self, zone: S.zoneOf(m.uid),
          state: self ? 'self' : p ? p.pc.connectionState : 'new', volume: S.vol[m.uid] == null ? 1 : S.vol[m.uid], userMuted: !!S.userMuted[m.uid] };
      }),
    };
  }
  let emitT = 0;
  function emit() { cancelAnimationFrame(emitT); emitT = requestAnimationFrame(() => S.onChange(snapshot())); }

  // ---------- 加入 / 离开 ----------
  async function join() {
    if (S.joined || S.joining) return;
    if (!hasRTC) return S.toast('当前浏览器不支持 WebRTC 语音');
    if (!S.cid) return S.toast('实时连接还没建立，稍等一下再试');
    S.joining = true; emit();
    // 在点击手势里创建 AudioContext（Safari / iOS 要求），用来做「说话检测」
    try { const AC = window.AudioContext || window.webkitAudioContext; if (AC && !S.ctx) S.ctx = new AC(); S.ctx && S.ctx.resume && S.ctx.resume(); } catch {}
    const micP = requestMic(); // 和加入请求并行：权限弹窗不阻塞收听
    try {
      const r = await post('join', { cid: S.cid });
      setMembers(r); S.ice = r.iceServers || []; S.max = r.max || 8; S.joined = true;
    } catch (e) {
      S.joining = false; micP.then(() => stopMic()); emit();
      return S.toast(e.message);
    }
    S.joining = false; S.muted = true;
    startLoop();
    for (const m of S.members) if (m.uid !== S.me && iInitiate(m)) peer(m.uid, true);
    emit();
    const ok = await micP;
    if (!S.joined) return stopMic();
    if (ok) { attachMic(); S.toast(window.UI && UI.isMobile() ? '已加入语音（默认静音），点麦克风开麦' : '已加入语音（默认静音）：点麦克风开麦，或按住空格说话'); }
    else S.toast(!secure ? '当前不是 HTTPS 页面，浏览器不允许使用麦克风，已以「只听」模式加入' : '没有拿到麦克风权限，已以「只听」模式加入');
  }
  async function requestMic() {
    if (!canMic) { S.mic = 'unavailable'; return false; }
    S.mic = 'pending'; emit();
    try {
      S.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
      S.track = S.stream.getAudioTracks()[0] || null;
      if (!S.track) throw new Error('no track');
      S.track.enabled = false;
      S.mic = 'ok'; return true;
    } catch (e) { S.mic = e && e.name === 'NotFoundError' ? 'unavailable' : 'denied'; S.stream = S.track = null; emit(); return false; }
  }
  function attachMic() {
    S.track.enabled = !S.muted || S.ptt;
    if (S.ctx) { try { const src = S.ctx.createMediaStreamSource(S.stream), an = S.ctx.createAnalyser(); an.fftSize = 512; src.connect(an); S.localAn = { src, an, buf: new Float32Array(an.fftSize) }; } catch {} }
    for (const p of S.peers.values()) applyGate(p);
    emit();
  }
  function stopMic() { if (S.stream) S.stream.getTracks().forEach(t => t.stop()); S.stream = S.track = null; S.localAn = null; if (S.mic === 'ok' || S.mic === 'pending') S.mic = 'none'; }
  function cleanup() {
    for (const p of S.peers.values()) closePeer(p);
    S.peers.clear(); stopMic(); S.joined = false; S.joining = false; S.rejoining = false; S.ptt = false; S.muted = true; S.localSpeaking = false; S.sentSpeaking = false;
    clearInterval(S.loop); S.loop = 0; emit();
  }
  async function leave() {
    if (!S.joined) return;
    cleanup();
    try { await post('leave', { cid: S.cid }); } catch {}
  }

  /**
   * 断线后自动重新进语音：保留麦克风（不会再弹权限框）和开/闭麦状态，旧的点对点连接全部重建。
   * 失败会重试 3 次（间隔 1.5 秒），仍失败才退出语音并提示
   */
  // 只接受不比当前旧的成员列表（加入请求的回包可能比别人加入的广播晚到）
  function setMembers(x) { const v = x.rev || 0; if (v && v < (S.vrev || 0)) return false; if (v) S.vrev = v; S.members = x.members || []; return true; }

  async function rejoin(cid, tries = 0) {
    if (!tries && S.rejoinCid === cid) return; // 同一条连接只重新进一次，提示也只出一次
    S.rejoinCid = cid; S.rejoining = true;
    for (const p of S.peers.values()) closePeer(p);
    S.peers.clear(); S.localSpeaking = false; S.sentSpeaking = false; emit();
    try {
      const r = await post('join', { cid });
      if (!S.joined || S.cid !== cid) return;
      setMembers(r); S.ice = r.iceServers || S.ice; S.max = r.max || S.max;
      for (const m of S.members) if (m.uid !== S.me && iInitiate(m)) peer(m.uid, true);
      const live = !S.muted || S.ptt;
      if (live) post('state', { muted: false }).catch(() => {});
      S.rejoining = false; emit();
      S.toast('语音已重新连接');
    } catch (e) {
      if (!S.joined || S.cid !== cid) return;
      if (tries < 3) return void setTimeout(() => S.cid === cid && S.joined && rejoin(cid, tries + 1), 1500);
      S.rejoining = false; cleanup(); S.toast(e.message || '你已离开语音');
    }
  }

  // ---------- 麦克风 / 按住说话 ----------
  async function toggleMute() {
    if (!S.joined) return;
    if (!S.track) {
      if (!secure) return S.toast('需要 HTTPS（或 localhost）才能使用麦克风，现在只能收听');
      const ok = await requestMic();
      if (!ok) return S.toast('浏览器没有给麦克风权限：请在地址栏左侧的权限设置里允许麦克风后重试');
      attachMic();
    }
    setMuted(!S.muted);
  }
  function setMuted(v) {
    S.muted = v; if (S.track) S.track.enabled = !v || S.ptt;
    if (v) S.localSpeaking = false;
    post('state', { muted: v && !S.ptt }).catch(() => {});
    emit();
  }
  function pttDown() { if (!S.joined || !S.track || S.ptt || !S.muted) return; S.ptt = true; S.track.enabled = true; post('state', { muted: false }).catch(() => {}); emit(); }
  function pttUp() { if (!S.ptt) return; S.ptt = false; if (S.track) S.track.enabled = !S.muted; S.localSpeaking = S.localSpeaking && !S.muted; post('state', { muted: S.muted }).catch(() => {}); emit(); }
  const typing = t => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  addEventListener('keydown', e => { if (e.code === 'Space' && S.joined && !typing(e.target)) { e.preventDefault(); if (!e.repeat) pttDown(); } });
  addEventListener('keyup', e => { if (e.code === 'Space' && S.ptt) { e.preventDefault(); pttUp(); } });
  addEventListener('blur', pttUp);

  // ---------- 每人音量 / 屏蔽 ----------
  function setVolume(uid, v) { S.vol[uid] = Math.max(0, Math.min(1, v)); localStorage.setItem('lw_vol', JSON.stringify(S.vol)); const p = S.peers.get(uid); p && applyOut(p); emit(); }
  function setUserMuted(uid, v) { if (v) S.userMuted[uid] = 1; else delete S.userMuted[uid]; localStorage.setItem('lw_umute', JSON.stringify(S.userMuted)); const p = S.peers.get(uid); p && applyOut(p); emit(); }
  function applyOut(p) {
    if (!p.audio) return;
    p.audio.volume = S.vol[p.uid] == null ? 1 : S.vol[p.uid];
    p.audio.muted = !!S.userMuted[p.uid] || !sameZone(p.uid);
  }
  function applyGate(p) {
    const tr = p.tr; if (!tr) return;
    const want = gate(p.uid);
    if (tr.sender.track !== want) tr.sender.replaceTrack(want).catch(e => console.warn('[voice] replaceTrack', e));
  }
  /** 有人走到 / 离开会议桌时调用：重新计算谁能听到谁 */
  function refreshZones() { for (const p of S.peers.values()) { applyGate(p); applyOut(p); } emit(); }

  // ---------- 点对点连接（perfect negotiation） ----------
  function peer(uid, initiator) {
    let p = S.peers.get(uid);
    if (p) return p;
    const pc = new RTCPeerConnection({ iceServers: S.ice });
    p = { uid, pc, polite: S.me < uid, makingOffer: false, ignoreOffer: false, pending: [], tr: null, audio: null, an: null, speaking: false, until: 0, initiator, sid: initiator ? newSid() : null };
    S.peers.set(uid, p);
    pc.onicecandidate = e => { if (e.candidate) sig(uid, { candidate: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate }); };
    pc.onnegotiationneeded = async () => {
      try { p.makingOffer = true; await pc.setLocalDescription(); sig(uid, { description: pc.localDescription }); }
      catch (e) { console.warn('[voice] offer', e); } finally { p.makingOffer = false; }
    };
    pc.ontrack = e => attachRemote(p, e.streams && e.streams[0] ? e.streams[0] : new MediaStream([e.track]));
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' && p.initiator && pc.restartIce) pc.restartIce();
      emit();
    };
    pc.oniceconnectionstatechange = () => emit();
    if (initiator) { p.tr = pc.addTransceiver('audio', { direction: 'sendrecv' }); applyGate(p); }
    return p;
  }
  function closePeer(p) {
    try { p.pc.close(); } catch {}
    if (p.audio) { p.audio.srcObject = null; p.audio.remove(); }
    if (p.an) try { p.an.src.disconnect(); } catch {}
  }
  function attachRemote(p, stream) {
    if (!p.audio) { p.audio = document.createElement('audio'); p.audio.autoplay = true; p.audio.setAttribute('playsinline', ''); p.audio.dataset.voiceUid = p.uid; p.audio.style.display = 'none'; document.body.appendChild(p.audio); }
    if (p.audio.srcObject !== stream) p.audio.srcObject = stream;
    applyOut(p);
    const pl = p.audio.play(); if (pl && pl.catch) pl.catch(() => { S.needUnlock = true; emit(); });
    if (S.ctx && !p.an) { try { const src = S.ctx.createMediaStreamSource(stream), an = S.ctx.createAnalyser(); an.fftSize = 512; src.connect(an); p.an = { src, an, buf: new Float32Array(an.fftSize) }; } catch {} }
    emit();
  }
  /** 自动播放被拦（Safari 只听模式常见）：用户点一下页面上的按钮即可 */
  function unlock() { S.needUnlock = false; S.ctx && S.ctx.resume && S.ctx.resume(); for (const p of S.peers.values()) if (p.audio) p.audio.play().catch(() => {}); emit(); }

  async function onSignal(from, data) {
    if (!S.joined || !data) return;
    let p = S.peers.get(from);
    if (p && data.sid && p.sid && p.sid !== data.sid) {
      // 对方已经重建了连接（例如服务器重启后重新进语音）：旧连接作废
      if (!(data.description && data.description.type === 'offer')) return;
      closePeer(p); S.peers.delete(from); p = null;
    }
    p = p || peer(from, false);
    if (!p.sid && data.sid) p.sid = data.sid;
    try {
      if (data.description) {
        const d = data.description, pc = p.pc;
        const collision = d.type === 'offer' && (p.makingOffer || pc.signalingState !== 'stable');
        p.ignoreOffer = !p.polite && collision;
        if (p.ignoreOffer) return;
        if (collision) await pc.setLocalDescription({ type: 'rollback' });
        await pc.setRemoteDescription(d);
        if (d.type === 'offer') {
          if (!p.tr) { p.tr = pc.getTransceivers().find(t => t.receiver && t.receiver.track && t.receiver.track.kind === 'audio') || null; }
          if (p.tr) { p.tr.direction = 'sendrecv'; applyGate(p); }
          await pc.setLocalDescription();
          sig(from, { description: pc.localDescription });
        }
        for (const c of p.pending.splice(0)) await pc.addIceCandidate(c).catch(() => {});
      } else if (data.candidate) {
        if (!p.pc.remoteDescription) p.pending.push(data.candidate);
        else await p.pc.addIceCandidate(data.candidate).catch(e => { if (!p.ignoreOffer) console.warn('[voice] ice', e); });
      }
    } catch (e) { console.warn('[voice] signal handling', e); }
  }

  // ---------- 说话检测（AudioContext analyser） ----------
  const rms = a => { a.an.getFloatTimeDomainData(a.buf); let s = 0; for (let i = 0; i < a.buf.length; i++) s += a.buf[i] * a.buf[i]; return Math.sqrt(s / a.buf.length); };
  function startLoop() {
    clearInterval(S.loop);
    S.loop = setInterval(() => {
      const now = Date.now(); let changed = false;
      for (const p of S.peers.values()) {
        if (!p.an) continue;
        if (rms(p.an) > 0.012) p.until = now + 380;
        const sp = p.until > now;
        if (sp !== p.speaking) { p.speaking = sp; changed = true; }
      }
      if (S.localAn) {
        const live = S.track && S.track.enabled;
        if (live && rms(S.localAn) > 0.015) S.localUntil = now + 380;
        const sp = !!live && (S.localUntil || 0) > now;
        if (sp !== S.localSpeaking) { S.localSpeaking = sp; changed = true; }
        // 告诉服务器，让没进语音的人也能看到「谁在说话」（节流）
        if (S.localSpeaking !== S.sentSpeaking && now - S.lastSent > 300) { S.sentSpeaking = S.localSpeaking; S.lastSent = now; post('state', { speaking: S.localSpeaking }).catch(() => {}); }
      }
      if (changed) emit();
    }, 90);
  }

  // ---------- SSE 消息 ----------
  function onMessage(m) {
    if (m.type === 'hello') {
      const old = S.cid; S.cid = m.cid;
      S.vrev = 0; if (m.voice) S.members = m.voice;
      // 实时连接断线重连后换了新的连接 id：用新连接重新登记（点对点音频不受影响）
      if (S.joined && old && old !== m.cid) {
        if ((m.voice || []).some(x => x.uid === S.me)) post('join', { cid: m.cid }).then(r => { setMembers(r); emit(); }).catch(() => cleanup());
        else rejoin(m.cid); // 服务器已经不记得你（重启了 / 断开超过 2.5 秒）：自动重新进语音
      }
      emit();
    } else if (m.type === 'voice') {
      if (!setMembers(m)) return; // 比手上的列表旧：忽略
      if (S.joined) {
        const ids = new Set(S.members.map(x => x.uid));
        if (!ids.has(S.me)) { if (S.rejoining) return emit(); cleanup(); S.toast('你已离开语音'); return; }
        for (const [uid, p] of S.peers) if (!ids.has(uid)) { closePeer(p); S.peers.delete(uid); }
      }
      emit();
    } else if (m.type === 'vstate') {
      const x = S.members.find(y => y.uid === m.uid); if (x) { x.muted = m.muted; x.speaking = m.speaking; emit(); }
    } else if (m.type === 'rtc') onSignal(m.from, m.data);
    else if (m.type === 'voice-kicked') { cleanup(); S.toast(m.reason || '你在别处加入了语音'); }
  }

  /** 调试 / 自动化测试用：每条连接的状态和收到的音频 */
  async function stats() {
    const out = {};
    for (const [uid, p] of S.peers) {
      let bytes = 0, packets = 0;
      try { (await p.pc.getStats()).forEach(r => { if (r.type === 'inbound-rtp' && (r.kind === 'audio' || r.mediaType === 'audio')) { bytes += r.bytesReceived || 0; packets += r.packetsReceived || 0; } }); } catch {}
      out[uid] = { state: p.pc.connectionState, ice: p.pc.iceConnectionState, tracks: p.pc.getReceivers().filter(r => r.track && r.track.kind === 'audio').length, hasAudio: !!(p.audio && p.audio.srcObject), bytes, packets, speaking: p.speaking };
    }
    return out;
  }

  window.Voice = { init, join, leave, toggleMute, setVolume, setUserMuted, refreshZones, unlock, onMessage, snapshot, stats, get joined() { return S.joined; }, get cid() { return S.cid; } };
})();
