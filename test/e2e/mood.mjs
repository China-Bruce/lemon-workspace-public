// v0.14 今日状态：左墙顶上的一条对话框（沿左墙斜度），全部 34 个房间 × 宽屏 / 窄屏 / 手机都放得下、不出画面、不被按钮挡住；
//   斜视才显示（正面 / 桌面视角不显示）；点开修改 / 清除；实时同步；悬停暂停滚动；减少动态效果时不滚动；旁观者只读；设置开关；英文；体验办公室
// 用法：DB_FILE=/tmp/x.db node server.js 后，node mood.mjs http://127.0.0.1:PORT （SHOT_DIR=/tmp/xx 时每个房间存一张图）
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed, client } from './seed.mjs';
const { BASE } = await testServer();
const SHOT = process.env.SHOT_DIR;
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = await seed(BASE), U = S.U, slug = S.o1.slug;
const reg = async u => { const c = client(BASE); await c('/api/register', { username: u, password: 'secret123', avatar: 'a3', agree: true, email: 'u' + Math.random().toString(36).slice(2, 10) + '@example.com' }); return c; };
await U.Bruce(`/api/o/${slug}/mood`, { text: '今天专注写代码 💻' }, 'PUT');
await U.Leo(`/api/o/${slug}/mood`, { text: '下午有空，随时找我 🙌' }, 'PUT');
await U['阿青'](`/api/o/${slug}/mood`, { text: '视觉稿 v2 冲刺中 🎨' }, 'PUT');

const b = await chromium.launch();
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
async function page(user, path, { vp = { width: 1440, height: 900 }, locale = 'zh-CN', reducedMotion = 'no-preference' } = {}) {
  const ctx = await b.newContext({ locale, viewport: vp, reducedMotion, deviceScaleFactor: vp.width < 600 ? 2 : 1, isMobile: vp.width < 600, hasTouch: vp.width < 600 });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('ckHint', '1'); } catch {} });
  await ctx.addCookies([cookieOf(user)]);
  const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; });
  await p.goto(BASE + path); await p.waitForSelector('#office .person, #office .desk', { state: 'attached' }); await sleep(800);
  return p;
}
const setView = async (p, v) => { await p.click(`#viewCtl [data-vc="${v}"]`); await sleep(v === 'desk' ? 900 : 500); };
// 对话框的位置：背景框（.mb-bg）四个角的屏幕坐标（滚动的字超出裁剪区，不能用整个 g 的 getBoundingClientRect）
const bar = p => p.evaluate(() => {
  const svg = document.querySelector('#office'), g = svg.querySelector('g.moodbar'), r = g && g.querySelector('.mb-bg');
  const out = { on: !!(g && g.dataset.on), view: svg.dataset.view || (svg.__info && svg.__info.view), scene: svg.__info && svg.__info.scene.id, mode: g && g.dataset.mode, editable: !!(g && g.classList.contains('editable')),
    tf: g && g.getAttribute('transform'), text: g ? [...g.querySelectorAll('.mb-t')].map(t => t.textContent).join(' ') : '', title: g && g.querySelector('title') ? g.querySelector('title').textContent : '' };
  if (!out.on || !r) return out;
  const m = r.getScreenCTM(), x = +r.getAttribute('x'), y = +r.getAttribute('y'), w = +r.getAttribute('width'), h = +r.getAttribute('height');
  const pts = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([a, c]) => new DOMPoint(a, c).matrixTransform(m));
  out.box = { left: Math.min(...pts.map(q => q.x)), right: Math.max(...pts.map(q => q.x)), top: Math.min(...pts.map(q => q.y)), bottom: Math.max(...pts.map(q => q.y)) };
  out.pts = pts.map(q => [q.x, q.y]);
  // 平行四边形和矩形是否相交（分离轴：矩形的两个轴 + 平行四边形的两条边的法线）
  const poly = [out.pts[0], out.pts[1], out.pts[3], out.pts[2]];
  const hit = el => { const q = el.getBoundingClientRect(); if (!q.width || !q.height || getComputedStyle(el).visibility === 'hidden') return false;
    const rp = [[q.left, q.top], [q.right, q.top], [q.right, q.bottom], [q.left, q.bottom]];
    const axes = [[1, 0], [0, 1], ...[0, 1].map(i => { const [a, c] = [poly[i], poly[i + 1]]; return [-(c[1] - a[1]), c[0] - a[0]]; })];
    return axes.every(([ax, ay]) => { const pa = poly.map(([u, v]) => u * ax + v * ay), pb = rp.map(([u, v]) => u * ax + v * ay); return Math.max(...pa) > Math.min(...pb) && Math.max(...pb) > Math.min(...pa); }); };
  out.hits = [...document.querySelectorAll('.topbar, #viewCtl, .zoom-ctl, #trialJoin')].filter(e => !e.hidden && hit(e)).map(e => e.id || e.className);
  const sr = svg.parentElement.getBoundingClientRect();
  out.inside = out.box.left >= Math.max(0, sr.left) - 1 && out.box.right <= Math.min(innerWidth, sr.right) + 1 && out.box.top >= Math.max(0, sr.top) - 1 && out.box.bottom <= innerHeight;
  out.px = +(Math.hypot(out.pts[2][0] - out.pts[0][0], out.pts[2][1] - out.pts[0][1])).toFixed(1); // 屏幕上框的高度（px）
  out.len = +(Math.hypot(out.pts[1][0] - out.pts[0][0], out.pts[1][1] - out.pts[0][1])).toFixed(0);
  return out;
});
// 对话框中心（框在动画里，Playwright 的「元素稳定」判断不适用，直接按坐标点）
const center = async p => { const x = await bar(p); return x.box ? [(x.box.left + x.box.right) / 2, (x.pts[0][1] + x.pts[3][1]) / 2] : [0, 0]; };
const clickBar = async p => { const [cx, cy] = await center(p); await p.mouse.click(cx, cy); };
const slant = tf => /^matrix\(0\.866\d*,-0\.5,0,1,/.test(tf || '');

console.log('全部房间 × 宽屏 / 窄屏 / 手机（斜视）');
const M = await reg('Moody'); const mo = (await M('/api/offices', { name: '状态房间测试', deskCount: 1 })).office;
await M(`/api/o/${mo.slug}/desks/1/claim`, {}); await M(`/api/o/${mo.slug}/mood`, { text: '把每个房间都看一遍 🧐' }, 'PUT');
const VPS = { wide: { width: 1440, height: 900 }, narrow: { width: 1024, height: 680 }, mobile: { width: 390, height: 844 } };
const P = {}; for (const [k, vp] of Object.entries(VPS)) { P[k] = await page(M, `/o/${mo.slug}`, { vp }); if (await P[k].$('#viewCtl [data-vc="iso"]')) await setView(P[k], 'iso'); }
const scenes = await P.wide.evaluate(() => Scenes.SCENES.map(s => ({ id: s.id, seats: s.seats })));
ok(scenes.length === 34, `共 ${scenes.length} 个房间`);
const bad = [];
for (const s of scenes) {
  const r = await M(`/api/o/${mo.slug}/settings`, { deskCount: s.seats, sceneId: s.id }, 'PUT');
  if (!r.office || r.office.sceneId !== s.id) { bad.push(s.id + ' 换不过去 ' + r.error); continue; }
  for (const [k, p] of Object.entries(P)) {
    await p.waitForFunction(id => { const i = document.querySelector('#office').__info; return i && i.scene.id === id; }, s.id, { timeout: 8000 }).catch(() => null);
    await sleep(250);
    if (await p.evaluate(() => document.querySelector('#office').__info.view !== 'iso')) { await setView(p, 'iso'); await sleep(200); }
    const x = await bar(p);
    const why = [];
    if (x.scene !== s.id) why.push('没切到');
    if (x.view !== 'iso') why.push('不是斜视 ' + x.view);
    if (!x.on) why.push('没显示');
    else {
      if (!slant(x.tf)) why.push('不是沿左墙的斜度 ' + x.tf);
      if (!x.inside) why.push('出了画面 ' + JSON.stringify(x.box));
      if (x.hits.length) why.push('被挡住 ' + x.hits.join(','));
      if (x.px < 18) why.push('太小 ' + x.px + 'px');
      if (x.len < 120 && !(k === 'mobile' && x.len >= 100)) why.push('太短 ' + x.len + 'px');
      if (!/Moody：把每个房间都看一遍/.test(x.text)) why.push('文字不对 ' + x.text);
    }
    if (why.length) bad.push(`${s.id} ${k}: ${why.join('；')}`);
    if (SHOT && (k === 'wide' || k === 'mobile')) await p.screenshot({ path: `${SHOT}/mood-${s.id}-${k}.png` });
  }
}
bad.forEach(x => console.log('    ', x));
ok(!bad.length, `34 个房间 × 3 种屏幕：对话框都显示、沿左墙斜度、不出画面、不被顶栏 / 视角按钮挡住、字够大（${bad.length} 处问题）`);
for (const p of Object.values(P)) await p.context().close();

console.log('办公室里：显示 / 修改 / 实时 / 悬停暂停');
const A = await page(U.Bruce, `/o/${slug}`), L = await page(U.Leo, `/o/${slug}`);
if (await A.$('#viewCtl [data-vc="iso"]')) await setView(A, 'iso');
let x = await bar(A);
ok(x.on && slant(x.tf) && x.editable && /Bruce：今天专注写代码 💻/.test(x.text) && /Leo：下午有空/.test(x.text) && /阿青：视觉稿/.test(x.text), '三个人的状态排成一行「昵称：内容」，沿左墙斜度');
ok(x.mode === 'marquee', '放不下时滚动（' + x.mode + '）');
ok(await A.evaluate(() => document.querySelector('g.moodbar').getAttribute('translate') === 'no'), '大家写的话不让界面翻译去翻');
ok(/点击修改我的/.test(x.title), '提示：点击修改我的');
{ const [cx, cy] = await center(A); await A.mouse.move(cx, cy); } await sleep(200);
ok(await A.evaluate(() => document.querySelector('g.moodbar').__anim.playState === 'paused'), '鼠标放上去暂停滚动');
await A.mouse.move(5, 880); await sleep(200);
ok(await A.evaluate(() => document.querySelector('g.moodbar').__anim.playState === 'running'), '移开继续滚');
const t0 = await A.evaluate(() => document.querySelector('g.moodbar').__anim.currentTime);
await A.evaluate(() => __app.load && __app.load()); await sleep(600);
ok(await A.evaluate(t => { const a = document.querySelector('g.moodbar').__anim; return a && a.currentTime >= t; }, t0), '办公室重新画之后接着滚，不从头开始');
await clickBar(A);
await A.waitForSelector('#mdTx', { timeout: 3000 });
ok(await A.$eval('#mdTx', e => e.value === '今天专注写代码 💻'), '点开：输入框里是自己现在的');
ok(!!(await A.$('#mdClr')), '有「清除」');
await A.fill('#mdTx', '一二三四五六七八九十一二三四五六七八九十多');
ok(await A.$eval('#mdN', e => e.classList.contains('over') && /21 \/ 20/.test(e.textContent)), '超过 20 字：计数变红');
await A.click('#mdGo'); await sleep(400);
ok(/最多 20 个字/.test(await A.textContent('#mdErr')), '保存不了，提示原因');
await A.fill('#mdTx', '在家办公 🏠'); await A.press('#mdTx', 'Enter'); await sleep(500);
ok(!(await A.$('#mdTx')) && /今日状态已更新/.test(await A.textContent('#toast')), '回车保存，提示已更新');
ok(/Bruce：在家办公 🏠/.test((await bar(A)).text), '自己的对话框里马上变了');
await sleep(800);
ok(/Bruce：在家办公 🏠/.test((await bar(L)).text), '别人那里实时变了');
await sleep(600);
await clickBar(A); await A.waitForSelector('#mdClr'); await A.click('#mdClr'); await sleep(500);
ok(/今日状态已清除/.test(await A.textContent('#toast')) && !/Bruce：/.test((await bar(A)).text), '清除');
await sleep(800); ok(!/Bruce：/.test((await bar(L)).text), '别人那里也没了');

console.log('正面 / 桌面视角');
await setView(A, 'front'); ok(!(await bar(A)).on, '正面视角不显示（后墙上方没有地方）');
await setView(A, 'desk'); ok(!(await bar(A)).on || await A.evaluate(() => getComputedStyle(document.querySelector('#office')).visibility === 'hidden'), '桌面视角不显示');
await setView(A, 'iso'); ok((await bar(A)).on, '回到斜视又显示');

console.log('减少动态效果');
const R = await page(U.Leo, `/o/${slug}`, { reducedMotion: 'reduce' });
x = await bar(R); ok(x.on && x.mode !== 'marquee' && !(await R.evaluate(() => document.querySelector('g.moodbar').__anim)), '不滚动（' + x.mode + '，几秒换一条）');
const first = x.text; await sleep(5300); ok((await bar(R)).text !== first, '5 秒后换下一条');
await R.context().close();

console.log('旁观者只读');
await U.Bruce(`/api/o/${slug}/settings`, { scenePublic: true }, 'PUT');
const V = await page(U['老K'], `/o/${slug}`);
x = await bar(V); ok(x.on && !x.editable && x.title === '今日状态', '旁观者能看到，不能点');
await clickBar(V); await sleep(300);
ok(!(await V.$('#mdTx')), '点了也不会打开修改框');
await V.context().close();
await U.Bruce(`/api/o/${slug}/settings`, { scenePublic: false }, 'PUT');

console.log('手机');
const Mo = await page(U.Leo, `/o/${slug}`, { vp: { width: 390, height: 844 } });
x = await bar(Mo); ok(x.on && x.inside && !x.hits.length && x.px >= 18, `手机上显示、不被左上角的视角按钮挡住（框高 ${x.px}px，长 ${x.len}px）`);
{ const [cx, cy] = await center(Mo); await Mo.touchscreen.tap(cx, cy); }
ok(!!(await Mo.waitForSelector('#mdTx', { timeout: 3000 }).catch(() => null)), '手机上点一下打开修改框');
await Mo.context().close();

console.log('设置开关');
await A.evaluate(() => __app.officeSettings()); await A.waitForSelector('#osMoods', { state: 'attached' });
ok(await A.$eval('#osMoods', e => e.checked), '设置里「展示今日状态」默认开');
await A.$eval('#osMoods', e => { e.checked = false; });
await A.click('#osSave'); await sleep(1200);
ok(!(await bar(A)).on, '关掉后自己这里不显示');
await sleep(600); ok(!(await bar(L)).on, '别人那里也不显示了');
await U.Bruce(`/api/o/${slug}/settings`, { showMoods: true }, 'PUT'); await sleep(1500);
ok((await bar(L)).on, '重新打开后又显示');
await A.context().close(); await L.context().close();

console.log('英文');
const E = await page(U.Leo, `/o/${slug}`, { locale: 'en-US' });
x = await bar(E); ok(x.on && /Leo: 下午有空/.test(x.text) && x.title === "Today's mood · click to edit mine", '英文界面：「昵称: 内容」，提示是英文，内容原样');
await clickBar(E); await E.waitForSelector('#mdTx');
ok(/Today's mood/.test(await E.textContent('.modal h3')) && /Clear/.test(await E.textContent('.modal')) && await E.$eval('#mdTx', e => /^e\.g\./.test(e.placeholder)), '修改框是英文');
await E.context().close();

console.log('体验办公室');
const N = await reg('Newbie'); const Tp = await page(N, '/o/trial');
x = await bar(Tp); ok(x.on && x.editable && x.text.split('：').length >= 3 && !x.hits.length, '示例同事的状态在左墙上，新人可以点');
await clickBar(Tp); await Tp.waitForSelector('#mdTx');
await Tp.fill('#mdTx', '第一天来体验 👋'); await Tp.click('#mdGo'); await sleep(500);
ok(/Newbie：第一天来体验 👋/.test((await bar(Tp)).text), '新人写了自己的');
if (SHOT) await Tp.screenshot({ path: `${SHOT}/mood-trial.png` });
await Tp.context().close();

await b.close();
console.log(fails ? `\n✗ ${fails} 项失败` : '\nmood e2e 全部通过');
process.exit(fails ? 1 : 0);
