// Lemon Workspace v0.04：顶栏字标 / 在线人数 / 底部图例 / 办公室公开 + 旁观 / 我的工作下拉 / 私密任务 / 最后使用 / 站内弹窗 / 邮箱注册与找回 / 夜间灯光
// 用法：node v4.mjs http://127.0.0.1:PORT   （截图放在 SHOT_DIR，默认 screenshots/，文件名 lemon-v4-*.png）
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed, client } from './seed.mjs';
import { mkdirSync } from 'fs'; import { join } from 'path';
const SHOT_DIR = process.env.SHOT_DIR || 'screenshots'; mkdirSync(SHOT_DIR, { recursive: true }); const OUT = n => join(SHOT_DIR, 'lemon-v4-' + n + '.png');
const { BASE } = await testServer();
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = await seed(BASE);
const b = await chromium.launch();
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
const VP = { width: 1280, height: 800 };
async function as(user, path, vp = VP) {
  const ctx = await b.newContext({ locale: 'zh-CN', viewport: vp, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('ckHint', '1'); } catch {} }); // 截图里不要「今天还没领积分」的提示
  if (user) await ctx.addCookies([cookieOf(user)]);
  const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; });
  p.on('dialog', d => { console.log('  ✗ 出现了浏览器原生弹窗：', d.message()); fails++; d.dismiss(); });
  p.ctx = ctx; await p.goto(BASE + path); return p;
}
const box = async (p, sel) => p.$eval(sel, e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; });
const overlap = (a, c) => a.l < c.r && c.l < a.r && a.t < c.b && c.t < a.b;

console.log('顶栏：字标 + 在线人数 + 商店');
const bruce = await as(S.U.Bruce, `/o/${S.o1.slug}`);
await bruce.waitForSelector('.person'); await bruce.evaluate(() => __app.setClock('10:00')); await sleep(2200);
ok(await bruce.isVisible('#siteName') && await bruce.isVisible('#todayLabel'), '1280px 下显示 Lemon Workspace 字标和下面的小字');
ok(/Lemon\s*Workspace/.test(await bruce.textContent('#siteName')) && (await bruce.textContent('#todayLabel')).trim().length > 0, '字标文字 + 日期小字');
const chip = await bruce.textContent('#onlineChip'); ok(/^\s*\d+ 人在线\s*$/.test(chip), '在线人数：' + chip.trim());
ok(await bruce.$eval('#onlineChip', e => !!e.nextElementSibling && /商店/.test(e.nextElementSibling.textContent)), '在线人数在商店按钮左边');
ok(await bruce.$eval('#onlineChip .breath', e => getComputedStyle(e).animationName !== 'none'), '绿色呼吸灯有动画');
{ const a = await box(bruce, '.brand-text'), o = await box(bruce, '#officeSwitch'), n = await box(bruce, '#navTabs'), c = await box(bruce, '#onlineChip');
  ok(!overlap(a, o) && !overlap(o, n) && !overlap(n, c), '字标 / 办公室切换 / 导航 / 在线人数互不重叠'); }
await bruce.screenshot({ path: OUT('01-topbar'), clip: { x: 0, y: 0, width: 1280, height: 120 } });
await bruce.screenshot({ path: OUT('01-office') });

console.log('底部图例不被语音条挡住');
{ const lg = await box(bruce, '#legend'), vd = await box(bruce, '#voiceDock');
  ok(!overlap(lg, vd), `图例（${Math.round(lg.l)}–${Math.round(lg.r)}）和语音条（${Math.round(vd.l)}–${Math.round(vd.r)}）不重叠`);
  ok(Math.abs(lg.l - 24) <= 2, `图例贴左边（${Math.round(lg.l)}px，v0.05 起右下角留给视角控件）`); }
await bruce.screenshot({ path: OUT('02-legend'), clip: { x: 0, y: 640, width: 1280, height: 160 } });

console.log('办公室设置：两个公开滑块');
await bruce.evaluate(() => __app.officeSettings()); await bruce.waitForSelector('#osScenePub');
ok(!(await bruce.isChecked('#osScenePub')) && !(await bruce.isChecked('#osWorkPub')), '默认都不公开');
await bruce.click('label:has(#osScenePub)'); await bruce.click('label:has(#osWorkPub)');
await bruce.$eval('#osScenePub', e => e.closest('.os-sec').scrollIntoView({ block: 'center' })); await sleep(300);
await bruce.screenshot({ path: OUT('03-settings-public') });
await bruce.click('#osSave'); await sleep(900);
{ const r = await S.U.Bruce(`/api/o/${S.o1.slug}`); ok(r.office.scenePublic && r.office.workPublic, '保存后服务端两项都公开'); }

console.log('私密任务');
await bruce.click('#ganttToggle'); await bruce.waitForSelector('#gantt [data-add]'); await sleep(500);
await bruce.click('#gantt [data-add]'); await bruce.waitForSelector('#tPriv');
await bruce.fill('#tTitle', '薪酬方案（保密）');
await bruce.click('label:has(#tPriv)'); ok(await bruce.isChecked('#tPriv'), '打开「文字仅自己看到」');
await bruce.selectOption('#tStart', '15:00'); await sleep(100); await bruce.selectOption('#tEnd', '17:00');
await sleep(200); await bruce.screenshot({ path: OUT('07-task-private') });
await bruce.click('#tSave'); await sleep(900);
ok(await bruce.locator('#gantt .bar[data-private]', { hasText: '薪酬方案（保密）' }).count() === 1, '自己看到原文 + 锁图标');
const leo = await as(S.U.Leo, `/o/${S.o1.slug}`); await leo.waitForSelector('.person');
await leo.evaluate(() => __app.setClock('10:00')); await leo.click('#ganttToggle'); await leo.waitForSelector('#gantt .bar'); await sleep(600);
ok(await leo.locator('#gantt .bar[data-private]', { hasText: '****' }).count() === 1, '同事看到的是 ****');
ok(!(await leo.content()).includes('薪酬方案'), '同事页面里没有原文');
{ const raw = await (await fetch(`${BASE}/api/o/${S.o1.slug}/gantt`, { headers: { cookie: S.U.Leo.cookie } })).text(); ok(!raw.includes('薪酬方案') && raw.includes('****'), '接口返回给同事的就是 ****（原文不出服务器）'); }
await leo.screenshot({ path: OUT('07-task-others-see') });

console.log('旁观：所有登录用户');
await leo.keyboard.press('Escape'); await leo.click('#ganttToggle').catch(() => {}); await sleep(300);
await leo.click('#officeSwitch'); await leo.waitForSelector('#osMenu [data-a="all"]'); await leo.click('#osMenu [data-a="all"]');
// v0.13：「浏览所有办公室 ›」→ 广场「所有办公室」（官方 / 公开 / 仅参观 / 私密）
await leo.waitForSelector('#pzDir .pz-oc'); await sleep(400);
{ const tiers = await leo.$$eval('#pzDir .pz-sec', a => a.map(e => e.dataset.tier + ':' + [...e.querySelectorAll('.pz-oc [translate=no]')].map(x => x.textContent).join(',')));
  ok(tiers.some(t => /^view:.*柠檬产品部/.test(t)) && tiers.some(t => /^private:.*运维小屋/.test(t)) && tiers.findIndex(t => t.startsWith('view')) < tiers.findIndex(t => t.startsWith('private')), '仅参观在上、私密在下：' + tiers.join(' / '));
  ok(await leo.$eval('#pzDir .pz-sec[data-tier=private] .pz-oc', e => /申请加入/.test(e.textContent)), '私密办公室：只能申请加入');
  ok(await leo.locator('#pzDir .pz-oc .breath:not(.off)').count() >= 1, '有人在线的办公室亮绿色呼吸灯'); }
await leo.screenshot({ path: OUT('04-spectate-menu') });
await leo.ctx.close();

const k = await as(S.U['老K'], `/o/${S.o2.slug}`); await k.waitForSelector('.person');
await k.evaluate(() => __app.setClock('10:00'));
await k.click('#officeSwitch'); await k.click('#osMenu [data-a="all"]'); await k.waitForSelector('#pzDir .pz-oc');
await k.click(`#pzDir .pz-oc [data-go="${S.o1.slug}"].btn`);
await k.waitForURL(`**/o/${S.o1.slug}`); await k.waitForSelector('.person'); await k.evaluate(() => __app.setClock('10:00')); await sleep(1800);
ok(await k.isVisible('.spec-banner'), '旁观提示条');
ok(await k.$eval('#vJoin', e => e.disabled).catch(() => true), '旁观者不能加入语音（按钮禁用）');
{ const r = await S.U['老K'](`/api/o/${S.o1.slug}`); ok(r.office.role === 'viewer', '服务端角色 = viewer'); }
{ const ms = await S.U.Bruce(`/api/o/${S.o1.slug}/members`).catch(() => null); if (ms && ms.members) ok(!ms.members.some(m => m.username === '老K'), '旁观者不算成员'); }
await k.screenshot({ path: OUT('05-spectating') });
await k.ctx.close();

console.log('我的工作：只显示当前办公室的任务（v0.17 起去掉了办公室下拉）');
await bruce.keyboard.press('Escape'); await bruce.evaluate(() => __app.setTab('mywork')); await bruce.waitForSelector('#mwTabs [data-view]'); await sleep(500);
ok(await bruce.locator('#mwOffice').count() === 0, '没有办公室下拉');
await bruce.screenshot({ path: OUT('06-mywork') });

console.log('站内弹窗');
await bruce.evaluate(() => __app.setTab('office')); await sleep(400);
const mia = await as(S.U.Mia, `/o/${S.o1.slug}`); await mia.waitForSelector('.person'); await mia.evaluate(() => __app.setClock('10:00')); await sleep(800);
await mia.click('[data-act="menu"]'); await mia.waitForSelector('[data-m="quit"]', { timeout: 4000 }).catch(() => {});
if (await mia.$('[data-m="quit"]')) await mia.click('[data-m="quit"]');
await mia.waitForSelector('.ui-dlg [data-ui-ok]'); await sleep(350);
ok(await mia.locator('.ui-dlg.is-danger [data-ui-ok].danger-solid').count() === 1, '退出办公室：站内确认弹窗 + 危险样式');
await mia.screenshot({ path: OUT('09-modal') });
await mia.keyboard.press('Escape'); await sleep(300);
ok(!(await mia.$('.ui-dlg')), 'Esc 取消'); { const r = await S.U.Mia(`/api/o/${S.o1.slug}`); ok(r.office.role === 'member', '取消后仍是成员'); }
await mia.ctx.close();

console.log('管理后台：最后使用');
const adm = await as(S.U.admin, '/admin#offices'); await adm.waitForSelector('[data-last]'); await sleep(400);
ok(await adm.locator('th', { hasText: '最后使用' }).count() === 1, '办公室表格有「最后使用」列');
ok(/分钟前|刚刚/.test(await adm.locator('tr', { hasText: '柠檬产品部' }).locator('[data-last]').textContent()), '柠檬产品部显示最近使用时间');
await adm.screenshot({ path: OUT('08-admin-last-used') });
await adm.ctx.close();

console.log('注册填邮箱 / 找回密码');
const g = await as(null, '/'); await g.waitForSelector('.ld-card'); await sleep(400);
await g.click('[data-l="register"]'); await g.waitForSelector('#authForm input[name=email]');
await g.fill('#authForm input[name=username]', '新同事'); await g.fill('#authForm input[name=email]', 'newbie@example.com'); await g.fill('#authForm input[name=password]', 'secret123');
await sleep(200); await g.screenshot({ path: OUT('10-register-email') });
await g.click('.modal .tabs [data-mode="login"]'); await sleep(200);
const fl = await g.$('#forgotLink'); ok(!!fl, '登录框里有「忘记密码？」');
await g.goto(BASE + '/forgot'); await g.waitForSelector('#fgForm'); await sleep(300);
await g.screenshot({ path: OUT('11-forgot') });
await g.fill('#fgForm input', 'nobody@example.com'); await g.click('#fgForm button[type=submit]'); await g.waitForSelector('.ok-box'); await sleep(300);
ok(/如果这个邮箱注册过账号/.test(await g.textContent('.ok-box')), '提交后统一提示（不暴露邮箱是否注册）');
await g.screenshot({ path: OUT('11-forgot-sent') });
await g.goto(BASE + '/reset?token=bad'); await g.waitForSelector('.pw-card'); await sleep(300);
ok(/链接已失效/.test(await g.textContent('.pw-card')), '无效 token 显示「链接已失效」');
await g.ctx.close();

console.log('夜间模式');
await bruce.keyboard.press('Escape');
await bruce.evaluate(() => __app.setClock('22:00')); await sleep(600);
ok(await bruce.$eval('#office', e => e.dataset.daylight) === 'night', '22:00 = 夜间');
await bruce.screenshot({ path: OUT('12-night') });
ok(await bruce.$$eval('#office .lampglow, #office .daylight .desklamp, #office .daylight .mon', n => n.filter(e => !e.closest('.pendant') && (e.classList.contains('desklamp') || e.classList.contains('mon') || (e.parentNode && e.parentNode.querySelector('.desk-top')))).length) === 0, '夜间：工位和人身上没有光斑');
await bruce.screenshot({ path: `${process.env.SHOT_DIR || 'screenshots'}/lemon-v4b-night.png` });
await bruce.evaluate(() => __app.setClock('10:00'));
await b.close();
console.log(fails ? `\n${fails} 项失败` : '\n✓ v0.04 全部通过');
process.exit(fails ? 1 : 0);
