// Lemon Workspace v0.06：照片头像 / 商店「我的」/ 宠物 的自动检查 + 截图
// 用法：node v6.mjs http://127.0.0.1:PORT /path/to/db（全新的临时数据库；需要数据库路径来给测试账号加积分）
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { DatabaseSync } from 'node:sqlite';
import { seed } from './seed.mjs';
const { BASE, DB } = await testServer();
const OUT = n => `${process.env.SHOT_DIR || '/tmp'}/${n}.png`;
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = await seed(BASE), U = S.U, slug = S.o1.slug;
if (DB) { const d = new DatabaseSync(DB); d.exec('UPDATE users SET points = 3000'); d.close(); }
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
const raw = async (method, path, u, body, type) => { const r = await fetch(BASE + path, { method, headers: { ...(u ? { cookie: u.cookie } : {}), ...(type ? { 'content-type': type } : {}) }, body }); let j = null; try { j = await r.clone().json(); } catch {} return { status: r.status, j, r }; };
const b = await chromium.launch();
async function page(user, path, opt = {}) {
  const ctx = await b.newContext({ locale: opt.locale || 'zh-CN', viewport: opt.vp || { width: 1280, height: 800 } });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('ckHint', '1'); } catch {} });
  if (user) await ctx.addCookies([cookieOf(user)]);
  const p = await ctx.newPage(); p.reqs = []; p.on('request', r => p.reqs.push(r.url()));
  p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; });
  await p.goto(BASE + path); return p;
}
// 一张「照片」：浏览器里画的渐变 + 卡通笑脸（不是真人），导出成 PNG / JPEG 字节
const pg0 = await page(null, '/');
const mkImg = (type, w, h, q) => pg0.evaluate(async ([type, w, h, q]) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#9FD3C7'); g.addColorStop(1, '#F6C28B'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.fillStyle = '#F3D1B5'; x.beginPath(); x.arc(w / 2, h * 0.46, Math.min(w, h) * 0.26, 0, 7); x.fill();
  x.fillStyle = '#4A3528'; x.beginPath(); x.arc(w / 2, h * 0.36, Math.min(w, h) * 0.27, Math.PI, 0); x.fill();
  x.fillStyle = '#2E2622'; [-1, 1].forEach(s => { x.beginPath(); x.arc(w / 2 + s * w * 0.09, h * 0.47, Math.min(w, h) * 0.022, 0, 7); x.fill(); });
  x.strokeStyle = '#B5574B'; x.lineWidth = Math.max(2, w * 0.012); x.beginPath(); x.arc(w / 2, h * 0.52, w * 0.08, 0.2, Math.PI - 0.2); x.stroke();
  x.fillStyle = '#5B8DB8'; x.fillRect(w * 0.25, h * 0.75, w * 0.5, h * 0.25);
  if (q === 'noise') for (let i = 0; i < 60000; i++) { x.fillStyle = `rgb(${Math.random() * 255 | 0},${Math.random() * 255 | 0},${Math.random() * 255 | 0})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  const bl = await new Promise(r => c.toBlob(r, type, typeof q === 'number' ? q : 0.95));
  return [...new Uint8Array(await bl.arrayBuffer())];
}, [type, w, h, q]).then(a => Buffer.from(a));
const png = await mkImg('image/png', 120, 120), big = await mkImg('image/jpeg', 900, 900, 'noise');
await pg0.context().close();
const fs = await import('node:fs');
fs.writeFileSync('/tmp/v6-photo.png', await (async () => { const p = await page(null, '/'); const r = await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = 640; c.height = 480; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 640, 480); g.addColorStop(0, '#A8D8C9'); g.addColorStop(1, '#F7C99A'); x.fillStyle = g; x.fillRect(0, 0, 640, 480); x.fillStyle = '#F3D1B5'; x.beginPath(); x.arc(330, 220, 110, 0, 7); x.fill(); x.fillStyle = '#4A3528'; x.beginPath(); x.arc(330, 175, 118, Math.PI, 0); x.fill(); x.fillStyle = '#2E2622'; [290, 370].forEach(cx => { x.beginPath(); x.arc(cx, 225, 10, 0, 7); x.fill(); }); x.strokeStyle = '#B5574B'; x.lineWidth = 7; x.beginPath(); x.arc(330, 250, 36, 0.25, Math.PI - 0.25); x.stroke(); x.fillStyle = '#E87B5E'; x.fillRect(200, 340, 260, 140); const bl = await new Promise(r => c.toBlob(r, 'image/png')); return [...new Uint8Array(await bl.arrayBuffer())]; }); await p.context().close(); return Buffer.from(r); })());

console.log('1. 照片头像：服务器校验');
{
  ok((await raw('PUT', '/api/me/photo', null, png, 'image/png')).status === 401, '未登录 → 401');
  const e0 = await raw('PUT', '/api/me/photo', U.Bruce, Buffer.alloc(0), 'image/png');
  ok(e0.status === 400 && /请选择/.test(e0.j && e0.j.error), `空文件 → 400「${e0.j && e0.j.error}」`);
  const e1 = await raw('PUT', '/api/me/photo', U.Bruce, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), 'image/png');
  ok(e1.status === 400 && /只支持/.test(e1.j && e1.j.error), `假冒的 PNG（其实是 SVG）→ 400「${e1.j && e1.j.error}」`);
  const e2 = await raw('PUT', '/api/me/photo', U.Bruce, Buffer.from('GIF89a' + 'x'.repeat(100)), 'image/gif');
  ok(e2.status === 400 && /只支持/.test(e2.j && e2.j.error), 'GIF → 400（只认 JPG / PNG / WebP 的文件头）');
  ok(big.length > 200 * 1024, `大照片 ${(big.length / 1024).toFixed(0)} KB`);
  const e3 = await raw('PUT', '/api/me/photo', U.Bruce, big, 'image/jpeg');
  ok(e3.status === 413 && /太大/.test(e3.j && e3.j.error), `超过 200KB → 413「${e3.j && e3.j.error}」`);
  const e4 = await raw('PUT', '/api/me/photo', U.Bruce, Buffer.concat([big, big, big]), 'image/jpeg');
  ok(e4.status === 413 && /太大/.test(e4.j && e4.j.error), `超过 1MB（请求体上限）→ 413，也是 JSON 错误`);
  const r = await raw('PUT', '/api/me/photo', U.Bruce, png, 'application/octet-stream');
  const h = r.j && r.j.me && r.j.me.photo;
  ok(r.status === 200 && /^[0-9a-f]{24}$/.test(h || ''), `合法 PNG（类型按文件头判断，不信 Content-Type）→ 200，photo=${h}`);
  const g = await fetch(`${BASE}/api/photo/${h}`);
  ok(g.status === 200 && g.headers.get('content-type') === 'image/png', `GET /api/photo/<hash> → ${g.status} ${g.headers.get('content-type')}`);
  ok(/immutable/.test(g.headers.get('cache-control') || '') && /max-age=31536000/.test(g.headers.get('cache-control')), `长缓存：${g.headers.get('cache-control')}`);
  ok(g.headers.get('x-content-type-options') === 'nosniff' && /default-src 'none'/.test(g.headers.get('content-security-policy') || ''), 'nosniff + CSP default-src none');
  ok(Buffer.from(await g.arrayBuffer()).equals(png), '取回的字节和上传的一致');
  ok((await fetch(`${BASE}/api/photo/${'0'.repeat(24)}`)).status === 404, '不存在的照片 → 404');
  ok((await fetch(`${BASE}/api/photo/..%2f..%2fserver.js`)).status === 404, '路径注入 → 404');
  const ds = await U.Leo(`/api/o/${slug}`);
  const bd = (ds.desks || []).find(d => d.user && d.user.username === 'Bruce');
  ok(bd && bd.user.photo === h, '同事拿到的工位状态里带着 Bruce 的照片');
  const d1 = await raw('DELETE', '/api/me/photo', U.Bruce);
  ok(d1.status === 200 && d1.j.me.photo === null, '移除照片 → photo = null');
  const r2 = await raw('PUT', '/api/me/photo', U.Bruce, png, 'image/png');
  ok(r2.j.me.photo === h, '同一张照片 → 同一个地址（按内容哈希）');
  const lj = await raw('PUT', '/api/me/photo', U.Leo, await (async () => { const p = await page(null, '/'); const a = await p.evaluate(async () => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#E8B04A'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#7A4E2D'; x.beginPath(); x.arc(32, 26, 16, 0, 7); x.fill(); const bl = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9)); return [...new Uint8Array(await bl.arrayBuffer())]; }); await p.context().close(); return Buffer.from(a); })(), 'image/jpeg');
  ok(lj.status === 200 && lj.j.me.photo, 'Leo 上传 JPEG 照片');
  // 其他同事也换上照片（截图里多几张脸）
  const tint = ['#C9A0DC', '#8FC1E3', '#F4A6A6'];
  for (const [i, u] of ['Mia', '阿青', '周周'].entries()) {
    const p = await page(null, '/'); const a = await p.evaluate(async c0 => { const c = document.createElement('canvas'); c.width = 96; c.height = 96; const x = c.getContext('2d'); x.fillStyle = c0; x.fillRect(0, 0, 96, 96); x.fillStyle = '#F1CDB0'; x.beginPath(); x.arc(48, 46, 26, 0, 7); x.fill(); x.fillStyle = '#3B2A22'; x.beginPath(); x.arc(48, 36, 28, Math.PI, 0); x.fill(); x.fillStyle = '#222'; [38, 58].forEach(cx => { x.beginPath(); x.arc(cx, 48, 3, 0, 7); x.fill(); }); const bl = await new Promise(r => c.toBlob(r, 'image/webp', 0.85)); return [...new Uint8Array(await bl.arrayBuffer())]; }, tint[i]); await p.context().close();
    const r = await raw('PUT', '/api/me/photo', U[u], Buffer.from(a), 'image/webp'); ok(r.status === 200, `${u} 上传 WebP 照片`);
  }
}

console.log('2. 注册框显示真实的注册奖励');
{ const site = await (await fetch(BASE + '/api/site')).json();
  ok(site.signupPoints === 100, `/api/site signupPoints = ${site.signupPoints}`);
  const p = await page(null, '/'); await p.waitForSelector('[data-ac="login"], #landing, .ld-hero', { timeout: 8000 }).catch(() => {});
  await p.evaluate(() => { const b = [...document.querySelectorAll('button, a')].find(e => /注册/.test(e.textContent)); b && b.click(); }); await sleep(500);
  await p.evaluate(() => { const b = [...document.querySelectorAll('.modal button')].find(e => e.textContent.trim() === '注册'); b && b.click(); }); await sleep(400);
  const txt = await p.evaluate(() => (document.querySelector('.modal') || document.body).innerText);
  ok(/注册即送 100 积分/.test(txt), '未登录打开注册框：「注册即送 100 积分」');
  await p.screenshot({ path: OUT('lemon-register-100') }); await p.context().close(); }

console.log('3. 商店分类：没有「全部」，「宠物」在「我的」前面，「我的」最后；默认第一个真实分类');
{ const p = await page(U.Bruce, `/o/${slug}`); await p.waitForSelector('.person');
  // Bruce 先兑换一件装饰 + 添置一件设施；Leo 什么都不买
  const shop = (await U.Bruce(`/api/o/${slug}/shop`)).items;
  const pick = s => shop.find(i => i.slug === s);
  await U.Bruce(`/api/o/${slug}/shop/buy`, { itemId: pick('cactus').id });
  await U.Bruce(`/api/o/${slug}/shop/buy`, { itemId: pick('f_water').id });
  await p.evaluate(() => __app.load(false)); await sleep(400);
  await p.evaluate(() => __app.shopModal()); await p.waitForSelector('.goods .good');
  const cats = await p.$$eval('.cats button', a => a.map(b => b.dataset.cat));
  ok(!cats.includes('all') && cats[0] === 'facility' && cats[cats.length - 1] === 'mine' && cats[cats.length - 2] === 'pet', `分类：${cats.join(' / ')}`);
  ok(await p.$eval('.cats button.on', e => e.dataset.cat) === 'facility', '默认打开「公共设施」');
  await p.click('.cats [data-cat="mine"]'); await sleep(300);
  const mine = await p.$$eval('.goods .good .nm', a => a.map(e => e.textContent));
  ok(mine.length === 2 && mine.includes('小仙人掌') && mine.includes('饮水机'), `「我的」只有自己买的：${mine.join('、')}`);
  await p.screenshot({ path: OUT('lemon-shop-mine') });
  await p.context().close();
  const q = await page(U.Leo, `/o/${slug}`); await q.waitForSelector('.person');
  await q.evaluate(() => __app.shopModal('mine')); await q.waitForSelector('.goods');
  await sleep(300);
  ok(await q.$$eval('.goods .good', a => a.length) === 0 && /还没有兑换过/.test(await q.$eval('.goods', e => e.innerText)), 'Leo 的「我的」是空的（Bruce 添置的饮水机不算 Leo 的）');
  const fac = (await U.Leo(`/api/o/${slug}/shop`)).items.find(i => i.slug === 'f_water');
  ok(fac.owned && !fac.mine, '接口：饮水机对 Leo owned=true、mine=false');
  await q.context().close(); }

console.log('4. 宠物：商品 / 兑换 / 起名校验');
const pets = (await U.Bruce(`/api/o/${slug}/shop`)).items.filter(i => i.category === 'pet');
ok(pets.length === 12, `12 只宠物：${pets.map(i => `${i.name} ${i.price}`).join('、')}`);
ok(pets.every(i => i.price >= 80 && i.price <= 160), '价格在 80–160 积分（比桌面小摆件贵，和设施相当）');
const P = s => pets.find(i => i.slug === s);
const owners = [['Bruce', 'pet_corgi'], ['Leo', 'pet_cat'], ['Mia', 'pet_shiba'], ['阿青', 'pet_rabbit'], ['周周', 'pet_parrot']];
for (const [u, s] of owners) { const r = await U[u](`/api/o/${slug}/shop/buy`, { itemId: P(s).id }); ok(!r.error, `${u} 领养 ${s}${r.error ? '：' + r.error : ''}`); }
{ const nm = async (u, itemId, name) => { const r = await raw('POST', '/api/inventory/name', U[u], JSON.stringify({ itemId, name }), 'application/json'); return r; };
  let r = await nm('Leo', P('pet_corgi').id, '偷狗');
  ok(r.status === 400 && /还没有这只宠物/.test(r.j.error), '不能给别人的宠物起名');
  r = await nm('Bruce', P('cactus') ? P('cactus').id : 999, 'x');
  r = await nm('Bruce', P('pet_corgi').id, '这是一个超过十二个字的很长很长名字');
  ok(r.status === 400 && /1-12/.test(r.j.error), `太长 → 400「${r.j.error}」`);
  r = await nm('Bruce', P('pet_corgi').id, 'a\u202eb');
  ok(r.status === 400 && /不可见/.test(r.j.error), '不可见字符 → 400');
  r = await nm('Bruce', P('pet_corgi').id, '<b>x</b>');
  ok(r.status === 400, '尖括号等符号 → 400（和昵称同一套规则）');
  r = await nm('Bruce', P('pet_corgi').id, 'ＡＤＭＩＮ');
  ok(r.status === 400 && /管理员/.test(r.j.error), '冒充管理员 → 400');
  r = await nm('Bruce', P('pet_corgi').id, '  团子  ');
  ok(r.status === 200 && r.j.name === '团子', '「团子」→ 保存（去掉首尾空格）');
  r = await nm('Leo', P('pet_cat').id, 'Mochi');
  ok(r.status === 200, 'Leo 的猫叫 Mochi');
  const ds = await U.Mia(`/api/o/${slug}`);
  const pd = (ds.desks || []).map(d => d.user && (d.decor || []).find(x => x.category === 'pet')).filter(Boolean);
  ok(pd.length === 5 && pd.some(x => x.name === '团子' && x.slug === 'pet_corgi'), `工位状态带宠物（同事都看得到）：${pd.map(x => x.slug + (x.name ? '=' + x.name : '')).join(' ')}`);
  const mine = (await U.Bruce(`/api/o/${slug}/shop`)).items.filter(i => i.mine).map(i => i.slug);
  ok(mine.includes('pet_corgi'), '宠物出现在「我的」里');
}

console.log('5. 照片头像：裁剪弹窗 + 各个视角');
await U.Bruce(`/api/o/${slug}/settings`, { deskCount: 6, sceneId: 'n6-loft' }, 'PUT').catch(() => {});
{ await raw('DELETE', '/api/me/photo', U.Bruce);
  const p = await page(U.Bruce, `/o/${slug}`); await p.waitForSelector('.person');
  await p.evaluate(() => __app.avatarModal()); await p.waitForSelector('#phUp');
  await p.setInputFiles('#phFile', '/tmp/v6-photo.png');
  await p.waitForSelector('.crop-box canvas'); await p.waitForFunction(() => !document.querySelector('#cropOk').disabled);
  await p.$eval('.crop-zoom', e => { e.value = 150; e.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(200);
  await p.screenshot({ path: OUT('lemon-avatar-crop') });
  const up = p.waitForResponse(r => /\/api\/me\/photo$/.test(r.url()) && r.request().method() === 'PUT');
  await p.click('#cropOk'); const resp = await up;
  const ct = resp.request().headers()['content-type'];
  const sz = (await (await fetch(`${BASE}/api/photo/${(await resp.json()).me.photo}`)).arrayBuffer()).byteLength;
  ok(resp.status() === 200 && /image\/(webp|jpeg)/.test(ct), `浏览器压缩后上传：${ct} ${(sz / 1024).toFixed(1)} KB`);
  ok(sz > 500 && sz <= 40 * 1024, '大小 ≤ 40KB（256×256）');
  await sleep(800);
  const st = await p.evaluate(() => __app.state.me.photo);
  ok(/^[0-9a-f]{24}$/.test(st || ''), '前端 state.me.photo 已更新');
  await p.evaluate(() => __app.setClock('10:00')); await sleep(400);
  const imgs = await p.$$eval('#office image.ph', a => a.map(e => e.getAttribute('href')));
  ok(imgs.some(h => h === `/api/photo/${st}`), `俯视：坐着的人用照片当脸（${imgs.length} 处）`);
  ok(await p.$$eval('img[src^="/api/photo/"]', a => a.every(e => e.loading === 'lazy')), '列表里的照片 <img> 都是 loading=lazy');
  await p.screenshot({ path: OUT('lemon-avatar-iso') });
  await p.evaluate(() => __app.setClock('22:30')); await sleep(400); await p.screenshot({ path: OUT('lemon-avatar-night') });
  await p.context().close(); }
await U.Bruce(`/api/o/${slug}/settings`, { deskCount: 8, sceneId: 'f8-lemon' }, 'PUT');
{ const p = await page(U.Bruce, `/o/${slug}`); await p.waitForSelector('.person'); await p.evaluate(() => __app.setClock('10:00')); await sleep(400);
  ok(await p.evaluate(() => __app.state.office.sceneId === 'f8-lemon' && document.querySelector('#office image.ph') != null), '正面视角：照片头像');
  await p.screenshot({ path: OUT('lemon-avatar-front') });
  await U.Bruce('/api/me/prefs', { view: 'desk' }, 'PUT'); await p.reload(); await p.waitForSelector('#deskView .dk-scene'); await p.evaluate(() => __app.setClock('10:00')); await sleep(600);
  ok(await p.$$eval('#deskView image.ph', a => a.length) > 0, '桌面视角：对面的同事用照片当脸');
  await p.screenshot({ path: OUT('lemon-avatar-desk') });
  await U.Bruce('/api/me/prefs', { view: null }, 'PUT');
  await p.context().close(); }

console.log('6. 宠物：起名弹窗 + 办公室里走动（俯视 / 正面 / 桌面 / 夜间）');
await U.Bruce(`/api/o/${slug}/settings`, { deskCount: 6, sceneId: 'n6-loft' }, 'PUT');
{ const p = await page(U.Bruce, `/o/${slug}`); await p.waitForSelector('.person');
  ok(p.reqs.some(u => /\/js\/pets(\.[0-9a-f]{8})?\.js/.test(u)), '办公室里有宠物 → 按需下载 pets.js');
  await p.waitForFunction(() => document.querySelectorAll('#office .scene .pet').length === 5, null, { timeout: 8000 }).catch(() => {});
  ok(await p.$$eval('#office .scene .pet', a => a.length) === 5, '俯视：5 只宠物都在场景里（按深度插在家具之间）');
  await p.evaluate(() => __app.shopModal('pet')); await p.waitForSelector('.goods .good');
  ok(await p.$$eval('.goods .good', a => a.length) === 12, '「宠物」分类 12 只');
  await sleep(300); await p.screenshot({ path: OUT('lemon-shop-pets') });
  await p.click('[data-name]'); await p.waitForSelector('.ui-in');
  await p.fill('.ui-in', 'admin'); await p.click('[data-ui-ok]'); await sleep(500);
  const err = await p.$eval('.ui-err', e => e.textContent);
  ok(/管理员/.test(err) && await p.$('.ui-in'), `起名弹窗：服务器校验的错误留在弹窗里「${err}」`);
  ok(await p.$eval('.ui-in', e => e.maxLength) === 12, '输入框限制 12 个字');
  await p.fill('.ui-in', '团子'); await sleep(100); await p.screenshot({ path: OUT('lemon-pet-name') });
  await p.click('[data-ui-ok]'); await sleep(700);
  ok(!(await p.$('.ui-in')) && /团子/.test(await p.$eval('.goods', e => e.innerText)), '保存后弹窗关闭，卡片上显示「团子」');
  await p.keyboard.press('Escape'); await sleep(400);
  await p.evaluate(() => __app.setClock('10:00'));
  // 走动：一段时间内位置有变化；所有人看到的位置一样（同一时刻算出来的一样）
  const t1 = await p.evaluate(() => Pets.state().office.map(x => x.t)); await sleep(2500);
  const t2 = await p.evaluate(() => Pets.state().office.map(x => x.t));
  ok(t1.some((t, i) => t !== t2[i]), '宠物在走动（2.5 秒内位置变了）');
  const q = await page(U.Leo, `/o/${slug}`); await q.waitForSelector('.person'); await q.waitForFunction(() => window.Pets && Pets.count() === 5);
  const same = await Promise.all([p, q].map(x => x.evaluate(() => { const svg = document.querySelector('#office'), g = svg.__info.geo; return Pets.at(g, '1:1', 'pet_cat', 1.8e12); })));
  ok(JSON.stringify(same[0]) === JSON.stringify(same[1]), '两个浏览器在同一时刻算出同一个位置（不需要同步消息）');
  await q.context().close();
  // 悬停 / 点击：名字 · 主人
  const corgi = await p.$('#office .pet[data-slug="pet_corgi"]');
  // 直接把点击派发给柯基（宠物一直在走，按坐标点可能正好被另一只宠物挡住）
  await corgi.dispatchEvent('click'); await sleep(200);
  const tag = await p.$eval('#office .pet-tags', e => e.textContent);
  ok(/团子 · Bruce/.test(tag), `点击宠物显示「${tag.trim()}」`);
  await p.screenshot({ path: OUT('lemon-pets-iso') });
  // 鹦鹉飞飞停停：用测试钩子立刻起飞 / 落地（不等随机休息）
  await p.evaluate(() => Pets.nudge('pet_parrot', 'fly'));
  const tookOff = await p.waitForFunction(() => { const n = document.querySelector('#office .pet[data-slug="pet_parrot"]'); return n && n.dataset.mode === 'fly'; }, null, { timeout: 4000 }).then(() => true, () => false);
  ok(tookOff, '鹦鹉会从栖木上起飞');
  ok(await p.$eval('#office .pet[data-slug="pet_parrot"]', n => n.style.pointerEvents === 'none' && (n.parentNode.classList.contains('pet-air') || n.closest('.pet-air'))), '飞行时不挡工位点击，画在家具上面');
  const climbed = await p.waitForFunction(() => { const n = document.querySelector('#office .pet[data-slug="pet_parrot"]'); return n && n.dataset.mode === 'fly' && +n.dataset.z >= 1.2; }, null, { timeout: 4000 }).then(() => true, () => false);
  const zFly = await p.$eval('#office .pet[data-slug="pet_parrot"]', n => +n.dataset.z);
  ok(climbed && zFly >= 1.2, `飞行高度在桌面和人头上方（z=${zFly}）`);
  await p.evaluate(() => Pets.nudge('pet_parrot', 'perch'));
  const landed = await p.waitForFunction(() => { const n = document.querySelector('#office .pet[data-slug="pet_parrot"]'); return n && n.dataset.mode === 'perch'; }, null, { timeout: 4000 }).then(() => true, () => false);
  ok(landed, '鹦鹉会落回桌子 / 架子 / 墙沿歇一会儿');
  ok(await p.$eval('#office .pet[data-slug="pet_parrot"]', n => n.style.pointerEvents !== 'none'), '停下来以后还可以点它看名字');
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.evaluate(() => Pets.nudge('pet_parrot', 'fly'));
  await sleep(400);
  ok(await p.$eval('#office .pet[data-slug="pet_parrot"]', n => n.dataset.mode === 'perch'), '系统开了减少动态效果时鹦鹉一直停在栖木上');
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  // 标签页隐藏：停止刷新
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(300); const h1 = await p.evaluate(() => Pets.state().office.map(x => x.t).join()); await sleep(2500);
  const h2 = await p.evaluate(() => Pets.state().office.map(x => x.t).join());
  ok(h1 === h2, '标签页隐藏时宠物不刷新（不耗 CPU）');
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); }); await sleep(300);
  await p.evaluate(() => __app.setClock('22:30')); await sleep(1500);
  await corgi.click({ force: true }).catch(() => {}); await sleep(150);
  await p.screenshot({ path: OUT('lemon-pets-night') });
  await p.context().close(); }
await U.Bruce(`/api/o/${slug}/settings`, { deskCount: 8, sceneId: 'f8-lemon' }, 'PUT');
{ const p = await page(U.Bruce, `/o/${slug}`); await p.waitForSelector('.person'); await p.evaluate(() => __app.setClock('10:00'));
  await p.waitForFunction(() => document.querySelectorAll('#office .scene .pet').length === 5, null, { timeout: 8000 }).catch(() => {});
  ok(await p.$$eval('#office .scene .pet', a => a.length) === 5, '正面视角：5 只宠物');
  await sleep(1200); await p.screenshot({ path: OUT('lemon-pets-front') });
  await U.Bruce('/api/me/prefs', { view: 'desk' }, 'PUT'); await p.reload(); await p.waitForSelector('#deskView .dk-scene'); await p.evaluate(() => __app.setClock('10:00'));
  // 等到至少有一只宠物在视野里
  const seen = await p.waitForFunction(() => window.Pets && Pets.state().desk.some(x => x.shown), null, { timeout: 40000 }).then(() => true, () => false);
  ok(seen, '桌面视角：宠物走进视野时画出来（在相机后面 / 视野外就不画）');
  ok(await p.evaluate(() => [...document.querySelectorAll('#deskView .pet')].every(n => n.parentNode.classList.contains('dk-scene'))), '桌面视角：宠物插在场景里（被近处的家具挡住）');
  // 截图要等一只宠物真的露在外面（没被桌子挡住）：宠物中心点最上层就是宠物自己
  const vis = () => p.evaluate(() => [...document.querySelectorAll('#deskView .pet')].some(n => { const r = n.getBoundingClientRect(); if (r.width < 8) return false; const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return e && n.contains(e) && r.y > 80 && r.bottom < 570 && r.x > 20 && r.right < 1000; }));
  let seenV = false; for (let i = 0; i < 160 && !(seenV = await vis()); i++) await sleep(500);
  ok(seenV, '桌面视角：等到一只宠物从空地上走过、露在画面里');
  await p.screenshot({ path: OUT('lemon-pets-desk') });
  await p.evaluate(() => __app.setClock('22:30')); await sleep(600); await p.screenshot({ path: OUT('lemon-pets-desk-night') });
  await U.Bruce('/api/me/prefs', { view: null }, 'PUT');
  await p.context().close(); }

console.log('7. 英文界面');
{ await U.Bruce('/api/me/prefs', { lang: 'en' }, 'PUT');
  const p = await page(U.Bruce, `/o/${slug}`, { locale: 'en-US' }); await p.waitForSelector('.person');
  await p.evaluate(() => __app.shopModal('pet')); await p.waitForSelector('.goods .good'); await sleep(800);
  const tx = await p.$eval('.modal', e => e.innerText);
  const zh = (tx.match(/[\u4e00-\u9fff]+/g) || []).filter(s => s !== '团子');
  ok(zh.length === 0, `宠物分类英文界面没有漏翻的中文${zh.length ? '：' + zh.slice(0, 8).join(' ') : ''}`);
  await p.click('.cats [data-cat="mine"]'); await sleep(500);
  const tm = await p.$eval('.modal', e => e.innerText);
  const zm = (tm.match(/[\u4e00-\u9fff]+/g) || []).filter(s => s !== '团子');
  ok(zm.length === 0 && /Mine/.test(tm), `「我的」英文：Mine${zm.length ? '；漏翻：' + zm.slice(0, 8).join(' ') : ''}`);
  await p.keyboard.press('Escape'); await sleep(300);
  await p.evaluate(() => __app.avatarModal()); await p.waitForSelector('#phUp'); await sleep(500);
  const ta = await p.$eval('.modal', e => e.innerText), za = ta.match(/[\u4e00-\u9fff]+/g) || [];
  ok(za.length === 0, `头像弹窗英文${za.length ? '；漏翻：' + za.join(' ') : ''}`);
  await U.Bruce('/api/me/prefs', { lang: null }, 'PUT');
  await p.context().close(); }

await b.close();
console.log(fails ? `\n${fails} 项失败` : '\n全部通过');
process.exit(fails ? 1 : 0);
