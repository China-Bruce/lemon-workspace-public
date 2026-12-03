// Logo 处理（纯浏览器 Canvas）：读入 → 去白底（从边缘泛洪）→ 裁掉空白边 → 适配到 3:1 铭牌画布
(function () {
  const MAX_BYTES = 2 * 1024 * 1024, TYPES = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'];
  const OUT_W = 900, OUT_H = 300;

  function load(file) {
    return new Promise((resolve, reject) => {
      if (!TYPES.includes(file.type)) return reject(new Error('只支持 PNG / JPG / SVG / WebP 图片'));
      if (file.size > MAX_BYTES) return reject(new Error('图片不能超过 2MB'));
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        let w = img.naturalWidth || 600, h = img.naturalHeight || 200;
        const k = Math.min(1, 1400 / Math.max(w, h)); if (file.type === 'image/svg+xml') { const kk = 1200 / Math.max(w, h); w *= kk; h *= kk; } else { w *= k; h *= k; }
        const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
        const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        const d = x.getImageData(0, 0, c.width, c.height).data;
        let transparent = 0, edgeWhite = 0, edge = 0;
        for (let i = 3; i < d.length; i += 4 * 7) if (d[i] < 250) transparent++;
        const chk = (px, py) => { const i = (py * c.width + px) * 4; edge++; if (d[i + 3] > 240 && Math.min(d[i], d[i + 1], d[i + 2]) > 228) edgeWhite++; };
        for (let px = 0; px < c.width; px += 3) { chk(px, 0); chk(px, c.height - 1); }
        for (let py = 0; py < c.height; py += 3) { chk(0, py); chk(c.width - 1, py); }
        resolve({ img: c, opaque: transparent === 0, whiteBg: edgeWhite / Math.max(1, edge) > 0.6 });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('图片读取失败，换一张试试')); };
      img.src = url;
    });
  }

  const nearWhite = (d, i) => d[i + 3] > 0 && Math.min(d[i], d[i + 1], d[i + 2]) > 222 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 28;

  function process(src, out, { removeWhite = false, opaque = false } = {}) {
    const w = src.width, h = src.height;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.drawImage(src, 0, 0);
    const im = x.getImageData(0, 0, w, h), d = im.data;
    if (removeWhite) {
      // 从四周泛洪，只去掉与边缘连通的白色，保留 Logo 内部的白色
      const bg = new Uint8Array(w * h), q = new Int32Array(w * h); let qh = 0, qt = 0;
      const push = p => { if (!bg[p] && nearWhite(d, p * 4)) { bg[p] = 1; q[qt++] = p; } };
      for (let i = 0; i < w; i++) { push(i); push((h - 1) * w + i); }
      for (let j = 0; j < h; j++) { push(j * w); push(j * w + w - 1); }
      while (qh < qt) { const p = q[qh++], px = p % w; if (px > 0) push(p - 1); if (px < w - 1) push(p + 1); if (p >= w) push(p - w); if (p < w * (h - 1)) push(p + w); }
      for (let p = 0; p < w * h; p++) {
        const i = p * 4;
        if (bg[p]) { d[i + 3] = 0; continue; }
        // 抗锯齿：紧挨背景的浅色像素按亮度给半透明，并去掉白色溢边
        const px = p % w;
        const nb = (px > 0 && bg[p - 1]) || (px < w - 1 && bg[p + 1]) || (p >= w && bg[p - w]) || (p < w * (h - 1) && bg[p + w]);
        if (nb) {
          const mn = Math.min(d[i], d[i + 1], d[i + 2]);
          const a = Math.max(0, Math.min(1, (255 - mn) / 70));
          if (a < 1) { for (let k = 0; k < 3; k++) d[i + k] = Math.max(0, Math.min(255, Math.round((d[i + k] - 255 * (1 - a)) / Math.max(a, 0.05)))); d[i + 3] = Math.round(d[i + 3] * a); }
        }
      }
      x.putImageData(im, 0, 0);
    }
    // 裁边：透明像素；不透明图片且没去白时，白边也算空白
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    const scan = whiteIsEmpty => {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const k = (j * w + i) * 4;
        if (d[k + 3] <= 16) continue;
        if (whiteIsEmpty && nearWhite(d, k)) continue;
        if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j;
      }
    };
    scan(opaque && !removeWhite);
    if (x1 < 0) scan(false);
    if (x1 < 0) { x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1; }
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
    out.width = OUT_W; out.height = OUT_H;
    const o = out.getContext('2d'); o.clearRect(0, 0, OUT_W, OUT_H);
    const m = 0.06, k = Math.min((OUT_W * (1 - 2 * m)) / cw, (OUT_H * (1 - 2 * m)) / ch);
    const dw = cw * k, dh = ch * k;
    o.imageSmoothingQuality = 'high';
    o.drawImage(c, x0, y0, cw, ch, (OUT_W - dw) / 2, (OUT_H - dh) / 2, dw, dh);
    return out.toDataURL('image/png');
  }

  // 上传：优先 PNG，超过 560KB 先缩小再试，最后退回 WebP
  function toUpload(canvas) {
    let url = canvas.toDataURL('image/png');
    if (url.length * 0.75 < 560 * 1024) return url;
    const s = document.createElement('canvas'); s.width = 600; s.height = 200;
    s.getContext('2d').drawImage(canvas, 0, 0, 600, 200);
    url = s.toDataURL('image/png');
    if (url.length * 0.75 < 560 * 1024) return url;
    return s.toDataURL('image/webp', 0.9);
  }
  window.LogoProc = { load, process, toUpload, MAX_BYTES };
})();
