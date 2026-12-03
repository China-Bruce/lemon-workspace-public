// Lemon Workspace v0.17–v0.19：任务只显示标题、按办公室归属 / 「按日期」「按任务」两个视图 / 视图标签拖动排序、隐藏、恢复 /
//   时间轴按上班时间、有加班往后延长（不压缩）/ 重叠任务 ≤4 道全画且每道写任务名，更多时「+N」/ 按任务：一行一项任务、一整条任务条（跨周末不断开、不显示每天小时数），点行改日期，拖两端改日期（鼠标 / 触摸），拖 ⋮⋮ 调整上下顺序（鼠标 / 手机长按，翻周 / 刷新不变），点最后一行添加，默认 20 天，往前 / 往后一周
// 用法：node work.mjs   （自己起一个临时服务器和临时数据库；截图放在 SHOT_DIR，默认 screenshots/，文件名 lemon-work-*.png）
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed } from './seed.mjs';
import { mkdirSync } from 'fs'; import { join } from 'path'; import { createRequire } from 'module';
const SHOT_DIR = process.env.SHOT_DIR || 'screenshots'; mkdirSync(SHOT_DIR, { recursive: true }); const OUT = n => join(SHOT_DIR, 'lemon-work-' + n + '.png');
const { BASE, DB } = await testServer();
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (p, fn, arg, ms = 4000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn, arg).catch(() => false)) return true; await sleep(100); } return false; };
const S = await seed(BASE);
const B = S.U.Bruce, T = S.T;
const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const monday = addDays(T, -((new Date(T + 'T00:00:00Z').getUTCDay() + 6) % 7));
const DEF = { tabs: { order: ['date', 'time', 'task'], hidden: [] }, cols: { task: 200, day: 92, time: null, timeAxis: null } };
const reset = () => B('/api/me/prefs', { work: DEF }, 'PUT');

// 柠檬产品部里再加几项：上午连同种子数据 4 项叠在一起（4 道全画），下午 2 项（两道），中午 1 项，晚上 1 项加班（时间轴延长到 20:00）
for (const [title, start, end, extra] of [['叠一', '10:00', '11:00'], ['叠二', '10:00', '11:30'], ['叠三', '10:30', '11:00'], ['下午评审', '14:30', '15:30'], ['午间电话', '12:30', '13:00'], ['晚上发版', '19:00', '20:00', { overtime: true }]])
  await B('/api/tasks', { date: T, title, start, end, color: 'sage', office: S.o1.slug, ...extra });
await B('/api/tasks', { date: addDays(T, 1), title: '叠一', start: '09:00', end: '10:30', color: 'sage', office: S.o1.slug });
await B('/api/tasks', { date: T, title: '运维小屋的任务', start: '09:00', end: '10:00', color: 'rose', office: S.o2.slug });

const b = await chromium.launch();
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
async function as(user, path, vp, lang = 'zh') {
  const mob = vp.width < 600;
  const ctx = await b.newContext({ locale: lang === 'en' ? 'en-US' : 'zh-CN', viewport: vp, deviceScaleFactor: 1, hasTouch: mob, isMobile: mob });
  await ctx.addInitScript(l => { try { sessionStorage.setItem('ckHint', '1'); localStorage.setItem('lemon.lang', l); } catch {} }, lang);
  await ctx.addCookies([cookieOf(user)]);
  const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; });
  p.on('dialog', d => { console.log('  ✗ 出现了浏览器原生弹窗：', d.message()); fails++; d.dismiss(); });
  p.ctx = ctx; await p.goto(BASE + path); await p.waitForSelector('.person', { state: 'attached' }); return p;
}
const texts = (p, sel) => p.$$eval(sel, es => es.map(e => e.textContent.trim()));
const prefs = async () => (await B('/api/me')).me.prefWork;
// 按任务：某个任务名那一行的任务条（data-from / data-to = 整项任务的开始 / 结束日期）
const spanOf = (p, t) => p.evaluate(t => { const i = [...document.querySelectorAll('#mywork .wk-tn[data-ri] .t')].map(e => e.textContent.trim()).indexOf(t); const bs = [...document.querySelectorAll(`#mywork .wk-bar[data-ri="${i}"]`)]; return i < 0 ? null : { n: bs.length, from: bs[0] && bs[0].dataset.from, to: bs[0] && bs[0].dataset.to, i }; }, t);
const spanIs = (p, t, from, to) => until(p, ([t, f, e]) => { const i = [...document.querySelectorAll('#mywork .wk-tn[data-ri] .t')].map(x => x.textContent.trim()).indexOf(t); const bs = document.querySelectorAll(`#mywork .wk-bar[data-ri="${i}"]`); return i >= 0 && bs.length === 1 && bs[0].dataset.from === f && bs[0].dataset.to === e; }, [t, from, to]);
const names = p => texts(p, '#mywork .wk-tn[data-ri]:not(.add) .t');
const sameOrder = (a, b) => { const c = a.filter(x => b.includes(x)); return c.length > 2 && eq(c, b.filter(x => a.includes(x))); };
const longPress = (p, sel) => p.$eval(sel, el => { const r = el.getBoundingClientRect(), o = { bubbles: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: r.left + 8, clientY: r.top + 8, button: 0 }; el.dispatchEvent(new PointerEvent('pointerdown', o)); return new Promise(res => setTimeout(() => { el.dispatchEvent(new PointerEvent('pointerup', o)); el.click(); res(); }, 650)); });

// 直接发指针事件，覆盖末尾标题而不触发按任务的滚到末尾自动加载。
const resizeDivider = async (p, selector, index, delta, key) => {
  const width = await p.$$eval(selector, (es, [i, dx]) => {
    const h = es[i < 0 ? es.length + i : i], r = h.getBoundingClientRect();
    const start = Math.round(h.parentElement.getBoundingClientRect().width), x = r.left + 2, y = r.top + 20;
    const ev = (type, x) => h.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 42, pointerType: 'mouse', isPrimary: true, button: 0, clientX: x, clientY: y }));
    ev('pointerdown', x); ev('pointermove', x + dx); ev('pointerup', x + dx);
    return start + dx;
  }, [index, delta]);
  for (let i = 0; i < 80; i++) { if ((await prefs()).cols[key] === width) return width; await sleep(100); }
  return -1;
};
for (const [tag, vp] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }]]) {
  await reset();
  console.log(`\n== ${tag} ${vp.width}x${vp.height} ==`);
  const p = await as(B, `/o/${S.o1.slug}`, vp);
  await p.evaluate(() => __app.setClock('10:00'));

  console.log('工作进度：标题不带时间 / 办公室名，时间轴不压缩，≤4 道全画');
  await p.click('#ganttToggle'); await p.waitForSelector('#gantt .g-row[data-myrow] .bar'); await sleep(500);
  const my = '#gantt .g-row[data-myrow]';
  const bars = await p.$$eval(`${my} .bar`, es => es.map(e => e.textContent.trim()));
  ok(bars.includes('Lemon Workspace 开发') && bars.every(t => !/\d{1,2}:\d{2}|柠檬产品部/.test(t)), '任务条上只写标题：' + [...new Set(bars)].join('、'));
  ok(['叠一', '叠二', '叠三', '午间电话', '晚上发版'].every(t => bars.includes(t)), '中午、晚上的任务都画在时间轴上（不再有「范围外」）');
  ok(!(await texts(p, '#gantt .bar')).some(t => t.includes('运维小屋的任务')), '别的办公室的任务不出现在这里');
  const ticks = await texts(p, '#gantt .g-axis .tick');
  ok(ticks[0] === '08:00' && ticks.includes('13:00') && ticks[ticks.length - 1] === '20:00', '时间轴从 8 点起、中午不断开，有人加班延长到 20 点：' + ticks.join(' '));
  ok(!(await p.$('[data-ranges]')) && !(await p.$('.g-out')), '没有「显示时段」按钮、没有「范围外」');
  ok((await p.textContent('#ganttPanel')).includes('有人加班，时间轴已延长到 20:00'), '标题下写着时间轴已延长');
  ok((await texts(p, `${my} .g-more`)).length === 0, '上午 4 项重叠：4 道全画，没有「+N」');
  const lane4 = await p.$$eval(`${my} .bar.stk4`, es => es.map(e => { const r = e.getBoundingClientRect(), t = e.querySelector('.t'), tr = t.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, txt: t.textContent, fs: parseFloat(getComputedStyle(e).fontSize), tw: tr.width, th: tr.height, vis: getComputedStyle(t).display !== 'none' }; }));
  const rowBox = await p.$eval(my, e => { const r = e.getBoundingClientRect(); return [r.top, r.bottom]; });
  const tops = [...new Set(lane4.map(x => Math.round(x.top)))].sort((x, y) => x - y);
  ok(lane4.length === 4 && tops.length === 4, '4 项分成 4 道：' + tops.join(','));
  ok(Math.abs(tops[0] - rowBox[0] - 4) <= 1.5, `第一道贴着这一行的上沿（${(tops[0] - rowBox[0]).toFixed(1)}px）`);
  const lb = lane4.slice().sort((x, y) => x.top - y.top);
  ok(lb.every((x, i) => i === 0 || x.top >= lb[i - 1].bottom - 0.5) && lb.every(x => x.top >= rowBox[0] && x.bottom <= rowBox[1]), '4 道平均分开、互不重叠，都在这一行里');
  const gaps = lb.slice(1).map((x, i) => x.top - lb[i].top);
  ok(Math.max(...gaps) - Math.min(...gaps) < 1.5, '道与道间距一样：' + gaps.map(g => g.toFixed(1)).join(','));
  ok(lane4.every(x => x.vis && x.txt && x.fs >= 10 && x.tw > 0 && x.th > 0), `每道都写着任务名，字号 ≥10px（${vp.width}px 宽也一样）：` + lane4.map(x => `${x.txt}/${x.fs}px/${Math.round(x.tw)}`).join(' '));
  ok((await p.$$eval(`${my} .bar.stk2`, es => es.length)) === 2, '下午两项：两道');
  await sleep(300); await p.screenshot({ path: OUT(`${tag}-gantt-4lanes`) });
  console.log('超过 4 项：右边「+N」');
  const extraId = (await B('/api/tasks', { date: T, title: '叠四', start: '10:00', end: '11:00', color: 'sky', office: S.o1.slug })).id;
  ok(await until(p, m => [...document.querySelectorAll(m + ' .g-more')].map(e => e.textContent.trim()).join() === '+1', my, 6000), '第 5 项：画 4 道 + 「+1」');
  await p.click(`${my} .g-more`); await p.waitForSelector('.g-pop');
  ok((await p.$$eval('.g-pop .gp-it', es => es.length)) === 5, '点「+1」列出这一组的 5 项');
  await sleep(300); await p.screenshot({ path: OUT(`${tag}-gantt-pop`) });
  await p.click('.g-pop .gp-it >> nth=1'); await p.waitForSelector('#tTitle');
  ok(/^(叠|Lemon)/.test(await p.inputValue('#tTitle')), '点列表里的一项打开编辑');
  ok(!(await p.$('#tSolo')), '新办公室里的任务没有「只在我的工作里显示」开关');
  await p.click('#tCancel'); await sleep(300);
  await B('/api/tasks/' + extraId, null, 'DELETE');
  ok(await until(p, m => !document.querySelector(m + ' .g-more'), my, 6000), '删掉第 5 项后「+1」消失');
  await p.click('#ganttToggle'); await sleep(300);

  console.log('我的工作 · 按日期');
  await p.evaluate(() => __app.setTab('mywork')); await p.waitForSelector('#mwTabs [data-view]'); await sleep(500);
  ok(JSON.stringify(await texts(p, '#mwTabs [data-view]')) === '["按日期","按时间","按任务"]', '两个视图标签：按日期、按任务');
  ok(await p.$eval('#mwTabs [data-view="date"]', e => e.classList.contains('on')), '默认第一个「按日期」');
  ok(eq(await texts(p, '#mwDateNav button'), ['‹ 上个月', '本月', '下个月 ›']), '按日期仍是月份导航');
  ok(!(await p.$('#mwOffice')), '没有办公室下拉了');
  const row = `#mywork .g-row[data-day="${T}"]`;
  const mb = await texts(p, `${row} .bar`);
  ok(mb.includes('Lemon Workspace 开发') && !mb.some(t => t.includes('运维小屋的任务')) && mb.every(t => !/\d:\d\d|柠檬/.test(t)), '今天只有这个办公室的任务，只写标题');
  ok(['叠一', '叠二', '叠三', '午间电话', '晚上发版'].every(t => mb.includes(t)) && !(await p.$('#mywork .g-out')), '按日期里每一项都画出来（不压缩、没有「范围外」）');
  const mt = await texts(p, '#mywork .g-axis .tick');
  ok(mt[0] === '08:00' && mt[mt.length - 1] === '20:00', '按日期的时间轴 08:00 起，有加班延长到 20:00：' + mt.join(' '));
  ok((await p.textContent('#mwSub')).includes('时间轴已延长到 20:00'), '标题下写着加班延长');
  await p.screenshot({ path: OUT(`${tag}-bydate`) });

  console.log('v0.21 按时间：转置、列宽、点击编辑、加班往下延');
  await p.click('#mwTabs [data-view="time"]'); await p.waitForSelector('.wt-col');
  ok(await p.isVisible('#timeNav') && !(await p.isVisible('#mwDateNav')) && !(await p.isVisible('#wkNav')), '按时间使用独立周导航');
  ok(eq(await texts(p, '#timeNav button'), ['‹ 上周', '本周', '下周 ›']), '按时间按钮为上周、本周、下周');
  const weekDates = () => p.$$eval('.wt-head', es => es.map(e => e.dataset.day));
  ok(eq(await weekDates(), Array.from({length: 7}, (_, i) => addDays(monday, i))) && await p.$eval('#timeNav [data-tshift="0"]', e => e.classList.contains('active')), '默认周一到周日，本周按钮激活');
  let first = monday;
  for (let i = 0; i < 8 && first.slice(0,7) === addDays(first,6).slice(0,7); i++) {
    first = addDays(first, 7); await p.click('#timeNav [data-tshift="7"]');
    await p.waitForFunction(d => document.querySelector('.wt-head').dataset.day === d, first);
  }
  ok(first.slice(0,7) !== addDays(first,6).slice(0,7) && eq(await weekDates(), Array.from({length: 7}, (_, i) => addDays(first,i))), '跨月周仍显示完整七天');
  await p.click('#timeNav [data-tshift="-7"]'); first = addDays(first,-7);
  await p.waitForFunction(d => document.querySelector('.wt-head').dataset.day === d, first);
  ok((await weekDates())[0] === first && (await p.textContent('#timeLabel')).includes(first), '上周减七天，范围标签同步');
  await p.click('#timeNav [data-tshift="0"]');
  await p.waitForFunction(d => document.querySelector('.wt-head').dataset.day === d, monday);
  ok((await weekDates())[0] === monday && (await p.textContent('#mwSub')).includes('本周'), '本周返回今天所在周，说明使用本周');
  const geom = await p.evaluate(() => ({ ticks: [...document.querySelectorAll('.wt-axis span')].map(e => e.textContent), width: document.querySelector('.wt-col').getBoundingClientRect().width, height: document.querySelector('.wt-col').getBoundingClientRect().height, dates: document.querySelectorAll('.wt-head').length }));
  ok(geom.ticks[0] === '08:00' && geom.ticks.at(-1) === '20:00' && geom.height === 720 && geom.dates === 7, '时间在 Y，一周日期在 X，加班往下到 20:00');
  const autoWidth = await p.evaluate(() => { const body = document.querySelector('#mywork'), probe = document.createElement('div'); probe.className = 'g-grid'; probe.style.cssText = `position:absolute;visibility:hidden;width:${body.clientWidth}px`; probe.innerHTML = '<div></div><div></div>'; body.appendChild(probe); const width = probe.lastElementChild.getBoundingClientRect().width / 12; probe.remove(); return width; });
  ok(Math.abs(geom.width - autoWidth) < 1 && (await prefs()).cols.time === null, '默认时间列宽等于按日期一小时（含加班），与 cols.day 解耦');
  await p.setViewportSize({ width: vp.width + 80, height: vp.height }); await sleep(200);
  if (tag === 'desktop') ok(await p.$eval('.wt-col', e => e.getBoundingClientRect().width) > geom.width, '自动宽度随窗口变化');
  await p.setViewportSize(vp); await sleep(200);
  await p.$eval('#mywork', e => { e.scrollLeft = 0; e.scrollTop = 0; });
  const handle = await p.locator('.wt-head [data-rs="time"]').first().boundingBox();
  await p.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2); await p.mouse.down(); await p.mouse.move(handle.x + handle.width / 2 + 35, handle.y + handle.height / 2, { steps: 6 }); await p.mouse.up();
  await until(p, () => __app.state.me.prefWork.cols.time !== null, null, 8000);
  const savedTime = (await prefs()).cols.time;
  ok(savedTime > 0 && (await prefs()).cols.day === 92, '拖动保存 cols.time，不改变 cols.day');
  await p.reload(); await p.waitForSelector('.person', { state: 'attached' }); await p.evaluate(() => __app.setTab('mywork')); await p.click('#mwTabs [data-view="time"]'); await p.waitForSelector('.wt-col');
  ok(Math.abs(await p.$eval('.wt-col', e => e.getBoundingClientRect().width) - savedTime) < 1, '下次打开读取自定义列宽');
  await p.setViewportSize({ width: vp.width + 80, height: vp.height }); await sleep(200);
  ok(Math.abs(await p.$eval('.wt-col', e => e.getBoundingClientRect().width) - savedTime) < 1, '自定义后不随窗口变化');
  await p.setViewportSize(vp);
  await p.$eval('#mywork', (e, date) => { const h = e.querySelector(`.wt-head[data-day="${date}"]`); e.scrollLeft = h.offsetLeft - 64; }, T);

  const axisBefore = await p.$eval('.wt-axis', e => e.getBoundingClientRect().width);
  ok(axisBefore === 64 && (await prefs()).cols.timeAxis === null, '旧设置时间轴默认 64px');
  const axisWidth = await resizeDivider(p, '.wt-grid [data-rs="timeAxis"]', 0, 36, 'timeAxis');
  ok(axisWidth === 100 && (await prefs()).cols.time === savedTime && (await prefs()).cols.day === 92, '时间轴拖到 100px，独立保存，不影响日期列');
  await p.reload(); await p.waitForSelector('.person', { state: 'attached' }); await p.evaluate(() => __app.setTab('mywork')); await p.click('#mwTabs [data-view="time"]'); await p.waitForSelector('.wt-axis');
  ok(await p.$eval('.wt-axis', e => e.getBoundingClientRect().width) === 100, '刷新恢复时间轴宽度');
  ok(await p.$$eval('.wt-head', es => es.every(e => !!e.querySelector('[data-rs="time"]'))), '按时间每个日期表头都有拖条');
  for (const index of [3, -1]) {
    const width = await resizeDivider(p, '.wt-head [data-rs="time"]', index, 8, 'time');
    ok(width > 0 && await p.$$eval('.wt-col', (es, w) => es.every(e => Math.abs(e.getBoundingClientRect().width - w) < 1), width), `按时间中间/最后分隔线 ${index} 改变整组日期列宽`);
  }
  await p.$eval('#mywork', (e, date) => { const h = e.querySelector(`.wt-head[data-day="${date}"]`); e.scrollLeft = h.offsetLeft - 100; }, T);
  const tc = `#mywork .wt-col[data-day="${T}"]`;
  await p.locator(tc + ' .bar').filter({ hasText: '午间电话' }).click(); await p.waitForSelector('#tTitle');
  ok(await p.inputValue('#tTitle') === '午间电话', '点竖条编辑对应任务'); await p.click('#tCancel');
  await p.locator(tc).click({ position: { x: 8, y: 330 } }); await p.waitForSelector('#tTitle');
  ok(await p.inputValue('#tTitle') === '' && await p.inputValue('#tStart') === '13:30', '点日期列空白按对应 Y 时刻新增任务'); await p.click('#tCancel');
  await p.click('#mwTabs [data-view="time"]', { button: 'right' }); await p.waitForSelector('.g-pop [data-act="hide"]'); await p.click('.g-pop [data-act="hide"]');
  await p.waitForSelector('#mwTabs [data-view="time"]', { state: 'detached' });
  ok(!(await p.$('#mwTabs [data-view="time"]')), '按时间可隐藏');
  await p.click('#mwTabs [data-tabmore]'); await p.click('.g-pop [data-show="time"]');
  await p.waitForSelector('#mwTabs [data-view="time"]');
  ok(!!(await p.$('#mwTabs [data-view="time"]')), '按时间可恢复');
  await p.click('#mwTabs [data-view="time"]', { button: 'right' }); await p.click('.g-pop [data-act="first"]');
  await p.waitForFunction(() => document.querySelector('#mwTabs [data-view]').dataset.view === 'time');
  ok((await prefs()).tabs.order[0] === 'time', '按时间可排序为默认视图');
  await p.click('#mwTabs [data-view="date"]', { button: 'right' }); await p.click('.g-pop [data-act="first"]');
  await p.waitForFunction(() => document.querySelector('#mwTabs [data-view]').dataset.view === 'date');
  await p.click('#mwTabs [data-view="time"]', { button: 'right' }); await p.click('.g-pop [data-act="hide"]');
  console.log('我的工作 · 按任务');
  await p.click('#mwTabs [data-view="task"]'); await p.waitForSelector('#mywork .wk-grid'); await sleep(300);
  ok(await p.isVisible('#wkNav') && !(await p.isVisible('#mwDateNav')), '按任务时换成「往前一周 / 今天 / 往后一周」');
  ok(JSON.stringify(await texts(p, '#wkNav [data-wshift]')) === '["‹ 往前一周","今天","往后一周 ›"]', '三个按钮：' + (await texts(p, '#wkNav [data-wshift]')).join(' '));
  const heads = await p.$$eval('#mywork .wk-dh', es => es.map(e => e.dataset.date));
  ok(heads[0] === monday && heads.length === 20, `从本周一开始，默认 20 天：${heads[0]} ×${heads.length}`);
  ok(await p.$eval('#mywork', e => e.scrollWidth > e.clientWidth + 100), '超出屏幕的日子要横向拉动才看到');
  ok(/^\d+\/\d+周[一二三四五六日]$/.test((await p.textContent('#mywork .wk-dh')).trim()), '每列表头：日期 + 周几');
  const nm0 = await names(p);
  ok(nm0.includes('叠一') && nm0.includes('Lemon Workspace 开发') && !nm0.includes('运维小屋的任务'), '第一列是这个办公室的任务');
  const r1 = nm0.indexOf('叠一');
  const s1 = await spanOf(p, '叠一');
  ok(s1.n === 1 && s1.from === T && s1.to === addDays(T, 1) && (await p.textContent(`#mywork .wk-bar[data-ri="${r1}"]`)).trim() === '叠一', '同名任务两天：一整条，从今天到明天，条上写任务名');
  ok(await p.$$eval('#mywork .wk-c', es => es.every(e => !/\d(\.\d)?h/.test(e.textContent))) && !(await p.$('#mywork .wk-chip')), '格子里不再显示每天的小时数');
  const look = await p.$eval(`#mywork .wk-bar[data-ri="${r1}"]`, e => { const c = getComputedStyle(e); return e.classList.contains('bar') && c.position === 'absolute' && parseFloat(c.borderTopLeftRadius) >= 8 && c.backgroundColor; });
  ok(!!look, '和「按日期」的进度条一个样子（同一个 .bar 样式：圆角、同样的颜色）');
  ok(await p.$$eval('#mywork .wk-tn[data-ri]:not(.add)', es => es.every(e => { const g = e.querySelector('.wk-grip'), w = e.querySelector('.sw'); if (!g || !w) return false; const a = g.getBoundingClientRect(), b = w.getBoundingClientRect(); return a.right <= b.left + 0.5 && b.width >= 8; })), '每一行：⋮⋮ 在颜色标记的左边，不挡住颜色标记');
  console.log('跨周末的任务：一整条，不断开');
  const fri = addDays(monday, 4);
  if (tag === 'desktop') await B('/api/tasks/span', { office: S.o1.slug, title: '跨周末', from: fri, to: addDays(fri, 3), weekends: false, start: '09:00', end: '10:00', color: 'sky' }, 'PUT');
  await p.click('#wkNav [data-wshift="0"]'); ok(await spanIs(p, '跨周末', fri, addDays(fri, 3)), '周五到下周一（周末没有安排）：还是一条');
  const wb = await p.evaluate(f => { const i = [...document.querySelectorAll('#mywork .wk-tn[data-ri] .t')].map(e => e.textContent.trim()).indexOf('跨周末'); const r = document.querySelector(`#mywork .wk-bar[data-ri="${i}"]`).getBoundingClientRect(), c = q => document.querySelector(`#mywork .wk-c[data-ri="${i}"][data-date="${q}"]`).getBoundingClientRect(); const d = new Date(f + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 3); return { l: r.left - c(f).left, r: c(d.toISOString().slice(0, 10)).right - r.right, n: document.querySelectorAll(`#mywork .wk-bar[data-ri="${i}"]`).length }; }, fri);
  ok(wb.n === 1 && Math.abs(wb.l - 4) <= 1.5 && Math.abs(wb.r - 4) <= 1.5, `一整条盖住周六、周日两格（左边距 ${wb.l.toFixed(1)}，右边距 ${wb.r.toFixed(1)}）`);
  console.log('往后一周 / 往前一周');
  const nmA = await names(p);
  await p.click('#wkNav [data-wshift="7"]'); ok(await until(p, d => document.querySelector('#mywork .wk-dh').dataset.date === d, addDays(monday, 7)), '「往后一周」：从下周一开始');
  const nmB = await names(p);
  ok(sameOrder(nmA, nmB) && nmB.indexOf('叠一') >= 0 && nmB.indexOf('叠一') === nmA.indexOf('叠一'), '往后一周：任务的上下顺序不变（今天的任务看不到了也留在原来的位置）：' + nmB.join('、'));
  ok((await p.$$eval('#mywork .wk-dh', es => es.length)) === 20, '还是 20 天');
  await p.click('#wkNav [data-wshift="-7"]'); ok(await until(p, d => document.querySelector('#mywork .wk-dh').dataset.date === d, monday), '「往前一周」：回到本周一');
  await p.click('#wkNav [data-wshift="-7"]'); ok(await until(p, d => document.querySelector('#mywork .wk-dh').dataset.date === d, addDays(monday, -7)), '再往前一周');
  ok(sameOrder(nmA, await names(p)), '往前一周：顺序也不变');
  ok(await p.$eval(`#mywork .wk-dh[data-date="${addDays(monday, 19)}"]`, e => !!e), '往前翻时原来看到的日子还在');
  await p.click('#wkNav [data-wshift="0"]'); ok(await until(p, d => document.querySelector('#mywork .wk-dh').dataset.date === d, monday), '「今天」回到本周');
  await p.$eval('#mywork', e => { e.scrollLeft = e.scrollWidth; });
  ok(await until(p, () => document.querySelectorAll('#mywork .wk-dh').length >= 34), '往右滚到头再加载 14 天');
  await p.$eval('#mywork', e => { e.scrollLeft = 0; }); await sleep(200);
  const w0 = Math.round(await p.$eval('#mywork .wk-corner', e => e.getBoundingClientRect().width));
  ok(w0 === Math.min(200, Math.floor(vp.width * 0.46)), '任务列默认宽度：' + w0);
  const hb = await p.$eval('#mywork .wk-rs[data-rs="task"]', e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const dx = tag === 'mobile' ? -40 : 60; // 手机上任务列已经到 46% 屏宽上限，改成往窄里拖
  await p.mouse.move(hb.x, hb.y); await p.mouse.down(); await p.mouse.move(hb.x + dx / 2, hb.y, { steps: 3 }); await p.mouse.move(hb.x + dx, hb.y, { steps: 3 }); await p.mouse.up();
  const want = Math.min(Math.floor(vp.width * 0.46), Math.round(w0 + dx));
  ok((await prefs()).cols.task === want, `拖动任务列右边缘：列宽 ${w0} → ${want}，保存到服务器`);
  ok(Math.round(await p.$eval('#mywork .wk-corner', e => e.getBoundingClientRect().width)) === want, '表格里任务列跟着变宽 / 变窄');
  ok(!(await p.$('.modal')), '拖列宽不会打开弹窗');

  ok(await p.$$eval('#mywork .wk-dh', es => es.every(e => !!e.querySelector('[data-rs="day"]'))), '按任务每个日期表头都有拖条');
  const timeBefore = (await prefs()).cols.time;
  for (const index of [10, -1]) {
    const width = await resizeDivider(p, '#mywork .wk-dh [data-rs="day"]', index, 8, 'day');
    ok(width > 0 && await p.$$eval('#mywork .wk-dh', (es, w) => es.every(e => Math.abs(e.getBoundingClientRect().width - w) < 1), width), `按任务中间/最后分隔线 ${index} 改变整组日期列宽`);
  }
  ok((await prefs()).cols.time === timeBefore && (await prefs()).cols.timeAxis === 100, '按任务拖条不改变按时间及时间轴宽度');
  console.log('点已有任务的行：改日期（几日到几日）');
  const rowSel = () => p.$$eval('#mywork .wk-tn[data-ri] .t', es => es.map(e => e.textContent.trim()).indexOf('叠一'));
  await p.click(`#mywork .wk-tn[data-ri="${r1}"]`); await p.waitForSelector('#sFrom'); await sleep(200);
  ok(await p.inputValue('#sFrom') === T && await p.inputValue('#sTo') === addDays(T, 1) && await p.inputValue('#sTitle') === '叠一', '点任务名：打开编辑，日期是从今天到明天');
  ok(!(await p.$('#sStart')) && !(await p.$('#tStart')), '改的是日期，不是时间（没有时间下拉）');
  ok((await p.textContent('.modal h3')).trim() === '编辑任务' && !!(await p.$('#sDel')), '标题「编辑任务」，有删除');
  await p.click('#sCancel'); await sleep(300);
  const far = addDays(T, 5);
  await p.click(`#mywork .wk-c[data-ri="${r1}"][data-date="${far}"]`); await p.waitForSelector('#sFrom'); await sleep(200);
  ok(await p.inputValue('#sFrom') === T && await p.inputValue('#sTo') === addDays(T, 1), '点同一行的空格子：同一个编辑（不是新增）');
  await p.click('#sCancel'); await sleep(300);
  await p.$eval(`#mywork .wk-bar[data-ri="${r1}"]`, e => e.scrollIntoView({ block: 'nearest', inline: 'nearest' })); await sleep(150);
  await p.click(`#mywork .wk-bar[data-ri="${r1}"]`, { position: { x: 30, y: 14 } }); await p.waitForSelector('#sFrom'); await sleep(200);
  ok(await p.inputValue('#sTo') === addDays(T, 1) && !!(await p.$('#sDay')), '点任务条：也是同一个编辑（点在有安排的那天，多一个「只改这一天」）');
  await p.check('#sWkEnd').catch(() => p.click('#sWkEnd + i'));
  await p.fill('#sTo', addDays(T, 3)); await p.dispatchEvent('#sTo', 'change'); await sleep(100);
  ok(/共 4 天 · 新加 2 天/.test(await p.textContent('#sCount')), '改到后天之后：提示共 4 天、新加 2 天：' + (await p.textContent('#sCount')));
  if (tag === 'desktop' || tag === 'mobile') { await sleep(300); await p.screenshot({ path: OUT(`${tag}-span-edit`) }); }
  await p.click('#sSave'); await until(p, () => !document.querySelector('#sFrom')); await sleep(500);
  let rr = await rowSel();
  void rr; ok(await spanIs(p, '叠一', T, addDays(T, 3)), '保存后这一条延长了两天');
  await p.click(`#mywork .wk-tn[data-ri="${rr}"]`); await p.waitForSelector('#sFrom');
  await p.fill('#sTo', addDays(T, 1)); await p.dispatchEvent('#sTo', 'change'); await sleep(100);
  ok(/去掉 2 天/.test(await p.textContent('#sCount')), '改回明天：提示去掉 2 天');
  await p.click('#sSave'); await until(p, () => !document.querySelector('#sFrom')); await sleep(500);
  rr = await rowSel();
  ok(await spanIs(p, '叠一', T, addDays(T, 1)), '保存后又是两天');
  await p.click(`#mywork .wk-tn[data-ri="${rr}"]`); await p.waitForSelector('#sFrom');
  await p.fill('#sTo', addDays(T, -1)); await p.dispatchEvent('#sTo', 'change'); await sleep(100);
  await p.click('#sSave'); await sleep(300);
  ok(/结束日期不能早于开始日期/.test(await p.textContent('#sErr')) && !!(await p.$('#sFrom')), '结束早于开始：弹窗里提示，不保存');
  await p.click('#sCancel'); await sleep(300);

  console.log('点最后一行：添加任务');
  const nd = addDays(monday, 7);
  await p.$eval('#mywork', e => { e.scrollTop = e.scrollHeight; });
  await p.click(`#mywork .wk-c[data-ri="new"][data-date="${nd}"]`); await p.waitForSelector('#sFrom'); await sleep(200);
  ok((await p.textContent('.modal h3')).trim() === '添加任务' && await p.inputValue('#sFrom') === nd && await p.inputValue('#sTo') === nd && await p.inputValue('#sTitle') === '', '点最后一行的格子：添加任务，从这一天开始');
  ok(!!(await p.$('#sStart')) && !(await p.$('#sDel')), '新任务可以选每天的时间，没有删除');
  await p.fill('#sTitle', '跨天新任务'); await p.fill('#sTo', addDays(nd, 2)); await p.dispatchEvent('#sTo', 'change'); await sleep(100);
  ok(/共 3 天/.test(await p.textContent('#sCount')), '提示共 3 天');
  if (tag === 'desktop' || tag === 'mobile') { await sleep(300); await p.screenshot({ path: OUT(`${tag}-span-add`) }); }
  await p.click('#sSave'); await until(p, () => !document.querySelector('#sFrom')); await sleep(500);
  ok(await spanIs(p, '跨天新任务', nd, addDays(nd, 2)), '新的一行：一整条 3 天');
  const nmN = await names(p); ok(nmN[nmN.length - 1] === '跨天新任务', '新任务排在最下面');
  console.log('拖动任务条两端改日期');
  const rowIdx = t => p.$$eval('#mywork .wk-tn[data-ri] .t', (es, t) => es.map(e => e.textContent.trim()).indexOf(t), t);
  const apiDates = async t => (await B(`/api/mywork/range?office=${S.o1.slug}&from=${addDays(nd, -7)}&days=21`)).tasks.filter(x => x.title === t).map(x => x.date);
  const dragHandle = async (t, side, days) => {
    const i = await rowIdx(t), sel = `#mywork .wk-bar[data-ri="${i}"] .wk-h.${side}`;
    await p.$eval(sel, e => e.scrollIntoView({ block: 'nearest', inline: 'center' })); await sleep(150);
    const dw = await p.$eval(`#mywork .wk-c[data-ri="${i}"]`, e => e.getBoundingClientRect().width), bw0 = await p.$eval(`#mywork .wk-bar[data-ri="${i}"]`, e => e.getBoundingClientRect().width);
    if (tag === 'mobile') { // 手机：用触摸的 pointer 事件
      await p.$eval(sel, (el, dx) => new Promise(res => {
        const r = el.getBoundingClientRect(), y = r.top + r.height / 2, x0 = r.left + r.width / 2;
        const ev = (type, x) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 11, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, button: 0 }));
        ev('pointerdown', x0); let k = 0; const steps = 6;
        const tick = () => { k++; ev('pointermove', x0 + (dx * k) / steps); if (k < steps) setTimeout(tick, 30); else setTimeout(() => { ev('pointerup', x0 + dx); res(); }, 60); };
        setTimeout(tick, 30);
      }), dw * days);
    } else {
      const b = await p.$eval(sel, e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await p.mouse.move(b.x, b.y); await p.mouse.down(); await p.mouse.move(b.x + (dw * days) / 2, b.y, { steps: 4 });
      ok(await p.$$eval('#mywork .wk-c.wk-prev', es => es.length > 0), '拖动时预览新的日期范围');
      const w1 = await p.$eval(`#mywork .wk-bar[data-ri="${i}"]`, e => e.getBoundingClientRect().width);
      ok(Math.abs(w1 - bw0 - dw * Math.round(days / 2) * (side === 'r' ? 1 : -1)) < 3 || Math.round(days / 2) === 0, '拖动时条子跟着伸缩');
      await p.mouse.move(b.x + dw * days, b.y, { steps: 4 }); await p.mouse.up();
    }
  };
  ok(eq(await apiDates('跨天新任务'), [nd, addDays(nd, 1), addDays(nd, 2)]), '拖之前：3 天');
  await dragHandle('跨天新任务', 'r', 1);
  ok(await spanIs(p, '跨天新任务', nd, addDays(nd, 3)) && eq(await apiDates('跨天新任务'), [nd, addDays(nd, 1), addDays(nd, 2), addDays(nd, 3)]), '右端往右拖一天：变成 4 天，松手就保存');
  ok(!(await p.$('#sFrom')), '拖完不会打开编辑弹窗');
  await dragHandle('跨天新任务', 'l', -2);
  const want2 = [addDays(nd, -2), addDays(nd, -1), nd, addDays(nd, 1), addDays(nd, 2), addDays(nd, 3)];
  ok(await spanIs(p, '跨天新任务', want2[0], addDays(nd, 3)), '左端往左拖两天（拖到周六）：往前延长到周六，还是一整条');
  const api2 = (await B(`/api/mywork/range?office=${S.o1.slug}&from=${addDays(nd, -3)}&days=8`)).tasks.filter(t => t.title === '跨天新任务').map(t => t.date);
  ok(eq(api2, want2), '服务器上也是 6 天');
  await dragHandle('跨天新任务', 'l', 9);
  ok(await spanIs(p, '跨天新任务', addDays(nd, 3), addDays(nd, 3)) && eq(await apiDates('跨天新任务'), [addDays(nd, 3)]), '左端拖过了结束日期：开始不会晚于结束（剩最后一天）');
  await sleep(500);
  await p.click(`#mywork .wk-bar[data-ri="${await rowIdx('跨天新任务')}"] .wk-h.r`); await p.waitForSelector('#sFrom');
  ok(await p.inputValue('#sFrom') === addDays(nd, 3) && await p.inputValue('#sTo') === addDays(nd, 3), '只点手柄不拖：照常打开编辑');
  await p.click('#sCancel'); await sleep(300);
  await p.$eval('#mywork', e => { e.scrollLeft = 0; }); await sleep(150);
  await p.click('#mywork .wk-tn[data-ri="new"]'); await p.waitForSelector('#sFrom');
  ok(await p.inputValue('#sFrom') === T, '点「＋ 新任务」那一格：从今天开始');
  await p.click('#sCancel'); await sleep(300);
  await p.click(`#mywork .wk-tn[data-ri="${await rowIdx('跨天新任务')}"]`); await p.waitForSelector('#sDel');
  await p.click('#sDel'); await p.waitForSelector('.ui-ok'); await sleep(200);
  await p.click('.ui-ok');
  ok(await until(p, () => ![...document.querySelectorAll('#mywork .wk-tn[data-ri] .t')].some(e => e.textContent.trim() === '跨天新任务' && !e.closest('.idle'))), '删除：这一行的几天都删掉');
  if (tag === 'desktop' || tag === 'mobile') await p.screenshot({ path: OUT(`${tag}-bytask`) });

  console.log('拖动 ⋮⋮ 调整上下顺序' + (tag === 'mobile' ? '（手机：长按再拖）' : ''));
  // 稳一点（v0.20）：拖之前等弹窗都关掉、表格不再变（上一步删除后的刷新 / 实时推送都落地了），
  // 顺序没变就重拖一次；服务器上的顺序轮询等 PUT 落地，不读一次就下结论
  const order = () => p.evaluate(() => [...document.querySelectorAll('#mywork .wk-tn[data-ri]:not(.add) .t')].map(e => e.textContent.trim()).join('|')).catch(() => '');
  const settle = async () => {
    await until(p, () => !document.querySelector('.modal, .ui-ok, #sFrom') && !document.querySelector('#mywork .wk-drag, #mywork .wk-sorting'), null, 8000);
    let last = '', same = 0;
    for (let i = 0; i < 60 && same < 3; i++) { const o = await order(); same = o && o === last ? same + 1 : 0; last = o; await sleep(150); }
  };
  const rankIs = async fn => { const t = Date.now(); while (Date.now() - t < 8000) { const r = await B(`/api/mywork/range?office=${S.o1.slug}&from=${monday}&days=1`); if (r.rank && fn(r.rank)) return true; await sleep(200); } return false; };
  let dragShown = null;
  const grip = async (from, to, { hold = 450 } = {}) => { // 把第 from 行拖到第 to 行的上半边（挪到它前面）
    await settle();
    await p.evaluate(() => { document.querySelectorAll('*').forEach(e => { if (e.scrollTop) e.scrollTop = 0; if (e.scrollLeft) e.scrollLeft = 0; }); });
    await p.waitForFunction(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
    const g = `#mywork .wk-tn[data-ri="${from}"] .wk-grip`;
    await p.waitForSelector(g, { timeout: 8000 });
    const y = await p.$eval(`#mywork .wk-tn[data-ri="${to}"]`, e => { const r = e.getBoundingClientRect(); return r.top + r.height * 0.3; });
    if (tag === 'mobile') {
      await p.$eval(g, (el, [ty, hold]) => new Promise(res => {
        const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y0 = r.top + r.height / 2;
        const ev = (type, y) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 12, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, button: 0 }));
        ev('pointerdown', y0);
        setTimeout(() => { let k = 0; const tick = () => { k++; ev('pointermove', y0 + ((ty - y0) * k) / 6); if (k < 6) setTimeout(tick, 40); else setTimeout(() => { ev('pointerup', ty); res(); }, 80); }; tick(); }, hold);
      }), [y, hold]);
    } else {
      const b = await p.$eval(g, e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await p.mouse.move(b.x, b.y); await p.mouse.down(); await p.mouse.move(b.x, (b.y + y) / 2, { steps: 6 });
      const shown = await until(p, () => document.querySelectorAll('#mywork .wk-tn.wk-drag').length >= 1 && document.querySelectorAll('#mywork .wk-drop-b, #mywork .wk-drop-a').length === 1, null, 2000);
      if (dragShown === null || shown) dragShown = shown;
      await p.mouse.move(b.x, y, { steps: 6 }); await p.mouse.up();
    }
  };
  // 拖一次；顺序完全没变（拖动没被识别）就再拖一次
  const reorder = async (from, to, want) => {
    const before = await order();
    for (let k = 0; k < 2; k++) {
      await grip(from, to);
      if (await until(p, w => [...document.querySelectorAll('#mywork .wk-tn[data-ri]:not(.add) .t')].map(e => e.textContent.trim()).join('|') === w, want.join('|'), 8000)) return true;
      if (await order() !== before) return false;
      console.log('    （顺序没变，重拖一次）');
    }
    return false;
  };
  await settle();
  const o0 = await names(p), mv = o0[o0.length - 1];
  const want3 = [mv, ...o0.slice(0, -1)];
  ok(await reorder(o0.length - 1, 0, want3), `把最后一行「${mv}」拖到最上面`);
  if (tag !== 'mobile') ok(dragShown, '拖的时候：这一行变灰，插入的位置有一条线');
  ok(!(await p.$('#sFrom')), '拖完不会打开编辑弹窗');
  ok(await rankIs(r => r[0] === mv), '顺序保存到服务器');
  await p.click('#wkNav [data-wshift="7"]'); await until(p, d => document.querySelector('#mywork .wk-dh').dataset.date === d, addDays(monday, 7), 8000);
  await settle();
  ok(sameOrder(want3, await names(p)) && (await names(p))[0] === mv, '往后一周：还是新的顺序');
  await p.reload(); await p.waitForSelector('.person', { state: 'attached' });
  await p.evaluate(() => __app.setTab('mywork')); await p.waitForSelector('#mwTabs [data-view]');
  if (!(await p.$('#mywork .wk-grid'))) await p.click('#mwTabs [data-view="task"]');
  await p.waitForSelector('#mywork .wk-tn[data-ri] .t'); await settle();
  ok(eq(await names(p), want3), '刷新以后：还是新的顺序');
  if (tag === 'mobile') {
    await grip(0, 2, { hold: 0 });
    await sleep(600); await settle(); ok(eq(await names(p), want3), '手机上不长按、直接拖：不改顺序');
  }
  const want4 = [want3[1], mv, ...want3.slice(2)];
  ok(await reorder(0, 2, want4), '往下拖：挪到第 2 行'); // 再拖回第 2 行的前面
  ok(await rankIs(r => r.slice(0, 2).join() === [want3[1], mv].join()), '服务器上也改了');
  await B(`/api/mywork/order?office=${S.o1.slug}`, { order: [] }, 'PUT'); // 还原，后面的测试按默认顺序

  console.log('视图标签：拖动排序 / 不再显示 / 恢复');
  await p.evaluate(() => { document.querySelector('#mywork').scrollTop = 0; document.scrollingElement.scrollTop = 0; document.querySelectorAll('*').forEach(e => { if (e.scrollTop) e.scrollTop = 0; }); }); await sleep(200);
  const tb = async v => p.$eval(`#mwTabs [data-view="${v}"]`, e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.left }; });
  const a = await tb('task'), d0 = await tb('date');
  await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(a.x - 20, a.y, { steps: 3 }); await p.mouse.move(d0.l + 4, a.y, { steps: 4 }); await p.mouse.up(); await sleep(400);
  ok(JSON.stringify((await prefs()).tabs.order) === '["task","date","time"]', '把「按任务」拖到前面：保存顺序');
  ok(JSON.stringify(await texts(p, '#mwTabs [data-view]')) === '["按任务","按日期"]', '标签顺序跟着变');
  await p.reload(); await p.waitForSelector('.person', { state: 'attached' }); await p.evaluate(() => __app.setTab('mywork'));
  ok(await until(p, () => !!document.querySelector('#mywork .wk-grid')), '刷新后默认打开排第一的「按任务」');
  if (tag === 'desktop') { await p.click('#mwTabs [data-view="date"]', { button: 'right' }); } else await longPress(p, '#mwTabs [data-view="date"]');
  await p.waitForSelector('.g-pop [data-act="hide"]');
  ok(true, tag === 'desktop' ? '右键标签出现菜单' : '长按标签出现菜单');
  await p.click('.g-pop [data-act="hide"]'); await sleep(400);
  ok(JSON.stringify(await texts(p, '#mwTabs [data-view]')) === '["按任务"]' && await p.isVisible('#mwTabs [data-tabmore]'), '「不再显示」后只剩一个标签 + 「…」');
  ok(JSON.stringify((await prefs()).tabs.hidden) === '["time","date"]', '隐藏也保存到服务器');
  if (tag === 'desktop') await p.click('#mwTabs [data-view="task"]', { button: 'right' }); else await longPress(p, '#mwTabs [data-view="task"]');
  await p.waitForSelector('.g-pop [data-act="hide"]');
  ok(await p.$eval('.g-pop [data-act="hide"]', e => e.disabled), '最后一个视图不能隐藏');
  await p.keyboard.press('Escape'); await sleep(200);
  ok((await B('/api/me/prefs', { work: { tabs: { order: ['task', 'date'], hidden: ['task', 'date', 'time'] } } }, 'PUT')).error === '至少保留一个视图', '接口也不让全部隐藏');
  await p.click('#mwTabs [data-tabmore]'); await p.waitForSelector('.g-pop [data-show="date"]');
  await p.click('.g-pop [data-show="date"]'); await sleep(400);
  ok(JSON.stringify(await texts(p, '#mwTabs [data-view]')) === '["按任务","按日期"]' && await p.isVisible('#mwTabs [data-tabmore]'), '从「…」恢复「按日期」');
  const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok(ov <= 0, `页面没有横向溢出（${ov}）`);
  await p.ctx.close();
}

console.log('\n== 没有归属办公室的老任务（office_id 为空，数据库不动） ==');
if (DB) {
  const Database = createRequire(join(process.cwd(), '..', '..', 'package.json'))('better-sqlite3');
  const meId = (await B('/api/me')).me.id;
  for (const [tag, vp] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }]]) {
    await reset();
    const title = '老任务' + tag;
    const d = new Database(DB); d.prepare("INSERT INTO tasks (user_id, date, title, start_min, end_min, overtime, color, office_id, private) VALUES (?, ?, ?, 900, 960, 0, 'sky', NULL, 0)").run(meId, T, title); d.close();
    const p = await as(B, `/o/${S.o2.slug}`, vp);
    await p.evaluate(() => __app.setClock('10:00'));
    ok(!(await p.textContent('#gantt')).includes(title), `${tag}：不在工作进度上`);
    await p.evaluate(() => __app.setTab('mywork')); await p.waitForSelector('#mwTabs [data-view]'); await sleep(500);
    const bar = `#mywork .g-row[data-day="${T}"] .bar:has-text("${title}")`;
    ok(!!(await p.$(bar)), `${tag}：在另一个办公室（运维小屋）的「我的工作」里也能看到`);
    await p.click(bar); await p.waitForSelector('#tSolo');
    ok(await p.isChecked('#tSolo'), `${tag}：编辑时有「只在我的工作里显示」开关，默认打开`);
    await sleep(400); await p.screenshot({ path: OUT(`${tag}-solo`) });
    await p.click('#tSolo + i').catch(() => p.uncheck('#tSolo'));
    if (await p.isChecked('#tSolo')) await p.uncheck('#tSolo');
    await p.click('#tSave'); await sleep(600);
    const g = JSON.stringify(await B(`/api/o/${S.o2.slug}/gantt?date=${T}`));
    ok(g.includes(title) && !JSON.stringify(await B(`/api/mywork?office=${S.o1.slug}`)).includes(title), `${tag}：关掉开关保存后归到当前办公室，出现在它的工作进度上`);
    await p.ctx.close();
  }
} else console.log('  （连的是已有服务器、没给数据库路径，跳过）');

console.log('\n== English ==');
await reset();
for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  const p = await as(B, `/o/${S.o1.slug}`, vp, 'en');
  const cjk = () => {
    const bad = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const vis = el => { for (let e = el; e; e = e.parentElement) { if (e.hidden || getComputedStyle(e).display === 'none') return false; } return true; };
    for (let n; (n = w.nextNode());) { const el = n.parentElement; if (/[\u3400-\u9fff]/.test(n.textContent) && !el.closest('[translate="no"],.bar,.gp-it,.wk-tn[data-ri],.person,.g-name .nm,svg,script,style') && vis(el)) bad.push(n.textContent.trim().slice(0, 40)); }
    document.querySelectorAll('[placeholder],[aria-label],button[title]:not([data-pop])').forEach(e => { for (const a of ['placeholder', 'aria-label', 'title']) { const v = e.getAttribute(a); if (v && /[\u3400-\u9fff]/.test(v) && vis(e) && !e.closest('[translate="no"],.bar,.wk-chip,.person')) bad.push(a + ':' + v.slice(0, 40)); } });
    return [...new Set(bad)];
  };
  await p.click('#ganttToggle'); await p.waitForSelector('#gantt .g-row[data-myrow] .bar'); await sleep(600);
  let bad = await p.evaluate(cjk); ok(!bad.length, `${vp.width}px 工作进度没有中文残留 ${bad.join(' | ')}`);
  ok(/timeline extended to 20:00/.test(await p.textContent('#ganttPanel')), 'Gantt subtitle in English');
  await p.click('#ganttToggle'); await sleep(300);
  await p.evaluate(() => __app.setTab('mywork')); await p.waitForSelector('#mywork .g-row'); await sleep(400);
  bad = await p.evaluate(cjk); ok(!bad.length, `${vp.width}px 按日期没有中文残留 ${bad.join(' | ')}`);
  await p.click('#mwTabs [data-view="time"]'); await p.waitForSelector('.wt-col'); await sleep(300);
  bad = await p.evaluate(cjk); ok(!bad.length, `${vp.width}px 按时间没有中文残留 ${bad.join(' | ')}`);
  ok((await p.textContent('#timeNav')).includes('Last week') && (await p.textContent('#timeLabel')).includes('Week:'), '周导航及范围标签有英文');
  await p.click('#mwTabs [data-view="task"]'); await p.waitForSelector('#mywork .wk-grid'); await sleep(400);
  bad = await p.evaluate(cjk); ok(!bad.length, `${vp.width}px 按任务没有中文残留 ${bad.join(' | ')}`);
  await p.click('#mywork .wk-tn[data-ri="0"]'); await p.waitForSelector('#sFrom'); await sleep(400);
  bad = await p.evaluate(cjk); ok(!bad.length, `${vp.width}px 改日期弹窗没有中文残留 ${bad.join(' | ')}`);
  await p.click('#sCancel'); await sleep(300);
  await p.click('#mywork .wk-tn[data-ri="new"]'); await p.waitForSelector('#sStart'); await sleep(400);
  bad = await p.evaluate(cjk); ok(!bad.length, `${vp.width}px 添加任务弹窗没有中文残留 ${bad.join(' | ')}`);
  await p.click('#sCancel'); await sleep(300);
  if (vp.width > 600) await p.click('#mwTabs [data-view="date"]', { button: 'right' }); else await longPress(p, '#mwTabs [data-view="date"]');
  await p.waitForSelector('.g-pop'); bad = await p.evaluate(cjk); ok(!bad.length, `${vp.width}px 标签菜单没有中文残留 ${bad.join(' | ')}`);
  await p.ctx.close();
}
await b.close();
console.log(fails ? `\n${fails} 项失败` : '\n全部通过');
process.exit(fails ? 1 : 0);
