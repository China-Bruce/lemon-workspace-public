// Lemon Workspace 桌面端：首页 / 多办公室切换 / 语音（假音频设备，真实 WebRTC）/ 举报 / 管理后台处理与封号
// 注意：这里会测举报，服务器要用 REPORTS_ENABLED=1 启动（举报功能默认关闭）
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed } from './seed.mjs';
import { mkdirSync } from 'fs'; import { join } from 'path';
const SHOT_DIR = process.env.SHOT_DIR || 'screenshots'; mkdirSync(SHOT_DIR, { recursive: true }); const OUT = n => join(SHOT_DIR, n);
const { BASE } = await testServer();
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = await seed(BASE);
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
async function as(user, path, vp = { width: 1440, height: 900 }) {
  const ctx = await b.newContext({ locale: 'zh-CN',  viewport: vp, deviceScaleFactor: 2, permissions: ['microphone'] });
  if (user) await ctx.addCookies([cookieOf(user)]);
  const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; });
  p.on('dialog', d => { console.log('  ✗ 出现了浏览器原生弹窗：', d.message()); fails++; d.accept(); }); p.ctx = ctx;
  await p.goto(BASE + path); return p;
}
console.log('首页');
{ const p = await as(null, '/'); await p.waitForSelector('.ld-card'); await sleep(500); ok(/用户协议/.test(await p.textContent('.ld-card')), '首页有协议链接'); await p.screenshot({ path: OUT('lw-landing.png') }); await p.ctx.close(); }
{ const r = await fetch(BASE + '/terms'); const t = await r.text(); ok(r.ok && t.includes('草稿，需律师审核') && t.includes('不录制'), '/terms 用户协议草稿'); }
{ const r = await fetch(BASE + '/privacy'); const t = await r.text(); ok(r.ok && t.includes('草稿，需律师审核') && t.includes('180 天'), '/privacy 隐私政策草稿'); }

console.log('办公室 + 切换');
const bruce = await as(S.U.Bruce, `/o/${S.o1.slug}`);
await bruce.waitForSelector('.person'); await sleep(2600);
await bruce.screenshot({ path: OUT('lemon-home.png') });
await bruce.click('#officeSwitch'); await bruce.waitForSelector('#osMenu'); await sleep(300);
ok((await bruce.textContent('#osMenu')).includes('运维小屋'), '切换菜单里有两个办公室');
await bruce.screenshot({ path: OUT('lemon-offices.png') });
await bruce.keyboard.press('Escape'); await bruce.mouse.click(700, 700); await sleep(200);

console.log('语音（3 人）');
const leo = await as(S.U.Leo, `/o/${S.o1.slug}`), aq = await as(S.U['阿青'], `/o/${S.o1.slug}`);
for (const p of [bruce, leo, aq]) { await p.waitForSelector('#vJoin'); await p.click('#vJoin'); await p.waitForFunction(() => Voice.snapshot().joined, null, { timeout: 8000 }); await sleep(300); }
await leo.click('#vMic'); await aq.click('#vMic');
await bruce.waitForFunction(() => Object.values(Voice.snapshot().members).filter(m => !m.self && m.state === 'connected').length === 2, null, { timeout: 15000 }).catch(() => {});
const st = await bruce.evaluate(() => Voice.stats());
ok(Object.values(st).length === 2 && Object.values(st).every(s => s.state === 'connected'), 'Bruce 和另外两人的 WebRTC 连接都已建立');
await sleep(2500);
const st2 = await bruce.evaluate(() => Voice.stats());
ok(Object.values(st2).every(s => s.bytes > 0), '收到对方的音频数据（' + Object.values(st2).map(s => s.bytes).join(', ') + ' 字节）');
await bruce.waitForFunction(() => Voice.snapshot().members.some(m => !m.self && m.speaking), null, { timeout: 6000 }).catch(() => {});
ok(await bruce.evaluate(() => Voice.snapshot().members.some(m => !m.self && m.speaking)), '有人说话时显示说话光圈');
await bruce.mouse.move(5, 300); await sleep(400);
await bruce.screenshot({ path: OUT('lemon-voice.png') });

console.log('举报');
const leoBox = await bruce.$eval(`.person[data-uid="${S.U.Leo.me.id}"]`, e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
await bruce.mouse.click(leoBox[0], leoBox[1], { button: 'right' }); await bruce.waitForSelector('#ctx');
ok(/举报/.test(await bruce.textContent('#ctx')) && /移出语音/.test(await bruce.textContent('#ctx')), '管理员右键菜单：举报 / 移出语音 / 移出并拉黑');
await bruce.click('#ctx [data-report]'); await bruce.waitForSelector('#rpR');
await bruce.click('#rpGo'); ok(/请选择/.test(await bruce.textContent('#rpErr')), '必须选原因');
await bruce.click('#rpR [data-r="other"]'); await bruce.click('#rpGo'); ok(/必填|填写说明/.test(await bruce.textContent('#rpErr')), '选「其他」必须写说明');
await bruce.click('#rpR [data-r="abuse"]'); await bruce.fill('#rpTxt', '下午 3 点左右在语音里骂人，大家都听到了'); await sleep(200);
await bruce.screenshot({ path: OUT('lemon-report.png') });
await bruce.click('#rpGo'); await sleep(500);
ok(!(await bruce.$('#rpR')), '举报已提交');
const again = await S.U.Bruce(`/api/o/${S.o1.slug}/reports`, { targetId: S.U.Leo.me.id, reason: 'abuse' });
ok(again.status === 429, '24 小时内不能重复举报');
await S.U['阿青'](`/api/o/${S.o1.slug}/reports`, { targetId: S.U.Leo.me.id, reason: 'harass', detail: '反复私信' });

console.log('管理后台');
const adm = await as(S.U.admin, '/admin#reports');
await adm.waitForSelector('[data-rp]'); await sleep(400);
const rows = await adm.$$eval('tbody tr', t => t.length);
ok(rows === 2, '后台看到 2 条待处理举报');
ok(/被举报人/.test(await adm.textContent('.card')) && /127\.0\.0\.1|::1|::ffff/.test(await adm.textContent('.card')), '举报附带双方语音进出时间和 IP');
await adm.screenshot({ path: OUT('lemon-admin-reports.png') });
await adm.click('[data-rp]'); await adm.waitForSelector('#hBan');
await adm.check('#hBan'); await adm.click('#hDays [data-d="7"]'); await adm.fill('#hNote', '核实属实，封号 7 天');
await adm.click('#hGo'); await sleep(1200);
await leo.waitForSelector('.ui-dlg [data-ui-ok]', { timeout: 6000 }).catch(() => {});
ok(/封禁/.test(await leo.textContent('.ui-dlg').catch(() => '')), '被封号的人立即看到站内提示弹窗');
await leo.click('.ui-dlg [data-ui-ok]').catch(() => {});
await leo.waitForURL(BASE + '/', { timeout: 6000 }).catch(() => {});
ok(leo.url() === BASE + '/', '被封号的人立即被踢回首页');
ok(!(await bruce.evaluate(uid => Voice.snapshot().members.some(m => m.uid === uid), S.U.Leo.me.id)), '被封号的人立即离开语音');
const lg = await S.U.Leo('/api/me'); ok(!lg.me, '被封号后会话失效');
for (const t of ['users', 'offices', 'voice', 'audit', 'recharge', 'logs']) {
  await adm.click(`[data-tab="${t}"]`); await sleep(500);
  ok(!(await adm.$('.denied')) && (await adm.$$('tbody tr')).length > 0, `后台「${t}」页正常`);
  if (t === 'audit') { ok(/user\.ban/.test(await adm.textContent('.card')), '操作日志记录了封号'); await adm.screenshot({ path: OUT('lw-audit.png') }); }
  if (t === 'voice') await adm.screenshot({ path: OUT('lw-voicelog.png') });
  if (t === 'offices') {
    await adm.click(`[data-omem="${S.o1.id || ''}"]`).catch(() => {});
  }
}
// 冻结
await adm.click('[data-tab="offices"]'); await sleep(400);
await adm.click('[data-freeze]'); await adm.waitForSelector('.ui-dlg .ui-in');
ok(await adm.locator('.ui-dlg.is-danger [data-ui-ok].danger-solid').count() === 1, '冻结用的是站内弹窗（危险样式）');
await adm.fill('.ui-dlg .ui-in', '测试冻结'); await adm.click('[data-ui-ok]'); await sleep(800);
await bruce.waitForSelector('body.frozen', { timeout: 5000 }).catch(() => {});
ok(await bruce.evaluate(() => document.body.classList.contains('frozen')), '冻结后办公室页面立即显示冻结条');
await adm.click('[data-unfreeze]'); await sleep(600);
await b.close();
console.log(fails ? `\n${fails} 项失败` : '\n全部通过');
process.exit(fails ? 1 : 0);
