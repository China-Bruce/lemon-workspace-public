// 性能测量（不依赖 Lighthouse）：首页 / 办公室页 × 桌面 / 手机，冷启动 + 再次访问，
// FCP、LCP、CLS、TBT（FCP 之后的长任务超出 50ms 部分之和）、传输字节数、请求数；
// 办公室页另测 JS 堆：加载后、20 次视角切换后、静置 IDLE_MS（默认 5 分钟）后（每次先强制 GC）。
// 用法：DB 全新的服务启动后，OUT=/tmp/perf/after.json IDLE_MS=300000 node perf.mjs http://127.0.0.1:PORT
// 手机 = 412×823、DPR 2.6、4 倍 CPU 降速、慢 4G（150ms RTT，1.6Mbps 下行）；桌面 = 1350×940、不降速、40ms RTT、10Mbps。
import { chromium, devices } from 'playwright';
import { testServer } from './_server.mjs';
import { seed } from './seed.mjs';
import fs from 'fs';
const { BASE } = await testServer();
const IDLE_MS = Number(process.env.IDLE_MS || 300000);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = await seed(BASE), slug = S.o1.slug, cookie = S.U.Bruce.cookie.split('=');
const PROFILES = {
  desktop: { ctx: { viewport: { width: 1350, height: 940 } }, net: { latency: 40, downloadThroughput: 10 * 1024 * 1024 / 8, uploadThroughput: 5 * 1024 * 1024 / 8 }, cpu: 1 },
  mobile: { ctx: { ...devices['Pixel 7'], viewport: { width: 412, height: 823 }, deviceScaleFactor: 2.6 }, net: { latency: 150, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 }, cpu: 4 },
};
const OBS = () => {
  window.__pm = { lcp: 0, cls: 0, lt: [], fcp: 0 };
  new PerformanceObserver(l => { for (const e of l.getEntries()) window.__pm.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__pm.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  new PerformanceObserver(l => { for (const e of l.getEntries()) window.__pm.lt.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
  new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') window.__pm.fcp = e.startTime; }).observe({ type: 'paint', buffered: true });
};
async function load(ctx, prof, url) {
  const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, ...prof.net });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: prof.cpu });
  const reqs = new Map(); let bytes = 0, n = 0, cached = 0;
  cdp.on('Network.requestWillBeSent', e => { reqs.set(e.requestId, e.request.url); });
  cdp.on('Network.requestServedFromCache', () => { cached++; });
  cdp.on('Network.loadingFinished', e => { if (!reqs.has(e.requestId)) return; n++; bytes += e.encodedDataLength; });
  await page.addInitScript(OBS);
  const t0 = Date.now();
  await page.goto(url, { waitUntil: 'load' }); await sleep(2500);   // 等 LCP / 长任务稳定
  const pm = await page.evaluate(() => { const nav = performance.getEntriesByType('navigation')[0]; return { ...window.__pm, dcl: nav.domContentLoadedEventEnd, load: nav.loadEventEnd }; });
  const tbt = pm.lt.filter(([s]) => s >= pm.fcp).reduce((a, [, d]) => a + Math.max(0, d - 50), 0);
  return { page, cdp, m: { fcp: Math.round(pm.fcp), lcp: Math.round(pm.lcp), cls: +pm.cls.toFixed(3), tbt: Math.round(tbt), dcl: Math.round(pm.dcl), load: Math.round(pm.load), kb: +(bytes / 1024).toFixed(1), requests: n, fromCache: cached, wall: Date.now() - t0 } };
}
async function heap(cdp) {
  await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.collectGarbage'); await sleep(300); await cdp.send('HeapProfiler.collectGarbage');
  await cdp.send('Performance.enable'); const { metrics } = await cdp.send('Performance.getMetrics'); const g = k => (metrics.find(x => x.name === k) || {}).value;
  return { heapMB: +(g('JSHeapUsedSize') / 1048576).toFixed(2), nodes: g('Nodes'), listeners: g('JSEventListeners') };
}
const b = await chromium.launch({ args: ['--enable-precise-memory-info'] });
const out = { base: BASE, idleMs: IDLE_MS, at: new Date().toISOString(), runs: {} };
const idleJobs = [];
for (const [pn, prof] of Object.entries(PROFILES)) {
  for (const [name, path, auth] of [['landing', '/', false], ['office', `/o/${slug}`, true]]) {
    const ctx = await b.newContext({ ...prof.ctx, locale: 'zh-CN' });
    if (auth) await ctx.addCookies([{ name: cookie[0], value: cookie.slice(1).join('='), url: BASE }]);
    const cold = await load(ctx, prof, BASE + path); await cold.page.close();
    const warm = await load(ctx, prof, BASE + path);
    const r = out.runs[`${name}-${pn}`] = { cold: cold.m, warm: warm.m };
    console.log(name, pn, JSON.stringify(r));
    if (name === 'office') {
      const { page, cdp } = warm;
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      r.heapLoaded = await heap(cdp);
      for (let i = 0; i < 20; i++) { for (const v of ['front', 'desk', 'iso']) { const s = await page.$(`#viewCtl [data-vc="${v}"]`); if (s) await s.click({ force: true }); await sleep(120); } }
      await sleep(500); r.heapAfterSwitch = await heap(cdp);
      idleJobs.push((async () => { await sleep(IDLE_MS); r.heapAfterIdle = await heap(cdp); console.log(pn, 'idle', JSON.stringify(r.heapAfterIdle)); await ctx.close(); })());
    } else await ctx.close();
  }
}
await Promise.all(idleJobs);
await b.close();
fs.writeFileSync(process.env.OUT || '/tmp/perf/out.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 1));
