// Lemon Workspace 手机端 + 邀请二维码 端到端测试（Playwright：iPhone 13 + Pixel 7 模拟）
// 注意：这里会测举报，服务器要用 REPORTS_ENABLED=1 启动（举报功能默认关闭）
// node mobile.mjs http://127.0.0.1:3961   （服务需用全新数据库启动）
import { chromium, devices } from 'playwright';
import { testServer } from './_server.mjs';
import { createRequire } from 'module';
import { seed } from './seed.mjs';
import { mkdirSync } from 'fs'; import { join } from 'path';
const SHOT_DIR = process.env.SHOT_DIR || 'screenshots'; mkdirSync(SHOT_DIR, { recursive: true }); const OUT = n => join(SHOT_DIR, n);
const require = createRequire(import.meta.url);
const jsQR = require('jsqr'); const { PNG } = require('pngjs');
const { BASE } = await testServer();
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const decode = buf => { const png = PNG.sync.read(buf); const r = jsQR(new Uint8ClampedArray(png.data), png.width, png.height); return r && r.data; };
const S = await seed(BASE);
const JOIN = `${BASE}/join/${S.o1.code}`;
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const errs = (p, tag) => { p.on('pageerror', e => { console.log(`  [${tag}] PAGEERR`, e.message); fails++; }); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });

console.log('邀请弹窗 + 二维码（桌面）');
{
  const ctx = await b.newContext({ locale: 'zh-CN',  viewport: { width: 1280, height: 820 }, deviceScaleFactor: 2 });
  await ctx.addCookies([cookieOf(S.U.Bruce)]);
  const p = await ctx.newPage(); errs(p, 'desk');
  await p.goto(`${BASE}/o/${S.o1.slug}`); await p.waitForSelector('.person'); await sleep(800);
  await p.click('[data-act="menu"]'); await sleep(200); await p.click('#drop [data-m="members"]'); await p.waitForSelector('#ivQr svg'); await sleep(500);
  ok((await p.inputValue('#ivLink')) === JOIN, '邀请链接 = 当前域名 /join/邀请码');
  ok(await p.$eval('#ivQr svg', s => !!s.querySelector('image')), '二维码中间有柠檬图标');
  const qr = decode(await p.locator('#ivQr').screenshot());
  ok(qr === JOIN, '用 jsQR 解码弹窗里的二维码 = 邀请链接（' + qr + '）');
  await p.screenshot({ path: OUT('lemon-invite.png') });
  const card = await p.evaluate(u => Invite.card({ officeName: '柠檬产品部', inviter: 'Bruce', url: u }), JOIN);
  const cardBuf = Buffer.from(card.split(',')[1], 'base64');
  const png = PNG.sync.read(cardBuf);
  ok(png.width === 750 && png.height === 1060, '邀请卡片 PNG 750×1060');
  ok(decode(cardBuf) === JOIN, '解码邀请卡片里的二维码 = 邀请链接');
  require('fs').writeFileSync(OUT('lemon-invite-card.png'), cardBuf);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#ivCard')]);
  ok(/\.png$/.test(dl.suggestedFilename()), '「保存二维码图片」下载 ' + dl.suggestedFilename());
  // 重置邀请码：旧链接失效
  await p.click('#ivReset'); await p.waitForSelector('.ui-dlg [data-ui-ok]'); await p.click('.ui-dlg [data-ui-ok]'); await sleep(700);
  const newLink = await p.inputValue('#ivLink');
  ok(newLink !== JOIN && decode(await p.locator('#ivQr').screenshot()) === newLink, '重置后链接和二维码都换成新的');
  const old = await (await fetch(`${BASE}/api/invite/${S.o1.code}`)).json();
  ok(!old.office, '旧邀请码失效');
  S.o1.code = newLink.split('/').pop();
  await ctx.close();
}
const JOIN2 = `${BASE}/join/${S.o1.code}`;

for (const [dev, name, desk] of [['iPhone 13', 'iPhone', 6], ['Pixel 7', 'Android', 0]]) {
  console.log(`\n${name}（${dev}）`);
  const ctx = await b.newContext({ locale: 'zh-CN',  ...devices[dev], permissions: ['microphone'] });
  const p = await ctx.newPage(); errs(p, name);
  const cdp = await ctx.newCDPSession(p);
  const touch = async (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
  const vw = devices[dev].viewport.width;

  // 未登录打开邀请链接
  await p.goto(JOIN2); await p.waitForSelector('.jp-card'); await sleep(600);
  ok((await p.textContent('.jp-card')).includes('柠檬产品部') && (await p.textContent('.jp-card')).includes('Bruce'), '未登录：看到办公室名称和邀请人');
  ok(await p.$eval('.jp-card', e => e.getBoundingClientRect().width) <= vw, '加入页不超出屏幕宽度');
  if (name === 'iPhone') await p.screenshot({ path: OUT('lemon-mobile-join.png') });
  // 注册并加入
  await p.tap('[data-l="register"]'); await p.waitForSelector('#authForm');
  const uname = name + '同事';
  await p.fill('#authForm input[name=username]', uname); await p.fill('#authForm input[name=password]', 'secret123');
  await p.fill('#authForm input[name=email]', `${name.toLowerCase().replace(/\W/g, '')}@example.com`);
  await p.tap('#authForm button[type=submit]'); await sleep(400);
  ok(/同意/.test(await p.textContent('.modal')), '不勾选协议不能注册');
  await p.tap('#agree'); await p.tap('#authForm button[type=submit]');
  await p.waitForURL(`**/o/${S.o1.slug}`, { timeout: 8000 }).catch(() => {});
  ok(p.url().endsWith('/o/' + S.o1.slug), '注册后自动加入并直接进入办公室');
  await p.waitForSelector('.person'); await sleep(900);
  const sw = await p.$eval('#office', e => e.getBoundingClientRect().width);
  ok(sw <= vw + 1, `场景适配屏幕宽度（${Math.round(sw)} ≤ ${vw}）`);
  if (desk) { await p.tap(`.desk[data-desk="${desk}"]`); await sleep(800); }

  // 长按人物
  const leo = await p.$eval('.person[data-uid]:not(.me)', e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, e.dataset.uid]; }).catch(() => null);
  if (leo) {
    await touch('touchStart', [[leo[0], leo[1]]]); await sleep(650); await touch('touchEnd', []); await sleep(300);
    const menu = await p.$('#ctx');
    ok(!!menu && /举报/.test(await menu.textContent()), '长按人物弹出菜单（含举报）');
    if (menu) await p.tap('#ctx [data-report]').catch(() => {});
    await sleep(300); ok(!!(await p.$('.modal #rpR')), '菜单里点「举报」打开举报弹窗');
    await p.tap('.modal .close'); await sleep(300);
  } else ok(false, '找到其他人物');

  // 双指缩放 + 拖动
  const box = await p.$eval('#office', e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const [cx, cy] = box;
  await touch('touchStart', [[cx - 30, cy], [cx + 30, cy]]);
  for (let i = 1; i <= 8; i++) { await touch('touchMove', [[cx - 30 - i * 12, cy], [cx + 30 + i * 12, cy]]); await sleep(16); }
  await touch('touchEnd', []); await sleep(200);
  const k = await p.evaluate(() => window.__app.zoom.get().k);
  ok(k > 1.5, `双指放大（k=${k.toFixed(2)}）`);
  const t0 = await p.evaluate(() => ({ ...window.__app.zoom.get() }));
  await touch('touchStart', [[cx, cy]]); for (let i = 1; i <= 6; i++) { await touch('touchMove', [[cx + i * 15, cy + i * 6]]); await sleep(16); } await touch('touchEnd', []);
  const t1 = await p.evaluate(() => window.__app.zoom.get());
  ok(t1.x !== t0.x, '放大后单指拖动场景');
  await p.evaluate(() => window.__app.zoom.set(1)); await sleep(200);

  // 语音
  await p.tap('#vJoin'); await p.waitForFunction(() => { const s = Voice.snapshot(); return s.joined && s.mic !== 'pending'; }, null, { timeout: 8000 }).catch(() => {});
  let v = await p.evaluate(() => Voice.snapshot());
  ok(v.joined && v.muted && v.mic === 'ok', `加入语音，默认静音（mic=${v.mic}）`);
  await p.tap('#vMic'); await sleep(300);
  v = await p.evaluate(() => Voice.snapshot());
  ok(!v.muted, '点麦克风按钮开麦');
  if (name === 'iPhone') await p.screenshot({ path: OUT('lemon-mobile-office.png') });
  await p.tap('#vMic'); await sleep(200);
  ok((await p.evaluate(() => Voice.snapshot())).muted, '再点一次静音');

  // 顶栏折叠菜单
  ok(!(await p.isVisible('#actions [data-act="shop"]')), '顶栏操作默认收起');
  await p.tap('#menuBtn'); await sleep(250);
  ok(await p.isVisible('#actions [data-act="shop"]'), '点 ☰ 展开菜单');
  if (name === 'iPhone') await p.screenshot({ path: OUT('lw-menu.png') });
  await p.tap('#actions [data-tab="mywork"]'); await sleep(500); ok(await p.isVisible('#myworkView'), '菜单里切到「我的工作」');
  await p.tap('#menuBtn'); await sleep(250); await p.tap('#actions [data-tab="office"]'); await sleep(400);
  ok(await p.isVisible('#officeView'), '切回办公室');
  await p.tap('#menuBtn'); await sleep(250);
  { const bb = await p.$eval('#office', e => { const r = e.getBoundingClientRect(); return [r.width, r.height]; }); await p.tap('#office', { position: { x: bb[0] - 20, y: bb[1] - 20 } }).catch(() => {}); } await sleep(250);  // 点右下角空白（左上角现在是视角控件）
  ok(!(await p.isVisible('#actions [data-act="shop"]')), '点空白处收起菜单');

  // 甘特图横向滚动 + 编辑
  await p.tap('#ganttToggle'); await sleep(700);
  const g = await p.$eval('#gantt', e => ({ sw: e.scrollWidth, cw: e.clientWidth }));
  ok(g.sw > g.cw, `甘特图可横向滚动（${g.sw} > ${g.cw}）`);
  await p.$eval('#gantt', e => { e.scrollLeft = 300; }); await sleep(100);
  ok(await p.$eval('#gantt', e => e.scrollLeft > 0), '横向滚动生效');
  await p.tap('[data-add]'); await p.waitForSelector('#tTitle');
  await p.fill('#tTitle', name + ' 上的任务'); await p.selectOption('#tStart', '10:00'); await p.selectOption('#tEnd', '12:00');
  await p.tap('#tSave'); await sleep(800);
  ok((await p.textContent('.gantt-panel')).includes(name + ' 上的任务'), '在手机上新建甘特图任务');
  if (name === 'iPhone') await p.screenshot({ path: OUT('lw-gantt.png') });
  await p.tap('#ganttToggle'); await sleep(400);
  await p.evaluate(() => Voice.leave && Voice.leave());
  await ctx.close();
}

console.log('\n微信内置浏览器（无 WebRTC）');
{
  const d = devices['iPhone 13'];
  const ctx = await b.newContext({ locale: 'zh-CN',  ...d, userAgent: d.userAgent + ' MicroMessenger/8.0.50(0x18003231) NetType/WIFI Language/zh_CN' });
  await ctx.addInitScript(() => { delete window.RTCPeerConnection; delete window.webkitRTCPeerConnection; });
  await ctx.addCookies([cookieOf(S.U.Leo)]);
  const p = await ctx.newPage(); errs(p, 'wechat');
  await p.goto(`${BASE}/o/${S.o1.slug}`); await p.waitForSelector('.person'); await sleep(800);
  const t = await p.textContent('#voiceDock');
  ok(/右上角/.test(t) && /浏览器/.test(t), '语音不可用时提示「点右上角用浏览器打开」：' + t.trim().slice(0, 40));
  await p.screenshot({ path: OUT('lw-wechat.png') });
  // 微信里保存邀请卡片：显示图片供长按保存
  await p.tap('#menuBtn'); await sleep(200); await p.tap('[data-act="menu"]'); await sleep(200); await p.tap('#drop [data-m="members"]'); await p.waitForSelector('#ivCard');
  await p.tap('#ivCard'); await p.waitForSelector('img.iv-card', { timeout: 5000 }).catch(() => {});
  ok(!!(await p.$('img.iv-card')), '微信里「保存二维码图片」显示卡片图片，提示长按保存');
  await p.screenshot({ path: OUT('lw-wechat-card.png') });
  await ctx.close();
}

console.log('\n黑名单用户打不开邀请链接');
{
  const x = S.U['周周'];
  const r = await S.U.Bruce(`/api/o/${S.o1.slug}/members/${x.me.id}`, { reason: '测试' }, 'DELETE');
  ok(r.status === 200, '管理员移出并拉黑周周');
  const ctx = await b.newContext({ locale: 'zh-CN',  ...devices['Pixel 7'] }); await ctx.addCookies([cookieOf(x)]);
  const p = await ctx.newPage(); errs(p, 'ban');
  await p.goto(JOIN2); await p.waitForSelector('.jp-card'); await sleep(500);
  ok(!(await p.$('#jpJoin')) && /移出|不能/.test(await p.textContent('.jp-card')), '被拉黑的人看不到「加入」，提示已被移出');
  await ctx.close();
}
await b.close();
console.log(fails ? `\n${fails} 项失败` : '\n全部通过');
process.exit(fails ? 1 : 0);
