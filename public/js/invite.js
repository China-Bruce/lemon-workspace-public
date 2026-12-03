// 邀请链接 / 二维码 / 邀请卡片。二维码用纯 JS 的 qrcode-generator（MIT），在浏览器里生成，不依赖任何原生模块。
(function () {
  const T = (s, ...a) => (window.I18N ? I18N.t(s, ...a) : s.replace(/\{\}/g, () => a.shift()));
  const C = { lemon: '#F2BC2C', ink: '#26352D', leaf: '#5E8C55', cream: '#F6F3EC' };
  /** 邀请链接：默认用当前访问的域名；服务器设置了 PUBLIC_URL 时用它 */
  const link = (code, publicUrl) => `${(publicUrl || location.origin).replace(/\/+$/, '')}/join/${encodeURIComponent(code)}`;
  /** 生成二维码矩阵。纠错等级 H（约 30% 容错），中间放小柠檬也能扫出来 */
  function matrix(text) {
    const qr = qrcode(0, 'H'); qr.addData(text, 'Byte'); qr.make();
    const n = qr.getModuleCount(), m = [];
    for (let r = 0; r < n; r++) { m.push([]); for (let c = 0; c < n; c++) m[r].push(qr.isDark(r, c)); }
    return m;
  }
  /** 二维码 SVG 字符串（用于弹窗显示） */
  function svg(text, { size = 200, icon = true, margin = 3 } = {}) {
    const m = matrix(text), n = m.length, t = n + margin * 2;
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (m[r][c]) d += `M${c + margin} ${r + margin}h1v1h-1z`;
    const ic = icon ? iconBox(n, margin) : '';
    return `<svg class="qr" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${t} ${t}" width="${size}" height="${size}" shape-rendering="crispEdges" role="img" aria-label="邀请二维码">
      <rect width="${t}" height="${t}" fill="#fff"/><path d="${d}" fill="${C.ink}"/>${ic}</svg>`;
  }
  // 中间图标约占 22% 宽度（远低于 H 级 30% 的容错）
  function iconBox(n, margin) {
    const s = Math.round(n * 0.22), x = margin + (n - s) / 2;
    return `<rect x="${x - 0.6}" y="${x - 0.6}" width="${s + 1.2}" height="${s + 1.2}" rx="${s * 0.26}" fill="#fff"/><image href="/brand/lemon-workspace-icon.svg" x="${x}" y="${x}" width="${s}" height="${s}"/>`;
  }
  const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('图片加载失败：' + src)); i.src = src; });
  /** 把二维码画到 canvas 上 */
  async function drawQR(ctx, text, x, y, size, icon = true) {
    const m = matrix(text), n = m.length, cell = size / n;
    ctx.fillStyle = C.ink;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (m[r][c]) ctx.fillRect(Math.floor(x + c * cell), Math.floor(y + r * cell), Math.ceil(cell), Math.ceil(cell));
    if (icon) {
      const s = size * 0.22, ix = x + (size - s) / 2, iy = y + (size - s) / 2;
      ctx.fillStyle = '#fff'; round(ctx, ix - cell * 0.6, iy - cell * 0.6, s + cell * 1.2, s + cell * 1.2, s * 0.26); ctx.fill();
      ctx.drawImage(await loadImg('/brand/lemon-workspace-icon.svg'), ix, iy, s, s);
    }
  }
  function round(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function fitText(ctx, s, max) { if (ctx.measureText(s).width <= max) return s; while (s.length > 1 && ctx.measureText(s + '…').width > max) s = s.slice(0, -1); return s + '…'; }
  /** 邀请卡片 PNG：Lemon Workspace Logo + 办公室名 + 邀请人 + 二维码 + 链接。返回 data URL */
  async function card({ officeName, inviter, url }) {
    const W = 750, H = 1060, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d'), F = '"PingFang SC","Noto Sans CJK SC","Microsoft YaHei",system-ui,sans-serif';
    ctx.fillStyle = C.cream; ctx.fillRect(0, 0, W, H);
    // 顶部柠檬色色块 + 叶子绿装饰条
    ctx.fillStyle = C.lemon; round(ctx, 0, 0, W, 300, 0); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.arc(W - 70, 40, 160, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(60, 300, 120, 0, 7); ctx.fill();
    // 白色卡片
    ctx.save(); ctx.shadowColor = 'rgba(38,53,45,.14)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 12;
    ctx.fillStyle = '#fff'; round(ctx, 50, 150, W - 100, H - 230, 36); ctx.fill(); ctx.restore();
    const logo = await loadImg('/brand/lemon-workspace-horizontal-on-dark-transparent.svg');
    const lw = 340, lh = lw * 116 / 570.17; ctx.drawImage(logo, (W - lw) / 2, 44, lw, lh);
    ctx.textAlign = 'center'; ctx.fillStyle = '#8A8F88'; ctx.font = `500 26px ${F}`;
    ctx.fillText(inviter ? T('{} 邀请你加入', inviter) : T('邀请你加入'), W / 2, 228);
    ctx.fillStyle = C.ink; ctx.font = `700 46px ${F}`; ctx.fillText(fitText(ctx, officeName, W - 180), W / 2, 292);
    const qs = 420, qx = (W - qs) / 2, qy = 330;
    ctx.strokeStyle = '#EFE8D6'; ctx.lineWidth = 2; round(ctx, qx - 22, qy - 22, qs + 44, qs + 44, 24); ctx.stroke();
    await drawQR(ctx, url, qx, qy, qs);
    ctx.fillStyle = C.leaf; ctx.font = `600 26px ${F}`; ctx.fillText(T('扫码或打开链接，登录后即可加入'), W / 2, qy + qs + 70);
    ctx.fillStyle = '#9A9690'; ctx.font = `22px ui-monospace,Menlo,Consolas,monospace`; ctx.fillText(fitText(ctx, url, W - 160), W / 2, qy + qs + 112);
    ctx.fillStyle = 'rgba(38,53,45,.55)'; ctx.font = `22px ${F}`; ctx.fillText(T('看得见彼此的远程办公室'), W / 2, H - 38);
    return cv.toDataURL('image/png');
  }
  const isWeChat = () => /MicroMessenger/i.test(navigator.userAgent);
  const isMobile = () => matchMedia('(pointer:coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  /** 下载图片；微信等内置浏览器不支持下载时返回 false（调用方提示长按保存） */
  function download(dataUrl, name) {
    if (isWeChat()) return false;
    const a = document.createElement('a'); a.href = dataUrl; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    return true;
  }
  window.Invite = { link, svg, matrix, card, download, isWeChat, isMobile, COLORS: C };
})();
