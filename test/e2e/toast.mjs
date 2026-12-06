// 底部提示条不能压住语音栏：加入语音后的提示、其他提示（比如没工位点「桌面」），桌面 / 手机、中英文、斜视 / 正面 / 桌面三种视角都要浮在语音栏上方并留出空隙
// 用法：node toast.mjs http://127.0.0.1:PORT [截图路径]   （全新的临时数据库；假音频设备）
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed } from './seed.mjs';
const { BASE } = await testServer({ dbArg: false });
const SHOT = process.argv[3];
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = await seed(BASE);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
const DESK = { width: 1280, height: 800 }, MOB = { width: 390, height: 844 };
// 提示条完全显示（过渡结束）后，量提示条和语音栏的位置
const rects = (p, re = '') => p.evaluate(async re => {
  const t = document.querySelector('#toast'), want = re && new RegExp(re, 'i');
  await new Promise(r => { const f = () => t.classList.contains('show') && (!want || want.test(t.textContent)) ? r() : requestAnimationFrame(f); f(); });
  await new Promise(r => setTimeout(r, 400));
  const a = t.getBoundingClientRect(), d = document.querySelector('#voiceDock'), v = d.getBoundingClientRect();
  return { text: t.textContent, t: { top: a.top, bottom: a.bottom, left: a.left, right: a.right }, v: { top: v.top, bottom: v.bottom, left: v.left, right: v.right, h: v.height }, vh: innerHeight };
}, re);
const hide = p => p.evaluate(() => { document.querySelector('#toast').classList.remove('show'); });
const overlap = (a, c) => !(a.bottom <= c.top || c.bottom <= a.top || a.right <= c.left || c.right <= a.left);
function check(r, label) {
  const gap = r.v.top - r.t.bottom;
  ok(r.v.h > 0 && !overlap(r.t, r.v) && gap >= 8 && r.t.top >= 0, `${label}：「${r.text.slice(0, 18)}…」在语音栏上方，空隙 ${gap.toFixed(0)}px`);
}
let shot = false;
for (const [vpName, vp] of [['桌面 1280', DESK], ['手机 390', MOB]]) for (const locale of ['zh-CN', 'en-US']) {
  console.log(`${vpName} · ${locale}`);
  const ctx = await b.newContext({ locale, viewport: vp, permissions: ['microphone'], isMobile: vp === MOB, hasTouch: vp === MOB });
  await ctx.addCookies([cookieOf(S.U.Bruce)]);
  const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; });
  await p.goto(`${BASE}/o/${S.o1.slug}`); await p.waitForSelector('#vJoin');
  for (const view of ['iso', 'front', 'desk']) {
    await p.click(`[data-vc="${view}"]`); await p.waitForFunction(v => document.querySelector(`[data-vc="${v}"].on`), view); await hide(p); await sleep(view === 'iso' ? 3000 : 300); // 斜视是第一个：先等进页面时的「领积分」提示过去
    await p.click('#vJoin'); await p.waitForFunction(() => Voice.snapshot().joined && Voice.snapshot().mic !== 'pending', null, { timeout: 8000 });
    const r = await rects(p, '语音|voice'); check(r, `${view} 加入语音`);
    if (!shot && SHOT && vp === DESK && locale === 'zh-CN') { await p.screenshot({ path: SHOT }); shot = true; }
    await p.evaluate(() => Voice.leave()); await p.waitForFunction(() => !Voice.snapshot().joined); await hide(p); await sleep(300);
  }
  // 语音栏不可见（比如没有场景）时，提示条回到 CSS 里的默认位置
  // v0.27：提示条还会避开右下角的「视角 / 缩放」按钮，所以这里连它们一起藏起来，只测「语音栏不可见 → 默认位置」
  const def = await p.evaluate(async () => { const d = document.querySelector('#voiceDock'), ctl = ['#viewCtl', '#zoomCtl'].map(s => document.querySelector(s)), was = ctl.map(c => c.hidden); d.hidden = true; ctl.forEach(c => { c.hidden = true; }); document.querySelector('#toast').classList.add('show'); dispatchEvent(new Event('resize')); await new Promise(r => setTimeout(r, 50)); const v = document.querySelector('#toast').style.bottom; d.hidden = false; ctl.forEach((c, i) => { c.hidden = was[i]; }); dispatchEvent(new Event('resize')); return v; });
  ok(def === '', '语音栏不可见时提示条回到默认位置');
  // v0.27：提示条横向碰到「视角 / 缩放」按钮时往上抬，不压在按钮上（语音栏藏起来，单看这组按钮）
  const vc = await p.evaluate(async () => { const t = document.querySelector('#toast'), d = document.querySelector('#voiceDock'); d.hidden = true; t.textContent = '这是一条很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长很长的提示，用来碰到右下角的按钮'; t.classList.add('show'); dispatchEvent(new Event('resize')); await new Promise(r => setTimeout(r, 450)); const a = t.getBoundingClientRect(), hit = ['#viewCtl', '#zoomCtl'].map(s => document.querySelector(s)).filter(c => c && c.getClientRects().length).some(c => { const r = c.getBoundingClientRect(); return !(a.bottom <= r.top || r.bottom <= a.top || a.right <= r.left || r.right <= a.left); }); t.classList.remove('show'); d.hidden = false; dispatchEvent(new Event('resize')); return hit; });
  ok(vc === false, '提示条不压住右下角的视角 / 缩放按钮');
  // 别的提示：在没有工位的办公室点「桌面」
  await p.goto(`${BASE}/o/${S.o2.slug}`); await p.waitForSelector('#vJoin');
  await p.click('#vJoin'); await p.waitForFunction(() => Voice.snapshot().joined && Voice.snapshot().mic !== 'pending', null, { timeout: 8000 });
  await sleep(2600); // 等「已加入语音」的提示消失
  await p.click('[data-vc="desk"]', { force: true });
  check(await rects(p), '其他提示（没工位点桌面）');
  await p.evaluate(() => Voice.leave()); await ctx.close();
}
await b.close();
console.log(fails ? `\n✗ ${fails} 项失败` : '\n全部通过');
process.exit(fails ? 1 : 0);
