// Lemon Workspace v0.05：右上角用户面板「修改昵称」+「显示昵称」滑块；办公室里显示昵称；举报 / 后台显示「昵称（@用户名）」
// 注意：这里会测举报，服务器要用 REPORTS_ENABLED=1 启动（举报功能默认关闭）
// 用法：node v5.mjs http://127.0.0.1:PORT   （请用全新的临时数据库启动服务；截图放在 SHOT_DIR，文件名 lemon-v5-*.png）
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed } from './seed.mjs';
import { mkdirSync } from 'fs'; import { join } from 'path';
const SHOT_DIR = process.env.SHOT_DIR || 'screenshots'; mkdirSync(SHOT_DIR, { recursive: true }); const OUT = n => join(SHOT_DIR, 'lemon-v5-' + n + '.png');
const { BASE } = await testServer();
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = await seed(BASE);
const b = await chromium.launch();
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
const VP = { width: 1280, height: 800 };
async function as(user, path, locale = 'zh-CN') {
  const ctx = await b.newContext({ locale, viewport: VP, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('ckHint', '1'); } catch {} });
  if (user) await ctx.addCookies([cookieOf(user)]);
  const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; });
  p.on('dialog', d => { console.log('  ✗ 出现了浏览器原生弹窗：', d.message()); fails++; d.dismiss(); });
  p.ctx = ctx; await p.goto(BASE + path); return p;
}
const NICK = '柠檬 Bruce';

console.log('用户面板：修改昵称 + 显示昵称滑块');
const bruce = await as(S.U.Bruce, `/o/${S.o1.slug}`);
await bruce.waitForSelector('.person'); await bruce.evaluate(() => __app.setClock('10:00')); await sleep(1500);
await bruce.click('.me-chip'); await bruce.waitForSelector('#drop [data-m="nick"]');
ok(/未设置/.test(await bruce.textContent('#drop')), '还没有昵称时显示「未设置」');
ok(!(await bruce.isChecked('#upShowNick')), '「显示昵称」默认关闭');
await bruce.click('#drop [data-m="nick"]'); await bruce.waitForSelector('#nkIn');
await bruce.fill('#nkIn', 'Leo'); await bruce.click('#nkSave'); await sleep(500);
ok(/其他用户的用户名/.test(await bruce.textContent('#nkErr')), '不能用别人的用户名当昵称：' + (await bruce.textContent('#nkErr')).trim());
await bruce.fill('#nkIn', 'a<b'); await bruce.click('#nkSave'); await sleep(400);
ok(/1-16/.test(await bruce.textContent('#nkErr')), '非法字符有提示');
await bruce.fill('#nkIn', NICK);
ok(await bruce.isChecked('#nkShow'), '第一次设置昵称时「显示昵称」默认勾上');
await bruce.click('#nkSave'); await sleep(1200);
ok((await bruce.textContent('.me-chip')).trim() === NICK, '右上角显示昵称');
await bruce.click('.me-chip'); await bruce.waitForSelector('#upShowNick');
ok(await bruce.isChecked('#upShowNick'), '面板里滑块为打开');
const head = await bruce.textContent('#drop .up-name');
ok(head.includes(NICK) && head.includes('@Bruce'), '面板头部：昵称 + @用户名');
await sleep(300);
{ const r = await bruce.$eval('#drop', e => { const x = e.getBoundingClientRect(); return { x: x.left - 12, y: 0, width: x.width + 24, height: Math.min(800, x.bottom + 12) }; });
  await bruce.screenshot({ path: OUT('nickname-panel'), clip: r }); }

console.log('关掉滑块 → 改回用户名；再打开');
await bruce.click('label:has(#upShowNick)'); await sleep(900);
ok((await bruce.textContent('.me-chip')).trim() === 'Bruce', '关闭后右上角显示用户名');
{ const r = await S.U.Bruce(`/api/o/${S.o1.slug}`); ok(!r.desks.find(d => d.user && d.user.username === 'Bruce').user.nick, '服务端：关闭后工位数据没有 nick'); }
await bruce.click('label:has(#upShowNick)'); await sleep(900);
ok((await bruce.textContent('.me-chip')).trim() === NICK, '再打开又显示昵称');
await bruce.keyboard.press('Escape'); await bruce.mouse.click(640, 790); await sleep(300);

console.log('同事看到的是昵称');
await S.U.Leo('/api/me/nick', { nickname: '小李子', show: true }, 'PUT');
await S.U['阿青']('/api/me/nick', { nickname: 'Qing', show: false }, 'PUT');
const leo = await as(S.U.Leo, `/o/${S.o1.slug}`);
await leo.waitForSelector('.person'); await leo.evaluate(() => __app.setClock('10:00')); await sleep(2200);
const tags = await leo.$$eval('.person', ps => ps.map(p => p.textContent));
const all = (await leo.$$eval('svg text', ts => ts.map(t => t.textContent))).join('|');
ok(all.includes(NICK) && all.includes('小李子'), '名牌显示昵称（柠檬 Bruce、小李子）');
ok(all.includes('阿青') && !all.includes('Qing'), '阿青没打开开关 → 仍显示用户名');
ok(!/\bBruce\|/.test(all + '|') || all.includes(NICK), '名牌不再单独显示用户名 Bruce');
ok(await leo.evaluate(() => [...document.querySelectorAll('svg title')].some(t => t.textContent === '@Bruce')), '名牌悬停提示 @Bruce');
await leo.screenshot({ path: OUT('nickname-office') });
await leo.click('#ganttToggle'); await leo.waitForSelector('#gantt .g-name'); await sleep(600);
const gn = await leo.$$eval('#gantt .g-name .nm', ns => ns.map(n => n.textContent));
ok(gn.some(t => t.includes(NICK)) && gn.some(t => t.includes('小李子')), '甘特图行显示昵称');
ok(await leo.$eval('#gantt .g-name[data-uid] .nm[title="@Bruce"]', () => true).catch(() => false), '甘特图名字悬停提示 @Bruce');
await leo.screenshot({ path: OUT('nickname-gantt') });
await leo.click('#ganttToggle'); await sleep(500);

console.log('举报弹窗：昵称（@用户名）');
const bid = S.U.Bruce.me ? S.U.Bruce.me.id : (await S.U.Bruce('/api/me')).me.id;
await leo.evaluate(uid => __app.personMenu(uid, { clientX: 500, clientY: 300 }), bid); await leo.waitForSelector('#ctx');
ok((await leo.textContent('#ctx .ctx-hd .nm')).includes('@Bruce'), '人物菜单头部显示昵称和 @用户名');
await leo.click('#ctx [data-report]'); await leo.waitForSelector('#rpTxt');
const h3 = await leo.textContent('.modal h3');
ok(h3.includes(`${NICK}（@Bruce）`), '举报标题：' + h3.trim());
await leo.click('#rpR [data-r="abuse"]'); await leo.fill('#rpTxt', 'v5 昵称举报测试'); await leo.click('#rpGo'); await sleep(900);

console.log('成员列表：管理员看到「昵称（@用户名）」，普通成员只看到昵称');
await bruce.evaluate(() => __app.membersModal()); await bruce.waitForSelector('.mem-list .mem');
const mem = await bruce.$$eval('.mem-list .mem .mn', ns => ns.map(n => n.textContent));
ok(mem.some(t => t.includes('小李子（@Leo）')), '办公室管理员：小李子（@Leo）');
await bruce.keyboard.press('Escape');
await leo.evaluate(() => __app.membersModal()); await leo.waitForSelector('.mem-list .mem');
const mem2 = await leo.$$eval('.mem-list .mem .mn', ns => ns.map(n => n.textContent));
ok(mem2.some(t => t.includes(NICK)) && !mem2.some(t => t.includes('@Bruce')), '普通成员只看到昵称');

console.log('后台：举报、用户、操作日志都显示「昵称（@用户名）」');
const adm = await as(S.U.admin, '/admin#reports'); await adm.waitForSelector('table'); await sleep(600);
const rpTxt = await adm.textContent('table');
ok(rpTxt.includes(`${NICK}（@Bruce）`) && rpTxt.includes('小李子（@Leo）'), '举报列表：被举报人、举报人都显示昵称（@用户名）');
await adm.screenshot({ path: OUT('nickname-admin') });
await adm.goto(BASE + '/admin#audit'); await adm.reload(); await adm.waitForSelector('table'); await sleep(600);
const au = await adm.textContent('table');
ok(au.includes('user.nick') && au.includes(`${NICK}（@Bruce）`) && au.includes('昵称：（无） → ' + NICK), '操作日志：记录昵称修改');
await adm.goto(BASE + '/admin#users'); await adm.reload(); await adm.waitForSelector('table'); await sleep(500);
ok((await adm.textContent('table')).includes('小李子（@Leo）'), '用户列表显示昵称（@用户名）');

console.log('英文界面');
const en = await as(S.U.Bruce, `/o/${S.o1.slug}`, 'en-US');
await en.evaluate(() => { document.cookie = 'lang=en; path=/'; }).catch(() => {});
await en.waitForSelector('.person'); await en.click('.me-chip'); await en.waitForSelector('#upShowNick'); await sleep(300);
const et = await en.textContent('#drop');
ok(/Edit nickname/.test(et) && /Show nickname/.test(et) && /Nickname/.test(et), '面板英文：Edit nickname / Show nickname');
await en.click('#drop [data-m="nick"]'); await en.waitForSelector('#nkIn'); await en.fill('#nkIn', 'admin'); await en.click('#nkSave'); await sleep(500);
ok(/too close to an admin/.test(await en.textContent('#nkErr')), '服务端错误也有英文：' + (await en.textContent('#nkErr')).trim());

await b.close();
console.log(fails ? `\n${fails} 项失败` : '\nv0.05 端到端全部通过');
process.exit(fails ? 1 : 0);
