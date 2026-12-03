// Lemon Workspace v0.05：按需加载 + 服务端品牌页 + 英文词典
// 用法：node lazy.mjs http://127.0.0.1:PORT   （全新的临时数据库；开发环境或构建后的 dist 都可以跑）
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed } from './seed.mjs';
const { BASE } = await testServer();
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const until = async (p, fn, arg, ms = 5000) => { try { await p.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const S = await seed(BASE), U = S.U, slug = S.o1.slug;
const b = await chromium.launch();
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
const LAZY = /\/js\/(desk|invite|logo|vendor\/qrcode-generator|i18n-en|icons-more|photo|pets|music|foosball)(\.[0-9a-f]{8})?\.js$/;
async function open(user, path, { locale = 'zh-CN', vp = { width: 1280, height: 800 }, js = true } = {}) {
  const ctx = await b.newContext({ locale, viewport: vp, javaScriptEnabled: js, isMobile: vp.width < 700, hasTouch: vp.width < 700 });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('ckHint', '1'); } catch {} });
  if (user) await ctx.addCookies([cookieOf(user)]);
  const p = await ctx.newPage(); p.lazy = []; p.ctx = ctx;
  p.on('pageerror', e => { console.log('  ✗ PAGEERR', e.message); fails++; });
  p.on('console', m => { if (m.type() === 'error') { console.log('  ✗ console.error', m.text()); fails++; } });
  p.on('request', r => { const m = LAZY.exec(new URL(r.url()).pathname); if (m) p.lazy.push(m[1]); });
  await p.goto(BASE + path, { waitUntil: 'load' }); return p;
}

console.log('1. 品牌页：不执行 JS 也有正文');
{ const p = await open(null, '/', { js: false });
  const r = await p.evaluate(() => ({ h1: !!document.querySelector('#landing h1 img[alt]'), txt: document.querySelector('#landing').innerText, vis: getComputedStyle(document.querySelector('#landing')).display !== 'none', off: document.querySelector('#officeView').hidden }));
  ok(r.h1 && r.vis && /认领工位/.test(r.txt) && r.off, '关掉 JS：品牌页、h1、简介都在，办公室区域隐藏');
  await p.ctx.close(); }

console.log('2. 品牌页（中文）：脚本接管服务端标记，不重画、不加载多余脚本');
{ const p = await open(null, '/');
  ok(await until(p, () => window.I18N && document.querySelector('#landing [data-a="reg"], #landing button')), '品牌页可交互');
  const r = await p.evaluate(() => ({ ssr: document.querySelector('#landing').dataset.hydrated, lang: I18N.lang }));
  ok(r.ssr === '1' && r.lang === 'zh', '沿用服务端渲染的中文品牌页');
  ok(p.lazy.length === 0, '没有加载 desk / invite / 二维码 / logo / 英文词典：' + (p.lazy.join(',') || '无'));
  await p.ctx.close(); }

console.log('2b. 首页主视觉：8 人办公室演示（首屏后再画、只读、不调接口、滚出视口暂停）');
{ const ctx = await b.newContext({ locale: 'zh-CN', viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage(), net = [];
  p.on('pageerror', e => { console.log('  ✗ PAGEERR', e.message); fails++; });
  p.on('request', r => net.push(new URL(r.url()).pathname));
  await p.addInitScript(() => { window.__lcp = []; new PerformanceObserver(l => l.getEntries().forEach(e => window.__lcp.push(e.element ? e.element.tagName + '.' + e.element.className : '?'))).observe({ type: 'largest-contentful-paint', buffered: true });
    window.__cls = 0; new PerformanceObserver(l => l.getEntries().forEach(e => { if (!e.hadRecentInput) window.__cls += e.value; })).observe({ type: 'layout-shift', buffered: true }); });
  await p.goto(BASE + '/', { waitUntil: 'load' });
  const box0 = await p.evaluate(() => { const r = document.querySelector('.ld-hero').getBoundingClientRect(); return [r.top, r.height]; });
  ok(box0[1] > 300, '主视觉先占好位置（服务端输出，aspect-ratio）：高 ' + Math.round(box0[1]));
  ok(await until(p, () => document.querySelector('.ld-hero.live') && document.querySelectorAll('.ld-scene .bust').length === 7, null, 8000), '加载完后画出办公室：8 个工位、7 位示例同事');
  const r = await p.evaluate(() => ({ box: (r => [r.top, r.height])(document.querySelector('.ld-hero').getBoundingClientRect()), empty: document.querySelectorAll('.ld-scene .empty-tag').length, logo: !!document.querySelector('.ld-scene .brand-logo'), names: [...document.querySelectorAll('.ld-scene .ptag text')].map(t => t.textContent), day: document.querySelector('.ld-scene').dataset.daylight, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, lcp: window.__lcp, cls: window.__cls, pe: getComputedStyle(document.querySelector('.ld-scene')).pointerEvents, label: document.querySelector('.ld-hero').getAttribute('aria-label') }));
  ok(Math.abs(r.box[0] - box0[0]) < 0.5 && Math.abs(r.box[1] - box0[1]) < 0.5 && r.cls === 0, '画出来前后位置、大小不变，CLS = 0');
  ok(r.empty === 1 && r.logo && ['Leo', 'Mia', '阿青', 'Nora'].every(n => r.names.includes(n)), '示例昵称、一个空位、墙上的 Lemon Workspace Logo');
  ok(['day', 'dawn', 'dusk', 'night'].includes(r.day), '天色跟随本机时间：' + r.day);
  ok(!r.lcp.some(x => /ld-scene|^image\./.test(x)), 'LCP 不是主视觉：' + r.lcp.join(' → '));
  ok(r.sw <= r.cw && r.pe === 'none' && /8 人/.test(r.label), '没有横向滚动；只读（不响应点击）；有中文说明');
  ok(await until(p, () => [...document.querySelectorAll('.ld-scene .walker')].some(w => w.style.display !== 'none'), null, 8000), '有人起身去倒咖啡');
  ok(!net.some(u => /^\/(api|events|sse)\b/.test(u) && u !== '/api/me' && u !== '/api/config') && net.filter(u => /^\/js\/hero/.test(u)).length === 1, '不调登录后的接口、不连 SSE；hero.js 只请求一次：' + net.filter(u => /^\/(api|events)/.test(u)).join(','));
  await p.evaluate(() => { document.querySelector('.ld-card').style.marginBottom = '2000px'; const l = document.querySelector('#landing'); l.scrollTop = l.scrollHeight; });
  ok(await until(p, () => document.querySelector('.ld-hero.paused') && !Hero.running), '滚出视口：动画暂停');
  await p.evaluate(() => { document.querySelector('#landing').scrollTop = 0; });
  ok(await until(p, () => !document.querySelector('.ld-hero.paused') && Hero.running), '滚回来：继续');
  await p.evaluate(() => __app.setClock('22:00'));
  ok(await p.evaluate(() => document.querySelector('.ld-scene').dataset.daylight === 'night' && document.querySelector('.ld-hero').dataset.phase === 'night'), '__app.setClock(22:00) 主视觉也变成夜晚');
  await p.click('[data-l="login"]');
  ok(await until(p, () => document.querySelector('#authForm')), '主视觉不挡住按钮');
  await p.click('.modal [data-mode="register"]');
  const f = await p.evaluate(() => [...document.querySelectorAll('#authForm input.input')].map(i => i.name + ':' + i.autocomplete));
  ok(f.join(',') === 'username:username,password:new-password,email:email', '注册表单顺序：用户名 → 密码 → 邮箱（autocomplete 不变）：' + f.join(','));
  await p.focus('#authForm input[name=username]'); await p.keyboard.press('Tab');
  const t1 = await p.evaluate(() => document.activeElement.name); await p.keyboard.press('Tab');
  const t2 = await p.evaluate(() => document.activeElement.name);
  ok(t1 === 'password' && t2 === 'email', 'Tab 顺序同样是用户名 → 密码 → 邮箱');
  await p.click('.modal [data-mode="login"]');
  ok((await p.evaluate(() => [...document.querySelectorAll('#authForm input.input')].map(i => i.name).join(','))) === 'username,password', '登录表单：用户名 → 密码');
  ok(await until(p, () => document.querySelector('.ld-hero.paused') && !Hero.running), '弹窗盖住时主视觉暂停');
  await p.keyboard.press('Escape');
  ok(await until(p, () => !document.querySelector('#modalRoot .backdrop') && !document.querySelector('.ld-hero.paused') && Hero.running), '关掉弹窗：主视觉继续');
  await ctx.close(); }
{ const ctx = await b.newContext({ locale: 'zh-CN', viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const p = await ctx.newPage(); await p.goto(BASE + '/', { waitUntil: 'load' });
  ok(await until(p, () => document.querySelector('.ld-hero.live')), '减少动态效果：照样画出来');
  await p.waitForTimeout(3500);
  ok(await p.evaluate(() => [...document.querySelectorAll('.ld-scene .walker')].every(w => w.style.display === 'none')), '减少动态效果：没人走动');
  await ctx.close(); }

console.log('3. 品牌页（英文）：英文词典只在英文界面加载');
{ const p = await open(null, '/?lang=en', { locale: 'en-US' });
  ok(await until(p, () => window.I18N && I18N.lang === 'en' && /Sign up|Log in/.test(document.body.innerText)), '英文界面');
  ok(p.lazy.join(',') === 'i18n-en', '只多加载了 i18n-en.js：' + p.lazy.join(','));
  ok(await p.evaluate(() => I18N.tr('登录') === 'Log in' && document.documentElement.lang === 'en'), '词典生效、<html lang="en">');
  ok(await p.getAttribute('#landing [data-setlang="zh"]', 'href') === '?lang=zh', '语言切换是真链接（?lang=zh），搜索引擎能顺着找到');
  await p.click('#landing [data-setlang="zh"]');
  ok(await until(p, () => window.I18N && I18N.lang === 'zh' && !/lang=/.test(location.search) && /注册账号/.test(document.body.innerText)), '点「中文」：切回中文，地址里的 ?lang= 去掉');
  await p.ctx.close(); }

console.log('4. 办公室：用到时再加载');
{ const p = await open(U.Bruce, `/o/${slug}`);
  await p.waitForSelector('.person');
  ok(p.lazy.length === 0, '进入办公室时没有加载 desk / invite / logo：' + (p.lazy.join(',') || '无'));
  await p.click('#viewCtl [data-vc="desk"]');
  ok(await until(p, () => window.DeskView && !document.querySelector('#deskView').hidden && document.querySelector('#deskView .dk-scene')), '切到桌面视角：desk.js 按需加载并画出来');
  ok(p.lazy.filter(x => x === 'desk').length === 1, 'desk.js 只请求一次');
  await p.click('#viewCtl .vc-seg button:first-child');
  await p.evaluate(() => __app.membersModal());
  ok(await until(p, () => document.querySelector('#ivQr svg')), '成员弹窗：二维码库 + invite.js 按需加载，二维码画出来');
  ok(p.lazy.indexOf('vendor/qrcode-generator') >= 0 && p.lazy.indexOf('vendor/qrcode-generator') < p.lazy.indexOf('invite'), '先加载二维码库再加载 invite.js');
  await p.keyboard.press('Escape');
  await p.evaluate(() => __app.officeSettings());
  ok(await until(p, () => window.LogoProc && document.querySelector('#osName')), '办公室设置：logo.js 按需加载，弹窗打开');
  await p.keyboard.press('Escape');
  await p.ctx.close(); }

console.log('5. 加载失败时提示');
{ const ctx = await b.newContext({ locale: 'zh-CN' }); await ctx.addCookies([cookieOf(U.Bruce)]);
  await ctx.route(LAZY, r => r.abort());
  const p = await ctx.newPage(); await p.goto(BASE + `/o/${slug}`); await p.waitForSelector('.person');
  await p.evaluate(() => __app.membersModal());
  ok(await until(p, () => /脚本加载失败/.test(document.body.innerText)), '网络断了：提示「脚本加载失败，请检查网络后重试」，不会白屏');
  await ctx.close(); }

console.log('6. 充值：按档位显示对应的收款码，文字 / 档位 / 积分不变');
{ const p = await open(U.Bruce, `/o/${slug}`); await p.waitForSelector('.person');
  const cfg = await p.evaluate(() => fetch('/api/recharge/config').then(r => r.json()));
  await p.evaluate(() => __app.rechargeModal()); await p.waitForSelector('.modal .tier');
  const tiers = await p.$$eval('.modal .tier', a => a.map(b => b.querySelector('.y').textContent + '/' + b.querySelector('.p').firstChild.textContent));
  ok(tiers.join(',') === '¥6/60,¥30/330,¥68/780,¥128/1500', `档位文字不变：${tiers.join(' ')}`);
  for (const t of cfg.tiers) {
    await p.click(`.modal .tier[data-tier="${t.id}"]`);
    ok(await until(p, u => { const i = document.querySelector('#rcQr'); return i.complete && i.naturalWidth > 0 && i.currentSrc.endsWith(u); }, t.qrcodeWebp || t.qrcode || cfg.qrcode),
      `选 ¥${t.yuan}：显示 ${t.qrcode ? '它自己的收款码' : '统一收款码'}（${await p.$eval('#rcQr', i => i.currentSrc.replace(location.origin, ''))}）`);
    ok(await p.$eval('#rcAmt', e => e.textContent) === `¥${t.yuan}`, `金额显示 ¥${t.yuan}`);
  }
  const box = await p.$eval('.qr-box img', i => [i.getBoundingClientRect().width, i.getBoundingClientRect().height].map(Math.round).join('×'));
  ok(box === '190×190', `收款码尺寸不变（${box}）`);
  await p.ctx.close(); }

await b.close();
console.log(fails ? `\n✗ ${fails} 项失败` : '\n全部通过'); process.exit(fails ? 1 : 0);
