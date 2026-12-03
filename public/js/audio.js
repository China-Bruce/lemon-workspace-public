// 白噪音 / 雨声 / 咖啡馆 / 海浪 / 壁炉 / 鸟鸣 / 溪流 / 风铃 / 虫鸣：全部用 Web Audio 实时合成，无音频文件、无版权素材
(function () {
  let ctx, nodes = [], timers = [], current = null;
  function noise(type) {
    const len = ctx.sampleRate * 4, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (type === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
      else if (type === 'pink') { b0 = 0.997 * b0 + w * 0.029591; b1 = 0.985 * b1 + w * 0.032534; b2 = 0.95 * b2 + w * 0.048056; d[i] = (b0 + b1 + b2 + w * 0.05) * 0.9; }
      else d[i] = w * 0.35;
    }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; return src;
  }
  function stop() { timers.forEach(clearInterval); timers = []; nodes.forEach(n => { try { n.stop ? n.stop() : n.disconnect(); } catch {} }); nodes = []; current = null; }
  const R = (a, b) => a + Math.random() * (b - a);
  function filt(type, f, q) { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q) n.Q.value = q; return n; }
  // 持续底噪：noise → 滤波链 → out
  function bed(type, out, vol, ...fs) { const src = noise(type), g = ctx.createGain(); g.gain.value = vol; let n = src; fs.forEach(f => { n.connect(f); n = f; }); n.connect(g).connect(out); src.start(); nodes.push(src, g); return g; }
  // 慢速 LFO 调制某个参数
  function lfo(param, hz, depth) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = hz; g.gain.value = depth; o.connect(g).connect(param); o.start(); nodes.push(o); }
  // 短音：正弦/三角 + 包络
  function tone(out, f, t, dur, vol, type, f2) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur * 0.8);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  // 噼啪：极短的噪声脉冲
  let clickBuf;
  function click(out, t, vol) {
    if (!clickBuf) { const n = Math.floor(ctx.sampleRate * 0.03); clickBuf = ctx.createBuffer(1, n, ctx.sampleRate); const d = clickBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 4); }
    const s = ctx.createBufferSource(), g = ctx.createGain(), hp = filt('highpass', R(1200, 3000)); s.buffer = clickBuf; g.gain.value = vol; s.connect(hp).connect(g).connect(out); s.start(t);
  }
  function every(ms, fn) { timers.push(setInterval(() => { if (ctx.state === 'running') fn(ctx.currentTime + 0.05); }, ms)); }
  const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
  function play(slug) {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    stop();
    const gain = ctx.createGain(); gain.gain.value = 0; gain.connect(ctx.destination);
    gain.gain.linearRampToValueAtTime(slug === 'whitenoise' ? 0.18 : 0.35, ctx.currentTime + 1.2);
    if (slug === 'rain') {
      const src = noise('pink'), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6000;
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.15; lg.gain.value = 0.08; lfo.connect(lg).connect(gain.gain); lfo.start();
      src.connect(hp).connect(lp).connect(gain); src.start(); nodes.push(src, lfo);
    } else if (slug === 'cafe') {
      const src = noise('brown'), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
      src.connect(lp).connect(gain); src.start(); nodes.push(src);
      const hum = ctx.createOscillator(), hg = ctx.createGain(); hum.frequency.value = 110; hum.type = 'sine'; hg.gain.value = 0.015; hum.connect(hg).connect(gain); hum.start(); nodes.push(hum);
    } else if (slug === 'waves') {
      // 海浪：棕噪 + 低通，截止频率和音量随 ~9 秒周期起伏
      const lp = filt('lowpass', 500); const g = bed('brown', gain, 0.9, lp);
      lfo(lp.frequency, 0.11, 380); lfo(g.gain, 0.11, 0.55);
      bed('pink', gain, 0.12, filt('highpass', 2500));
    } else if (slug === 'fireplace') {
      // 壁炉：低沉的火焰底噪 + 随机噼啪声
      bed('brown', gain, 0.8, filt('lowpass', 380));
      every(90, t => { if (Math.random() < 0.35) click(gain, t + R(0, 0.08), R(0.15, 0.6)); if (Math.random() < 0.03) for (let i = 0; i < 4; i++) click(gain, t + i * R(0.02, 0.06), R(0.1, 0.35)); });
    } else if (slug === 'forest') {
      // 林间鸟鸣：轻柔风声 + 随机的上扬/下滑鸟叫
      const lp = filt('lowpass', 700); const g = bed('pink', gain, 0.35, filt('highpass', 150), lp); lfo(g.gain, 0.07, 0.15);
      every(700, t => { if (Math.random() < 0.45) { const f = R(2200, 4200), n = 1 + Math.floor(R(0, 4)); for (let i = 0; i < n; i++) tone(gain, f, t + i * 0.13, 0.1, 0.05, 'sine', f * R(1.2, 1.5)); } if (Math.random() < 0.12) tone(gain, R(1500, 1900), t + 0.3, 0.45, 0.035, 'sine', R(1100, 1300)); });
    } else if (slug === 'stream') {
      // 溪流：带通噪声，中心频率快速轻微晃动，像水流打在石头上
      const bp = filt('bandpass', 1400, 0.8); bed('white', gain, 1.4, bp); lfo(bp.frequency, 0.9, 500);
      const bp2 = filt('bandpass', 3200, 1.5); bed('pink', gain, 0.6, bp2); lfo(bp2.frequency, 1.7, 900);
      bed('brown', gain, 0.4, filt('lowpass', 300));
    } else if (slug === 'chimes') {
      // 风铃：微风 + 五声音阶的铃音（基音 + 泛音，长衰减）
      const g = bed('pink', gain, 0.18, filt('lowpass', 900)); lfo(g.gain, 0.05, 0.1);
      every(1100, t => { if (Math.random() < 0.55) { const n = 1 + Math.floor(R(0, 3)); for (let i = 0; i < n; i++) { const f = PENTA[Math.floor(R(0, PENTA.length))], tt = t + i * R(0.12, 0.4); tone(gain, f, tt, 2.6, 0.06); tone(gain, f * 2.76, tt, 1.2, 0.015); } } });
    } else if (slug === 'crickets') {
      // 夏夜虫鸣：~4.5kHz 的短促颤音 + 远处低沉夜色底噪
      bed('brown', gain, 0.35, filt('lowpass', 250));
      every(420, t => { if (Math.random() < 0.8) { const f = R(4300, 4800), n = 3 + Math.floor(R(0, 4)); for (let i = 0; i < n; i++) tone(gain, f, t + i * 0.045, 0.03, 0.018); } if (Math.random() < 0.15) { const f = R(3600, 3900); for (let i = 0; i < 8; i++) tone(gain, f, t + 0.2 + i * 0.06, 0.04, 0.008); } });
    } else {
      const src = noise('white'), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3500;
      src.connect(lp).connect(gain); src.start(); nodes.push(src);
    }
    nodes.push(gain); current = slug;
  }
  window.Ambient = { play, stop, get current() { return current; } };
})();
