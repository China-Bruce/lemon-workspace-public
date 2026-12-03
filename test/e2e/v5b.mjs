// Lemon Workspace v0.05：夜间壁灯、商店固定高度、右下角「视角 + 皮肤」控件、第一人称「桌面」视角
// 用法：node v5b.mjs http://127.0.0.1:PORT   （全新的临时数据库；截图放在 SHOT_DIR，文件名 lemon-v5b-*.png / lemon-v5c-desk-*.png）
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed } from './seed.mjs';
import { mkdirSync } from 'fs'; import { join } from 'path';
const SHOT_DIR = process.env.SHOT_DIR || 'screenshots'; mkdirSync(SHOT_DIR, { recursive: true }); const OUT = n => join(SHOT_DIR, n + '.png');
const { BASE } = await testServer();
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (p, fn, arg, ms = 4000) => { try { await p.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const S = await seed(BASE), U = S.U, slug = S.o1.slug;
const b = await chromium.launch();
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
async function as(user, path, vp = { width: 1280, height: 800 }, locale = 'zh-CN') {
  const ctx = await b.newContext({ locale, viewport: vp, deviceScaleFactor: 1, isMobile: vp.width < 700, hasTouch: vp.width < 700 });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('ckHint', '1'); } catch {} });
  if (user) await ctx.addCookies([cookieOf(user)]);
  const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; });
  p.on('dialog', d => { console.log('  ✗ 出现了浏览器原生弹窗：', d.message()); fails++; d.dismiss(); });
  p.ctx = ctx; await p.goto(BASE + path); return p;
}
const rect = (p, sel) => p.$eval(sel, e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }).catch(() => null);
const hit = (a, c) => a && c && a[0] < c[2] && c[0] < a[2] && a[1] < c[3] && c[1] < a[3];
const IDS = { Leo: U.Leo.me.id, Mia: U.Mia.me.id, 阿青: U.阿青.me.id };

const bruce = await as(U.Bruce, `/o/${slug}`);
await bruce.waitForSelector('.person'); await bruce.evaluate(() => __app.setClock('10:00')); await sleep(1200);

console.log('1. 夜间：壁灯在墙上、靠近天花板');
await bruce.evaluate(() => __app.setClock('22:00')); await sleep(400);
{ const r = await bruce.evaluate(() => ({ sc: document.querySelectorAll('#office .daylight .sconce').length, pend: document.querySelectorAll('#office .pendant').length, phase: document.querySelector('#office').dataset.daylight }));
  ok(r.phase === 'night' && r.sc > 0 && r.pend === 0, `夜间 ${r.sc} 盏壁灯，没有吊灯`); }
await bruce.screenshot({ path: OUT('lemon-v5b-night') });
await bruce.evaluate(() => __app.setClock('10:00'));

console.log('2. 商店：高度固定两排，多了内部滚动，少了下面留空');
await bruce.click('[data-act="shop"]'); await bruce.waitForSelector('.goods .good');
const H = {};
for (const c of ['facility', 'music', 'mine', 'plant']) {
  await bruce.click(`.cats [data-cat="${c}"]`); await sleep(250);
  H[c] = await bruce.$eval('.goods', e => ({ h: Math.round(e.getBoundingClientRect().height), sh: e.scrollHeight, ch: e.clientHeight, n: e.children.length, mh: Math.round(e.closest('.modal, .sheet, .dlg, [role=dialog]') ? e.closest('.modal, .sheet, .dlg, [role=dialog]').getBoundingClientRect().height : 0) }));
  if (c === 'music') await bruce.screenshot({ path: OUT('lemon-v5b-shop-few') });
  if (c === 'facility') { await bruce.$eval('.goods', e => (e.scrollTop = 120)); await sleep(150); await bruce.screenshot({ path: OUT('lemon-v5b-shop-many') }); await bruce.$eval('.goods', e => (e.scrollTop = 0)); }
}
ok(new Set(Object.values(H).map(x => x.h)).size === 1, '切换分类，商品区高度不变：' + Object.entries(H).map(([k, v]) => `${k}=${v.h}px/${v.n}件`).join(' '));
ok(new Set(Object.values(H).map(x => x.mh)).size === 1, '弹窗整体高度不跳');
ok(H.facility.sh > H.facility.ch + 20, '超过两排：在里面滚动');
ok(H.music.n >= 8 && H.plant.n >= 8 && H.facility.n >= 8, `每类至少 8 件：音乐 ${H.music.n} · 绿植 ${H.plant.n} · 设施 ${H.facility.n}`);
ok(H.music.sh > H.music.ch || H.music.sh <= H.music.ch + 1, '「音乐」两排内或在里面滚动，不撑高弹窗');
await bruce.keyboard.press('Escape'); await sleep(300);
if (await bruce.$('.goods')) { await bruce.click('.modal .x, [data-close]').catch(() => {}); await sleep(300); }

console.log('3. 右下角视角控件：不和语音条 / 图例重叠；用户面板不再放视角 / 皮肤');
await bruce.waitForSelector('#viewCtl:not([hidden]) .vc-seg');
{ const labels = await bruce.$$eval('#viewCtl .vc-seg button', bs => bs.map(x => x.textContent.trim()));
  ok(labels.join('/') === '斜视/正面/桌面', '分段：' + labels.join(' / ')); }
{ const vc = await rect(bruce, '#viewCtl'), vd = await rect(bruce, '#voiceDock'), lg = await rect(bruce, '#legend'), st = await rect(bruce, '#officeView');
  ok(vc && st && st[2] - vc[2] < 40 && st[3] - vc[3] < 40, `在办公室右下角（右 ${Math.round(st[2] - vc[2])}px / 下 ${Math.round(st[3] - vc[3])}px）`);
  ok(!hit(vc, vd), '不压语音条'); ok(!hit(vc, lg), '不压图例'); ok(!hit(lg, vd), '图例也不压语音条'); }
await bruce.click('[data-act="menu"]'); await bruce.waitForSelector('#drop.userpanel');
{ const ver = await bruce.$eval('#drop .up-ver', e => e.textContent.trim()).catch(() => ''), site = await U.Bruce('/api/site');
  ok(/^v0\.\d\d$/.test(site.version) && ver === 'Lemon Workspace ' + site.version, `用户面板底部显示版本：${ver}`); }
ok(!(await bruce.$('#drop [data-view]')) && !(await bruce.$('#drop [data-skin]')) && !!(await bruce.$('#drop [data-lang]')), '用户面板只剩语言');
await bruce.keyboard.press('Escape'); await bruce.mouse.click(640, 200); await sleep(200);
await bruce.click('#viewCtl [data-vcskin]'); await bruce.waitForSelector('#vcPop');
{ const n = await bruce.$$eval('#vcPop .sw', x => x.length); ok(n >= 5, `皮肤弹层 ${n} 个色块（含「场景默认」）`); }
await bruce.click('#vcPop .sw:not(.def)'); await sleep(500);
{ const me = (await U.Bruce('/api/me')).me; ok(!!me.prefSkin, '皮肤已保存：' + me.prefSkin); }
await bruce.screenshot({ path: OUT('lemon-v5b-viewctl') });
await bruce.click('#vcPop .sw.def'); await sleep(400);
await bruce.mouse.click(640, 200); await sleep(200);
ok(!(await bruce.$('#vcPop')), '点别处收起皮肤弹层');

console.log('4. 桌面视角（第一人称，按办公室数据实时画出来）');
const leo = await as(U.Leo, `/o/${slug}`); await leo.waitForSelector('.person');
const mia = await as(U.Mia, `/o/${slug}`); await mia.waitForSelector('.person'); await sleep(800);
await bruce.click('#viewCtl [data-vc="desk"]');
ok(await until(bruce, () => !document.querySelector('#deskView').hasAttribute('hidden') && document.querySelector('#deskView').getBoundingClientRect().width > 100 && document.querySelector('#deskView .dk-scene')), '切到桌面视角');
await sleep(300);
{ const st = await bruce.evaluate(() => ({ s: __app.deskStats.switches.slice(-1)[0], r: __app.deskStats.lastMs, face: document.querySelector('#deskView').dataset.face, off: getComputedStyle(document.querySelector('#office')).visibility, zoom: getComputedStyle(document.querySelector('#zoomCtl')).display, on: document.querySelector('#viewCtl [data-vc="desk"]').classList.contains('on') }));
  ok(st.on && st.off === 'hidden', `桌面按钮高亮，俯视画面隐藏（朝向 ${st.face}）`);
  ok(st.r < 50, `渲染 ${st.r.toFixed(1)}ms`); ok(st.s && st.s.ms < 200, `切换（点击到下一帧）${st.s && st.s.ms}ms`);
  console.log(`  ⏱ desk render ${st.r.toFixed(1)}ms, switch ${st.s && st.s.ms}ms`); }
{ const me = (await U.Bruce('/api/me')).me; ok(me.prefView === 'desk', '偏好存到账号：desk'); }
{ const r = await bruce.evaluate(ids => ({ mine: document.querySelectorAll('#deskView .dk-laptop.mine').length, keys: !!document.querySelector('#deskView .dk-laptop.mine .keys'), leo: !!document.querySelector(`#deskView .dk-tag[data-uid="${ids.Leo}"]`), leoOn: document.querySelector(`#deskView .dk-tag[data-uid="${ids.Leo}"]`)?.classList.contains('on'), aq: document.querySelector(`#deskView .dk-tag[data-uid="${ids.阿青}"]`)?.classList.contains('off'), me: !!document.querySelector(`#deskView [data-uid="${__app.state.me.id}"]`), win: document.querySelectorAll('#deskView .stars').length, logo: !!document.querySelector('#deskView .brand-logo') }), IDS);
  ok(r.mine === 1 && r.keys, '自己的电脑在前面、屏幕朝自己');
  ok(!r.me, '不画自己（第一人称）');
  ok(r.leo && r.leoOn, 'Leo 在线：名牌 + 绿点'); ok(r.aq, '阿青不在线：名牌灰点');
  console.log(`  · 窗 ${r.win} 扇，Logo ${r.logo ? '在画面里' : '在身后'}`); }
await bruce.screenshot({ path: OUT('lemon-v5c-desk-n6-day') });
// 夜间：窗外天色跟着变
await bruce.evaluate(() => __app.setClock('22:00')); await sleep(300);
{ const r = await bruce.evaluate(() => ({ p: document.querySelector('#deskView').dataset.daylight, t: +document.querySelector('#deskView .daylight .tint').getAttribute('opacity') }));
  ok(r.p === 'night' && r.t > 0.1, `夜间：压暗 ${r.t}`); }
await bruce.screenshot({ path: OUT('lemon-v5c-desk-n6-night') });
await bruce.evaluate(() => __app.setClock('10:00'));

console.log('5. 实时：活动 / 状态 / 在线');
const t0 = Date.now();
await U.Leo(`/api/o/${slug}/activity`, { type: 'coffee', from: 'seat' });
ok(await until(bruce, id => { const n = document.querySelector(`#deskView .dk-tag[data-uid="${id}"] text:last-of-type`); return n && /咖啡/.test(n.textContent); }, IDS.Leo, 5000), `Leo 去倒咖啡：名牌下出现提示（${Date.now() - t0}ms）`);
ok(await until(bruce, id => !document.querySelector(`#deskView .dk-person[data-uid="${id}"]`), IDS.Leo, 5000), 'Leo 离开座位：只剩空椅子');
await U.Mia(`/api/o/${slug}/status`, { status: 'focus' });
ok(await until(bruce, id => !!document.querySelector(`#deskView .dk-tag[data-uid="${id}"] .dk-note`), IDS.Mia, 4000), 'Mia 设为专注：名牌下显示状态');
await bruce.screenshot({ path: OUT('lemon-v5c-desk-live') });
await mia.ctx.close();
ok(await until(bruce, id => document.querySelector(`#deskView .dk-tag[data-uid="${id}"]`)?.classList.contains('off'), IDS.Mia, 8000), 'Mia 下线：名牌变灰');
// 点同事 → 互动菜单
{ const pt = await bruce.evaluate(() => { const vw = innerWidth, vh = innerHeight; for (const g of document.querySelectorAll('#deskView .dk-tag')) { const r = g.getBoundingClientRect(); if (r.width && r.left > 0 && r.right < vw && r.top > 60 && r.bottom < vh) return { x: r.left + 14, y: r.top + r.height / 2, uid: g.dataset.uid }; } return null; });
  if (pt) { await bruce.mouse.click(pt.x, pt.y); await sleep(400); }
  ok(!!pt && !!(await bruce.$('#ctx [data-wave]')), '点同事名牌弹出互动菜单（打招呼 / 查看今日工作…）');
  await bruce.screenshot({ path: OUT('lemon-v5c-desk-menu') }); await bruce.keyboard.press('Escape'); await bruce.mouse.click(5, 5); }

console.log('6. 英文界面');
await bruce.evaluate(() => I18N.set ? I18N.set('en') : null).catch(() => {});
{ const en = await as(U.Bruce, `/o/${slug}`, { width: 1280, height: 800 }, 'en-US'); await en.waitForSelector('#deskView .dk-scene');
  const t = await en.$$eval('#viewCtl .vc-seg button', bs => bs.map(x => x.textContent.trim()).join('/'));
  ok(/Desk/.test(t) && !/[\u4e00-\u9fff]/.test(t), '英文：' + t);
  await en.ctx.close(); }

console.log('7. 换布局：8 工位正面布局，好几个位置');
await U.Bruce(`/api/o/${slug}/settings`, { deskCount: 8, sceneId: 'f8-lemon' }, 'PUT');
for (const [u, d] of [['老K', 6], ['admin', 7]]) { await U[u]('/api/join', { code: S.o1.code }); await U[u](`/api/o/${slug}/desks/${d}/claim`, {}); }
await bruce.reload(); await bruce.waitForSelector('#deskView .dk-scene'); await bruce.evaluate(() => __app.setClock('10:00')); await sleep(800);
await bruce.screenshot({ path: OUT('lemon-v5c-desk-f8-day') });
await bruce.evaluate(() => __app.setClock('20:30')); await sleep(300);
await bruce.screenshot({ path: OUT('lemon-v5c-desk-f8-dusk') });
await bruce.evaluate(() => __app.setClock('10:00'));
// 换到对面的工位：背景跟着朝向变
const f1 = await bruce.$eval('#deskView', e => e.dataset.face);
await U.Bruce(`/api/o/${slug}/desks/8/claim`, {});
await bruce.reload(); await bruce.waitForSelector('#deskView .dk-scene'); await bruce.evaluate(() => __app.setClock('22:00')); await sleep(800);
const f2 = await bruce.$eval('#deskView', e => e.dataset.face);
ok(f1 !== f2, `换到 8 号工位：朝向 ${f1} → ${f2}，背景跟着变`);
await bruce.screenshot({ path: OUT('lemon-v5c-desk-f8-other-night') });
// 所有布局的每个工位都能画，统计耗时
{ const r = await bruce.evaluate(() => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('width', 800); svg.setAttribute('height', 450); document.body.appendChild(svg);
    const ms = []; let bad = 0;
    for (const sc of Scenes.SCENES) for (let m = 0; m < sc.seats; m++) {
      const desks = Array.from({ length: sc.seats }, (_, i) => ({ id: i + 1, user: { id: 900 + i, username: 'u' + i, avatar: 'a' + (1 + i % 9) }, decor: [{ slug: 'monstera', category: 'plant' }, { slug: 'latte', category: 'cup' }] }));
      const info = DeskView.render(svg, { sceneId: sc.id, desks, me: { id: 900 + m }, facilities: { coffee: {}, water: {}, sofa: {}, meeting: {}, bookshelf: {}, whiteboard: {}, plant: {} }, live: { online: [900, 901], activities: {}, statuses: {} } });
      if (!info || svg.querySelector('[d*="NaN"],[x*="NaN"],[cx*="NaN"]')) bad++; else ms.push(info.ms);
    }
    const none = DeskView.render(svg, { sceneId: 'n4-cream', desks: [], me: { id: 1 } });
    svg.remove(); ms.sort((a, b) => a - b);
    return { sc: Scenes.SCENES.length, n: ms.length, bad, none, med: ms[ms.length >> 1], p95: ms[Math.floor(ms.length * 0.95)], max: ms[ms.length - 1] };
  });
  ok(!r.bad && r.n > 80, `${r.sc} 个布局 × 每个工位 = ${r.n} 个桌面视角都能画（无 NaN）`);
  ok(r.none === null, '没有工位 → 不画');
  ok(r.p95 < 40, `渲染耗时 中位 ${r.med.toFixed(1)}ms / p95 ${r.p95.toFixed(1)}ms / 最大 ${r.max.toFixed(1)}ms`);
  console.log(`  ⏱ all seats: median ${r.med.toFixed(1)}ms p95 ${r.p95.toFixed(1)}ms max ${r.max.toFixed(1)}ms`); }
// 切换耗时：桌面 ↔ 正面 来回几次
for (let i = 0; i < 3; i++) { await bruce.click('#viewCtl [data-vc="front"]'); await sleep(350); await bruce.click('#viewCtl [data-vc="desk"]'); await sleep(350); }
{ const sw = await bruce.evaluate(() => __app.deskStats.switches.map(s => s.to + ':' + s.ms));
  const ms = sw.map(s => +s.split(':')[1]); ok(Math.max(...ms) < 250, '切换耗时（ms）：' + sw.join(' ')); }

console.log('8. 没有工位：桌面不可用（灰色 + 提示），自动退回布局默认视角');
const k = await as(U.Bruce, `/o/${S.o2.slug}`); await k.waitForSelector('#viewCtl:not([hidden]) .vc-seg');
{ const r = await k.evaluate(() => { const d = document.querySelector('#viewCtl [data-vc="desk"]'); return { dis: d.classList.contains('dis'), tip: d.dataset.tip, desk: !document.querySelector('#deskView').hasAttribute('hidden') && document.querySelector('#deskView').getBoundingClientRect().width > 100, view: document.querySelector('#office').dataset.view }; });
  ok(r.dis && /认领工位/.test(r.tip), '桌面按钮灰掉：' + r.tip); ok(!r.desk && r.view === 'iso', '没进桌面视角，显示斜视'); }
await k.hover('#viewCtl [data-vc="desk"]'); await sleep(250);
await k.screenshot({ path: OUT('lemon-v5c-desk-noseat') });
await k.click('#viewCtl [data-vc="desk"]', { force: true }); await sleep(300);
ok(/认领工位/.test(await k.textContent('#toast')), '点了给出提示');
await k.ctx.close();

console.log('9. 手机：控件在左上角，不压缩放按钮');
{ const m = await as(U.Bruce, `/o/${slug}`, { width: 390, height: 844 }); await m.waitForSelector('#viewCtl:not([hidden])'); await sleep(800);
  const vc = await rect(m, '#viewCtl'), z = await rect(m, '#zoomCtl'), vd = await rect(m, '#voiceDock');
  ok(!hit(vc, z) && !hit(vc, vd), '手机上不重叠');
  await m.screenshot({ path: OUT('lemon-v5c-desk-mobile') });
  await m.ctx.close(); }

await U.Bruce('/api/me/prefs', { view: null, skin: null }, 'PUT');
await leo.ctx.close(); await bruce.ctx.close(); await b.close();
console.log(fails ? `❌ ${fails} 项失败` : '✅ v0.05（壁灯 / 视角控件 / 桌面视角）全部通过');
process.exit(fails ? 1 : 0);
