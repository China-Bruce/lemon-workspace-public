// Lemon Workspace：办公室背景音乐（全办公室同步）+ 网站后台总开关
// 用法：SHOT_DIR=/workspace node v8.mjs http://127.0.0.1:PORT   （全新临时数据库）
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed } from './seed.mjs';
const { BASE } = await testServer();
const OUT = n => `${process.env.SHOT_DIR || '/tmp'}/${n}.png`;
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = await seed(BASE), U = S.U, slug = S.o1.slug;
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
async function page(user, p, locale = 'zh-CN', vp = { width: 1280, height: 800 }) {
  const ctx = await b.newContext({ locale, viewport: vp });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('ckHint', '1'); } catch {} });
  await ctx.addCookies([cookieOf(user)]);
  const pg = await ctx.newPage(); pg.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; });
  pg.audioReqs = []; pg.on('request', r => { if (r.url().includes('/music/')) pg.audioReqs.push({ url: r.url(), range: r.headers().range || '' }); });
  await pg.goto(BASE + p); return pg;
}
const until = async (fn, ms = 4000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return v; await sleep(100); } };
const shotAround = async (p, sel, name, pad = 16) => { const r = await p.evaluate(s => { const rs = s.split('|').map(x => document.querySelector(x)).filter(Boolean).map(e => e.getBoundingClientRect());
    const x = Math.min(...rs.map(a => a.left)), y = Math.min(...rs.map(a => a.top)); return { x, y, w: Math.max(...rs.map(a => a.right)) - x, h: Math.max(...rs.map(a => a.bottom)) - y }; }, sel);
  const vp = p.viewportSize(), x = Math.max(0, r.x - pad), y = Math.max(0, r.y - pad);
  await p.screenshot({ path: OUT(name), clip: { x, y, width: Math.min(vp.width - x, r.w + pad * 2), height: Math.min(vp.height - y, r.h + pad * 2) } }); };
const dbg = p => p.evaluate(() => window.Music ? Music._debug() : null);

console.log('右下角音符按钮（和视角 / 皮肤在一起，不在聊天 / 语音那里）');
const A = await page(U.Bruce, `/o/${slug}`);
await A.waitForSelector('#viewCtl [data-vcmusic]');
await sleep(800);
ok(await A.evaluate(() => !!document.querySelector('#viewCtl [data-vcmusic]') && !document.querySelector('#dock [data-vcmusic], .vbar [data-vcmusic]')), '音符按钮在 #viewCtl 里');
ok(await A.evaluate(() => !window.Music), '没点之前不下载 music.js');
ok(A.audioReqs.length === 0, '没点收听之前不下载任何音频');
await shotAround(A, '#viewCtl', 'lemon-music-control');
await A.click('[data-vcmusic]'); await A.waitForSelector('#muPop'); await sleep(300);
const title0 = await A.textContent('#muPop .mu-t');
ok(!!title0 && title0.length > 2, '面板显示当前曲目（不收听也能看到）：' + title0);
ok(await A.evaluate(() => !document.querySelector('#muPop [data-mu="listen"]').checked), '收听默认关闭');
ok(A.audioReqs.length === 0 && !(await dbg(A)).audio, '打开面板也不下载音频');
const txt = await A.textContent('#muPop');
ok(['办公室音乐', '收听', '顺序', '单曲', '随机', '音乐来源', '仅管理员可以切换'].every(s => txt.includes(s)), '面板：收听 / 播放方式 / 曲目表 / 音乐来源 / 管理员锁定');
ok((await A.$$('#muPop .mu-list button')).length >= 8, '曲目列表');
await shotAround(A, '#viewCtl|#muPop', 'lemon-music-panel-zh', 20);

console.log('收听：按需下载（preload=none + Range），按服务器时间对齐');
await A.click('#muPop .mu-listen'); await sleep(300);
ok(await until(async () => { const d = await dbg(A); return d && d.audio && !d.paused && d.t > 0.3; }, 6000), '打开收听后开始播放');
ok(A.audioReqs.some(r => /\.webm$/.test(r.url)), 'Chromium 用 Opus（webm）');
ok(A.audioReqs.some(r => /^bytes=/.test(r.range)), '音频用 Range 请求：' + (A.audioReqs[0] || {}).range);
{ const d = await dbg(A); ok(Math.abs(d.t - d.pos.offset) < 1.6, `本地进度 ${d.t.toFixed(1)}s 和办公室进度 ${d.pos.offset.toFixed(1)}s 一致`); }
ok(await A.evaluate(() => localStorage.getItem('lw_music_on') === '1'), '收听开关记在本地');
ok(await A.evaluate(() => document.querySelector('[data-vcmusic]').classList.contains('on')), '收听时音符按钮高亮');

console.log('同步：A 切歌，B 立即跟上同一首同一秒');
const B = await page(U.Leo, `/o/${slug}`);
await B.waitForSelector('#viewCtl [data-vcmusic]'); await sleep(600);
await B.click('[data-vcmusic]'); await B.waitForSelector('#muPop'); await B.click('#muPop .mu-listen');
await until(async () => { const d = await dbg(B); return d && !d.paused && d.t > 0.3; }, 6000);
const pick = await A.$$eval('#muPop .mu-list button', a => a[5].dataset.pick);
await A.click(`#muPop [data-pick="${pick}"]`);
ok(await until(async () => { const d = await dbg(B); return d.pos.id === pick && d.src.includes(pick); }), 'B 通过 SSE 收到并换到同一首');
ok(await until(async () => (await B.textContent('#muPop .mu-t')) === (await A.textContent('#muPop .mu-t'))), 'B 的面板标题跟着变');
await sleep(2500);
{ const [da, db] = [await dbg(A), await dbg(B)]; ok(!da.paused && !db.paused && Math.abs(da.t - db.t) < 1.6, `两人进度差 ${Math.abs(da.t - db.t).toFixed(2)}s（< 1.5s）`); }
await sleep(400);
await B.click('#muPop [data-mu="pause"]');
ok(await until(async () => (await dbg(A)).paused), 'B 暂停 → A 也停了');
ok(/已暂停/.test(await A.textContent('#muPop .mu-s')), 'A 面板显示已暂停');
await sleep(400);
await A.click('#muPop [data-mu="play"]');
ok(await until(async () => !(await dbg(B)).paused), 'A 继续 → B 也继续');
await sleep(400);
await A.click('#muPop [data-mode="shuffle"]');
ok(await until(async () => B.evaluate(() => document.querySelector('#muPop [data-mode="shuffle"]').classList.contains('on'))), '播放方式同步到 B');

console.log('音量只影响自己，进语音自动压低');
await B.$eval('#muPop [data-mu="vol"]', e => { e.value = 20; e.dispatchEvent(new Event('input', { bubbles: true })); });
ok(Math.abs((await dbg(B)).volume - 0.2) < 0.01 && Math.abs((await dbg(A)).volume - 0.5) < 0.01, 'B 调到 20%，A 还是默认 50%');
ok(await B.evaluate(() => localStorage.getItem('lw_music_vol') === '0.2'), '音量记在本地');
await B.evaluate(() => { const o = Voice.snapshot.bind(Voice); window.__vs = o; Voice.snapshot = () => ({ ...o(), joined: true }); });
ok(await until(async () => Math.abs((await dbg(B)).volume - 0.06) < 0.01), '在语音里时音量压低到 30%');
await B.evaluate(() => { Voice.snapshot = window.__vs; });
ok(await until(async () => Math.abs((await dbg(B)).volume - 0.2) < 0.01), '离开语音恢复');

console.log('管理员锁定');
await sleep(400);
await A.click('#muPop .mu-lock');
ok(await until(async () => B.evaluate(() => document.querySelector('#muPop [data-mu="next"]').disabled && /管理员/.test(document.querySelector('#muPop').textContent))), '锁定后 B 的按钮变灰并提示');
await sleep(400);
await A.click('#muPop .mu-lock');
ok(await until(async () => B.evaluate(() => !document.querySelector('#muPop [data-mu="next"]').disabled)), '解锁后恢复');

console.log('音乐来源');
await A.click('#muPop [data-mu="credits"]'); await sleep(200);
{ const t = await A.textContent('#muPop'); ok(/CC0/.test(t) && /Kimiko Ishizaka/.test(t) && (await A.$$('#muPop .mu-cred a')).length >= 8, '列出每首的作者、授权和来源链接'); }
await shotAround(A, '#viewCtl|#muPop', 'lemon-music-credits', 20);
await A.click('#muPop [data-mu="back"]');

console.log('刷新后：收听状态保留，曲目照常对齐');
await B.reload(); await B.waitForSelector('#viewCtl [data-vcmusic]'); await sleep(1500);
ok(await until(async () => { const d = await dbg(B); return d && d.audio && !d.paused; }, 6000), '刷新后自动接着收听');
ok(await B.evaluate(() => document.querySelector('[data-vcmusic]').classList.contains('on')), '按钮仍然高亮');

console.log('英文界面');
const E = await page(U.Mia, `/o/${slug}`, 'en-US');
await E.evaluate(() => { document.cookie = 'lang=en; path=/'; }); await E.reload();
await E.waitForSelector('#viewCtl [data-vcmusic]'); await sleep(900);
await E.click('[data-vcmusic]'); await E.waitForSelector('#muPop'); await sleep(500);
{ const t = await E.textContent('#muPop'); ok(/Office music/.test(t) && /Listen/.test(t) && /Shuffle/.test(t) && /Music credits/.test(t) && !/[\u4e00-\u9fff]/.test(t), '面板全英文：' + t.slice(0, 80)); }
await shotAround(E, '#viewCtl|#muPop', 'lemon-music-panel-en', 20);

console.log('手机竖屏');
const M = await page(U.周周, `/o/${slug}`, 'zh-CN', { width: 390, height: 780 });
await M.waitForSelector('#viewCtl [data-vcmusic]'); await sleep(700);
await M.click('[data-vcmusic]'); await M.waitForSelector('#muPop'); await sleep(300);
ok(await M.evaluate(() => { const r = document.querySelector('#muPop').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }), '面板完整显示在屏幕内');

console.log('网站后台总开关（默认开启，实时生效）');
const ADM = await page(U.admin, '/admin#features');
await ADM.waitForSelector('#fMusic', { state: 'attached' }); await sleep(300);
ok(await ADM.evaluate(() => document.querySelector('#fMusic').checked), '后台「功能开关」：背景音乐默认开启');
await shotAround(ADM, '.ahead|.atabs|.card', 'lemon-admin-music-toggle', 10);
await ADM.click('label.sw');
ok(await until(async () => !(await A.$('[data-vcmusic]')) && !(await B.$('[data-vcmusic]'))), '关闭后所有人的音符按钮立即消失（不用刷新）');
ok(!(await A.$('#muPop')) && !(await E.$('#muPop')), '打开着的面板也关掉了');
ok(!(await dbg(A)).audio && !(await dbg(B)).audio, '正在播放的音乐停止');
ok(/已关闭/.test(await ADM.textContent('#fMusicT')), '后台显示已关闭');
await shotAround(ADM, '.ahead|.atabs|.card', 'lemon-admin-music-toggle-off', 10);
{ const r = await fetch(`${BASE}/api/o/${slug}/music`, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: U.Leo.cookie }, body: '{"action":"next"}' }); const j = await r.json();
  ok(r.status === 403 && j.code === 'music_disabled', '关闭后接口返回 music_disabled'); }
await B.reload(); await B.waitForSelector('#viewCtl:not([hidden])'); await sleep(1200);
ok(!(await B.$('[data-vcmusic]')) && !(await dbg(B) || {}).audio, '关闭时刷新页面也没有音乐（即使本地记着「收听」）');
await ADM.click('label.sw');
ok(await until(async () => !!(await A.$('[data-vcmusic]')) && !!(await B.$('[data-vcmusic]'))), '重新开启后音符按钮实时回来');
const EA = await page(U.admin, '/admin#features', 'en-US');
await EA.evaluate(() => { document.cookie = 'lang=en; path=/'; }); await EA.reload(); await EA.waitForSelector('#fMusic', { state: 'attached' }); await sleep(500);
{ const t = await EA.textContent('.card'); ok(/Office background music/.test(t) && /On/.test(t) && !/[\u4e00-\u9fff]/.test(t), '后台英文：' + t.slice(0, 60)); }
await shotAround(EA, '.ahead|.atabs|.card', 'lemon-admin-music-toggle-en', 10);
ok(await EA.evaluate(() => [...document.querySelectorAll('.atabs button')].some(b => b.textContent.trim() === 'Features')), '英文标签 Features');

await b.close();
console.log(fails ? `\n${fails} 项失败` : '\n全部通过'); process.exit(fails ? 1 : 0);
