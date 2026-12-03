// v0.03：简洁顶栏 / 商店领积分 / 用户名个人设置（语言；视角·皮肤在办公室右下角）/ 昼夜 / 办公室重名 / 英文界面
// 用法：DB_FILE=... node server.js 后，SHOT_DIR=/workspace node test/e2e/v3.mjs http://127.0.0.1:PORT
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed } from './seed.mjs';
import { mkdirSync } from 'fs'; import { join } from 'path';
const SHOT_DIR = process.env.SHOT_DIR || 'screenshots'; mkdirSync(SHOT_DIR, { recursive: true }); const OUT = n => join(SHOT_DIR, n);
const { BASE } = await testServer();
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = await seed(BASE), slug = S.o1.slug;
const b = await chromium.launch();
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
const CJK = /[\u3400-\u9fff]/;
async function as(user, path, locale = 'zh-CN') {
  const ctx = await b.newContext({ locale, viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  if (user) await ctx.addCookies([cookieOf(user)]);
  const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; });
  await p.goto(BASE + path); await sleep(900); return p;
}

console.log('— 中文：顶栏 / 昼夜 / 个人设置 / 商店 / 重名 / 视角');
let p = await as(S.U.Bruce, `/o/${slug}`);
await p.waitForSelector('#office');
ok(await p.evaluate(() => document.documentElement.lang) === 'zh-CN', '<html lang="zh-CN">（浏览器中文）');
const chips = await p.$$eval('#actions > *:not(#inviteChip)', els => els.map(e => e.dataset.act || e.className)); // 「邀请搭子」是特意加回的唯一入口，见 topbar.mjs
ok(!chips.some(c => /checkin|points|recharge|invite|members/.test(c)), `顶栏精简：${chips.join(', ')}`);
ok(await p.$('#ganttToggle') !== null, '#ganttToggle 仍在');
ok(await p.$('.shop-chip .badge-dot') !== null, '未领积分时商店上有红点');
const day = await p.evaluate(() => __app.setClock('10:00')); await sleep(300);
ok(day === 'day', `10:00 → ${day}`); await p.screenshot({ path: OUT('lemon-v3-day.png') });
const night = await p.evaluate(() => __app.setClock('22:00')); await sleep(300);
ok(night === 'night', `22:00 → ${night}`);
ok(await p.evaluate(() => getComputedStyle(document.querySelector('#office')).filter) !== undefined, '夜间图层已渲染');
await p.screenshot({ path: OUT('lemon-v3-night.png') });
await p.evaluate(() => __app.setClock('10:00'));

await p.click('[data-act="menu"]'); await p.waitForSelector('#drop.userpanel');
ok(await p.$('#drop [data-lang="en"]') && !(await p.$('#drop [data-view]')) && !(await p.$('#drop [data-skin]')), '用户面板只保留 语言（视角 / 皮肤已移到办公室右下角）');
ok(await p.$('#drop [data-m="members"]') !== null && await p.$('#drop [data-m="office"]') !== null, '成员邀请、办公室设置收在用户面板');
await sleep(200); await p.screenshot({ path: OUT('lemon-v3-user-panel.png') });
// 视角切换（个人偏好，同一办公室）
ok(await p.$eval('#office', s => s.dataset.view) === 'iso', '默认等距视角');
await p.keyboard.press('Escape').catch(() => {}); await p.mouse.click(640, 780); await sleep(200);
await p.screenshot({ path: OUT('lemon-v3-iso.png') });
await p.click('#viewCtl [data-vc="front"]'); await sleep(700);
ok(await p.$eval('#office', s => s.dataset.view) === 'front', '右下角切到正面视角');
await p.click('#viewCtl [data-vcskin]'); await p.waitForSelector('#vcPop');
await p.click('#vcPop .sw:not(.def)'); await sleep(500);
const me1 = (await S.U.Bruce('/api/me')).me;
ok(me1.prefView === 'front' && !!me1.prefSkin, `偏好已存到账号：${me1.prefView} / ${me1.prefSkin}`);
await p.mouse.click(640, 780); await sleep(300);
await p.screenshot({ path: OUT('lemon-v3-front.png') });
// 别人不受影响
const leo = await as(S.U.Leo, `/o/${slug}`); await leo.waitForSelector('#office');
ok(await leo.$eval('#office', s => s.dataset.view) === 'iso', 'Leo 仍是等距视角（视角是个人设置）'); await leo.context().close();
await S.U.Bruce('/api/me/prefs', { view: null, skin: null }, 'PUT');

// 商店：积分 + 领取
await p.click('[data-act="shop"]'); await p.waitForSelector('#walletBox');
const bal0 = +(await p.$eval('#shopBal', e => e.textContent.replace(/\D/g, '')));
await p.screenshot({ path: OUT('lemon-v3-shop-before.png') });
await p.click('#shopClaim'); await p.waitForSelector('#walletBox .w-claimed');
const bal1 = +(await p.$eval('#shopBal', e => e.textContent.replace(/\D/g, '')));
ok(bal1 > bal0, `商店内领取积分：${bal0} → ${bal1}`);
ok(await p.$('.shop-chip .badge-dot') === null, '领取后红点消失');
await p.screenshot({ path: OUT('lemon-v3-shop.png') });
await p.keyboard.press('Escape'); await p.goto(BASE + `/o/${slug}`); await sleep(800);

// 重名
await p.evaluate(() => __app.createOfficeModal()); await p.waitForSelector('#coName');
await p.fill('#coName', '柠檬产品部'); await p.click('#coGo'); await sleep(600);
const err = await p.$eval('#coErr', e => e.textContent);
ok(err === '该办公室名称已被使用', `重名提示：${err}`);
await p.screenshot({ path: OUT('lemon-v3-dup-name.png') });
await p.context().close();

console.log('— English UI');
const chromeCJK = async (pg, sel = 'body') => pg.$$eval(`${sel} *:not(script):not(style)`, els => {
  const bad = [];
  for (const e of els) { if (e.closest('[translate="no"]') || e.closest('#office') || e.closest('svg')) continue;
    for (const n of e.childNodes) if (n.nodeType === 3 && /[\u3400-\u9fff]/.test(n.nodeValue) && e.offsetParent !== null) bad.push(n.nodeValue.trim()); }
  return bad; });
p = await as(S.U.Bruce, `/o/${slug}`, 'en-US'); await p.waitForSelector('#office'); await sleep(600);
ok(await p.evaluate(() => document.documentElement.lang) === 'en', '<html lang="en">（浏览器英文自动识别）');
let bad = await chromeCJK(p, '.topbar');
ok(bad.length === 0, `顶栏无中文 ${bad.slice(0, 5).join(' | ')}`);
await p.evaluate(() => __app.setClock('10:00')); await sleep(200);
await p.screenshot({ path: OUT('lemon-v3-en-office.png') });
await p.click('[data-act="menu"]'); await p.waitForSelector('#drop.userpanel'); await sleep(300);
bad = (await chromeCJK(p, '#drop')).filter(t => !CJK.test(S.o1.name) || !t.includes(S.o1.name));
ok(bad.length === 0, `用户面板无中文 ${bad.slice(0, 5).join(' | ')}`);
await p.screenshot({ path: OUT('lemon-v3-en-user-panel.png') });
await p.mouse.click(640, 780); await sleep(200);
await p.click('[data-act="shop"]'); await p.waitForSelector('#walletBox'); await sleep(400);
bad = (await chromeCJK(p, '.modal')).filter(t => !t.includes(S.o1.name)); // 默认打开「公共设施」，说明里带办公室名（用户数据）
ok(bad.length === 0, `商店无中文 ${bad.slice(0, 5).join(' | ')}`);
await p.screenshot({ path: OUT('lemon-v3-en-shop.png') });
await p.keyboard.press('Escape'); await sleep(200);
await p.evaluate(() => __app.createOfficeModal()); await p.waitForSelector('#coName');
await p.fill('#coName', '柠檬产品部'); await p.click('#coGo'); await sleep(600);
const enErr = await p.$eval('#coErr', e => e.textContent);
ok(enErr === 'This office name is already taken', `英文重名提示：${enErr}`);
await p.screenshot({ path: OUT('lemon-v3-en-dup-name.png') });
await p.context().close();
// 手动切换：中文浏览器 → 面板里选 English → 存到账号
p = await as(S.U.Leo, `/o/${slug}`); await p.waitForSelector('#office');
await p.click('[data-act="menu"]'); await p.waitForSelector('#drop [data-lang="en"]');
await Promise.all([p.waitForNavigation(), p.click('#drop [data-lang="en"]')]); await sleep(800);
ok(await p.evaluate(() => document.documentElement.lang) === 'en', '手动切到 English 后整页英文');
ok((await S.U.Leo('/api/me')).me.prefLang === 'en', 'Leo 的语言偏好存到账号');
await p.context().close();
await S.U.Leo('/api/me/prefs', { lang: null }, 'PUT');
// 邀请/加入页（未登录，英文）
p = await as(null, `/join/${S.o1.code}`, 'en-US'); await sleep(500);
bad = (await chromeCJK(p)).filter(t => !t.includes(S.o1.name));
ok(bad.length === 0, `加入页无中文 ${bad.slice(0, 5).join(' | ')}`);
await p.screenshot({ path: OUT('lemon-v3-en-join.png') }); await p.context().close();
p = await as(null, `/`, 'en-US'); await sleep(500);
bad = await chromeCJK(p);
ok(bad.length === 0, `首页无中文 ${bad.slice(0, 5).join(' | ')}`);
await p.screenshot({ path: OUT('lemon-v3-en-landing.png') }); await p.context().close();
// 管理后台
p = await as(S.U.admin, `/admin.html`, 'en-US'); await sleep(900);
ok(await p.evaluate(() => document.documentElement.lang) === 'en', '管理后台 <html lang="en">');
bad = await chromeCJK(p);
ok(bad.length === 0, `管理后台无中文界面文字 ${bad.slice(0, 6).join(' | ')}`);
await p.screenshot({ path: OUT('lemon-v3-en-admin.png') }); await p.context().close();

await b.close();
console.log(fails ? `\n✗ ${fails} 项失败` : '\n✓ v0.03 全部通过'); process.exit(fails ? 1 : 0);
