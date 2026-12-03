// v0.26：办公室右侧聊天栏 —— 展开 / 收起（收起时办公室回到原位原大小）、按用户记住、收发消息（实时、转义、长度）、
//   未读角标、手机抽屉、体验办公室只读、旁观者没有聊天、「我的工作」不受影响、没有控制台报错
// node chat.mjs [http://127.0.0.1:PORT]
import { chromium, devices } from 'playwright';
import { testServer } from './_server.mjs';
import { seed } from './seed.mjs';
const { BASE } = await testServer();
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = await seed(BASE), U = S.U, slug = S.o1.slug;
const b = await chromium.launch();
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
const errors = [];
async function page(user, vp = { width: 1440, height: 900 }, extra = {}) {
  const ctx = await b.newContext({ locale: 'zh-CN', viewport: vp, ...extra });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('ckHint', '1'); } catch {} });
  await ctx.addCookies([cookieOf(user)]);
  const p = await ctx.newPage(); p.ctx = ctx;
  p.on('pageerror', e => { console.log('  PAGEERR', e.message); errors.push(e.message); fails++; });
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|favicon/i.test(m.text())) { console.log('  CONSOLE', m.text()); errors.push(m.text()); fails++; } });
  return p;
}
const rect = (p, sel) => p.$eval(sel, e => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; });
const vis = (p, sel) => p.$eval(sel, e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return !e.hidden && s.visibility !== 'hidden' && +s.opacity > 0.5 && r.width > 0 && r.right > 0 && r.left < innerWidth; }).catch(() => false);
const goto = async (p, path) => { await p.goto(BASE + path); await p.waitForSelector('.person', { timeout: 10000 }); await sleep(700); };
const settle = () => sleep(450);
const openState = p => p.evaluate(() => document.querySelector('#officeView').classList.contains('chat-open'));

console.log('旁观者看到的办公室 = 「原来的位置和大小」基准（没有聊天栏）');
const AD = await page(U.admin); await goto(AD, `/o/${slug}`);
ok(!(await vis(AD, '#chatCol')) && !(await vis(AD, '#chatTab')), '网站管理员（旁观）没有聊天栏也没有按钮');
const base = await rect(AD, '.office-wrap');
await AD.ctx.close();

console.log('桌面：第一次进来默认展开，办公室往左让位');
const P = await page(U.Bruce); await goto(P, `/o/${slug}`); await settle();
ok(await openState(P) && await vis(P, '#chatCol'), '宽屏第一次默认展开');
ok(!(await vis(P, '#chatTab')), '展开时不显示小按钮');
const open1 = await rect(P, '.office-wrap'), col = await rect(P, '#chatCol');
ok(open1.r <= col.l + 1, `办公室右边缘（${open1.r}）不压住聊天栏（左边缘 ${col.l}）`);
ok(open1.w < base.w && open1.l + open1.w / 2 < base.l + base.w / 2 - 40, `办公室整体左移（中心 ${open1.l + open1.w / 2} < 原来 ${base.l + base.w / 2}），宽度 ${base.w}→${open1.w}`);
ok(col.w >= 200 && col.w <= 300, `聊天栏窄窄的一条（${col.w}px）`);
const svgOk = await P.$eval('.office-wrap svg, .office-wrap .scene', e => { const r = e.getBoundingClientRect(); return r.width > 300 && r.height > 200; });
ok(svgOk, '办公室画面仍然正常缩放');
await P.click('.person[data-uid="' + U.Leo.me.id + '"]'); await sleep(400);
ok(await P.$('.ctx') !== null, '展开时点同事仍然有反应（工位可点）');
await P.keyboard.press('Escape'); await P.mouse.click(5, 300);

console.log('收起：办公室回到原位原大小，只剩一个小按钮');
await P.click('#chatClose'); await settle();
ok(!(await openState(P)) && !(await vis(P, '#chatCol')), '栏收起了');
ok(await vis(P, '#chatTab'), '右上角出现小按钮');
const tabR = await rect(P, '#chatTab'); ok(tabR.w <= 44 && tabR.h <= 44, `按钮很小（${tabR.w}×${tabR.h}）`);
const closed1 = await rect(P, '.office-wrap');
ok(Math.abs(closed1.l - base.l) <= 1 && Math.abs(closed1.w - base.w) <= 1, `办公室恢复原位原大小（左 ${closed1.l}/${base.l}，宽 ${closed1.w}/${base.w}）`);
const pad = await P.$eval('#officeView', e => getComputedStyle(e).paddingRight); ok(pad === '0px' || pad === '', '舞台右侧没有残留的留白');
ok(await P.evaluate(() => !document.body.classList.contains('chat-open')), '页面不再带 chat-open');
const lsk = 'lw_chat:' + U.Bruce.me.id;
ok(await P.evaluate(k => localStorage.getItem(k), lsk) === '0', `记在 localStorage（${lsk}=0）`);
await P.reload(); await P.waitForSelector('.person'); await sleep(900);
ok(!(await openState(P)) && await vis(P, '#chatTab'), '刷新后仍是收起');
const closed2 = await rect(P, '.office-wrap'); ok(Math.abs(closed2.l - base.l) <= 1 && Math.abs(closed2.w - base.w) <= 1, '刷新后办公室仍在原位');

console.log('再展开');
await P.click('#chatTab'); await settle();
const open2 = await rect(P, '.office-wrap');
ok(await openState(P) && await vis(P, '#chatCol') && Math.abs(open2.l - open1.l) <= 1 && Math.abs(open2.w - open1.w) <= 1, '再点按钮：展开，办公室回到左移的位置');
ok(await P.evaluate(k => localStorage.getItem(k), lsk) === '1', '记下 =1');
await P.reload(); await P.waitForSelector('.person'); await sleep(900);
ok(await openState(P), '刷新后仍是展开');

console.log('按用户记：同一个浏览器换人，各记各的');
await P.click('#chatClose'); await settle();
await P.ctx.clearCookies(); await P.ctx.addCookies([cookieOf(U.Leo)]);
await goto(P, `/o/${slug}`); await settle();
ok(await openState(P), 'Leo 没设置过 → 默认展开（Bruce 的收起不影响他）');
ok(await P.evaluate(k => localStorage.getItem(k), lsk) === '0' && await P.evaluate(k => localStorage.getItem(k), 'lw_chat:' + U.Leo.me.id) === null, '两人的记录分开存');

console.log('收发消息');
await P.ctx.clearCookies(); await P.ctx.addCookies([cookieOf(U.Bruce)]);
await goto(P, `/o/${slug}`); await P.click('#chatTab'); await settle();   // Bruce：展开
const L = await page(U.Leo); await goto(L, `/o/${slug}`); await settle();    // Leo：展开
ok(await P.$eval('#chatIn', e => e.maxLength) === 200, '输入框最多 200 个字');
ok((await P.$eval('#chatList', e => e.textContent)).includes('还没有消息'), '空的时候有提示');
await P.fill('#chatIn', '大家早 <img src=x onerror="window.__xss=1"> & "好"'); await P.keyboard.press('Enter');
await L.waitForSelector('#chatList .cm', { timeout: 6000 });
const lt = await L.$eval('#chatList .cm:last-child', e => ({ txt: e.querySelector('.cm-t').textContent, name: e.querySelector('.cm-h b')?.textContent, time: e.querySelector('.cm-h time')?.textContent, imgs: e.querySelectorAll('img').length, me: e.classList.contains('me') }));
ok(lt.txt === '大家早 <img src=x onerror="window.__xss=1"> & "好"' && lt.imgs === 0, 'Leo 实时收到，HTML 当纯文本显示（没有变成图片）');
ok(lt.name === 'Bruce' && /^\d\d:\d\d$/.test(lt.time) && !lt.me, `显示名字 + 时间（${lt.name} ${lt.time}）`);
ok(await L.evaluate(() => window.__xss === undefined) && await P.evaluate(() => window.__xss === undefined), '没有脚本被执行');
const mine = await P.$eval('#chatList .cm:last-child', e => e.classList.contains('me')); ok(mine, '自己发的在自己这边也出现（靠实时通道，不重复）');
ok(await P.$$eval('#chatList .cm', l => l.length) === 1, '没有重复');
ok(await P.$eval('#chatIn', e => e.value === ''), '发完输入框清空');
await L.fill('#chatIn', '收到'); await L.click('#chatForm .chat-send');
await P.waitForFunction(() => document.querySelectorAll('#chatList .cm').length === 2, null, { timeout: 6000 });
ok((await P.$eval('#chatList .cm:last-child .cm-t', e => e.textContent)) === '收到', 'Bruce 收到 Leo 的回复（点发送按钮也行）');
await P.fill('#chatIn', '   '); await P.keyboard.press('Enter'); await sleep(200);
ok(await P.$$eval('#chatList .cm', l => l.length) === 2, '空白消息发不出去');
// 刷新后历史还在
await P.reload(); await P.waitForSelector('.person'); await sleep(1000);
ok(await P.$$eval('#chatList .cm', l => l.length) === 2, '刷新后历史还在');

console.log('未读角标（栏收起时）');
await L.click('#chatClose'); await settle();
await sleep(750); await P.fill('#chatIn', '你看得到角标吗'); await P.keyboard.press('Enter'); await sleep(600);
ok(await L.$eval('#chatBadge', e => !e.hidden && e.textContent === '1'), 'Leo 收起时按钮上出现未读角标 1');
await L.click('#chatTab'); await settle();
ok(await L.$eval('#chatBadge', e => e.hidden), '展开后角标消失');
ok(await L.$$eval('#chatList .cm', l => l.length) === 3, '收起期间的消息已经在列表里');

console.log('其他办公室 / 其他视图不受影响');
const K = await page(U['老K']); await goto(K, `/o/${S.o2.slug}`); await settle();
ok(await K.$$eval('#chatList .cm', l => l.length) === 0, '另一个办公室看不到这些消息');
await K.close?.(); await K.ctx.close();
await P.evaluate(() => __app.setTab('mywork')); await sleep(600);
ok(await P.evaluate(() => document.querySelector('#officeView').hidden) && !(await vis(P, '#chatCol')) && !(await vis(P, '#chatTab')), '「我的工作」里没有聊天栏');
await P.evaluate(() => __app.setTab('office')); await sleep(600);
ok(await vis(P, '#chatCol'), '回到办公室，聊天栏还在');

console.log('窄一点的桌面（1000px）：默认收起');
const N = await page(U.Mia, { width: 1000, height: 760 }); await goto(N, `/o/${slug}`); await settle();
ok(!(await openState(N)) && await vis(N, '#chatTab'), '1000px 宽第一次默认收起');
ok(await N.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '收起时没有横向溢出（隐藏的栏不撑宽页面）');
const nb = await rect(N, '.office-wrap'); await N.click('#chatTab'); await settle();
const no = await rect(N, '.office-wrap'), nc = await rect(N, '#chatCol');
ok(await N.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '展开时也没有横向溢出');
ok(no.r <= nc.l + 1 && no.w < nb.w && nc.w <= 240, `展开：办公室让位（${nb.w}→${no.w}），栏更窄（${nc.w}px）`);
await N.ctx.close();

console.log('手机（iPhone 13）：抽屉');
const M = await page(U.Mia, undefined, { ...devices['iPhone 13'], locale: 'zh-CN' }); await goto(M, `/o/${slug}`); await settle();
ok(!(await openState(M)) && !(await vis(M, '#chatCol')) && await vis(M, '#chatTab'), '默认关着，只有一个小按钮');
const mb = await rect(M, '.office-wrap'), mt = await rect(M, '#chatTab');
ok(mt.w <= 44 && mt.r <= 390 && mt.l >= 0, `按钮在屏幕里（${mt.l}-${mt.r}）`);
await M.click('#chatTab'); await settle();
const dr = await rect(M, '#chatCol'), mo = await rect(M, '.office-wrap');
ok(await vis(M, '#chatCol') && dr.l <= 12 && dr.r >= 390 - 12 && dr.t > 300, `抽屉贴在屏幕下方（${dr.l}-${dr.r}，顶 ${dr.t}）`);
ok(Math.abs(mo.w - mb.w) <= 1 && Math.abs(mo.l - mb.l) <= 1, '打开抽屉办公室不挤压变形');
ok(await M.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '没有横向滚动条');
ok(await M.$eval('#chatIn', e => parseFloat(getComputedStyle(e).fontSize) >= 16), '输入框 16px（iOS 不会自动放大页面）');
await M.fill('#chatIn', '手机上发一条'); await M.keyboard.press('Enter');
await M.waitForFunction(() => /手机上发一条/.test(document.querySelector('#chatList').textContent), null, { timeout: 6000 });
await P.waitForFunction(() => /手机上发一条/.test(document.querySelector('#chatList').textContent), null, { timeout: 6000 });
ok(true, '手机发的，桌面实时收到');
ok(await M.evaluate(() => localStorage.getItem('lw_chat:' + __app.state.me.id)) === null, '手机的抽屉每次都是关着的，不写入记录');
await M.click('#chatClose'); await settle();
ok(!(await vis(M, '#chatCol')) && await vis(M, '#chatTab'), '关掉抽屉');
await M.ctx.close();

console.log('体验办公室');
const nr = await fetch(BASE + '/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: '体验的人', password: 'secret123', avatar: 'a1', agree: true, email: 'tt' + Date.now() + '@example.com' }) });
const ck = nr.headers.get('set-cookie').split(';')[0];
const T = await page({ cookie: ck }); await T.goto(BASE + '/o/trial'); await T.waitForSelector('.person'); await sleep(1200);
ok(await vis(T, '#chatCol') && await T.$$eval('#chatList .cm.npc', l => l.length) >= 3, '体验办公室：显示示例同事的对话');
ok(await T.$eval('#chatIn', e => e.disabled) && await T.$eval('#chatForm .chat-send', e => e.disabled), '输入框不可用');
ok(await T.$eval('#chatIn', e => /创建或加入/.test(e.placeholder)), '提示：创建或加入办公室后才能聊天');
const tb = await rect(T, '#trialBar'); const tc = await rect(T, '#chatCol');
ok(tb.r <= tc.l + 2 || tb.t + tb.h <= tc.t + 4, '体验提示条不压在聊天栏上');
await T.ctx.close();

console.log('英文界面');
const EN = await page(U.Leo, undefined, { locale: 'en-US' }); await goto(EN, `/o/${slug}`); await settle();
ok(/^Chat$/.test((await EN.$eval('#chatCol .chat-h b', e => e.textContent)).trim()) && await EN.$eval('#chatIn', e => e.placeholder) === 'Say something…', '英文界面：Chat / Say something…');
ok(!/[一-鿿]/.test(await EN.$eval('#chatCol .chat-send', e => e.textContent)), '发送按钮是英文');
await EN.ctx.close();

await P.ctx.close(); await L.ctx.close(); await b.close();
ok(errors.length === 0, '整个过程没有控制台报错');
console.log(fails ? `\n✗ ${fails} 项失败` : '\nchat e2e 全部通过'); process.exit(fails ? 1 : 0);
