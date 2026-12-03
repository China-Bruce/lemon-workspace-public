// 语音栏稳定性：开了语音、有人说话 / 闭麦 / 连接卡住 / 按住空格说话时，底部居中的语音栏不能左右跳（x、宽度漂移 < 1px）
// 用法：node voicebar.mjs http://127.0.0.1:PORT   （全新的临时数据库；假音频设备，真实 WebRTC）
// 注意：显示真实滚动条（去掉 Playwright 默认的 --hide-scrollbars），和 Windows / Linux 桌面 Chrome 一致——线上就是滚动条时有时无导致的抖动
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed } from './seed.mjs';
const { BASE } = await testServer();
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = await seed(BASE), slug = S.o1.slug;
const b = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'], args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
const DESK = { width: 1280, height: 800 }, MOB = { width: 390, height: 844 };
async function open(user, vp, locale) {
  const ctx = await b.newContext({ locale, viewport: vp, permissions: ['microphone'], isMobile: vp === MOB, hasTouch: vp === MOB });
  await ctx.addCookies([cookieOf(S.U[user])]);
  const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; }); p.ctx = ctx;
  await p.goto(`${BASE}/o/${slug}`); await p.waitForSelector('#vJoin'); return p;
}
// 采样 ms 毫秒：每帧记录语音栏的 x / 宽度、头像行有没有占位的滚动条、头像按钮有没有被重建
const sample = (p, ms) => p.evaluate(ms => new Promise(res => {
  const d = document.querySelector('#voiceDock'), xs = [], ws = [], first = [...d.querySelectorAll('.va')]; let sb = 0, spk = new Set(), t0 = performance.now();
  (function f() {
    const r = d.getBoundingClientRect(); xs.push(r.x); ws.push(r.width);
    const a = d.querySelector('.vd-avs'); if (a && (a.offsetWidth - a.clientWidth > 0.5 || a.offsetHeight - a.clientHeight > 0.5)) sb++;
    spk.add([...d.querySelectorAll('.va.spk')].map(x => x.dataset.vuid).join());
    if (performance.now() - t0 < ms) return requestAnimationFrame(f);
    res({ dx: Math.max(...xs) - Math.min(...xs), dw: Math.max(...ws) - Math.min(...ws), frames: xs.length, sb, spkStates: spk.size, same: first.length > 0 && first.every(x => x.isConnected) });
  })();
}), ms);
async function scenario(name, { users, vp = DESK, locale = 'zh-CN', view, mutedOthers, stuck, ptt, ms = 4000, shot }) {
  console.log(name);
  const ps = []; for (const u of users) ps.push(await open(u, vp, locale));
  // 最后一个人的信令被丢掉 → 一直「连接中」（旋转虚线圈），模拟线上打洞失败的人
  if (stuck) await ps[ps.length - 1].route(/\/voice\/signal/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  for (const p of ps) { await p.click('#vJoin'); await p.waitForFunction(() => Voice.snapshot().joined && Voice.snapshot().mic !== 'pending', null, { timeout: 8000 }); }
  const me = ps[0];
  for (const p of (ptt ? ps.slice(1) : ps)) if (!(mutedOthers && p !== me) && await p.evaluate(() => Voice.snapshot().muted)) await p.click('#vMic');
  if (view) { await me.click(`[data-vc="${view}"]`); await me.waitForFunction(v => document.querySelector(`[data-vc="${v}"].on`), view); }
  await me.waitForFunction(() => Voice.snapshot().members.some(m => m.speaking), null, { timeout: 10000 }).catch(() => {});
  if (ptt) me.evaluate(async () => { for (let i = 0; i < 6; i++) { dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); await new Promise(r => setTimeout(r, 300)); dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); await new Promise(r => setTimeout(r, 300)); } }).catch(() => {});
  const r = await sample(me, ms);
  ok(r.dx < 1 && r.dw < 1, `语音栏 x / 宽度稳定：漂移 ${r.dx.toFixed(2)} / ${r.dw.toFixed(2)} px（${r.frames} 帧）`);
  ok(r.sb === 0, '头像行不出现占位的滚动条');
  if (!ptt) ok(r.same, `说话光圈变化（${r.spkStates} 种状态）只切 class，不重建头像`);
  if (stuck) ok(await me.evaluate(() => !!document.querySelector('#voiceDock .va .vw')), '确实有人卡在「连接中」');
  if (ptt) ok(r.spkStates >= 1, '按住空格说话 / 松开');
  if (shot && process.env.SHOT) await me.screenshot({ path: process.env.SHOT }); // SHOT=xxx.png 时留一张截图
  for (const p of ps) { await p.evaluate(() => Voice.leave()).catch(() => {}); await p.ctx.close(); }
  await sleep(400);
  return { r, me };
}
await scenario('1 人（自己说话）', { users: ['Bruce'] });
await scenario('2 人 · English', { users: ['Bruce', 'Leo'], locale: 'en-US' });
await scenario('4 人 · 有人闭麦 · 有人连接卡住', { users: ['Bruce', 'Leo', '阿青', '周周'], mutedOthers: true, stuck: true, shot: true });
await scenario('3 人 · 正面视角 · 连接卡住', { users: ['Bruce', 'Leo', '阿青'], view: 'front', stuck: true });
await scenario('2 人 · 桌面视角', { users: ['Bruce', 'Leo'], view: 'desk' });
await scenario('按住空格说话（中文）', { users: ['Bruce', 'Leo'], ptt: true });
await scenario('按住空格说话（English）', { users: ['Bruce', 'Leo'], ptt: true, locale: 'en-US' });
await scenario('手机 · 3 人 · 闭麦 + 卡住', { users: ['Bruce', 'Leo', '阿青'], vp: MOB, mutedOthers: true, stuck: true });
await scenario('手机 · English · 2 人', { users: ['Bruce', 'Leo'], vp: MOB, locale: 'en-US' });
await b.close();
console.log(fails ? `\n${fails} 项失败` : '\n全部通过'); process.exit(fails ? 1 : 0);
