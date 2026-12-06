// 桌上足球机（v0.10，懒加载）：点办公室里的球桌才下载。
// - 单人练习：打电脑（简单 / 普通 / 困难），完全在本机跑，不涉及任何积分。
// - 同事对战：双方各押 1 积分，胜者 +1（服务器结算）。发起方的浏览器是「主机」跑物理、每秒 20 次发局面快照；
//   对手每秒 20 次上报摇杆输入；下行走办公室的 SSE，上行走 POST /foos/relay。
// - 画面：Canvas 2D 自绘；音效 / 背景音乐全部用 Web Audio 实时合成（没有任何外部素材，无版权问题）。
(function () {
  'use strict';
  const t = (s, ...v) => (window.I18N ? I18N.t(s, ...v) : s.replace(/\{\}/g, () => v.shift()));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const LS = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v === '1'; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v ? '1' : '0'); } catch { /* */ } } };

  // ---------------- 规则 / 场地 ----------------
  const FW = 1000, FH = 560, GOAL = 172, BR = 11, PR = 15, MARGIN = 46;
  // 画面是竖的：物理仍用横向坐标（x = 两个球门之间，0 = 黄队 / 主机自己的球门），画的时候转 90°：
  //   自己的球门在下、对方在上；杆在画面里是横的。对手（镜像）再转 180°，看到的也是自己的球门在下
  const SW = FH + MARGIN * 2, SH = FW + MARGIN * 2;
  function rot(c, s, mir) { if (mir) c.setTransform(0, s, -s, 0, (FH + MARGIN) * s, MARGIN * s); else c.setTransform(0, -s, s, 0, MARGIN * s, (FW + MARGIN) * s); }
  const DEF_RULES = { goals: 5, timeSec: 120, otSec: 30 };
  // 8 根摇杆（从左球门到右球门）：[x 比例, 队, 人数, 间距]；队 0 守左门、往右攻，队 1 反之
  const ROD_DEF = [[0.06, 0, 1, 0], [0.18, 0, 2, 236], [0.30, 1, 3, 172], [0.42, 0, 5, 104], [0.58, 1, 5, 104], [0.70, 0, 3, 172], [0.82, 1, 2, 236], [0.94, 1, 1, 0]];
  const LEVELS = {
    easy: { name: '简单', spd: 250, react: 0.36, err: 32, kp: 0.4, pow: 0.78, aim: 0.25 },
    normal: { name: '普通', spd: 420, react: 0.18, err: 14, kp: 0.75, pow: 0.92, aim: 0.45 },
    hard: { name: '困难', spd: 640, react: 0.08, err: 5, kp: 0.95, pow: 1.02, aim: 0.65 },
  };
  const HUMAN_SPD = 1700, KICK_T = 0.2, KICK_POW = 980, MAXV = 1550;
  const C_ME = ['#F5C518', '#C99C0C', '#FFE27A'], C_OP = ['#4A78B8', '#2F5689', '#8FB1DD'];

  function makeRods() {
    return ROD_DEF.map(([fx, team, n, sp], i) => {
      const R = n === 1 ? 128 : FH / 2 - 34 - (n - 1) * sp / 2;
      return { i, x: fx * FW, team, n, sp, R, off: 0, tgt: 0, vy: 0, kick: 0, hit: false, cd: 0 };
    });
  }
  const pys = r => { const a = []; for (let k = 0; k < r.n; k++) a.push(FH / 2 + r.off + (k - (r.n - 1) / 2) * r.sp); return a; };
  // 让这根杆上离 y 最近的小人对准 y
  function offFor(r, y) {
    let best = 0, bd = 1e9;
    for (let k = 0; k < r.n; k++) {
      const base = FH / 2 + (k - (r.n - 1) / 2) * r.sp, o = clamp(y - base, -r.R, r.R), d = Math.abs(base + o - y) * 4 + Math.abs(o - r.off) * 0.25;
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  const dirOf = team => (team === 0 ? 1 : -1);
  // 自动选杆：球前面（自己这边）最近的那根
  function autoRod(rods, team, ball) {
    let best = null, bd = 1e9;
    for (const r of rods) {
      if (r.team !== team) continue;
      const dx = (ball.x - r.x) * dirOf(team), d = dx < -PR - 6 ? 600 - dx : Math.abs(dx);
      if (d < bd) { bd = d; best = r; }
    }
    return best ? best.i : -1;
  }

  // ---------------- 音频（Web Audio 合成） ----------------
  const A = { ctx: null, sfxOn: LS.get('lw_foos_sfx', true), musicOn: LS.get('lw_foos_music', true), mus: null };
  function ac() {
    if (!A.ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
      try { A.ctx = new C(); } catch { return null; }
      const c = A.ctx;
      A.master = c.createGain(); A.master.gain.value = 0.9;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
      A.master.connect(comp); comp.connect(c.destination);
      A.sfx = c.createGain(); A.sfx.gain.value = 0.85; A.sfx.connect(A.master);
      A.musBus = c.createGain(); A.musBus.gain.value = 0.3; A.musBus.connect(A.master);
      const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      A.noise = buf;
    }
    if (A.ctx.state === 'suspended') A.ctx.resume().catch(() => {});
    return A.ctx;
  }
  function env(g, t0, a, peak, dec, end = 0.0001) { g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + a); g.gain.exponentialRampToValueAtTime(end, t0 + a + dec); }
  function tone(type, f0, f1, t0, dur, vol, out, a = 0.004) {
    const c = A.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t0); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    env(g, t0, a, vol, dur); o.connect(g); g.connect(out || A.sfx); o.start(t0); o.stop(t0 + a + dur + 0.05);
    return o;
  }
  function noise(t0, dur, vol, ftype, freq, q, out, a = 0.003, f1) {
    const c = A.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = A.noise; s.loop = true; f.type = ftype; f.frequency.setValueAtTime(freq, t0); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t0 + dur); f.Q.value = q || 0.7;
    env(g, t0, a, vol, dur); s.connect(f); f.connect(g); g.connect(out || A.sfx);
    s.start(t0, Math.random() * 1.5); s.stop(t0 + a + dur + 0.05);
    return g;
  }
  const SFX = {
    kick(p = 1) { const c = ac(); if (!c || !A.sfxOn) return; const t0 = c.currentTime;
      noise(t0, 0.05, 0.5 * p, 'bandpass', 2200, 1.2); tone('sine', 170, 55, t0, 0.11, 0.7 * p); tone('triangle', 900, 300, t0, 0.03, 0.12 * p); },
    wall(p = 1) { const c = ac(); if (!c || !A.sfxOn) return; const t0 = c.currentTime;
      tone('triangle', 520, 330, t0, 0.07, 0.22 * p); noise(t0, 0.02, 0.25 * p, 'highpass', 3200, 0.7); },
    post() { const c = ac(); if (!c || !A.sfxOn) return; const t0 = c.currentTime;
      [880, 1320, 1990].forEach((f, i) => tone('sine', f, f * 0.995, t0, 0.5 - i * 0.12, 0.16 / (i + 1))); },
    beep(hi) { const c = ac(); if (!c || !A.sfxOn) return; tone('square', hi ? 1046 : 660, 0, c.currentTime, hi ? 0.3 : 0.12, 0.1); },
    whistle(n = 1) { const c = ac(); if (!c || !A.sfxOn) return;
      for (let k = 0; k < n; k++) {
        const t0 = c.currentTime + k * 0.32, o = tone('sine', 2650, 2600, t0, n > 1 && k === n - 1 ? 0.55 : 0.22, 0.16, A.sfx, 0.01);
        const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 28; lg.gain.value = 90; l.connect(lg); lg.connect(o.frequency); l.start(t0); l.stop(t0 + 0.7);
        noise(t0, 0.2, 0.05, 'bandpass', 2600, 4);
      } },
    crowd(dur = 2, vol = 0.35) { const c = ac(); if (!c || !A.sfxOn) return; const t0 = c.currentTime;
      [[420, 1.2], [780, 1.5], [1350, 2], [2300, 3]].forEach(([f, q], i) => {
        const g = noise(t0, dur, vol / (i * 0.5 + 1), 'bandpass', f, q, A.sfx, dur * 0.25);
        const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 3 + Math.random() * 5; lg.gain.value = vol * 0.25; l.connect(lg); lg.connect(g.gain); l.start(t0); l.stop(t0 + dur + 0.3);
      }); },
    claps(dur = 2.4, n = 26) { const c = ac(); if (!c || !A.sfxOn) return; const t0 = c.currentTime;
      for (let i = 0; i < n; i++) { const tt = t0 + Math.random() * dur; noise(tt, 0.035, 0.22, 'bandpass', 1100 + Math.random() * 900, 1.4); noise(tt + 0.01, 0.025, 0.12, 'highpass', 2500, 0.7); } },
    goal(mine) { const c = ac(); if (!c || !A.sfxOn) return; const t0 = c.currentTime;
      noise(t0, 0.45, 0.4, 'bandpass', 2400, 0.9, A.sfx, 0.01, 500); // 球网「刷」的一声
      tone('sine', 120, 40, t0, 0.25, 0.6);
      const notes = mine ? [523, 659, 784, 1046] : [392, 349, 311];
      notes.forEach((f, i) => { tone('square', f, f, t0 + 0.12 + i * 0.09, 0.14, 0.08); tone('triangle', f / 2, f / 2, t0 + 0.12 + i * 0.09, 0.18, 0.12); });
      SFX.crowd(mine ? 2.2 : 1.4, mine ? 0.42 : 0.22); if (mine) SFX.claps(1.6, 18); },
    victory() { const c = ac(); if (!c || !A.sfxOn) return; const t0 = c.currentTime;
      SFX.crowd(4.2, 0.5); SFX.claps(3.4, 46); SFX.whistle(3);
      [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => { tone('square', f, f, t0 + 0.9 + i * 0.13, i === 6 ? 0.6 : 0.16, 0.08); tone('triangle', f / 2, f / 2, t0 + 0.9 + i * 0.13, 0.2, 0.12); }); },
    lose() { const c = ac(); if (!c || !A.sfxOn) return; const t0 = c.currentTime;
      [392, 370, 349, 262].forEach((f, i) => tone('triangle', f, f * 0.98, t0 + i * 0.22, i === 3 ? 0.7 : 0.2, 0.16)); SFX.crowd(1.6, 0.15); },
  };
  // 背景音乐：128 BPM 芯片风循环（C – Am – F – G），提前 0.12 秒排程，可随时开关
  const Music = {
    start() { if (A.mus || !A.musicOn) return; const c = ac(); if (!c) return;
      const out = c.createGain(); out.gain.value = 0.0001; out.connect(A.musBus); out.gain.exponentialRampToValueAtTime(1, c.currentTime + 0.6);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; lp.connect(out);
      A.mus = { out, lp, step: 0, next: c.currentTime + 0.08, timer: setInterval(() => Music.tick(), 25) }; },
    stop() { const m = A.mus; if (!m) return; A.mus = null; clearInterval(m.timer); const c = A.ctx;
      try { m.out.gain.cancelScheduledValues(c.currentTime); m.out.gain.setValueAtTime(m.out.gain.value, c.currentTime); m.out.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.4); } catch { /* */ }
      setTimeout(() => { try { m.out.disconnect(); } catch { /* */ } }, 600); },
    tick() {
      const m = A.mus, c = A.ctx; if (!m) return; const ST = 60 / 128 / 4;
      const CH = [[48, 52, 55], [45, 48, 52], [41, 45, 48], [43, 47, 50]]; // MIDI：C Am F G
      const MEL = [72, 0, 76, 0, 79, 0, 76, 74, 72, 0, 0, 0, 74, 0, 72, 0, 69, 0, 72, 0, 76, 0, 74, 72, 69, 0, 0, 0, 72, 0, 0, 0, 77, 0, 76, 0, 72, 0, 69, 0, 72, 0, 74, 0, 76, 0, 0, 0, 79, 0, 77, 76, 74, 0, 71, 0, 74, 0, 79, 0, 74, 0, 0, 0];
      const hz = n => 440 * Math.pow(2, (n - 69) / 12);
      while (m.next < c.currentTime + 0.12) {
        const s = m.step, t0 = m.next, bar = (s >> 4) & 3, i = s & 15, ch = CH[bar], loop = (s >> 6) & 1;
        if (i % 4 === 0) { tone('sine', 140, 42, t0, 0.16, 0.55, m.out); }                         // 底鼓
        if (i === 4 || i === 12) { noise(t0, 0.09, 0.2, 'bandpass', 1900, 0.9, m.out); tone('triangle', 200, 150, t0, 0.07, 0.12, m.out); } // 军鼓
        if (i % 2 === 1) noise(t0, 0.025, 0.08, 'highpass', 7200, 0.7, m.out);                     // 踩镲
        if (i % 2 === 0) tone('triangle', hz(ch[0] - 12 + (i % 8 === 6 ? 12 : 0)), 0, t0, ST * 1.6, 0.24, m.lp); // 贝斯
        tone('square', hz(ch[i % 3] + 12 + (i % 6 >= 3 ? 12 : 0)), 0, t0, ST * 0.7, 0.035, m.lp);     // 琶音
        if (loop) { const n = MEL[(s & 63)]; if (n) tone('square', hz(n), 0, t0, ST * 1.8, 0.05, m.lp, 0.01); } // 旋律（隔一遍出现）
        m.step++; m.next += ST;
      }
    },
  };

  // ---------------- 物理 / 对局 ----------------
  function newGame(o) {
    const g = {
      mode: o.mode, pvp: o.mode === 'host' || o.mode === 'guest', level: LEVELS[o.level] || LEVELS.normal, rules: Object.assign({}, DEF_RULES, o.rules || {}),
      rods: makeRods(), ball: { x: FW / 2, y: FH / 2, vx: 0, vy: 0 }, score: [0, 0], time: (o.rules || DEF_RULES).timeSec || 120, ot: false,
      ph: 'count', phT: 3.2, ev: [], evSeq: 0, stuck: 0, trail: [], ai: { t: 0, py: FH / 2 }, flash: 0, lastGoal: -1, paused: false, cdShown: 4,
      input: [{ y: FH / 2, kick: 0, kickSeen: 0, sel: -1, selT: 0 }, { y: FH / 2, kick: 0, kickSeen: 0, sel: -1, selT: 0 }], active: [-1, -1],
    };
    return g;
  }
  function emit(g, type, extra) { g.evSeq++; g.ev.push({ s: g.evSeq, type, at: performance.now(), ...extra }); if (g.ev.length > 12) g.ev.shift(); }
  function serve(g, toward) {
    const b = g.ball; b.x = FW / 2; b.y = FH / 2 + (Math.random() - 0.5) * 120;
    b.vx = (toward === 0 ? -1 : toward === 1 ? 1 : Math.random() < 0.5 ? -1 : 1) * (60 + Math.random() * 60); b.vy = (Math.random() < 0.5 ? -1 : 1) * (140 + Math.random() * 120);
    g.trail = [];
  }
  function kickRod(g, ri) { const r = g.rods[ri]; if (!r || r.kick > 0 || r.cd > 0) return; r.kick = KICK_T; r.hit = false; r.cd = 0.08; }
  function control(g, dt) {
    const b = g.ball;
    for (let team = 0; team < 2; team++) {
      const human = g.mode !== 'ai' || team === 0, inp = g.input[team];
      if (human) {
        inp.selT -= dt;
        let a = inp.sel >= 0 && inp.selT > 0 && g.rods[inp.sel] && g.rods[inp.sel].team === team ? inp.sel : autoRod(g.rods, team, b);
        g.active[team] = a;
        if (inp.kick !== inp.kickSeen) { inp.kickSeen = inp.kick; kickRod(g, a); }
        for (const r of g.rods) if (r.team === team) r.tgt = offFor(r, inp.y);
      } else {
        const L = g.level, ai = g.ai; ai.t -= dt;
        if (ai.t <= 0) { // 反应间隔：隔一会儿才「看」一次球，再加一点误差
          ai.t = L.react * (0.7 + Math.random() * 0.6);
          const look = clamp(Math.abs(b.vx) > 40 ? 0.25 : 0.1, 0, 0.4);
          let py = b.y + b.vy * look * (0.6 + Math.random() * 0.4) + (Math.random() - 0.5) * 2 * L.err;
          if (py < 0) py = -py; if (py > FH) py = 2 * FH - py;
          ai.py = py;
          for (const r of g.rods) {
            if (r.team !== team) continue;
            r.tgt = offFor(r, ai.py);
            const dx = (b.x - r.x) * dirOf(team);
            if (dx > -6 && dx < 40 && pys(r).some(y => Math.abs(y - b.y) < 24) && Math.random() < L.kp) kickRod(g, r.i);
          }
        }
      }
    }
    for (const r of g.rods) {
      const spd = g.mode === 'ai' && r.team === 1 ? g.level.spd : HUMAN_SPD;
      const d = clamp(r.tgt - r.off, -spd * dt, spd * dt), was = r.off;
      r.off = clamp(r.off + d, -r.R, r.R); r.vy = (r.off - was) / dt;
      if (r.kick > 0) r.kick = Math.max(0, r.kick - dt); if (r.cd > 0) r.cd -= dt;
    }
  }
  const footX = r => (r.kick > 0 ? Math.sin((1 - r.kick / KICK_T) * Math.PI) * 30 * dirOf(r.team) : 0);
  function physics(g, h) {
    const b = g.ball;
    b.x += b.vx * h; b.y += b.vy * h;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 0) { const k = Math.max(0, sp - (22 + sp * 0.12) * h) / sp; b.vx *= k; b.vy *= k; }
    // 边上有一点坡：贴边慢下来的球会滚回场内，不会死在角落
    if (b.y < 34) b.vy += 260 * h; else if (b.y > FH - 34) b.vy -= 260 * h;
    if (b.x < 30 && Math.abs(b.y - FH / 2) > GOAL / 2) b.vx += 200 * h; else if (b.x > FW - 30 && Math.abs(b.y - FH / 2) > GOAL / 2) b.vx -= 200 * h;
    // 上下边
    if (b.y < BR) { b.y = BR; if (b.vy < 0) { if (b.vy < -90) emit(g, 'wall', { p: Math.min(1, -b.vy / 900) }); b.vy = -b.vy * 0.8; } }
    if (b.y > FH - BR) { b.y = FH - BR; if (b.vy > 0) { if (b.vy > 90) emit(g, 'wall', { p: Math.min(1, b.vy / 900) }); b.vy = -b.vy * 0.8; } }
    // 左右边 / 球门
    const inMouth = Math.abs(b.y - FH / 2) < GOAL / 2 - 2;
    for (const side of [0, 1]) {
      const wx = side ? FW : 0, s = side ? 1 : -1;
      if (inMouth) {
        if ((b.x - wx) * s > BR * 1.4) return side === 0 ? 1 : 0; // 进球：返回得分的队
        // 门柱
        for (const py of [FH / 2 - GOAL / 2, FH / 2 + GOAL / 2]) {
          const dx = b.x - wx, dy = b.y - py, d = Math.hypot(dx, dy), m = BR + 5;
          if (d < m && d > 0) { const nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny; b.x = wx + nx * m; b.y = py + ny * m; if (vn < 0) { b.vx -= 1.75 * vn * nx; b.vy -= 1.75 * vn * ny; if (vn < -150) emit(g, 'post'); } }
        }
      } else if ((b.x - wx) * s > -BR) {
        b.x = wx - s * BR; if (b.vx * s > 0) { if (Math.abs(b.vx) > 90) emit(g, 'wall', { p: Math.min(1, Math.abs(b.vx) / 900) }); b.vx = -b.vx * 0.78; }
      }
    }
    // 小人
    for (const r of g.rods) {
      if (Math.abs(b.x - r.x) > PR + BR + 30) continue;
      const fx = footX(r), dir = dirOf(r.team);
      for (const py of pys(r)) {
        const cx = r.x + fx, dx = b.x - cx, dy = b.y - py, d = Math.hypot(dx, dy), m = PR + BR;
        if (d >= m || d === 0) continue;
        const nx = dx / d, ny = dy / d;
        b.x = cx + nx * m; b.y = py + ny * m;
        const pvx = r.kick > 0 ? Math.cos((1 - r.kick / KICK_T) * Math.PI) * dir * 30 * Math.PI / KICK_T : 0, pvy = r.vy;
        const rvx = b.vx - pvx, rvy = b.vy - pvy, vn = rvx * nx + rvy * ny;
        if (vn < 0) { b.vx -= 1.5 * vn * nx; b.vy -= 1.5 * vn * ny; }
        if (r.kick > 0 && !r.hit && nx * dir > -0.2) { // 踢球：朝对方球门发力，角度随击球点和摇杆移动而变
          r.hit = true;
          const pow = KICK_POW * (g.mode === 'ai' && r.team === 1 ? g.level.pow : 1) * (0.9 + Math.random() * 0.2);
          // 瞄准辅助：方向一部分朝对方球门中间（电脑按难度、真人固定 0.55）
          const aim = g.mode === 'ai' && r.team === 1 ? g.level.aim : 0.55, gx = r.team === 0 ? FW : 0, toG = (FH / 2 + (Math.random() - 0.5) * GOAL * 0.6 - b.y) / Math.max(120, Math.abs(gx - b.x));
          let ax = dir, ay = clamp((ny * 0.75 + r.vy / 2600) * (1 - aim) + toG * aim, -0.9, 0.9); const n = Math.hypot(ax, ay); ax /= n; ay /= n;
          b.vx = ax * pow + b.vx * 0.15; b.vy = ay * pow + b.vy * 0.15;
          emit(g, 'kick', { p: 1 });
        } else if (Math.abs(vn) > 160) emit(g, 'kick', { p: Math.min(0.6, Math.abs(vn) / 1400) });
      }
    }
    const s2 = Math.hypot(b.vx, b.vy); if (s2 > MAXV) { b.vx *= MAXV / s2; b.vy *= MAXV / s2; }
    return -1;
  }
  // 推进一帧（主机 / 单人）。返回 true 表示比赛结束
  function step(g, dt) {
    if (g.paused) return false;
    for (const r of g.rods) r.cd = Math.max(0, r.cd);
    if (g.ph === 'count') {
      g.phT -= dt; control(g, dt);
      const n = Math.ceil(g.phT); if (n < g.cdShown && n >= 0) { g.cdShown = n; emit(g, n > 0 ? 'beep' : 'go'); }
      if (g.phT <= 0) { g.ph = 'play'; serve(g, -1); emit(g, 'whistle'); }
      return false;
    }
    if (g.ph === 'goal') { g.phT -= dt; control(g, dt); if (g.phT <= 0) { g.ph = 'play'; serve(g, g.lastGoal); emit(g, 'whistle'); } return false; }
    if (g.ph === 'over') return true;
    g.time -= dt;
    control(g, dt);
    const H = 1 / 120; let left = dt, scored = -1;
    while (left > 1e-6 && scored < 0) { const h = Math.min(H, left); left -= h; scored = physics(g, h); }
    const b = g.ball; g.trail.push([b.x, b.y]); if (g.trail.length > 9) g.trail.shift();
    // 卡死的球：3 秒没怎么动就轻推一下
    if (Math.hypot(b.vx, b.vy) < 35) { g.stuck += dt; if (g.stuck > 1.5) { g.stuck = 0; b.vx += (FW / 2 - b.x > 0 ? 1 : -1) * (90 + Math.random() * 80); b.vy += (Math.random() - 0.5) * 320; emit(g, 'nudge'); } } else g.stuck = 0;
    if (scored >= 0) {
      g.score[scored]++; g.lastGoal = 1 - scored; g.flash = 1;
      emit(g, 'goal', { team: scored });
      if (g.score[scored] >= g.rules.goals || g.ot) { g.ph = 'over'; emit(g, 'end'); return true; }
      g.ph = 'goal'; g.phT = 1.8; b.vx = b.vy = 0; b.x = scored === 1 ? -40 : FW + 40; b.y = FH / 2;
      return false;
    }
    if (g.time <= 0) {
      if (!g.ot && g.score[0] === g.score[1]) { g.ot = true; g.time = g.rules.otSec; emit(g, 'ot'); }
      else { g.time = 0; g.ph = 'over'; emit(g, 'end'); return true; }
    }
    return false;
  }

  // ---------------- 绘制 ----------------
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  let pitchCache = null;
  function pitch(scale) {
    if (pitchCache && pitchCache.s === scale) return pitchCache.cv;
    const W = FW + MARGIN * 2, Hh = FH + MARGIN * 2, cv = document.createElement('canvas'); cv.width = Math.round(SW * scale); cv.height = Math.round(SH * scale);
    // 场地上下 / 左右都对称：镜像视角（转 180°）也用同一张底图
    const c = cv.getContext('2d'); rot(c, scale, false); c.translate(-MARGIN, -MARGIN);
    // 木框
    const wg = c.createLinearGradient(0, 0, 0, Hh); wg.addColorStop(0, '#B98352'); wg.addColorStop(0.5, '#9C6A3F'); wg.addColorStop(1, '#7E5432');
    rr(c, 0, 0, W, Hh, 22); c.fillStyle = wg; c.fill();
    c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 1; for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(10, 8 + i * Hh / 9); c.bezierCurveTo(W * 0.3, 14 + i * Hh / 9, W * 0.6, i * Hh / 9, W - 10, 10 + i * Hh / 9); c.stroke(); }
    c.translate(MARGIN, MARGIN);
    // 球门凹槽
    c.fillStyle = '#1E1A16'; rr(c, -26, FH / 2 - GOAL / 2, 30, GOAL, 6); c.fill(); rr(c, FW - 4, FH / 2 - GOAL / 2, 30, GOAL, 6); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = 1;
    for (const [x0, s] of [[-24, 1], [FW + 24, -1]]) for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(x0 + s * 3 * i, FH / 2 - GOAL / 2 + 4); c.lineTo(x0 + s * 3 * i, FH / 2 + GOAL / 2 - 4); c.stroke(); }
    // 草坪
    c.save(); rr(c, 0, 0, FW, FH, 10); c.clip();
    c.fillStyle = '#2E8B4E'; c.fillRect(0, 0, FW, FH);
    for (let i = 0; i < 10; i += 2) { c.fillStyle = '#34985A'; c.fillRect(i * FW / 10, 0, FW / 10, FH); }
    const vg = c.createRadialGradient(FW / 2, FH / 2, FH * 0.2, FW / 2, FH / 2, FW * 0.7); vg.addColorStop(0, 'rgba(255,255,255,.06)'); vg.addColorStop(1, 'rgba(0,0,0,.22)'); c.fillStyle = vg; c.fillRect(0, 0, FW, FH);
    c.strokeStyle = 'rgba(255,255,255,.82)'; c.lineWidth = 3;
    c.strokeRect(8, 8, FW - 16, FH - 16); c.beginPath(); c.moveTo(FW / 2, 8); c.lineTo(FW / 2, FH - 8); c.stroke();
    c.beginPath(); c.arc(FW / 2, FH / 2, 70, 0, Math.PI * 2); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(FW / 2, FH / 2, 5, 0, Math.PI * 2); c.fill();
    for (const [x, s] of [[8, 1], [FW - 8, -1]]) { c.strokeRect(Math.min(x, x + s * 120), FH / 2 - 150, 120, 300); c.strokeRect(Math.min(x, x + s * 50), FH / 2 - 80, 50, 160); c.beginPath(); c.arc(x + s * 120, FH / 2, 48, s > 0 ? -Math.PI / 2 : Math.PI / 2, s > 0 ? Math.PI / 2 : Math.PI * 1.5); c.stroke(); }
    c.restore();
    // 内框阴影
    c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 4; rr(c, -1, -1, FW + 2, FH + 2, 11); c.stroke();
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.font = '700 12px system-ui, sans-serif'; c.fillStyle = 'rgba(255,255,255,.5)'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('LEMON · FOOSBALL', MARGIN - 6, MARGIN / 2);
    pitchCache = { s: scale, cv };
    return cv;
  }
  function draw(cv, g, view) {
    const c = cv.getContext('2d'), scale = cv.width / SW, mir = view.mirror;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
    c.drawImage(pitch(scale), 0, 0);
    rot(c, scale, mir);
    const b = view.ball || g.ball, myTeam = view.team;
    const shx = mir ? 5 : -5, shy = mir ? -4 : 4; // 影子在画面里统一往右下偏
    // 球（在杆下面）
    if (g.ph !== 'goal' || Math.abs(b.x - FW / 2) < FW / 2) {
      (view.trail || g.trail).forEach(([x, y], i, a) => { c.fillStyle = `rgba(255,255,255,${0.05 + 0.18 * i / a.length})`; c.beginPath(); c.arc(x, y, BR * (0.4 + 0.5 * i / a.length), 0, Math.PI * 2); c.fill(); });
      c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(b.x + shx, b.y + shy, BR * 0.8, BR, 0, 0, Math.PI * 2); c.fill();
      const bg = c.createRadialGradient(b.x - 4, b.y - 4, 2, b.x, b.y, BR); bg.addColorStop(0, '#FFFFFF'); bg.addColorStop(1, '#D9D9D9');
      c.fillStyle = bg; c.beginPath(); c.arc(b.x, b.y, BR, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#3A3A3A'; c.beginPath(); c.arc(b.x + 2, b.y - 1, 3.2, 0, Math.PI * 2); c.fill();
    }
    const rods = view.rods || g.rods, act = view.active;
    for (const r of rods) {
      const mine = r.team === myTeam, C = mine ? C_ME : C_OP, isAct = act === r.i;
      // 杆
      const mg = c.createLinearGradient(r.x - 5, 0, r.x + 5, 0); mg.addColorStop(0, '#8D949B'); mg.addColorStop(0.5, '#F3F5F7'); mg.addColorStop(1, '#7C838A');
      c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(r.x - 2, -MARGIN + 6, 8, FH + MARGIN * 2 - 12);
      c.fillStyle = mg; c.fillRect(r.x - 4.5, -MARGIN + 2, 9, FH + MARGIN * 2 - 4);
      if (isAct) { c.fillStyle = 'rgba(255,226,122,.28)'; c.fillRect(r.x - 13, -4, 26, FH + 8); }
      // 手柄（各队在自己一侧）
      const hy = r.team === 0 ? FH + MARGIN - 6 : -MARGIN - 18;
      c.fillStyle = '#26221F'; rr(c, r.x - 8, hy, 16, 24, 6); c.fill(); c.fillStyle = C[0]; c.fillRect(r.x - 8, r.team === 0 ? hy : hy + 18, 16, 6);
      for (const py of pys(r)) {
        const fx = footX(r), dir = dirOf(r.team);
        c.fillStyle = 'rgba(0,0,0,.25)'; rr(c, r.x - 11 + shx, py - 15 + shy, 22, 30, 8); c.fill();
        // 腿（踢球时摆出去）
        c.fillStyle = C[1]; rr(c, Math.min(r.x, r.x + fx + dir * 8) - 4, py - 5, Math.abs(fx + dir * 8) + 8, 10, 4); c.fill();
        c.fillStyle = '#2A2A2A'; c.beginPath(); c.arc(r.x + fx + dir * 9, py, 5.5, 0, Math.PI * 2); c.fill();
        // 身体
        const bg = c.createLinearGradient(r.x - 11, 0, r.x + 11, 0); bg.addColorStop(0, C[2]); bg.addColorStop(0.55, C[0]); bg.addColorStop(1, C[1]);
        c.fillStyle = bg; rr(c, r.x - 11, py - 15, 22, 30, 8); c.fill();
        c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 1; c.stroke();
        c.fillStyle = '#F1D3B3'; c.beginPath(); c.arc(r.x, py, 6.5, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#5B3B22'; c.beginPath(); c.arc(r.x - dir * 1.5, py, 6.5, Math.PI * 0.6 * (dir > 0 ? 1 : -1) + (dir > 0 ? 0 : Math.PI), Math.PI * 1.4 * (dir > 0 ? 1 : -1) + (dir > 0 ? 0 : Math.PI)); c.fill();
      }
    }
    c.setTransform(scale, 0, 0, scale, 0, 0); // 下面的字 / 闪光按画面（竖）坐标画
    // 进球闪光 / 倒计时 / 加时
    if (g.flash > 0) { c.fillStyle = `rgba(255,236,150,${0.35 * g.flash})`; c.fillRect(0, 0, SW, SH); }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const fit = (txt, w, size, wt) => { let fs = size; do { c.font = `${wt} ${fs}px system-ui, sans-serif`; } while (c.measureText(txt).width > w && (fs -= 2) > 12); };
    const big = (txt, sub) => {
      const cx = SW / 2, cy = SH / 2;
      c.fillStyle = 'rgba(20,24,20,.46)'; rr(c, cx - 230, cy - 66, 460, sub ? 132 : 104, 22); c.fill();
      c.fillStyle = '#FFF'; fit(txt, 420, 58, 800); c.fillText(txt, cx, cy - (sub ? 14 : 0));
      if (sub) { fit(sub, 420, 20, 600); c.fillStyle = 'rgba(255,255,255,.85)'; c.fillText(sub, cx, cy + 38); }
    };
    if (view.overlay) big(view.overlay, view.overlaySub);
    else if (g.ph === 'count') big(g.phT > 0.5 ? String(Math.ceil(g.phT - 0.5) || 1) : t('开球！'), g.phT > 2.4 ? view.hint : '');
    else if (g.ph === 'goal') big(t('进球！'), g.lastScorer === myTeam ? t('漂亮！') : t('再接再厉'));
  }

  // ---------------- 界面 ----------------
  // 菜单 = 一张窄卡片（不用宽弹窗）；对局时弹窗宽度跟着竖球场走（sizeCanvas 里按窗口高度算）
  const CSS = `.foos-modal{width:min(392px,calc(100vw - 16px))!important;padding:20px 20px 16px!important}
.foos-modal h3{display:flex;align-items:center;gap:8px;margin:0 0 12px;font-size:17px}
.foos-modal .tabs{margin-bottom:12px}
.fz-lobby{display:grid;gap:10px}.fz-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.fz-card{border:1px solid var(--line,#E8E2D8);border-radius:14px;padding:12px 14px;background:#FFFDF8}
.fz-card h4{margin:0 0 4px;font-size:14px}.fz-card p{margin:0 0 10px;color:var(--muted,#8A8178);font-size:12px;line-height:1.55}
.fz-lvs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.fz-lv{display:grid;justify-items:center;gap:5px;padding:10px 4px 9px;border:1px solid var(--line,#E8E2D8);border-radius:12px;background:#fff;color:var(--ink,#2A2420);font:inherit;cursor:pointer;transition:border-color .15s ease,background-color .15s ease,transform var(--t-press,.14s) var(--ease-out,ease)}
.fz-lv:focus-visible{border-color:var(--lemon,#F2BC2C);background:var(--lemon-l,#FFF4D1)}@media (hover:hover) and (pointer:fine){.fz-lv:hover{border-color:var(--lemon,#F2BC2C);background:var(--lemon-l,#FFF4D1)}}.fz-lv:active{transform:scale(.97)}.fz-lv.rec{border-color:var(--lemon,#F2BC2C)}
.fz-lv b{font-size:14px;font-weight:700}.fz-lv small{font-size:11px;color:var(--muted,#8A8178);line-height:1.3;text-align:center}
.fz-dots{display:flex;gap:3px}.fz-dots i{width:6px;height:6px;border-radius:50%;background:#E4DDD2}.fz-dots i.on{background:var(--accent,#26352D)}
.fz-peers{display:grid;gap:6px;max-height:186px;overflow:auto}.fz-peer{display:flex;align-items:center;gap:9px;padding:5px 6px 5px 10px;border-radius:10px;background:#F7F3EC}
.fz-peer b{flex:1;min-width:0;font-weight:600;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fz-dot{width:8px;height:8px;border-radius:50%;background:#5FB37A;flex:none}
.fz-foot{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.fz-keys{display:flex;gap:4px 10px;flex-wrap:wrap;font-size:11.5px;color:var(--muted,#8A8178);margin:0 2px}
.fz-keys kbd{display:inline-block;min-width:17px;padding:0 4px;margin-right:2px;border:1px solid var(--line,#E8E2D8);border-bottom-width:2px;border-radius:5px;background:#fff;font:600 10.5px/1.5 ui-monospace,Menlo,monospace;color:var(--ink2,#5A524B);text-align:center}
.fz-ico{height:28px;padding:0 9px;font-size:12px}.fz-ico.off{opacity:.45}.fz-sp{flex:1}
.foos-modal.fz-on{max-height:96vh!important;padding:14px 14px 12px!important}.foos-modal.fz-on h3{margin-bottom:8px;font-size:15px}
.fz-board{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;background:var(--accent,#26352D);color:#fff;border-radius:12px;padding:5px 10px;margin:0 0 8px}
.fz-side{display:flex;align-items:center;gap:6px;min-width:0;font-size:12.5px;font-weight:600}.fz-side.r{justify-content:flex-end}
.fz-side span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fz-side b{font-size:21px;font-weight:800;font-variant-numeric:tabular-nums}
.fz-sw{width:10px;height:10px;border-radius:3px;display:inline-block;flex:none}
.fz-time{font-variant-numeric:tabular-nums;font-weight:700;font-size:13px;min-width:48px;text-align:center;background:rgba(255,255,255,.12);border-radius:7px;padding:2px 8px}
.fz-canvas{display:block;margin:0 auto;border-radius:14px;touch-action:none;user-select:none;-webkit-user-select:none;background:#7E5432;cursor:ew-resize;box-shadow:0 8px 22px rgba(40,30,20,.18)}
.fz-bar{display:flex;align-items:center;gap:6px;margin-top:8px}
.fz-help{font-size:11.5px;color:var(--muted,#8A8178);margin:6px 2px 0;line-height:1.5}
.fz-banner{margin:6px 0 0;padding:8px 12px;border-radius:10px;background:#FFF4D6;color:#7A5A00;font-size:12.5px}
.fz-result{text-align:center;padding:8px 0 4px}.fz-result .big{font-size:30px;font-weight:800;margin:6px 0}.fz-result .delta{font-size:15px;font-weight:700}
.fz-invite{position:fixed;right:16px;bottom:86px;z-index:90;width:min(320px,calc(100vw - 32px));background:#fff;border-radius:16px;box-shadow:0 14px 44px rgba(40,30,20,.22);padding:14px 16px;animation:fzIn .25s ease}
.fz-invite p{margin:4px 0 10px;font-size:13px;color:var(--ink2,#5A524B)}@keyframes fzIn{from{transform:translateY(12px);opacity:0}}
@media (max-width:640px){.foos-modal{padding:16px 14px 12px!important}.foos-modal.fz-on{padding:10px 10px 10px!important}.fz-help{display:none}}`;
  function css() { if (document.getElementById('fzCss')) return; const s = document.createElement('style'); s.id = 'fzCss'; s.textContent = CSS; document.head.appendChild(s); }

  let X = null;        // app 传进来的上下文
  let cur = null;      // 当前打开的球桌窗口 { el, close, game, ... }
  let invite = null;   // 收到的邀请卡片
  let pending = null;  // 我发出的挑战 { id, to, el }
  const fmtT = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  async function open(ctx, opts = {}) {
    X = ctx || X; css();
    let st;
    try { st = await X.oapi('/foos'); } catch (e) { return X.toast(e.message); }
    if (!st.table) return X.toast(t('办公室还没有桌上足球机，可以去商店「公共设施」里添置'));
    if (cur) cur.close();
    const md = X.modal(`<h3>⚽ ${esc(t('桌上足球'))}</h3><div class="fz-body"></div>`);
    md.el.classList.add('foos-modal');
    cur = { el: md.el, close: md.close, st, body: md.el.querySelector('.fz-body'), tab: 'solo', nav: 0, inLobby: false };
    const me = cur;
    // 关窗口：对战中要先确认认输
    const realClose = md.close, closeBtn = md.el.querySelector('.close'), bd = md.el.parentNode.querySelector('.backdrop');
    const tryClose = async () => {
      if (me.game && me.game.pvp && !me.game.done) { if (!(await X.confirm({ title: t('离开对战'), body: t('现在离开就算认输，押注的 1 积分归对方。确定吗？'), okText: t('认输离开'), danger: true }))) return; await forfeit(); }
      stopGame(); if (pending) cancelChallenge(); realClose(); if (cur === me) cur = null;
    };
    closeBtn.onclick = tryClose; if (bd) bd.onclick = tryClose; me.close = () => { stopGame(); realClose(); if (cur === me) cur = null; };
    if (opts.start) return startPvp(opts.start);
    if (st.match) return activeMatchView(st.match);
    lobby(opts.tab || 'solo');
  }
  // 重新拉一次大厅数据再画。tab 不给 = 留在当前标签；force = 结果页点「返回」时也要回大厅
  //   只认最后一次导航：点了别的标签（或又刷新了一次）之后，之前还没回来的请求一律作废，不会把画面改回去
  //   （以前这里还有一个同名的 refreshLobby() 在后面，函数声明提升后它覆盖了这个，永远画「同事对战」→ 点「单人练习」没反应）
  async function refreshLobby(tab, force) {
    const me = cur; if (!me || me.game) return;
    if (tab) me.tab = tab;
    const want = me.tab, seq = ++me.nav;
    try { const st = await X.oapi('/foos'); if (cur !== me || me.nav !== seq) return; me.st = Object.assign(me.st || {}, st); } catch { /* 用旧数据 */ }
    if (cur === me && !me.game && me.nav === seq && me.tab === want && (force || me.inLobby)) lobby(want);
  }
  // 非对局画面：弹窗回到窄卡片
  function menuMode() { if (!cur) return; cur.el.classList.remove('fz-on'); cur.el.style.removeProperty('width'); cur.inLobby = false; }
  const DOTS = { easy: 1, normal: 2, hard: 3 }, LV_DESC = { easy: '新手友好', normal: '有来有回', hard: '反应很快' };
  const keysHint = () => `<div class="fz-keys"><span><kbd>A</kbd><kbd>D</kbd>${t('移动')}</span><span><kbd>W</kbd><kbd>S</kbd>${t('选杆')}</span><span><kbd>${t('空格')}</kbd>${t('踢球')}</span></div>`;
  function lobby(tab) {
    menuMode();
    const me = cur; me.tab = tab = tab === 'pvp' ? 'pvp' : 'solo'; me.nav++; me.inLobby = true;
    const st = cur.st, trial = !!st.trial, body = cur.body;
    const cap = st.cap ? t('今天已对战 {} / {} 局', st.used, st.cap) : '';
    body.innerHTML = `<div class="tabs"><button data-t="solo" class="${tab === 'solo' ? 'on' : ''}">${t('单人练习')}</button><button data-t="pvp" class="${tab === 'pvp' ? 'on' : ''}">${t('同事对战')}</button></div>
      <div class="fz-lobby">${tab === 'solo' ? `<div class="fz-card"><h4>${t('和电脑练练手')}</h4><p>${t('先进 5 球获胜，或 2 分钟后比分高的一方获胜（平局进入 30 秒金球加时）。单人练习不涉及任何积分。')}</p>
        <div class="fz-lvs">${Object.entries(LEVELS).map(([k, L]) => `<button class="fz-lv${k === 'normal' ? ' rec' : ''}" data-lv="${k}"><b>${t(L.name)}</b><span class="fz-dots">${[1, 2, 3].map(i => `<i class="${i <= DOTS[k] ? 'on' : ''}"></i>`).join('')}</span><small>${t(LV_DESC[k])}</small></button>`).join('')}</div></div>`
        : trial ? `<div class="fz-card"><h4>${t('同事对战')}</h4><p>${t('体验办公室里只能单人练习，积分对战要在正式办公室里玩')}</p></div>`
        : `<div class="fz-card"><h4>${t('和在线同事来一局')}</h4><p>${t('双方各押 {} 积分，赢的一方拿回自己的押注并赢走对方的 {} 积分；平局或比分对不上则退回押注。', 1, 1)} ${esc(cap)} · ${t('我的积分：{}', st.points)}</p>
          <div class="fz-peers">${(st.peers || []).length ? st.peers.map(p => `<div class="fz-peer"><span class="fz-dot"></span><b translate="no">${esc(p.name)}</b><button class="btn sm" data-ch="${p.id}" ${p.busy || st.points < 1 ? 'disabled' : ''}>${p.busy ? t('对局中') : t('挑战')}</button></div>`).join('') : `<p>${t('现在没有其他同事在线')}</p>`}</div>
          <div class="fz-pend"></div></div>`}
        <div class="fz-foot">${keysHint()}<span class="fz-sp"></span>${audioBtns()}</div></div>`;
    // 切标签：先立刻画出来（不等网络）；同事对战页再去拉一次最新的在线同事
    body.querySelectorAll('[data-t]').forEach(b => (b.onclick = () => { const k = b.dataset.t; if (k === me.tab) return; lobby(k); if (k === 'pvp') refreshLobby('pvp'); }));
    // 同事对战页：每 5 秒刷新一次在线同事（有待处理的挑战时不刷，免得打断倒计时）
    clearInterval(me.peerT);
    if (tab === 'pvp' && !trial) me.peerT = setInterval(() => { if (cur !== me || me.tab !== 'pvp' || !body.querySelector('.fz-peers')) return clearInterval(me.peerT); if (!pending) refreshLobby(); }, 5000);
    if (tab === 'pvp' && pending) renderPending();
    body.querySelectorAll('[data-lv]').forEach(b => (b.onclick = () => startSolo(b.dataset.lv)));
    body.querySelectorAll('[data-ch]').forEach(b => (b.onclick = () => challenge(Number(b.dataset.ch), b)));
    wireAudio(body);
  }
  const audioBtns = () => `<button class="ghost fz-ico${A.musicOn ? '' : ' off'}" data-au="music" title="${t('背景音乐')}">♪ ${t('音乐')}</button><button class="ghost fz-ico${A.sfxOn ? '' : ' off'}" data-au="sfx" title="${t('音效')}">🔊 ${t('音效')}</button>`;
  function wireAudio(root) {
    root.querySelectorAll('[data-au]').forEach(b => (b.onclick = () => {
      ac();
      if (b.dataset.au === 'music') { A.musicOn = !A.musicOn; LS.set('lw_foos_music', A.musicOn); if (!A.musicOn) Music.stop(); else if (cur && cur.game && !cur.game.done) Music.start(); }
      else { A.sfxOn = !A.sfxOn; LS.set('lw_foos_sfx', A.sfxOn); }
      b.classList.toggle('off', b.dataset.au === 'music' ? !A.musicOn : !A.sfxOn);
    }));
  }
  function activeMatchView(m) {
    menuMode();
    cur.body.innerHTML = `<div class="fz-card"><h4>${t('你有一局对战还没结束')}</h4><p>${t('刷新页面后没法接着打这一局了。可以认输结束（押注归对方），或者等它超时自动处理。')}</p>
      <div class="fz-row"><button class="btn sm danger" data-ff>${t('认输结束')}</button></div></div>`;
    cur.body.querySelector('[data-ff]').onclick = async () => { try { await X.oapi('/foos/forfeit', { body: { id: m.id } }); X.toast(t('已认输')); cur && cur.close(); } catch (e) { X.toast(e.message); } };
  }

  // ---------------- 对局界面 ----------------
  function gameView(g, names) {
    const body = cur.body;
    clearInterval(cur.peerT); cur.inLobby = false; cur.nav++; cur.el.classList.add('fz-on');
    body.innerHTML = `<div class="fz-board"><div class="fz-side"><i class="fz-sw" style="background:${C_ME[0]}"></i><span translate="no">${esc(names[0])}</span><b data-s0>0</b></div>
      <span class="fz-time" data-tm>2:00</span><div class="fz-side r"><b data-s1>0</b><span translate="no">${esc(names[1])}</span><i class="fz-sw" style="background:${C_OP[0]}"></i></div></div>
      <canvas class="fz-canvas" tabindex="0" aria-label="${t('桌上足球')}"></canvas><div class="fz-banner" hidden></div>
      <div class="fz-bar">${audioBtns()}<span class="fz-sp"></span><button class="ghost fz-ico" data-quit>${g.pvp ? t('认输') : t('结束练习')}</button></div>
      <div class="fz-help">${t('操作：A/D 或 ←/→ 左右移动摇杆，W/S 或 ↑/↓ 选杆（往前 / 往后），空格或点击踢球；鼠标 / 手指左右拖动也能移动。默认自动选离球最近的杆。')}</div>`;
    wireAudio(body);
    const cv = body.querySelector('canvas');
    body.querySelector('[data-quit]').onclick = async () => {
      if (g.pvp) { if (!(await X.confirm({ title: t('认输'), body: t('确定认输吗？押注的 1 积分归对方。'), okText: t('认输'), danger: true }))) return; return forfeit(); }
      stopGame(); lobby('solo');
    };
    return cv;
  }
  // 竖球场：宽度受窗口宽和高两头限制（最宽 460px），弹窗宽度跟着画布走
  function sizeCanvas(cv) {
    const md = cur && cur.el; if (!md || !md.contains(cv)) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    for (let pass = 0; pass < 2; pass++) { // 第二遍：宽度变了以后说明文字换行可能变，再量一次
      const cs = getComputedStyle(md), px = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
      const other = md.scrollHeight - cv.offsetHeight;
      const w = Math.floor(Math.max(200, Math.min(window.innerWidth - 16 - px, 460, (window.innerHeight * 0.96 - other - 2) * SW / SH)));
      md.style.setProperty('width', (w + px) + 'px', 'important');
      const pw = Math.round(w * dpr); if (cv.width !== pw) { cv.width = pw; cv.height = Math.round(pw * SH / SW); }
      cv.style.width = w + 'px'; cv.style.height = (w * SH / SW) + 'px';
    }
  }
  // 输入：拖动 / 键盘 / 点击。竖球场：杆是横的，左右移动；mir = 镜像视角（对手），画面的左右和内部坐标相反
  //   A/D、←/→ 左右移动；W/↑ 选往前（靠近对方球门）的杆，S/↓ 选往后的杆（到头就停）；空格 / 回车 / 点击踢球
  function bindInput(cv, g, team, onKick, mir) {
    const inp = g.input[team], keys = {}, sgn = mir ? -1 : 1;
    const toY = e => { const r = cv.getBoundingClientRect(); const y = ((e.clientX - r.left) / r.width) * SW - MARGIN; return clamp(mir ? FH - y : y, 0, FH); };
    let downAt = 0, downX = 0, moved = false, touchBase = null;
    cv.addEventListener('pointerdown', e => {
      ac(); cv.focus(); downAt = performance.now(); downX = e.clientX; moved = false;
      if (e.pointerType === 'touch') touchBase = { x0: e.clientX, in0: inp.y }; else inp.y = toY(e);
      try { cv.setPointerCapture(e.pointerId); } catch { /* */ }
    });
    cv.addEventListener('pointermove', e => {
      if (Math.abs(e.clientX - downX) > 8) moved = true;
      if (e.pointerType === 'touch') { if (touchBase) { const r = cv.getBoundingClientRect(); inp.y = clamp(touchBase.in0 + sgn * (e.clientX - touchBase.x0) / r.width * SW * 1.25, 0, FH); } }
      else inp.y = toY(e);
    });
    cv.addEventListener('pointerup', e => { if (e.pointerType !== 'touch' || (!moved && performance.now() - downAt < 300)) { inp.kick++; onKick && onKick(); } touchBase = null; });
    const norm = k => (k.length === 1 ? k.toLowerCase() : k);
    const select = fwd => {
      // 自己的杆按离自己球门由近到远排（黄队 x 从小到大，对手反过来）
      const mine = g.rods.filter(r => r.team === team).sort((p, q) => (team === 0 ? p.x - q.x : q.x - p.x)).map(r => r.i);
      const at = Math.max(0, mine.indexOf(g.active[team] >= 0 ? g.active[team] : mine[0]));
      inp.sel = mine[clamp(at + (fwd ? 1 : -1), 0, mine.length - 1)]; inp.selT = 3; g.active[team] = inp.sel; onKick && onKick(true);
    };
    const kd = e => {
      if (!document.body.contains(cv)) return;
      const k = norm(e.key);
      if (k === ' ' || k === 'Enter') { e.preventDefault(); if (!e.repeat) { inp.kick++; onKick && onKick(); } return; }
      if (/^(ArrowLeft|ArrowRight|a|d)$/.test(k)) { e.preventDefault(); keys[k] = true; return; }
      if (/^(ArrowUp|ArrowDown|w|s)$/.test(k)) { e.preventDefault(); if (!e.repeat) select(k === 'w' || k === 'ArrowUp'); }
    };
    const ku = e => { delete keys[norm(e.key)]; };
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    return {
      tick(dt) { const lr = (keys.d || keys.ArrowRight ? 1 : 0) - (keys.a || keys.ArrowLeft ? 1 : 0); if (lr) inp.y = clamp(inp.y + lr * sgn * 700 * dt, 0, FH); },
      off() { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); },
    };
  }
  function playEvents(g, seen, myTeam) {
    for (const e of g.ev) {
      if (e.s <= seen.s) continue; seen.s = e.s;
      if (e.type === 'kick') SFX.kick(e.p);
      else if (e.type === 'wall') SFX.wall(e.p);
      else if (e.type === 'post') SFX.post();
      else if (e.type === 'beep') SFX.beep(false);
      else if (e.type === 'go') SFX.beep(true);
      else if (e.type === 'whistle') SFX.whistle(1);
      else if (e.type === 'ot') { SFX.whistle(2); X.toast(t('平局！进入 30 秒金球加时，先进球者胜')); }
      else if (e.type === 'goal') { g.flash = 1; g.lastScorer = e.team; SFX.goal(e.team === myTeam); }
    }
  }
  function stopGame() {
    const c = cur; Music.stop();
    if (!c || !c.game) return;
    const G = c.game; G.done = true; cancelAnimationFrame(G.raf); clearInterval(G.netT); G.input && G.input.off(); window.removeEventListener('resize', G.onResize);
    c.game = null;
  }
  function loop(G, frame) {
    let last = performance.now();
    const run = now => {
      if (G.done) return;
      if (!document.body.contains(G.cv)) { stopGame(); return; }
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      frame(dt);
      G.raf = requestAnimationFrame(run);
    };
    G.raf = requestAnimationFrame(run);
  }
  function hud(G, g) {
    const b = cur && cur.body; if (!b) return;
    const sc = G.mirror ? [g.score[1], g.score[0]] : g.score;
    const s0 = b.querySelector('[data-s0]'), s1 = b.querySelector('[data-s1]'), tm = b.querySelector('[data-tm]');
    if (s0 && s0.textContent !== String(sc[0])) s0.textContent = sc[0];
    if (s1 && s1.textContent !== String(sc[1])) s1.textContent = sc[1];
    const tt = (g.ot ? '⚡ ' : '') + fmtT(g.time); if (tm && tm.textContent !== tt) tm.textContent = tt;
  }
  function banner(txt) { const el = cur && cur.body.querySelector('.fz-banner'); if (!el) return; el.hidden = !txt; el.textContent = txt || ''; }

  // ---- 单人练习 ----
  function startSolo(level) {
    stopGame(); ac();
    const g = newGame({ mode: 'ai', level }), L = LEVELS[level] || LEVELS.normal;
    const cv = gameView(g, [X.myName(), t('电脑（{}）', t(L.name))]);
    const G = cur.game = { g, cv, pvp: false, team: 0, seen: { s: 0 }, done: false };
    G.input = bindInput(cv, g, 0);
    G.onResize = () => sizeCanvas(cv); window.addEventListener('resize', G.onResize); sizeCanvas(cv);
    Music.start();
    G.view = { team: 0, hint: t('你是黄队，往上面的球门进攻') };
    loop(G, dt => {
      G.input.tick(dt);
      if (!g.paused) step(g, dt);
      g.flash = Math.max(0, g.flash - dt * 1.6);
      playEvents(g, G.seen, 0); hud(G, g);
      G.view.active = g.active[0]; G.view.overlay = g.paused ? t('已暂停') : '';
      draw(cv, g, G.view);
      if (g.ph === 'over' && !G.ended) { G.ended = true; setTimeout(() => soloEnd(G, level), 900); }
    });
    G.vis = () => { if (document.hidden && !G.done) g.paused = true; else g.paused = false; };
    document.addEventListener('visibilitychange', G.vis);
    cv.__foos = g; cv.__fv = G.view; // 测试用
  }
  function soloEnd(G, level) {
    if (!cur || cur.game !== G) return;
    const g = G.g, win = g.score[0] > g.score[1], draw_ = g.score[0] === g.score[1];
    document.removeEventListener('visibilitychange', G.vis);
    stopGame(); menuMode();
    if (win) SFX.victory(); else if (!draw_) SFX.lose(); else SFX.whistle(2);
    cur.body.innerHTML = `<div class="fz-result"><div style="font-size:44px">${win ? '🏆' : draw_ ? '🤝' : '💪'}</div><div class="big">${g.score[0]} : ${g.score[1]}</div>
      <p>${win ? t('赢了！要不要试试更难的？') : draw_ ? t('平局，势均力敌') : t('电脑赢了这一局，再来！')}</p><p class="desc">${t('单人练习不涉及积分')}</p>
      <div class="fz-row" style="justify-content:center"><button class="btn sm primary" data-again>${t('再来一局')}</button><button class="ghost" data-back>${t('返回')}</button></div></div>`;
    cur.body.querySelector('[data-again]').onclick = () => startSolo(level);
    cur.body.querySelector('[data-back]').onclick = () => lobby('solo');
  }

  // ---- 同事对战 ----
  async function challenge(to, btn) {
    if (pending) return X.toast(t('你已经发出了一个挑战'));
    const cid = X.cid(); if (!cid) return X.toast(t('实时连接还没建立好，稍等一下再试'));
    btn && (btn.disabled = true); ac();
    try {
      const r = await X.oapi('/foos/challenge', { body: { cid, to } });
      pending = { id: r.id, to, expires: r.expires };
      renderPending();
    } catch (e) { X.toast(e.message); btn && (btn.disabled = false); }
  }
  function renderPending() {
    const el = cur && cur.body.querySelector('.fz-pend'); if (!el) return;
    if (!pending) { el.innerHTML = ''; return; }
    const left = () => Math.max(0, Math.ceil((pending.expires - X.now()) / 1000));
    el.innerHTML = `<div class="fz-banner">${t('已向 {} 发出挑战，等待对方接受…', esc(X.nameOf(pending.to)))} <b data-left>${left()}</b>s <button class="ghost" data-cancel style="margin-left:8px">${t('取消')}</button></div>`;
    el.querySelector('[data-cancel]').onclick = cancelChallenge;
    clearInterval(pending.t); pending.t = setInterval(() => { const b = el.querySelector('[data-left]'); if (!b || !pending) return; b.textContent = left(); }, 500);
  }
  async function cancelChallenge() { const p = pending; if (!p) return; pending = null; clearInterval(p.t); renderPending(); try { await X.oapi('/foos/cancel', { body: { id: p.id } }); } catch { /* */ } if (cur && !cur.game) refreshLobby(); }
  function showInvite(m) {
    hideInvite(); css(); ac();
    const el = document.createElement('div'); el.className = 'fz-invite';
    const left = () => Math.max(0, Math.ceil((m.expires - X.now()) / 1000));
    el.innerHTML = `<b>⚽ ${t('{} 邀请你来一局桌上足球', esc(m.fromName))}</b><p>${t('双方各押 {} 积分，赢的一方 +{}。', m.stake || 1, m.stake || 1)} <span data-left>${left()}</span>s</p>
      <div class="fz-row"><button class="btn sm primary" data-ok>${t('接受')}</button><button class="ghost" data-no>${t('拒绝')}</button></div>`;
    document.body.appendChild(el);
    invite = { id: m.id, el, t: setInterval(() => { const l = left(); el.querySelector('[data-left]').textContent = l; if (l <= 0) hideInvite(); }, 500) };
    SFX.whistle(1);
    el.querySelector('[data-ok]').onclick = async e => {
      const cid = X.cid(); if (!cid) return X.toast(t('实时连接还没建立好，稍等一下再试'));
      e.target.disabled = true;
      try { await X.oapi('/foos/accept', { body: { cid, id: m.id } }); hideInvite(); } catch (err) { X.toast(err.message); hideInvite(); }
    };
    el.querySelector('[data-no]').onclick = async () => { hideInvite(); try { await X.oapi('/foos/decline', { body: { id: m.id } }); } catch { /* */ } };
  }
  function hideInvite(id) { if (!invite || (id != null && invite.id !== id)) return; clearInterval(invite.t); invite.el.remove(); invite = null; }

  async function startPvp(m) {
    if (!cur) return open(X, { start: m });
    stopGame(); pending && (clearInterval(pending.t), (pending = null)); ac();
    const match = m.match, myId = X.me(), host = match.host === myId, opp = host ? match.b : match.a;
    const g = newGame({ mode: host ? 'host' : 'guest', rules: match.rules });
    const team = host ? 0 : 1, names = [X.myName(), (m.names && m.names[opp]) || X.nameOf(opp)];
    const cv = gameView({ pvp: true }, names);
    const G = cur.game = { g, cv, pvp: true, host, team, id: match.id, mirror: !host, seen: { s: 0 }, done: false, inflight: 0, snap: null, guestSel: -1, rep: false };
    G.input = bindInput(cv, g, team, () => { if (!host) sendInput(G, true); }, !host);
    G.onResize = () => sizeCanvas(cv); window.addEventListener('resize', G.onResize); sizeCanvas(cv);
    G.view = { team, mirror: !host, hint: t('你是黄队，往上面的球门进攻') };
    Music.start();
    if (host) G.netT = setInterval(() => sendSnap(G), 50);
    else G.netT = setInterval(() => sendInput(G), 50);
    let lastHeard = performance.now(); G.heard = () => (lastHeard = performance.now());
    loop(G, dt => {
      G.input.tick(dt);
      if (host) {
        if (!G.peerDrop) step(g, dt);
      } else guestStep(G, dt);
      g.flash = Math.max(0, g.flash - dt * 1.6);
      playEvents(g, G.seen, team); hud(G, g);
      G.view.active = g.active[team];
      G.view.overlay = G.peerDrop ? t('对方掉线了') : g.ph === 'over' ? (g.score[team] > g.score[1 - team] ? t('你赢了！') : g.score[team] < g.score[1 - team] ? t('对方赢了') : t('平局')) : '';
      G.view.overlaySub = G.peerDrop ? t('等待重连…') : g.ph === 'over' ? t('结算中…') : '';
      if (!host && performance.now() - lastHeard > 4000 && g.ph !== 'over') G.view.overlay = t('连接不稳定…');
      draw(cv, g, G.view);
      if (g.ph === 'over' && !G.rep) { G.rep = true; report(G); }
    });
    cv.__foos = g; cv.__fv = G.view;
  }
  // 主机：发快照（如果还有 3 个以上没回来的请求，就跳过这一帧，免得排队变卡）
  function post(G, data) {
    if (G.inflight > 3 || G.done) return;
    G.inflight++;
    X.oapi('/foos/relay', { body: { id: G.id, data } }).catch(() => {}).finally(() => G.inflight--);
  }
  const R1 = v => Math.round(v * 10) / 10;
  function sendSnap(G) {
    const g = G.g, b = g.ball;
    post(G, { t: 's', b: [Math.round(b.x), Math.round(b.y), Math.round(b.vx), Math.round(b.vy)], o: g.rods.map(r => Math.round(r.off)), k: g.rods.map(r => R1(r.kick)),
      sc: g.score, tm: R1(g.time), ot: g.ot ? 1 : 0, ph: g.ph, pt: R1(g.phT), a: g.active[0], e: g.ev.slice(-6).map(e => [e.s, e.type, e.p ? R1(e.p) : 0, e.team == null ? -1 : e.team]) });
  }
  function sendInput(G, now) {
    const g = G.g, inp = g.input[1];
    if (G.done) return;
    if (now && G.inflight > 1) return;
    post(G, { t: 'i', y: Math.round(inp.y), k: inp.kick, r: g.active[1], s: inp.selT > 0 ? inp.sel : -1 });
  }
  // 对手（非主机）：自己的杆本地立即响应；球和对方的杆用主机快照 + 外推
  function guestStep(G, dt) {
    const g = G.g, s = G.snap;
    const inp = g.input[1]; inp.selT -= dt;
    const a = inp.sel >= 0 && inp.selT > 0 ? inp.sel : autoRod(g.rods, 1, g.ball); g.active[1] = a;
    for (const r of g.rods) {
      if (r.team === 1) { const tgt = offFor(r, inp.y), d = clamp(tgt - r.off, -HUMAN_SPD * dt, HUMAN_SPD * dt); r.off = clamp(r.off + d, -r.R, r.R); }
      else if (s) r.off += (s.o[r.i] - r.off) * Math.min(1, dt * 18);
      if (r.kick > 0) r.kick = Math.max(0, r.kick - dt);
    }
    if (inp.kick !== inp.kickSeen) { inp.kickSeen = inp.kick; const r = g.rods[a]; if (r && r.kick <= 0) r.kick = KICK_T; }
    if (!s) return;
    const age = Math.min(0.15, (performance.now() - s.at) / 1000), b = g.ball;
    const tx = s.b[0] + s.b[2] * age, ty = s.b[1] + s.b[3] * age;
    if (Math.hypot(tx - b.x, ty - b.y) > 120) { b.x = tx; b.y = ty; } else { b.x += (tx - b.x) * Math.min(1, dt * 22); b.y += (ty - b.y) * Math.min(1, dt * 22); }
    b.y = clamp(b.y, BR, FH - BR);
    g.trail.push([b.x, b.y]); if (g.trail.length > 9) g.trail.shift();
    if (s.ph === 'count' || s.ph === 'goal') g.phT = Math.max(0, g.phT - dt);
  }
  function onRelay(G, d) {
    if (!d || G.done) return;
    G.heard && G.heard();
    const g = G.g;
    if (G.host && d.t === 'i') { // 对手的输入
      const inp = g.input[1];
      inp.y = clamp(Number(d.y) || 0, 0, FH);
      if (Number.isInteger(d.k) && d.k > inp.kick) inp.kick = d.k;
      if (Number.isInteger(d.s) && d.s >= 0 && g.rods[d.s] && g.rods[d.s].team === 1) { inp.sel = d.s; inp.selT = 0.3; }
      else if (Number.isInteger(d.r) && g.rods[d.r] && g.rods[d.r].team === 1) { inp.sel = d.r; inp.selT = 0.3; }
      return;
    }
    if (!G.host && d.t === 's' && Array.isArray(d.b) && Array.isArray(d.o)) {
      d.at = performance.now(); G.snap = d;
      g.score = [Number(d.sc[0]) || 0, Number(d.sc[1]) || 0]; g.time = Number(d.tm) || 0; g.ot = !!d.ot;
      if (d.ph !== g.ph || d.ph === 'count') g.phT = Number(d.pt) || 0;
      g.ph = d.ph;
      g.rods.forEach((r, i) => { if (r.team === 0) { const kk = Number(d.k[i]) || 0; if (kk > 0 && r.kick <= 0) r.kick = kk; } });
      g.active[0] = d.a;
      for (const [s, type, p, team] of d.e || []) if (s > G.lastEv || G.lastEv == null) { G.lastEv = s; g.ev.push({ s, type, p, team: team < 0 ? undefined : team }); if (g.ev.length > 20) g.ev.shift(); }
    }
  }
  async function report(G) {
    const sc = G.g.score.slice();
    try { await X.oapi('/foos/report', { body: { id: G.id, score: sc } }); }
    catch (e) { banner(e.message); }
  }
  async function forfeit() {
    const G = cur && cur.game; if (!G || !G.pvp) return;
    try { await X.oapi('/foos/forfeit', { body: { id: G.id } }); } catch (e) { X.toast(e.message); }
  }
  function pvpEnd(m) {
    const G = cur && cur.game;
    const myId = X.me(), d = (m.delta || {})[myId] || 0, bal = (m.balance || {})[myId];
    if (bal != null) X.setPoints(bal);
    const opened = cur;
    if (G) stopGame();
    const why = { agree: '', draw: t('平局，押注已退回'), single: '', forfeit: t('有一方认输了'), disconnect: t('有一方掉线超过 8 秒'), mismatch: t('双方上报的比分不一致，本局作废，押注已退回'), timeout: t('对局超时，本局作废，押注已退回') }[m.reason] || '';
    const won = m.winner === myId, lost = m.winner && !won;
    if (won) SFX.victory(); else if (lost) SFX.lose(); else SFX.whistle(2);
    if (opened) menuMode();
    if (!opened) { X.toast(won ? t('桌上足球对战：你赢了，+{} 积分', d) : lost ? t('桌上足球对战：你输了，{} 积分', d) : t('桌上足球对战结束：{}', why)); return; }
    const sc = m.score && m.score[0] != null ? (G && G.mirror ? `${m.score[1]} : ${m.score[0]}` : `${m.score[0]} : ${m.score[1]}`) : '';
    opened.body.innerHTML = `<div class="fz-result"><div style="font-size:44px">${won ? '🏆' : lost ? '💪' : '🤝'}</div><div class="big">${won ? t('你赢了！') : lost ? t('惜败') : t('本局不计输赢')}</div>
      ${sc ? `<p style="font-size:20px;font-weight:700">${sc}</p>` : ''}<p class="delta" style="color:${d > 0 ? '#2E8B4E' : d < 0 ? '#B4513F' : 'inherit'}">${d > 0 ? t('积分 +{}', d) : d < 0 ? t('积分 {}', d) : t('积分不变')}${bal != null ? ' · ' + t('当前 {} 积分', bal) : ''}</p>
      ${why ? `<p class="desc">${why}</p>` : ''}<div class="fz-row" style="justify-content:center"><button class="btn sm primary" data-back>${t('返回')}</button></div></div>`;
    opened.body.querySelector('[data-back]').onclick = () => { refreshLobby('pvp', true); };
  }

  // SSE 消息（app.js 转过来的 type = 'foos'）
  function onMessage(m, ctx) {
    X = ctx || X;
    const G = cur && cur.game;
    switch (m.ev) {
      case 'invite': showInvite(m); break;
      case 'cancelled': hideInvite(m.id); break;
      case 'declined':
        if (pending) { clearInterval(pending.t); pending = null; renderPending(); }
        X.toast(m.reason === 'expired' ? t('对方没有回应挑战') : m.reason === 'points' ? t('有一方积分不足，无法开赛') : t('对方婉拒了挑战')); refreshLobby(); break;
      case 'start': hideInvite(); pending && (clearInterval(pending.t), (pending = null)); if (cur) startPvp(m); else open(X, { start: m }); break;
      case 'relay': if (G && G.pvp && G.id === m.id) onRelay(G, m.data); break;
      case 'peer-drop': if (G && G.pvp) { G.peerDrop = true; banner(t('对方掉线了，{} 秒内没回来就判你获胜', m.sec || 8)); } break;
      case 'peer-back': if (G && G.pvp) { G.peerDrop = false; banner(''); } break;
      case 'end': pvpEnd(m); break;
    }
  }
  // SSE 重连后（新的 cid）：把进行中的对局绑到新连接上
  async function onHello(cid, ctx) {
    X = ctx || X;
    const G = cur && cur.game; if (!G || !G.pvp || G.done) return;
    try { await X.oapi('/foos/rejoin', { body: { cid, id: G.id } }); banner(''); } catch (e) { banner(e.message); }
  }

  window.Foos = { open, onMessage, onHello, _: { newGame, step, physics, offFor, makeRods, LEVELS, FW, FH, SFX, Music, A } };
})();
