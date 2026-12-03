// v0.13：允许陌生人加入（公开办公室）、官方办公室、广场「所有办公室」、体验办公室「可以加入的办公室」
// 用法：DB_FILE=/tmp/x.db node server.js 后，node thirteen.mjs（可选 SHOT_DIR=目录 截图） http://127.0.0.1:PORT
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed, client } from './seed.mjs';
const { BASE } = await testServer();
const SHOT = process.env.SHOT_DIR;
const shot = (p, n, o = {}) => (SHOT ? p.screenshot({ path: `${SHOT}/${n}.png`, ...o }) : null);
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = await seed(BASE), U = S.U;
const reg = async u => { const c = client(BASE); const r = await c('/api/register', { username: u, password: 'secret123', avatar: 'a1', agree: true, email: 'u' + Math.random().toString(36).slice(2, 10) + '@example.com' }); if (!r.me) throw new Error(r.error); return c; };
// 准备：o2 官方；Leo 开一间公开的「开放茶水间」；阿青一间私密；周周一间仅参观；o1 公开但坐满
const adm = U.admin;
const offs = (await adm('/api/admin/offices')).offices, id = slug => offs.find(o => o.slug === slug).id;
ok((await adm(`/api/admin/offices/${id(S.o2.slug)}/official`, { official: true, sort: 1 })).ok !== false, '网站管理员把「运维小屋」设为官方');
const tea = (await U.Leo('/api/offices', { name: '开放茶水间', deskCount: 4 })).office;
await U.Leo(`/api/o/${tea.slug}/settings`, { openJoin: true }, 'PUT');
const priv = (await U['阿青']('/api/offices', { name: '设计私房', deskCount: 4 })).office;
const show = (await U['周周']('/api/offices', { name: '展示厅', deskCount: 4 })).office;
await U['周周'](`/api/o/${show.slug}/settings`, { scenePublic: true }, 'PUT');
await U['老K']('/api/join', { code: S.o1.code }); // o1 坐满（6 人 6 个工位）
await U.Bruce(`/api/o/${S.o1.slug}/settings`, { openJoin: true }, 'PUT');

const b = await chromium.launch();
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
async function page(c, locale = 'zh-CN', vp = { width: 1440, height: 900 }) {
  const ctx = await b.newContext({ locale, viewport: vp });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('ckHint', '1'); } catch {} });
  await ctx.addCookies([cookieOf(c)]);
  const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; }); p.ctx = ctx; return p;
}

console.log('体验办公室：可以加入的办公室');
const N = await reg('小新');
const P = await page(N);
await P.goto(BASE + '/o/trial'); await P.waitForSelector('#trialJoin', { timeout: 8000 }); await sleep(500);
const names = await P.$$eval('#trialJoin .tj-it', l => l.map(e => e.querySelector('[translate=no]').textContent));
ok(names[0] === '运维小屋' && names[1] === '开放茶水间' && !names.includes('柠檬产品部') && !names.includes('设计私房') && !names.includes('展示厅'), '先官方、再公开（坐满的公开办公室不列）：' + names.join(' / '));
ok(await P.$eval('#trialJoin .tj-it:first-child', e => /官方/.test(e.textContent) && /申请加入/.test(e.textContent)), '官方但不开放：「官方」标记 + 申请加入');
ok(/查看全部/.test(await P.textContent('#trialJoin')), '有「查看全部 ›」');
// 不挡工位：卡片和所有工位不相交
const hit = await P.evaluate(() => { const c = document.querySelector('#trialJoin').getBoundingClientRect(); return [...document.querySelectorAll('.desk,.person')].filter(d => { const r = d.getBoundingClientRect(); return r.width && !(r.right < c.left || r.left > c.right || r.bottom < c.top || r.top > c.bottom); }).length; });
ok(hit === 0, '卡片不挡工位（重叠 ' + hit + '）');
await shot(P, 'v13-trial-card');
await P.click('#trialJoin [data-tj="toggle"]'); await sleep(200);
ok(await P.$eval('#trialJoin', e => e.classList.contains('min')), '可以收起');
await P.reload(); await P.waitForSelector('#trialJoin'); await sleep(300);
ok(await P.$eval('#trialJoin', e => e.classList.contains('min')), '收起状态记住了');
await P.click('#trialJoin [data-tj="toggle"]'); await sleep(200);
ok(await P.$$eval('#trialJoin .tj-it', l => l.length) === 2, '展开');
const welcome = await P.evaluate(() => fetch('/api/admin/trial').then(r => r.status));
ok(welcome === 403, '普通用户不能读后台设置');
// 直接加入公开办公室
await P.click(`#trialJoin [data-jn="${tea.slug}"]`);
await P.waitForURL('**/o/' + tea.slug, { timeout: 8000 }); await P.waitForFunction(() => window.__app && __app.state.office && __app.state.office.role, null, { timeout: 8000 }); await sleep(600);
ok(await P.evaluate(() => __app.state.office.role) === 'member', '点「加入」直接成为成员');

console.log('下拉菜单分组');
await P.click('#officeSwitch'); await sleep(200);
const dd = await P.$$eval('#osMenu > *', l => l.map(e => e.className + ':' + e.textContent.replace(/\s+/g, ' ').trim()));
const hs = await P.$$eval('#osMenu .dd-h', l => l.map(e => e.textContent));
ok(hs.join('|') === '我的办公室|官方办公室', '分组：我的办公室 → 官方办公室（不列公开）：' + hs.join(' / '));
ok(await P.$$eval('#osMenu .os-off', l => l.map(e => e.dataset.slug).join()) === S.o2.slug, '官方组只列我不在的官方办公室');
ok(/浏览所有办公室/.test(dd[dd.length - 1]), '最后一行「浏览所有办公室 ›」');
await shot(P, 'v13-dropdown');
await P.click('#osMenu [data-a="all"]');
await P.waitForSelector('#pzDir .pz-sec', { timeout: 8000 }); await sleep(600);

console.log('广场「所有办公室」');
const secs = await P.$$eval('#pzDir .pz-sec', l => l.map(e => e.dataset.tier));
ok(secs.join() === 'official,open,view,private', '分组顺序：官方 → 公开 → 仅参观 → 私密：' + secs.join());
const card = n => P.$eval(`#pzDir .pz-oc:has([translate=no]:text-is("${n}"))`, e => e.textContent.replace(/\s+/g, ' ')).catch(() => '');
ok(/工位/.test(await card('柠檬产品部')) && /已满/.test(await card('柠檬产品部')), '公开但坐满：已满');
ok(/进入/.test(await card('开放茶水间')), '我已加入：进入');
ok(/参观/.test(await card('展示厅')), '仅参观：参观');
ok(/申请加入/.test(await card('设计私房')), '私密：申请加入');
ok(/官方/.test(await card('运维小屋')), '官方标记');
ok(await P.$$eval('#pzDir .pz-oc', l => !l.some(e => /体验/.test(e.textContent))), '不列体验办公室');
await sleep(800);
ok(await P.$$eval('#pzDir svg.pz-th[data-done]', l => l.length) >= 1, '缩略图（进入视口才画）');
ok(await P.$$eval(`#pzDir .pz-sec[data-tier=private] svg.pz-th`, l => l.length) === 0, '私密办公室不给场景缩略图');
await shot(P, 'v13-plaza-offices', { fullPage: true });
await P.fill('#pzQ', '运维'); await sleep(900);
ok(await P.$$eval('#pzDir .pz-oc', l => l.length) === 1, '按名称搜索');
await P.fill('#pzQ', ''); await sleep(900);
await P.click(`#pzDir [data-apply="${priv.slug}"]`); await sleep(800);
ok(/已申请/.test(await card('设计私房')), '申请后变「已申请」');
await P.click(`#pzDir .pz-oc:has([translate=no]:text-is("展示厅")) [data-go]`);
await P.waitForURL('**/o/' + show.slug, { timeout: 8000 }); await sleep(800);
ok(await P.evaluate(() => __app.state.office.role) === 'viewer', '「参观」进去是旁观');
await P.ctx.close();

console.log('房间设置：允许陌生人加入');
const L = await page(U.Leo);
await L.goto(BASE + '/o/' + tea.slug); await L.waitForFunction(() => window.__app && __app.state.office && __app.state.office.role, null, { timeout: 8000 }); await L.evaluate(() => __app.officeSettings()); await L.waitForSelector('#osOpen');
ok(await L.$eval('#osOpen', e => e.checked), '设置里有「允许陌生人加入」，已开启');
await shot(L, 'v13-settings');
await L.ctx.close();
ok((await U.Bruce(`/api/o/${S.o2.slug}/settings`, { openJoin: true }, 'PUT')).status === 403, '普通成员不能改「允许陌生人加入」');

console.log('英文 + 手机');
const N2 = await reg('newbie2');
const E = await page(N2, 'en-US');
await E.goto(BASE + '/o/trial'); await E.waitForSelector('#trialJoin'); await sleep(500);
const et = (await E.textContent('#trialJoin')).replace(/运维小屋|开放茶水间/g, '');
ok(!/[\u4e00-\u9fff]/.test(et), '英文卡片：' + et.replace(/\s+/g, ' ').slice(0, 100));
await E.goto(BASE + '/#plaza'); await E.waitForSelector('.pz-filter');
await E.click('.pz-filter [data-kind="offices"]'); await E.waitForSelector('#pzDir .pz-sec'); await sleep(800);
const ep = (await E.$eval('.pz-wrap', e => { const c = e.cloneNode(true); c.querySelectorAll('span.pz-th').forEach(x => x.remove()); return c.textContent; })).replace(/运维小屋|开放茶水间|柠檬产品部|设计私房|展示厅|小新/g, '');
ok(!/[\u4e00-\u9fff]/.test(ep), '英文「所有办公室」没有中文：' + (ep.match(/[\u4e00-\u9fff]+/g) || []).slice(0, 6).join(' '));
await shot(E, 'v13-plaza-en', { fullPage: true });
await E.ctx.close();
const M = await page(N2, 'zh-CN', { width: 390, height: 844 });
await M.goto(BASE + '/o/trial'); await M.waitForSelector('#trialJoin'); await sleep(800);
ok(await M.$eval('#trialJoin', e => e.classList.contains('min')), '手机默认收起');
const ov = await M.evaluate(() => { const c = document.querySelector('#trialJoin').getBoundingClientRect(); return c.left >= 0 && c.right <= innerWidth && c.bottom <= innerHeight; });
ok(ov, '手机上在屏幕内');
await shot(M, 'v13-trial-mobile');
await M.click('#trialJoin [data-tj="toggle"]'); await sleep(200); await shot(M, 'v13-trial-mobile-open');
ok(await M.$eval('#trialJoin', e => { const c = e.getBoundingClientRect(); return c.top >= 0 && c.right <= innerWidth; }), '手机展开后在屏幕内');
await M.goto(BASE + '/#plaza'); await M.waitForSelector('.pz-filter'); await M.click('.pz-filter [data-kind="offices"]'); await M.waitForSelector('#pzDir .pz-sec'); await sleep(500);
ok(await M.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '手机「所有办公室」不横向溢出');
await shot(M, 'v13-plaza-mobile', { fullPage: true });
await M.ctx.close();

console.log('后台');
const A = await page(adm, 'zh-CN', { width: 1360, height: 1000 });
await A.goto(BASE + '/admin#offices'); await A.waitForSelector('[data-unofficial]', { timeout: 8000 });
ok(await A.$$eval('.pill.off', l => l.length) === 1 && await A.$$eval('[data-official]', l => l.length) >= 4, '办公室页：官方标记 + 设为 / 取消官方');
await A.click(`[data-official="${id(S.o1.slug)}"]`); const inp = await A.waitForSelector('.ui-in');
await inp.fill('abc'); await A.keyboard.press('Enter'); await sleep(400);
ok(/0–9999/.test(await A.textContent('body')), '排序不合法会提示');
await inp.fill('2'); await A.keyboard.press('Enter'); await sleep(800);
ok(await A.$$eval('.pill.off', l => l.length) === 2, '设为官方');
await A.goto(BASE + '/admin#audit'); await A.reload(); await sleep(1500);
ok(/office\.official/.test(await A.textContent('body')), '审计日志有 office.official');
await A.goto(BASE + '/admin#trial'); await A.reload(); await A.waitForSelector('#tJc');
await A.click('#tJc + i').catch(() => A.click('#tJc')); await sleep(200);
ok(!(await A.$eval('#tJc', e => e.checked)), '后台可以隐藏卡片');
await A.click('#tSave'); await sleep(800);
await A.ctx.close();
const H = await page(await reg('newbie3'));
await H.goto(BASE + '/o/trial'); await H.waitForSelector('#trialBar'); await sleep(2500);
ok(!(await H.$('#trialJoin')), '隐藏后体验办公室没有卡片');
await H.ctx.close();

await b.close();
console.log(fails ? `\n${fails} 项失败` : '\n全部通过');
process.exit(fails ? 1 : 0);
