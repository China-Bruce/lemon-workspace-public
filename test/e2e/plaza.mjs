// Lemon Workspace v0.12：广场（按需加载、发帖、筛选、推荐、申请加入与审批、英文、手机）
// 用法：node plaza.mjs http://127.0.0.1:PORT   （全新的临时数据库）
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed, client } from './seed.mjs';
const { BASE } = await testServer();
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const until = async (p, fn, arg, ms = 5000) => { try { await p.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const S = await seed(BASE), U = S.U, o1 = S.o1.slug, o2 = S.o2.slug;
const reg = async u => { const c = client(BASE); const r = await c('/api/register', { username: u, password: 'secret123', avatar: 'a8', agree: true, email: u + Math.random().toString(36).slice(2, 8) + '@example.com' }); if (!r.me) throw new Error(r.error); return c; };
const neo = await reg('Neo'), ivy = await reg('Ivy');
const b = await chromium.launch();
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
async function open(user, path, { locale = 'zh-CN', vp = { width: 1280, height: 800 } } = {}) {
  const ctx = await b.newContext({ locale, viewport: vp, isMobile: vp.width < 700, hasTouch: vp.width < 700 });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('ckHint', '1'); } catch {} });
  if (user) await ctx.addCookies([cookieOf(user)]);
  const p = await ctx.newPage(); p.ctx = ctx; p.plazaJs = 0;
  p.on('pageerror', e => { console.log('  ✗ PAGEERR', e.message); fails++; });
  p.on('console', m => { if (m.type() === 'error' && !/403|404|Forbidden|Not Found/.test(m.text())) { console.log('  ✗ console.error', m.text()); fails++; } });
  p.on('request', r => { if (/\/js\/plaza(\.[0-9a-f]{8})?\.js$/.test(new URL(r.url()).pathname)) p.plazaJs++; });
  await p.goto(BASE + path, { waitUntil: 'load' }); return p;
}
const cards = p => p.$$eval('#plazaView .pz-card', els => els.map(e => e.innerText));

console.log('1. 「广场」在「我的工作」右边，按需加载');
{ const p = await open(U.Bruce, '/o/' + o1);
  ok(await until(p, () => document.querySelector('.desk')), '办公室加载完成');
  const tabs = await p.$$eval('#navTabs [data-tab]', els => els.map(e => e.textContent.trim()));
  ok(tabs.join(',') === '办公室,我的工作,广场', '顶部 Tab：' + tabs.join(' / '));
  await p.waitForTimeout(600);
  ok(p.plazaJs === 0, '没点「广场」之前不下载 plaza.js');
  await p.click('#navTabs [data-tab="plaza"]');
  ok(await until(p, () => window.Plaza && !document.querySelector('#plazaView').hidden && document.querySelector('#plazaView .pz-head')), '点「广场」后加载并显示');
  ok(p.plazaJs === 1 && (await p.evaluate(() => location.hash)) === '#plaza' && await p.evaluate(() => document.querySelector('#officeView').hidden), 'plaza.js 只下载一次，地址带 #plaza，办公室视图隐藏');
  ok(await until(p, () => /广场上还没有帖子/.test(document.querySelector('#plazaView').innerText)), '空状态');

  console.log('2. 发招募帖（办公室名自动带上）');
  await p.click('#plazaView .pz-head .btn');
  ok(await until(p, () => document.querySelector('.modal #pzBody')), '打开发帖弹窗');
  await p.click('.modal [data-k="recruit"]');
  ok(await p.$$eval('.modal [data-o]', els => els.length) === 2, 'Bruce 在两个办公室：可以选为哪个办公室招募');
  await p.click(`.modal [data-o="${o1}"]`);
  ok(await until(p, () => /柠檬产品部/.test(document.querySelector('#pzPre').textContent)), '办公室名作为前缀显示');
  await p.fill('#pzBody', '招募考研搭子，每天一起打卡');
  await p.click('#pzSend');
  ok(await until(p, () => /招募考研搭子/.test(document.querySelector('#plazaView .pz-list').innerText)), '发布后出现在列表里');
  const c = (await cards(p))[0];
  ok(/柠檬产品部/.test(c) && /工位 \d\/6/.test(c) && /人在线/.test(c) && /5 位成员/.test(c) && /进入/.test(c), '招募卡片：办公室名、工位占用、在线、成员数，自己是成员显示「进入」');
  await p.ctx.close(); }

console.log('3. 求收留 + 刷新可见 + 筛选');
{ const p = await open(neo, '/#plaza');
  ok(await until(p, () => document.querySelector('#plazaView .pz-card')), '没有办公室的新用户直接打开 /#plaza');
  ok(await p.evaluate(() => !document.querySelector('#lobby') || document.querySelector('#lobby').hidden), '大厅卡片收起');
  await p.click('#plazaView .pz-head .btn');
  await until(p, () => document.querySelector('.modal #pzBody'));
  ok(await p.$$eval('.modal [data-k="recruit"]', els => els[0] && els[0].disabled), '没有办公室时不能发招募帖');
  await p.fill('#pzBody', '求远程办公室收留');
  await p.click('#pzSend');
  ok(await until(p, () => /求远程办公室收留/.test(document.querySelector('#plazaView .pz-list').innerText)), '发出求收留帖');
  ok(await until(p, () => /还没有人推荐/.test(document.querySelector('#plazaView').innerText)), '发帖人看到「还没有人推荐」');
  await p.click('#plazaView [data-kind="recruit"]');
  ok(await until(p, () => { const t = document.querySelector('#plazaView .pz-list').innerText; return /招募考研搭子/.test(t) && !/求远程办公室收留/.test(t); }), '筛选「招募」');
  await p.click('#plazaView [data-kind="seek"]');
  ok(await until(p, () => { const t = document.querySelector('#plazaView .pz-list').innerText; return !/招募考研搭子/.test(t) && /求远程办公室收留/.test(t); }), '筛选「求收留」');
  await p.click('#plazaView [data-kind=""]');
  await p.ctx.close(); }

console.log('4. 推荐办公室（老K 是「运维小屋」管理员 → 对方点了直接加入）');
{ const p = await open(U['老K'], '/o/' + o2 + '#plaza');
  ok(await until(p, () => /求远程办公室收留/.test(document.querySelector('#plazaView').innerText)), '刷新后看到新帖');
  await p.click('#plazaView [data-rec]');
  ok(await until(p, () => document.querySelector('.modal [data-o]')), '推荐弹窗列出自己的办公室');
  await p.click('.modal #pzSend');
  ok(await until(p, () => /1 个推荐/.test(document.querySelector('#plazaView').innerText)), '推荐后显示「1 个推荐」');
  await p.ctx.close(); }
{ const p = await open(neo, '/#plaza');
  ok(await until(p, () => document.querySelector('#plazaView [data-accept]')), 'Neo 在帖子上看到推荐');
  const t = await p.evaluate(() => document.querySelector('#plazaView').innerText);
  ok(/运维小屋/.test(t) && /来自/.test(t) && /给你推荐了办公室「运维小屋」/.test(t), '推荐详情 + 通知');
  await p.click('#plazaView [data-accept]');
  ok(await until(p, () => /\/o\//.test(location.pathname), null, 8000), '点「加入」直接进入办公室');
  ok(await until(p, () => /已加入「运维小屋」/.test(document.querySelector('#toast') ? document.querySelector('#toast').textContent : '') || document.querySelector('.desk'), null, 8000), '进入办公室');
  await p.ctx.close(); }

console.log('5. 私密办公室的「申请加入」页 + 管理员同意');
{ const p = await open(ivy, '/#plaza');
  ok(await until(p, () => document.querySelector('#plazaView [data-apply]')), 'Ivy 在招募帖上看到「申请加入」');
  await p.click('#plazaView .pz-office');
  ok(await until(p, () => document.querySelector('#landing .jp-card #apJoin'), null, 8000), '点办公室名：私密办公室显示申请页');
  const t = await p.evaluate(() => document.querySelector('#landing').innerText);
  ok(/柠檬产品部/.test(t) && /工位 \d\/6/.test(t) && /5 位成员/.test(t), '申请页有办公室名和统计');
  await p.click('#apJoin');
  ok(await until(p, () => /已申请/.test(document.querySelector('#landing').innerText)), '申请后显示「已申请」');
  await p.ctx.close(); }
{ const p = await open(U.Bruce, '/o/' + o1);
  ok(await until(p, () => document.querySelector('#navTabs [data-tab="plaza"] .badge-dot')), 'Bruce 的「广场」Tab 有红点');
  await p.click('#navTabs [data-tab="plaza"]');
  ok(await until(p, () => /Ivy 申请加入「柠檬产品部」/.test(document.querySelector('#plazaView').innerText)), '通知：Ivy 申请加入');
  ok(await until(p, () => !document.querySelector('#navTabs [data-tab="plaza"] .badge-dot')), '打开广场后红点消失');
  await p.click('#plazaView [data-act="approve"]');
  ok(await until(p, () => /已同意/.test(document.querySelector('#plazaView .pz-notes').innerText)), '同意后通知显示「已同意」');
  await p.ctx.close(); }
{ const p = await open(ivy, '/o/' + o1);
  ok(await until(p, () => document.querySelector('.desk') && !document.querySelector('#specBanner')), 'Ivy 现在能进办公室');
  await p.ctx.close(); }

console.log('6. 删除自己的帖子');
{ const p = await open(neo, '/#plaza');
  ok(await until(p, () => document.querySelector('#plazaView .pz-del')), '自己的帖子有删除按钮');
  const n = (await cards(p)).length;
  await p.click('#plazaView .pz-del');
  await until(p, () => document.querySelector('[data-ui-ok]'));
  await p.click('[data-ui-ok]');
  ok(await until(p, n => document.querySelectorAll('#plazaView .pz-card').length === n - 1, n), '确认后帖子消失');
  await p.ctx.close(); }

console.log('7. 英文界面');
{ const p = await open(U.Leo, '/o/' + o1 + '#plaza', { locale: 'en-US' });
  ok(await until(p, () => document.querySelector('#plazaView .pz-card') && document.documentElement.lang === 'en'), '英文界面打开广场');
  await p.waitForTimeout(300);
  const t = await p.evaluate(() => document.querySelector('#plazaView').innerText + '\n' + document.querySelector('#navTabs').innerText);
  const zh = t.split('\n').filter(l => /[\u4e00-\u9fff]/.test(l) && !/柠檬产品部|招募考研搭子|阿青|周周/.test(l));
  ok(/Plaza/.test(t) && /Recruiting/.test(t) && /Desks \d\/6/.test(t) && /members/.test(t), '广场文案是英文');
  ok(zh.length === 0, '除了用户写的内容没有中文：' + (zh.join(' | ') || '无'));
  await p.ctx.close(); }

console.log('8. 手机');
{ const p = await open(U.Leo, '/o/' + o1, { vp: { width: 390, height: 844 } });
  ok(await until(p, () => document.querySelector('#actions .mob-tabs [data-tab="plaza"]')), '手机底部 Tab 有「广场」');
  await p.click('#menuBtn'); await p.click('#actions .mob-tabs [data-tab="plaza"]');
  ok(await until(p, () => document.querySelector('#plazaView .pz-card')), '手机打开广场');
  const r = await p.evaluate(() => ({ sw: document.querySelector('#plazaView').scrollWidth, cw: document.querySelector('#plazaView').clientWidth, card: document.querySelector('#plazaView .pz-card').getBoundingClientRect().width }));
  ok(await p.evaluate(() => !document.body.classList.contains('menu-open')), '点 Tab 后菜单收起');
  ok(r.sw <= r.cw + 1 && r.card > 300, `没有横向滚动，卡片宽 ${Math.round(r.card)}`);
  await p.waitForTimeout(300); if (process.env.SHOT_DIR) await p.screenshot({ path: process.env.SHOT_DIR + '/plaza-mobile.png' });
  await p.ctx.close(); }
{ const p = await open(U.Bruce, '/o/' + o1 + '#plaza'); await until(p, () => document.querySelector('#plazaView .pz-card')); ok(await p.evaluate(() => [...document.querySelectorAll('#navTabs button.on')].map(b => b.dataset.tab).join()) === 'plaza', '只有「广场」Tab 高亮'); await p.waitForTimeout(300); if (process.env.SHOT_DIR) await p.screenshot({ path: process.env.SHOT_DIR + '/plaza-desktop.png' }); await p.ctx.close(); }

await b.close();
console.log(fails ? `\n✗ ${fails} 项失败` : '\n全部通过'); process.exit(fails ? 1 : 0);
