// 头像照片裁剪（按需加载）：拖动 / 缩放，把脸放进圆圈；导出 256×256 WebP（不支持就用 JPEG），尽量压到 20–40KB
(function () {
  const OUT = 256, MAX_SRC = 1024, TARGET = 40 * 1024, HARD = 190 * 1024;
  // 读图：大图先缩到 1024 以内再用，省内存
  async function decode(file) {
    let src, w, h, done = () => {};
    try {
      src = await createImageBitmap(file, { imageOrientation: 'from-image' }); w = src.width; h = src.height; done = () => src.close && src.close();
    } catch {
      const url = URL.createObjectURL(file);
      src = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
      w = src.naturalWidth; h = src.naturalHeight; done = () => URL.revokeObjectURL(url);
    }
    if (!w || !h) { done(); throw new Error('bad image'); }
    const k = Math.min(1, MAX_SRC / Math.max(w, h)), cv = document.createElement('canvas');
    cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height); done();
    return cv;
  }
  const toBlob = (cv, type, q) => new Promise(ok => cv.toBlob(ok, type, q));
  async function encode(cv) {
    let type = 'image/webp', q = 0.82, b = await toBlob(cv, type, q);
    if (!b || b.type !== 'image/webp') { type = 'image/jpeg'; q = 0.86; b = await toBlob(cv, type, q); }
    while (b && b.size > TARGET && q > 0.5) { q -= 0.08; b = await toBlob(cv, type, q); }
    if (!b || b.size > HARD) throw new Error('照片太大了（最大 200KB）');
    return b;
  }
  async function mount(box, zoomEl, file) {
    const img = await decode(file);
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d');
    box.appendChild(cv);
    const S = box.clientWidth || 260, dpr = Math.min(2, window.devicePixelRatio || 1), R = S * 0.42;
    cv.width = cv.height = Math.round(S * dpr); cv.style.width = cv.style.height = S + 'px';
    const base = (2 * R) / Math.min(img.width, img.height); // 100% = 图片短边正好填满圆
    let z = 1, cx = S / 2, cy = S / 2;
    const sc = () => base * z;
    const clamp = () => { // 圆圈里不能露出空白
      const hw = img.width * sc() / 2, hh = img.height * sc() / 2;
      cx = Math.min(S / 2 - R + hw, Math.max(S / 2 + R - hw, cx));
      cy = Math.min(S / 2 - R + hh, Math.max(S / 2 + R - hh, cy));
    };
    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#EEE6DC'; ctx.fillRect(0, 0, S, S);
      const w = img.width * sc(), h = img.height * sc();
      ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
      ctx.beginPath(); ctx.rect(0, 0, S, S); ctx.arc(S / 2, S / 2, R, 0, Math.PI * 2, true); ctx.fillStyle = 'rgba(40,30,20,.55)'; ctx.fill('evenodd');
      ctx.beginPath(); ctx.arc(S / 2, S / 2, R, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2; ctx.stroke();
    }
    const zoomTo = (nz, px = S / 2, py = S / 2) => {
      nz = Math.max(1, Math.min(4, nz)); const r = nz / z;
      cx = px + (cx - px) * r; cy = py + (cy - py) * r; z = nz; clamp(); draw();
      if (zoomEl) zoomEl.value = Math.round(z * 100);
    };
    let drag = null;
    cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, cx, cy }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => { if (!drag) return; cx = drag.cx + e.clientX - drag.x; cy = drag.cy + e.clientY - drag.y; clamp(); draw(); });
    const up = () => { drag = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { e.preventDefault(); const b = cv.getBoundingClientRect(); zoomTo(z * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e.clientX - b.left, e.clientY - b.top); }, { passive: false });
    if (zoomEl) zoomEl.oninput = () => zoomTo(Number(zoomEl.value) / 100);
    clamp(); draw();
    return {
      set(nz, dx = 0, dy = 0) { zoomTo(nz); cx += dx; cy += dy; clamp(); draw(); },
      async export() {
        const out = document.createElement('canvas'); out.width = out.height = OUT;
        const o = out.getContext('2d'), k = OUT / (2 * R);
        o.fillStyle = '#EEE6DC'; o.fillRect(0, 0, OUT, OUT);
        o.imageSmoothingQuality = 'high';
        const w = img.width * sc() * k, h = img.height * sc() * k;
        o.drawImage(img, (cx - (S / 2 - R)) * k - w / 2, (cy - (S / 2 - R)) * k - h / 2, w, h);
        return encode(out);
      },
    };
  }
  window.PhotoCrop = { mount, encode };
})();
