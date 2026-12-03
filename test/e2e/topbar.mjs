// 顶栏「邀请搭子」：在「N 人在线」左边；只给能邀请的成员看；点开就是「成员与邀请」（链接 + 二维码）；1280 / 手机不挤
// 用法：node topbar.mjs http://127.0.0.1:PORT   （全新的临时数据库）
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed, client } from './seed.mjs';
const { BASE } = await testServer();
const SHOT = process.env.SHOT || '';
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const S = await seed(BASE), slug = S.o1.slug;
const b = await chromium.launch();
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
async function open(user, { vp = { width: 1280, height: 800 }, locale = 'zh-CN', mobile = false } = {}) {
  const ctx = await b.newContext({ locale, viewport: vp, deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile });
  if (user) await ctx.addCookies([cookieOf(user)]);
  const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; }); p.ctx = ctx;
  await p.goto(`${BASE}/o/${slug}`); await p.waitForSelector('.person'); await p.waitForTimeout(300); return p;
}
// 顶栏里的东西互不重叠、不出界
const layout = p => p.evaluate(() => {
  const bar = document.querySelector('.topbar'), vis = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const items = [...bar.querySelectorAll('.brand, .office-switch, .nav-tabs, #actions > *, #menuBtn, .gantt-toggle')].filter(vis).map(el => ({ n: el.id || el.className.split(' ')[0], r: el.getBoundingClientRect() }));
  let overlap = []; for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) { const a = items[i].r, c = items[j].r; if (a.left < c.right - 0.5 && c.left < a.right - 0.5 && a.top < c.bottom - 0.5 && c.top < a.bottom - 0.5 && !items[i].n.includes('brand') && !(a.left <= c.left && a.right >= c.right)) overlap.push(items[i].n + '×' + items[j].n); }
  const ic = document.querySelector('#inviteChip');
  return { overlap, out: items.filter(x => x.r.right > innerWidth + 0.5 || x.r.left < -0.5).map(x => x.n), sw: document.documentElement.scrollWidth, cw: innerWidth,
    next: ic && ic.nextElementSibling && ic.nextElementSibling.id, text: ic && ic.innerText.trim(), lblShown: !!(ic && vis(ic.querySelector('.lbl'))), visible: !!(ic && vis(ic)), h: ic && ic.getBoundingClientRect().height, oh: document.querySelector('#onlineChip') && document.querySelector('#onlineChip').getBoundingClientRect().height };
});

console.log('管理员 · 1280');
{ const p = await open(S.U.Bruce);
  const L = await layout(p);
  ok(L.visible && L.next === 'onlineChip', '「邀请搭子」紧挨在「N 人在线」左边');
  ok(L.text === '邀请搭子' && L.lblShown, '1280 下显示图标 + 文字「邀请搭子」');
  ok(L.h === L.oh, `和旁边的胶囊一样高（${L.h}px）`);
  ok(!L.overlap.length && !L.out.length && L.sw <= L.cw, '顶栏不挤：没有重叠、没有出界、没有横向滚动' + (L.overlap.length || L.out.length ? '：' + [...L.overlap, ...L.out].join(',') : ''));
  if (SHOT) await p.screenshot({ path: SHOT });
  await p.click('#inviteChip');
  await p.waitForSelector('#ivQr svg', { timeout: 8000 });
  const iv = await p.evaluate(() => ({ h: document.querySelector('.modal h3').textContent, link: document.querySelector('#ivLink').value, code: document.querySelector('#ivCode').textContent }));
  ok(/成员与邀请/.test(iv.h) && iv.link.includes(iv.code), '点击打开「成员与邀请」：邀请链接 + 二维码');
  await p.ctx.close(); }

console.log('其他宽度');
for (const w of [1024, 900, 800]) {
  const p = await open(S.U.Bruce, { vp: { width: w, height: 760 } }); const L = await layout(p);
  ok(L.visible && L.next === 'onlineChip' && !L.overlap.length && !L.out.length && L.sw <= L.cw, `${w}px：在、不挤${L.lblShown ? '' : '（只显示图标）'}` + (L.overlap.length || L.out.length ? '：' + [...L.overlap, ...L.out].join(',') : ''));
  await p.ctx.close();
}

console.log('English');
{ const p = await open(S.U.Bruce, { locale: 'en-US' }); const L = await layout(p);
  ok(L.text === 'Invite' && L.next === 'onlineChip', '英文：「Invite」');
  ok(await p.$eval('#inviteChip', e => e.title) === 'Invite buddies to this office', '英文提示：Invite buddies to this office');
  ok(!L.overlap.length && !L.out.length, '英文 1280 也不挤');
  await p.ctx.close(); }

console.log('手机');
{ const p = await open(S.U.Bruce, { vp: { width: 390, height: 844 }, mobile: true });
  ok(!(await layout(p)).visible, '手机顶栏不放（收在右上角菜单里）');
  await p.tap('#menuBtn'); await p.waitForTimeout(250);
  const L = await layout(p);
  ok(L.visible && L.lblShown && L.text === '邀请搭子' && L.next === 'onlineChip', '打开菜单：「邀请搭子」在「N 人在线」上面，带文字');
  if (process.env.SHOT_M) await p.screenshot({ path: process.env.SHOT_M });
  await p.tap('#inviteChip'); await p.waitForSelector('#ivQr svg', { timeout: 8000 });
  ok(true, '手机点开也是邀请弹窗');
  await p.ctx.close(); }

console.log('谁能看到');
{ const p = await open(S.U.Leo); ok(!!(await p.$('#inviteChip')), '普通成员（没限制邀请）：显示'); await p.ctx.close(); }
await S.U.Bruce(`/api/o/${slug}/settings`, { inviteAdminOnly: true, scenePublic: true }, 'PUT');
{ const p = await open(S.U.Leo); ok(!(await p.$('#inviteChip')) && !!(await p.$('#onlineChip')), '「仅管理员可邀请」时普通成员：不显示'); await p.ctx.close(); }
{ const p = await open(S.U.Bruce); ok(!!(await p.$('#inviteChip')), '「仅管理员可邀请」时管理员：仍显示'); await p.ctx.close(); }
{ const out = client(BASE); const r = await out('/api/register', { username: 'guest_k', password: 'secret123', avatar: 'a1', agree: true, email: 'gk' + Date.now() + '@example.com' });
  const p = await open(out); const role = await p.evaluate(() => __app.state.office && __app.state.office.role);
  ok(r.me && role === 'viewer' && !(await p.$('#inviteChip')), '旁观者（非成员看公开场景）：不显示');
  await p.goto(BASE + '/'); await p.waitForSelector('#trialBar', { timeout: 8000 }); // v0.08：没有办公室的人先进体验办公室
  ok(!(await p.$('#inviteChip')), '已登录但没有办公室（体验办公室）：不显示'); await p.ctx.close(); }
{ const ctx = await b.newContext({ locale: 'zh-CN', viewport: { width: 1280, height: 800 } }); const p = await ctx.newPage(); await p.goto(BASE + '/'); await p.waitForSelector('.ld-card');
  ok(!(await p.$('#inviteChip')), '没登录：不显示'); await ctx.close(); }
await S.U.Bruce(`/api/o/${slug}/settings`, { inviteAdminOnly: false, scenePublic: false }, 'PUT');
console.log('「N 人在线」是全站在线人数');
{ await new Promise(r => setTimeout(r, 6500)); // 等前面关掉的页面过了 4 秒宽限期
  const p = await open(S.U.Bruce), num = () => p.evaluate(() => parseInt(document.querySelector('#onlineChip').innerText, 10));
  await p.waitForFunction(() => parseInt(document.querySelector('#onlineChip').innerText, 10) === 1, null, { timeout: 8000 }).catch(() => {});
  ok(await num() === 1, '只有我在线：1 人');
  const ctx = await b.newContext({ locale: 'zh-CN', viewport: { width: 1280, height: 800 } }); await ctx.addCookies([cookieOf(S.U['老K'])]);
  const k = await ctx.newPage(); await k.goto(`${BASE}/o/${S.o2.slug}`); await k.waitForSelector('.person');
  const t0 = Date.now(); await p.waitForFunction(() => parseInt(document.querySelector('#onlineChip').innerText, 10) === 2, null, { timeout: 5000 }).catch(() => {});
  ok(await num() === 2, `别的办公室有人上线：变成 2 人（${Date.now() - t0}ms，不用刷新）`);
  const ids = await p.evaluate(() => (__app.state.live.online || []).map(Number));
  ok(!ids.includes(Number(S.U['老K'].me.id)), '只推人数：本办公室的在线名单里没有别的办公室的人');
  await ctx.close(); const t1 = Date.now();
  await p.waitForFunction(() => parseInt(document.querySelector('#onlineChip').innerText, 10) === 1, null, { timeout: 10000 }).catch(() => {});
  ok(await num() === 1, `TA 下线：回到 1 人（${Date.now() - t1}ms，含 4 秒宽限期）`);
  await p.ctx.close(); }
await b.close();
console.log(fails ? `\n${fails} 项失败` : '\n全部通过'); process.exit(fails ? 1 : 0);
