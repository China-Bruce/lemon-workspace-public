// 把 perf.mjs 的前后两份结果画成对比表并截图，再截首页/办公室（桌面 + 手机）
// 用法：node perf-shots.mjs before.json after.json http://127.0.0.1:PORT [输出目录]
import { chromium } from 'playwright';
import { guard } from './_server.mjs';
import { readFileSync } from 'fs'; import { join } from 'path';
import { seed } from './seed.mjs';
const [A, B, BASE, DIR = 'screenshots'] = process.argv.slice(2);
guard(BASE);
const before = JSON.parse(readFileSync(A, 'utf8')), after = JSON.parse(readFileSync(B, 'utf8'));
const runs = ['landing-desktop', 'office-desktop', 'landing-mobile', 'office-mobile'];
const NAME = { 'landing-desktop': '首页 · 桌面', 'office-desktop': '办公室 · 桌面', 'landing-mobile': '首页 · 手机', 'office-mobile': '办公室 · 手机' };
const cols = [['fcp', 'FCP ms'], ['lcp', 'LCP ms'], ['cls', 'CLS'], ['tbt', 'TBT ms'], ['kb', '传输 KB'], ['requests', '请求数']];
const cell = (b, a, k) => {
  const better = a < b, same = a === b, pct = b ? Math.round((a - b) / b * 100) : 0;
  return `<td><span class="b">${b}</span> → <b class="${same ? '' : better ? 'g' : 'r'}">${a}</b>${same || !b ? '' : `<i>${pct > 0 ? '+' : ''}${pct}%</i>`}</td>`;
};
let rows = '';
for (const r of runs) for (const m of ['cold', 'warm']) {
  const b = before.runs[r][m], a = after.runs[r][m];
  rows += `<tr><th>${NAME[r]}<small>${m === 'cold' ? '首次访问' : '再次访问'}</small></th>${cols.map(([k]) => cell(b[k], a[k], k)).join('')}</tr>`;
}
let heap = '';
for (const r of ['office-desktop', 'office-mobile']) for (const [k, l] of [['heapLoaded', '刚打开'], ['heapAfterSwitch', '切换视图 ×N 后'], ['heapAfterIdle', `空闲 ${Math.round(after.idleMs / 60000)} 分钟后`]]) {
  const b = before.runs[r][k], a = after.runs[r][k];
  if (b && a) heap += `<tr><th>${NAME[r]}<small>${l}</small></th>${cell(b.heapMB, a.heapMB)}${cell(b.nodes, a.nodes)}${cell(b.listeners, a.listeners)}</tr>`;
}
const html = `<!doctype html><meta charset="utf-8"><style>
body{margin:0;padding:28px 32px;background:#F6F3EC;font:14px/1.45 system-ui,"Noto Sans CJK SC",sans-serif;color:#26352D}
h1{font-size:20px;margin:0 0 4px}p{margin:0 0 16px;color:#6b7a70;font-size:12.5px}
table{border-collapse:collapse;background:#fff;border-radius:10px;overflow:hidden;box-shadow:0 1px 3px #0001;margin-bottom:18px}
th,td{padding:7px 12px;border-bottom:1px solid #eee;text-align:left;white-space:nowrap}thead th{background:#26352D;color:#fff;font-weight:600;font-size:12.5px}
tbody th{font-weight:600}small{display:block;font-weight:400;color:#8a968e;font-size:11px}
.b{color:#8a968e}.g{color:#1f8a4c}.r{color:#c0392b}i{font-style:normal;font-size:11px;color:#8a968e;margin-left:5px}
</style><h1>Lemon Workspace v0.05 · 性能前后对比</h1>
<p>本机 Chromium（Playwright），桌面 = 10 Mbps / 40 ms；手机 = Pixel 7、4× CPU 降速、1.6 Mbps / 150 ms（慢 4G）；「再次访问」= 带缓存刷新。左边灰色是优化前，右边是优化后（npm run build 产物 + NODE_ENV=production）。</p>
<table><thead><tr><th></th>${cols.map(c => `<th>${c[1]}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
<table><thead><tr><th>JS 内存（办公室页）</th><th>JS 堆 MB</th><th>DOM 节点</th><th>事件监听</th></tr></thead><tbody>${heap}</tbody></table>`;
const b = await chromium.launch();
let p = await b.newPage({ viewport: { width: 900, height: 600 }, deviceScaleFactor: 2 });
await p.setContent(html); await p.screenshot({ path: join(DIR, 'lemon-perf-table.png'), fullPage: true }); await p.close();
const S = await seed(BASE);
const ck = c => [{ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE }];
for (const [name, path, vp, user, locale] of [
  ['landing-desktop', '/', { width: 1280, height: 800 }], ['landing-mobile', '/', { width: 390, height: 844 }],
  ['landing-en', '/?lang=en', { width: 1280, height: 800 }, null, 'en-US'],
  ['office-desktop', `/o/${S.o1.slug}`, { width: 1280, height: 800 }, S.U.Bruce], ['office-mobile', `/o/${S.o1.slug}`, { width: 390, height: 844 }, S.U.Bruce]]) {
  const ctx = await b.newContext({ viewport: vp, locale: locale || 'zh-CN', isMobile: vp.width < 700, hasTouch: vp.width < 700, deviceScaleFactor: vp.width < 700 ? 2 : 1 });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('ckHint', '1'); } catch {} });
  if (user) await ctx.addCookies(ck(user));
  p = await ctx.newPage(); await p.goto(BASE + path, { waitUntil: 'load' });
  if (user) { await p.waitForSelector('.person'); await p.evaluate(() => window.__app && __app.setClock('10:00')); }
  await p.waitForTimeout(900);
  await p.screenshot({ path: join(DIR, `lemon-perf-${name}.png`) }); await ctx.close();
}
await b.close(); console.log('ok');
