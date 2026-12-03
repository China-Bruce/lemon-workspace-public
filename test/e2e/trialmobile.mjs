// v0.16 回归：手机上体验办公室的「创建办公室」提示条不再压住房间
// 竖屏 / 小屏 / 横屏下：提示条在底部、整条在屏幕里，不压工位和人物、不压左上角视角控件、不压「可以加入的办公室」小卡片和图例；
// 「创建办公室」看得到、点得到（点了弹出创建窗口）；矮屏欢迎语默认收起，点「?」展开后按钮仍然可点；桌面布局不变（顶部居中）。
// 用法：DB_FILE=/tmp/x.db node server.js 后（全新数据库），node trialmobile.mjs http://127.0.0.1:PORT（可选 SHOT_DIR=目录 截图）
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed } from './seed.mjs';
const { BASE } = await testServer();
const SHOT = process.env.SHOT_DIR;
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = await seed(BASE);
// 两个办公室允许陌生人加入 → 体验办公室里有「可以加入的办公室」卡片
await S.U.Bruce(`/api/o/${S.o1.slug}/settings`, { openJoin: true }, 'PUT');
await S.U['老K'](`/api/o/${S.o2.slug}/settings`, { openJoin: true }, 'PUT');
const b = await chromium.launch();

// 注册一个新人（进 /o/trial）
let cookies;
{
  const c = await b.newContext({ locale: 'zh-CN', viewport: { width: 390, height: 844 } });
  await c.addInitScript(() => { try { sessionStorage.setItem('ckHint', '1'); } catch {} });
  const p = await c.newPage();
  await p.goto(BASE + '/'); await p.click('[data-l="register"]'); await p.waitForSelector('#authForm input[name=email]');
  await p.fill('#authForm input[name=username]', '手机新人'); await p.fill('#authForm input[name=password]', 'secret123');
  await p.fill('#authForm input[name=email]', 'tm' + Date.now() + '@example.com');
  await p.click('#agree'); await p.click('#authForm button[type=submit]');
  await p.waitForURL('**/o/trial', { timeout: 10000 }).catch(() => {});
  ok(p.url().endsWith('/o/trial'), '注册后进入体验办公室');
  cookies = await c.cookies(); await c.close();
}

const geo = p => p.evaluate(() => {
  const R = e => { if (!e) return null; const r = e.getBoundingClientRect(); return r.width && r.height ? { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height } : null; };
  const all = s => [...document.querySelectorAll(s)].map(R).filter(Boolean);
  const vis = e => { for (let x = e; x && x.nodeType === 1; x = x.parentElement) { const cs = getComputedStyle(x); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return false; } return true; };
  // 房间的核心内容：工位 + 人物（裁到视口里）
  const core = [...all('#office [data-desk]'), ...all('.person')];
  const u = core.reduce((a, r) => ({ l: Math.min(a.l, r.l), t: Math.min(a.t, r.t), r: Math.max(a.r, r.r), b: Math.max(a.b, r.b) }), { l: 1e9, t: 1e9, r: -1e9, b: -1e9 });
  const btn = document.querySelector('#trialBar [data-t=create]');
  let hit = false, br = null;
  if (btn && vis(btn)) { br = R(btn); const el = document.elementFromPoint(br.l + br.w / 2, br.t + br.h / 2); hit = !!el && (el === btn || btn.contains(el)); }
  const row = document.querySelector('#trialBar .tb-row');
  return { W: innerWidth, H: innerHeight, core: u, n: core.length, persons: all('.person'), desks: all('#office [data-desk]'),
    bar: R(document.getElementById('trialBar')), barTop: getComputedStyle(document.getElementById('trialBar')).top,
    join: R(document.getElementById('trialJoin')), joinMin: !!document.querySelector('#trialJoin.min'),
    view: R(document.querySelector('.view-ctl')), legend: R(document.querySelector('.legend')), mood: R(document.querySelector('#office .moodbar .mb-bg')),
    btn: br, hit, open: document.getElementById('trialBar').classList.contains('open'),
    nameShown: (() => { const n = document.querySelector('#trialBar .tb-name'); return !!n && vis(n); })(),
    rowOverflow: row ? row.scrollWidth - row.clientWidth : 0 };
});
const inter = (a, c, pad = 0) => !!(a && c) && a.l < c.r - pad && c.l < a.r - pad && a.t < c.b - pad && c.t < a.b - pad;
const anyHit = (a, list) => list.some(r => inter(a, r));
const inView = (r, g) => r && r.l >= -0.5 && r.t >= -0.5 && r.r <= g.W + 0.5 && r.b <= g.H + 0.5;

async function page(w, h, locale = 'zh-CN', pre = {}) {
  const c = await b.newContext({ locale, viewport: { width: w, height: h }, isMobile: w <= 1000, hasTouch: w <= 1000 });
  await c.addCookies(cookies);
  await c.addInitScript(o => { try { sessionStorage.setItem('ckHint', '1'); for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); } catch {} }, pre);
  const p = await c.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; });
  await p.goto(BASE + '/o/trial'); await p.waitForSelector('#trialBar [data-t=create]'); await p.waitForSelector('.person');
  await p.waitForSelector('#trialJoin', { timeout: 6000 }).catch(() => {});
  await sleep(1200); p.c = c; return p;
}

const MOBILE = [[375, 667], [390, 844], [360, 740], [320, 568], [667, 375], [740, 360], [844, 390]];
for (const [w, h] of MOBILE) for (const locale of (w === 320 || w === 844 ? ['zh-CN', 'en-US'] : ['zh-CN'])) {
  const tag = `${w}x${h}${locale === 'en-US' ? ' en' : ''}`;
  console.log(tag);
  const p = await page(w, h, locale);
  let g = await geo(p);
  const tall = w <= 760 ? h >= 720 : h > 500;
  ok(g.n >= 6 && g.core.b > g.core.t, `${tag}：量到工位 / 人物 ${g.n} 个`);
  ok(g.open === tall, `${tag}：欢迎语${tall ? '默认展开' : '矮屏默认收起'}`);
  ok(inView(g.bar, g), `${tag}：提示条整条在屏幕里 ${JSON.stringify(g.bar && [g.bar.l, g.bar.t, g.bar.r, g.bar.b].map(Math.round))}`);
  ok(g.bar && g.bar.t >= g.H / 2, `${tag}：提示条在下半屏（top ${g.bar && Math.round(g.bar.t)}）`);
  ok(!inter(g.bar, g.core) && !anyHit(g.bar, g.persons) && !anyHit(g.bar, g.desks), `${tag}：提示条不压工位和人物`);
  ok(!inter(g.bar, g.view), `${tag}：提示条不压视角控件`);
  ok(!inter(g.bar, g.mood), `${tag}：提示条不压今日状态气泡`);
  ok(g.join && g.joinMin, `${tag}：「可以加入的办公室」默认收起成小按钮`);
  ok(!inter(g.join, g.bar) && !inter(g.join, g.core) && !inter(g.join, g.view) && inView(g.join, g), `${tag}：小卡片在屏幕里，不压提示条 / 房间 / 视角控件`);
  if (!g.open) ok(!inter(g.bar, g.legend) && !inter(g.join, g.legend), `${tag}：不压图例`);
  ok(g.rowOverflow <= 1, `${tag}：按钮行没有溢出（${g.rowOverflow}）`);
  ok(g.btn && g.hit && inView(g.btn, g) && g.btn.h >= 32, `${tag}：「创建办公室」看得到、点得到（高 ${g.btn && Math.round(g.btn.h)}）`);
  if (SHOT) await p.screenshot({ path: `${SHOT}/trialmobile-${w}x${h}-${locale}.png` });
  // 点「?」切换欢迎语：按钮仍在屏幕里可点
  await p.click('#trialBar [data-t=tip]'); await sleep(300);
  g = await geo(p);
  ok(g.open === !tall && inView(g.bar, g) && g.hit && inView(g.btn, g), `${tag}：点「?」${tall ? '收起' : '展开'}欢迎语后按钮仍可点`);
  if (g.open) ok(await p.$eval('#trialBar .tb-w', e => e.getBoundingClientRect().bottom <= document.querySelector('#trialBar .tb-row').getBoundingClientRect().top + 1), `${tag}：欢迎语在按钮上方`);
  if (SHOT && g.open) await p.screenshot({ path: `${SHOT}/trialmobile-${w}x${h}-${locale}-tip.png` });
  // 真的点一下「创建办公室」
  await p.tap('#trialBar [data-t=create]');
  ok(await p.waitForSelector('.modal #coGo', { timeout: 4000 }).then(() => true, () => false), `${tag}：点「创建办公室」弹出创建窗口`);
  await p.c.close();
}

console.log('桌面不变');
for (const [w, h] of [[1440, 900], [1280, 800]]) {
  const p = await page(w, h);
  const g = await geo(p);
  ok(g.barTop === '72px' && g.bar && Math.abs((g.bar.l + g.bar.r) / 2 - w / 2) <= 1, `${w}x${h}：提示条仍在顶部居中（top ${g.barTop}）`);
  ok(g.nameShown && g.open, `${w}x${h}：显示办公室名，第一次进来欢迎语展开`);
  ok(g.join && !g.joinMin, `${w}x${h}：「可以加入的办公室」默认展开`);
  ok(g.hit, `${w}x${h}：「创建办公室」可点`);
  await p.c.close();
}
// 关过欢迎语的老用户，矮屏点「?」展开后再刷新：还是按矮屏默认收起（不会一进来就压住房间）
{
  const p = await page(375, 667, 'zh-CN', { lw_trial_tip: '1' });
  await p.click('#trialBar [data-t=tip]'); await sleep(200);
  await p.reload(); await p.waitForSelector('#trialBar [data-t=create]'); await sleep(500);
  ok(!(await p.$eval('#trialBar', e => e.classList.contains('open'))), '375x667：刷新后欢迎语仍默认收起');
  await p.c.close();
}
await b.close();
console.log(fails ? `\n${fails} 项失败` : '\ntrialmobile 全部通过');
process.exit(fails ? 1 : 0);
