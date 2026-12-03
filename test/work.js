// v0.17–v0.19 我的工作 / 工作进度：WorkKit 纯函数（叠放分道、按任务分行、改日期计划、个人设置整理）；
//   任务按 office_id 归属办公室（团队甘特图 / 我的工作 / 按任务接口都按当前办公室过滤）；个人设置接口校验；按任务「改日期」接口 PUT /api/tasks/span；按任务的行顺序（rank / PUT /api/mywork/order，存在个人设置里、按办公室分开）；
//   没有归属办公室的老任务（office_id 为空）：数据库不动，只在本人的「我的工作」里显示、不上工作进度；重启不改任务数据；测试保护
// node test/work.js http://127.0.0.1:PORT （全新临时数据库；「重启不改数据」部分会自己另起一个临时服务器）
const { ok, user, office: mkOffice, BASE } = require('./_lib');
const W = require('../public/js/work.js');
const { spawn, spawnSync } = require('child_process');
const fs = require('fs'), net = require('net'), os = require('os'), path = require('path');
const ROOT = path.join(__dirname, '..');
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

(async () => {
  const sfx = String(Date.now()).slice(-5);

  console.log('WorkKit：叠放');
  const T = (id, s, e) => ({ id, start_min: s, end_min: e });
  let g = W.stack([T(1, 600, 660), T(2, 600, 690), T(3, 630, 660), T(4, 870, 930), T(5, 660, 700)]);
  ok(g.length === 2 && g[0].tasks.length === 4 && g[1].tasks.length === 1, '时间上相连的重叠任务归为一组，不重叠的另成一组');
  ok(g[0].lanes === 3 && eq(g[0].tasks.map(t => t.lane), [0, 1, 2, 0]) && g[0].start === 600 && g[0].end === 700, '组内贪心分道：结束了的道可以复用');
  ok(W.SHOW_LANES === 4 && W.shownLanes(1) === 1 && W.shownLanes(3) === 3 && W.shownLanes(4) === 4 && W.shownLanes(5) === 4 && W.shownLanes(9) === 4, '≤4 道全画；更多时画 4 道 + 「+N」');
  ok(W.rowHeight(1) === 68 && W.rowHeight(3) === 68 && W.rowHeight(4) > 68, '行高：≤3 道用原来的 68px，4 道时稍微加高');
  for (const n of [2, 3, 4]) {
    const H = W.rowHeight(n), bx = W.laneBoxes(n, H);
    ok(bx.length === n && bx[0].top === 4 && bx.every((x, i) => x.h >= 17 && (i === 0 || x.top >= bx[i - 1].top + bx[i - 1].h)) && bx[n - 1].top + bx[n - 1].h <= H - 4 + 1e-9, `${n} 道：第一道贴着上沿，平均分开、互不重叠、每道够放一行字`);
  }
  ok(eq(W.stack([T(1, 600, 660), T(2, 660, 720)]).map(x => x.lanes), [1, 1]), '首尾相接不算重叠');

  console.log('WorkKit：按任务分行 / 个人设置');
  const rows = W.byTask([{ date: '2026-11-02', title: 'A', start_min: 600, end_min: 660, color: 'sage' }, { date: '2026-11-01', title: 'A', start_min: 540, end_min: 630, color: 'sky', private: true }, { date: '2026-11-01', title: 'B', start_min: 540, end_min: 570, color: 'rose' }], [{ title: 'A' }, { title: '老任务', color: 'sky' }]);
  ok(eq(rows.map(r => r.title), ['A', 'B', '老任务']) && rows[0].mins === 150 && eq(Object.keys(rows[0].days), ['2026-11-01', '2026-11-02']), '同名任务合成一行，累计时长，按日期分格');
  ok(rows[0].priv === false && rows[2].old === true && rows[2].mins === 0, '只有全部私密才算私密；之前用过的任务名也给一行');
  const r2 = W.byTask([{ id: 1, date: '2026-11-02', title: 'A', start_min: 540, end_min: 600 }, { id: 2, date: '2026-11-02', title: 'A', start_min: 840, end_min: 900 }, { id: 3, date: '2026-11-03', title: 'A', start_min: 540, end_min: 600 }, { id: 4, date: '2026-11-02', title: 'B', start_min: 540, end_min: 600 }]);
  ok(eq(r2.map(r => r.title), ['A', 'A', 'B']) && eq(r2[0].tasks.map(t => t.id), [1, 3]) && eq(r2[1].tasks.map(t => t.id), [2]), '同一行同一天只放一项：同一天的第二项放到下面一行');
  ok(r2[0].from === '2026-11-02' && r2[0].to === '2026-11-03' && Object.values(r2[0].days).every(t => t && t.id), '每行记下从哪天到哪天，每一天一项');
  const tk = [{ id: 1, date: '2026-11-09', title: 'A', start_min: 540, end_min: 600 }, { id: 2, date: '2026-11-03', title: 'B', start_min: 540, end_min: 600 }, { id: 3, date: '2026-11-05', title: 'C', start_min: 540, end_min: 600 }];
  ok(eq(W.byTask(tk).map(r => r.title), ['B', 'C', 'A']), '没有 rank：按看到的先后');
  const rk = ['A', 'B', 'C'];
  ok(eq(W.byTask(tk, [], rk).map(r => r.title), rk) && eq(W.byTask(tk.slice(0, 1).concat(tk.slice(2)), [], rk).map(r => r.title), ['A', 'C']) && eq(W.byTask(tk.slice().reverse(), [], rk).map(r => r.title), rk), '有 rank：行的顺序只看 rank，跟看的是哪几天、任务的先后无关');
  ok(eq(W.byTask(tk.concat([{ id: 9, date: '2026-11-01', title: '新的', start_min: 540, end_min: 600 }]), [{ title: '老的' }], ['老的', ...rk]).map(r => r.title), ['老的', 'A', 'B', 'C', '新的']), '不在 rank 里的（刚加的）排在最后；之前用过的任务名也按 rank');
  ok(eq(W.byTask(r2.flatMap(r => r.tasks), [], ['B', 'A']).map(r => r.title), ['B', 'A', 'A']), '同名的几行挨在一起挪');
  ok(eq(W.moveTitle(rk, 'C', 'A'), ['C', 'A', 'B']) && eq(W.moveTitle(rk, 'A', 'C', true), ['B', 'C', 'A']) && eq(W.moveTitle(rk, 'A', 'B', true), ['B', 'A', 'C']) && eq(W.moveTitle(rk, 'B', 'B'), rk), 'moveTitle：挪到某一行的前面 / 后面');
  ok(eq(W.moveTitle(['A'], 'X', 'A', false, ['Y']), ['X', 'A', 'Y']), 'moveTitle：rank 里没有的名字先补上');
  ok(eq(W.normOrder([' A ', 'A', '', 3, null, 'x'.repeat(80)]), ['A', 'x'.repeat(60)]) && W.normOrder('A').length === 0 && W.normOrder(Array.from({ length: 900 }, (_, i) => 't' + i)).length === W.ORDER_MAX, 'normOrder：去空、去重、截断、限个数');

  console.log('WorkKit：改日期计划');
  const D = (id, date) => ({ id, date });
  const row = [D(1, '2026-11-02'), D(2, '2026-11-03'), D(3, '2026-11-05')];
  let pl = W.spanPlan(row, '2026-11-02', '2026-11-05');
  ok(pl.del.length === 0 && pl.add.length === 0 && pl.keep.length === 3, '日期没变 → 不加不删（中间空着的 11/04 不补）');
  pl = W.spanPlan(row, '2026-11-03', '2026-11-10');
  ok(eq(pl.del, [1]) && eq(pl.add, ['2026-11-06', '2026-11-07', '2026-11-08', '2026-11-09', '2026-11-10']), '往后延长、前面缩短：删掉范围外的，只补原来范围以外的日子');
  ok(eq(W.spanPlan(row, '2026-11-03', '2026-11-10', false).add, ['2026-11-06', '2026-11-09', '2026-11-10']), '关掉周末：新加的日子跳过周六、周日');
  ok(eq(W.spanPlan([], '2026-11-06', '2026-11-09', false).add, ['2026-11-06', '2026-11-09']) && W.spanPlan([], '2026-11-06', '2026-11-06').add.length === 1, '新任务：范围里每天一项');
  for (const [a, b, w, m] of [['x', '2026-11-02', true, '日期不对'], ['2026-11-05', '2026-11-02', true, '结束日期不能早于开始日期'], ['2026-01-01', '2026-12-31', true, `一项任务最长 ${W.MAX_SPAN} 天`], ['2026-11-07', '2026-11-08', false, '都是周末']]) {
    let e = ''; try { W.spanPlan([], a, b, w); } catch (x) { e = x.message; }
    ok(e.includes(m), `拒绝：${m}`);
  }
  ok(eq(W.normTabs({ order: ['task', 'date'], hidden: ['date'] }), { order: ['task', 'date', 'time'], hidden: ['date'] }), '旧设置补入按时间，接在按日期后且默认可见');
  let p = W.normPrefs('{bad json');
  ok(eq(p, { tabs: { order: ['date', 'time', 'task'], hidden: [] }, cols: { task: 200, day: 92, time: null, timeAxis: null } }), '坏数据 → 默认设置（v0.18 没有「显示时段」了）');
  ok(W.DAYS === 20, '按任务默认 20 天');
  p = W.normPrefs({ tabs: { order: ['task', 'x', 'task'], hidden: ['date', 'time', 'task'] }, cols: { task: 9999, day: 1 } });
  ok(eq(p.tabs, { order: ['task', 'date', 'time'], hidden: [] }) && eq(p.cols, { task: 420, day: 56, time: null, timeAxis: null }), '标签去重补齐、不能全部隐藏；列宽夹在范围里');
  ok(eq(W.visibleTabs(W.normPrefs({ tabs: { order: ['task', 'date', 'time'], hidden: ['date'] } })), ['task', 'time']), '可见标签按顺序、去掉隐藏的');

  ok(W.normCols({day: 180}).time === null && W.normCols({time: 150}).day === 92, '时间列默认自动，和日期列解耦');
  ok(W.normCols({time: 9999}).time === 420 && W.normCols({time: 1}).time === 32, '时间列自定义范围 32–420');
  ok(W.normCols({}).timeAxis === null && W.normCols({timeAxis: 1}).timeAxis === 48 && W.normCols({timeAxis: 999}).timeAxis === 180, '时间轴旧数据默认未自定义，范围 48–180');
  console.log('个人设置接口');
  const A = await user('wka' + sfx), B = await user('wkb' + sfx);
  ok(eq(A.me.prefWork, W.normPrefs(null)), '登录信息里带默认设置');
  let r = await A('/api/me/prefs', { work: { tabs: { order: ['task', 'date', 'time'], hidden: ['date'] } } }, 'PUT');
  ok(r.status === 200 && eq(r.me.prefWork.tabs, { order: ['task', 'date', 'time'], hidden: ['date'] }), '保存标签顺序 / 隐藏');
  r = await A('/api/me/prefs', { work: { cols: { task: 260, day: 100 } } }, 'PUT');
  ok(eq(r.me.prefWork.tabs.order, ['task', 'date', 'time']) && eq(r.me.prefWork.cols, { task: 260, day: 100, time: null, timeAxis: null }), '只改传了的部分，其它保持');
  r = await A('/api/me/prefs', { work: { cols: { task: 260, day: 100, time: 156 } } }, 'PUT');
  ok((await A('/api/me')).me.prefWork.cols.time === 156 && r.me.prefWork.cols.day === 100, '独立时间列宽按用户保存并读回');
  r = await A('/api/me/prefs', { work: { cols: { day: 110 } } }, 'PUT');
  ok(r.me.prefWork.cols.time === 156 && r.me.prefWork.cols.task === 260, '改按任务列宽不覆盖按时间的自定义宽度');
  await A('/api/me/prefs', { work: { cols: { task: 260, day: 100, time: null, timeAxis: null } } }, 'PUT');
  r = await A('/api/me/prefs', { work: { cols: { timeAxis: 106 } } }, 'PUT');
  ok((await A('/api/me')).me.prefWork.cols.timeAxis === 106 && r.me.prefWork.cols.day === 100 && r.me.prefWork.cols.time === null, '时间轴独立保存并读回，不改其他列宽');
  await A('/api/me/prefs', { work: { cols: { timeAxis: null } } }, 'PUT');
  r = await A('/api/me/prefs', { work: { ranges: [[480, 600]] } }, 'PUT');
  ok(r.status === 200 && !('ranges' in r.me.prefWork) && eq(r.me.prefWork.cols, { task: 260, day: 100, time: null, timeAxis: null }), 'v0.17 存过的「显示时段」不再使用：传了也忽略');
  for (const [w, m] of [[{ tabs: { hidden: ['date', 'time', 'task'] } }, '至少保留一个视图'], [{ tabs: { order: ['zzz'] } }, '视图无效'], [{ tabs: { order: 'date' } }, '设置格式不正确'], [[1], '设置格式不正确'], ['x', '设置格式不正确']]) {
    r = await A('/api/me/prefs', { work: w }, 'PUT');
    ok(r.status === 400 && r.error.includes(m), `拒绝：${m}（${JSON.stringify(w).slice(0, 40)}）`);
  }
  ok(eq((await A('/api/me')).me.prefWork.tabs, { order: ['task', 'date', 'time'], hidden: ['date'] }), '被拒绝的修改不会写进去');

  console.log('任务只属于添加它的办公室');
  const { slug: o1 } = await mkOffice(A, [B], { name: '工作甲' + sfx });
  const C = await user('wkc' + sfx);
  const { slug: o2 } = await mkOffice(C, [A], { name: '工作乙' + sfx });
  const td = (await A(`/api/mywork?office=${o1}`)).today;
  const cross = '2026-11-30';
  await A('/api/tasks', { office: o1, date: cross, title: '跨月周一', start: '09:00', end: '10:00', color: 'sage' });
  await A('/api/tasks', { office: o1, date: '2026-12-06', title: '跨月周日加班', start: '19:00', end: '21:00', color: 'sage', overtime: true });
  const week = await A(`/api/mywork/range?office=${o1}&from=${cross}&days=7`);
  ok(week.from === cross && week.to === '2026-12-06' && week.days === 7 && week.tasks.some(t => t.title === '跨月周一') && week.tasks.some(t => t.title === '跨月周日加班'), '按时间跨月周范围包含周一和周日任务');
  ok(week.axis.end === 1260 && week.axis.defaultEnd === 1080, '周范围沿用时间轴规则，加班延伸到21点');
  for (const t of week.tasks) await A('/api/tasks/' + t.id, undefined, 'DELETE');

  const add = (c, office, title, s, e, date = td) => c('/api/tasks', { date, title, start: s, end: e, color: 'sage', office });
  r = await A('/api/tasks', { date: td, title: '没办公室', start: '10:00', end: '11:00', color: 'sage' });
  ok(r.status === 400 && /请先进入一个办公室/.test(r.error), '添加任务必须带办公室');
  r = await add(A, o2.replace(/./, 'z') + 'nope', 'x', '10:00', '11:00'); ok(r.status === 400, '不存在的办公室不行');
  r = await add(B, o2, '别人的', '10:00', '11:00'); ok(r.status === 400 && /不是这个办公室的成员/.test(r.error), '不是成员的办公室不行');
  const t1 = (await add(A, o1, '甲的任务', '10:00', '11:00')).id;
  const t2 = (await add(A, o2, '乙的任务', '14:00', '15:30')).id;
  ok(t1 && t2, '在两个办公室各加一项');
  let gA = await A(`/api/o/${o1}/gantt?date=${td}`), gB = await C(`/api/o/${o2}/gantt?date=${td}`);
  ok(JSON.stringify(gA).includes('甲的任务') && !JSON.stringify(gA).includes('乙的任务'), '甲办公室的甘特图只有甲的任务');
  ok(JSON.stringify(gB).includes('乙的任务') && !JSON.stringify(gB).includes('甲的任务'), '乙办公室的甘特图只有乙的任务');
  r = await A(`/api/mywork?office=${o1}`);
  const mw = x => x.days.flatMap(d => d.tasks).map(t => t.title);
  ok(r.office === o1 && eq(mw(r), ['甲的任务']) && !('offices' in r), '我的工作（按日期）只看当前办公室，不再返回办公室列表');
  ok(eq(mw(await A(`/api/mywork?office=${o2}`)), ['乙的任务']), '换到乙办公室只看到乙的');
  r = await A('/api/mywork'); ok(r.status === 400, '不带办公室 → 拒绝');
  r = await B(`/api/mywork?office=${o2}`); ok(r.status === 400 && /不是这个办公室的成员/.test(r.error), '不是成员 → 拒绝');
  r = await A('/api/mywork?office=trial'); ok(r.status === 403 || r.status === 400, '体验办公室不行');

  console.log('按任务接口 /api/mywork/range');
  const plus = (d, k) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
  await add(A, o1, '旧需求', '09:00', '10:00', plus(td, -10));
  await add(A, o1, '很早的', '09:00', '10:00', plus(td, -40));
  await add(A, o1, '甲的任务', '09:00', '09:30', plus(td, 3));
  r = await A(`/api/mywork/range?office=${o1}&from=${td}&days=7`);
  ok(r.from === td && r.to === plus(td, 6) && r.days === 7 && r.office === o1, 'from / to / days');
  ok(eq(r.tasks.map(t => [t.title, t.date]), [['甲的任务', td], ['甲的任务', plus(td, 3)]]) && r.tasks.every(t => t.solo === false && t.private === false), '只返回范围内、当前办公室的任务');
  ok(eq(r.titles.map(t => t.title), ['旧需求']), '附带之前 30 天用过的任务名（不含更早的、不含别的办公室的）');
  ok((await A(`/api/mywork/range?office=${o1}&from=${td}&days=999`)).days === 62 && (await A(`/api/mywork/range?office=${o1}&from=bad`)).from === td && (await A(`/api/mywork/range?office=${o1}`)).days === 28, '最多 62 天；日期不对用今天；默认 28 天');
  ok((await B(`/api/mywork/range?office=${o2}`)).status === 400 && (await A('/api/mywork/range')).status === 400, '同样要求是当前办公室的成员');

  console.log('按任务的行顺序 rank / PUT /api/mywork/order');
  const rankOf = async (from = td, c = A, o = o1) => (await c(`/api/mywork/range?office=${o}&from=${from}&days=7`)).rank;
  ok(eq(await rankOf(), ['甲的任务', '旧需求', '很早的']), '默认：按第一次添加的先后（含看不到的日子里的任务，不含别的办公室的）');
  ok(eq(await rankOf(plus(td, 60)), await rankOf(plus(td, -60))), '看的是哪几天都一样');
  r = await A(`/api/mywork/order?office=${o1}`, { order: ['很早的', '甲的任务', ' 很早的 ', '不存在的'] }, 'PUT');
  ok(r.ok && eq(r.rank, ['很早的', '甲的任务', '旧需求']), '保存顺序：去重；已经没有的名字不返回；没拖过的接在后面');
  ok(eq(await rankOf(), ['很早的', '甲的任务', '旧需求']) && eq(await rankOf(plus(td, 30)), ['很早的', '甲的任务', '旧需求']), '刷新 / 翻到别的周顺序不变');
  await add(A, o1, '后来加的', '09:00', '10:00', plus(td, -5));
  ok(eq(await rankOf(), ['很早的', '甲的任务', '旧需求', '后来加的']), '新任务排在最后（哪怕日期更早）');
  ok(eq(await rankOf(td, A, o2), ['乙的任务']), '每个办公室的顺序分开');
  r = await A('/api/me/prefs', { work: { cols: { task: 240, day: 96 } } }, 'PUT');
  ok(r.status === 200 && !('order' in r.me.prefWork) && eq(await rankOf(), ['很早的', '甲的任务', '旧需求', '后来加的']), '改别的个人设置不会冲掉顺序；登录信息里不带顺序');
  ok((await rankOf(td, B)).length === 0, '别人看不到我的顺序（只有自己的任务）');
  r = await A(`/api/mywork/order?office=${o1}`, { order: 'x' }, 'PUT'); ok(r.status === 400 && /顺序格式不正确/.test(r.error), '格式不对 → 拒绝');
  r = await B(`/api/mywork/order?office=${o2}`, { order: [] }, 'PUT'); ok(r.status === 400 && /不是这个办公室的成员/.test(r.error), '不是成员 → 拒绝');
  r = await A('/api/mywork/order?office=trial', { order: [] }, 'PUT'); ok(r.status === 403 || r.status === 400, '体验办公室不行');

  console.log('按任务改日期 /api/tasks/span');
  const sp = (c, body) => c('/api/tasks/span', { office: o1, color: 'sage', ...body }, 'PUT');
  const rowOf = async (title, from = td, days = 30) => (await A(`/api/mywork/range?office=${o1}&from=${from}&days=${days}`)).tasks.filter(t => t.title === title);
  r = await sp(A, { title: '跨天任务', from: plus(td, 1), to: plus(td, 3), weekends: true, start: '09:00', end: '12:00' });
  let rt = await rowOf('跨天任务');
  ok(r.ok && r.added === 3 && eq(rt.map(t => t.date), [plus(td, 1), plus(td, 2), plus(td, 3)]) && rt.every(t => t.start_min === 540 && t.end_min === 720), '新任务：从几日到几日每天一项，时间一样');
  r = await sp(A, { ids: rt.map(t => t.id), title: '跨天任务（改）', color: 'sky', from: plus(td, 2), to: plus(td, 5), weekends: true });
  rt = await rowOf('跨天任务（改）');
  ok(r.ok && r.removed === 1 && r.added === 2 && eq(rt.map(t => t.date), [plus(td, 2), plus(td, 3), plus(td, 4), plus(td, 5)]) && rt.every(t => t.color === 'sky' && t.start_min === 540), '改日期：前面去掉一天、后面加两天，名字颜色一起改，新的日子沿用原来的时间');
  ok(!JSON.stringify(await A(`/api/mywork/range?office=${o1}&from=${td}&days=30`)).includes('"跨天任务"'), '改名后旧名字的格子都没了');
  r = await sp(B, { ids: [rt[0].id], title: 'x', from: plus(td, 2), to: plus(td, 2), weekends: true }); ok(r.status === 400 && /只能编辑自己的任务/.test(r.error), '不能改别人的任务');
  r = await A('/api/tasks/span', { ids: [t2], title: 'x', from: td, to: td, weekends: true, color: 'sage', office: o1 }, 'PUT'); ok(r.status === 400 && /只能编辑当前办公室里的任务/.test(r.error), '不能在这个办公室改别的办公室的任务');
  const extra = (await add(A, o1, '跨天任务（改）', '14:00', '15:00', plus(td, 2))).id;
  r = await sp(A, { ids: [rt[0].id, extra], title: 'x', from: plus(td, 2), to: plus(td, 2), weekends: true }); ok(r.status === 400 && /同一行同一天只能有一项任务/.test(r.error), '同一行同一天不能有两项');
  r = await sp(A, { ids: [rt[0].id], title: ' ', from: plus(td, 2), to: plus(td, 2), weekends: true }); ok(r.status === 400 && /请填写内容/.test(r.error), '名字不能为空');
  r = await sp(A, { ids: [rt[0].id], title: 'x', from: plus(td, 5), to: plus(td, 2), weekends: true }); ok(r.status === 400 && /结束日期不能早于开始日期/.test(r.error), '日期反了 → 拒绝');
  ok((await rowOf('跨天任务（改）')).length === 5, '被拒绝的修改不会写进去');
  const sat = (() => { let d = td; while (new Date(d + 'T00:00:00Z').getUTCDay() !== 6) d = plus(d, 1); return d; })();
  r = await sp(A, { title: '工作日任务', from: plus(sat, -1), to: plus(sat, 2), weekends: false, start: '10:00', end: '11:00' });
  ok(r.ok && eq((await rowOf('工作日任务', plus(sat, -1), 7)).map(t => t.date), [plus(sat, -1), plus(sat, 2)]), '关掉周末：周六、周日不排');
  r = await sp(A, { title: '反了的', from: td, to: td, weekends: true, start: '12:00', end: '09:00' }); ok(r.status === 400 && /结束时间需晚于开始时间/.test(r.error), '新任务的时间同样要校验');
  r = await sp(A, { title: '晚上', from: td, to: td, weekends: true, start: '20:00', end: '22:00' }); ok(r.status === 400 && /请勾选「加班」/.test(r.error), '超过下班时间要勾选加班');

  console.log('没有归属办公室的老任务（office_id 为空）');
  r = await B(`/api/tasks/${t1}`, { title: 'x', start: '10:00', end: '11:00', color: 'sage' }, 'PUT'); ok(r.status === 400, '不能编辑别人的任务');
  r = await A(`/api/tasks/${t1}`, { title: '甲的任务', start: '10:00', end: '11:00', color: 'sage', office: '' }, 'PUT');
  ok(r.status === 400, '不能把任务改成不属于任何办公室');
  let oldId = null;
  if (process.env.DB_FILE) {
    const Database = require('better-sqlite3');
    const d = new Database(process.env.DB_FILE);
    ok(!d.prepare('PRAGMA table_info(tasks)').all().some(c => c.name === 'solo') && d.prepare('PRAGMA table_info(users)').all().some(c => c.name === 'pref_work'), '任务表没有新列（只给 users 加了 pref_work）');
    oldId = d.prepare("INSERT INTO tasks (user_id, date, title, start_min, end_min, overtime, color, office_id, private) VALUES (?, ?, '老任务', 780, 840, 0, 'sage', NULL, 0)").run(A.me.id, td).lastInsertRowid;
    d.close();
    for (const s of [o1, o2]) {
      const t = (await A(`/api/mywork?office=${s}`)).days.flatMap(x => x.tasks).find(x => x.id === oldId);
      ok(t && t.solo === true, `在本人任何办公室的「我的工作」里都能看到，标为 solo（${s === o1 ? '甲' : '乙'}）`);
    }
    ok((await A(`/api/mywork/range?office=${o2}&from=${td}&days=7`)).tasks.some(x => x.id === oldId && x.solo), '按任务视图里也有');
    ok(!JSON.stringify(await A(`/api/o/${o1}/gantt?date=${td}`)).includes('老任务') && !JSON.stringify(await A(`/api/o/${o2}/gantt?date=${td}`)).includes('老任务'), '不上任何办公室的工作进度');
    ok(!(await B(`/api/mywork?office=${o1}`)).days.flatMap(x => x.tasks).some(x => x.id === oldId), '别人看不到');
    r = await A(`/api/tasks/${oldId}`, { title: '老任务', start: '13:00', end: '14:00', color: 'sky' }, 'PUT');
    const d2 = new Database(process.env.DB_FILE, { readonly: true });
    ok(r.ok && d2.prepare('SELECT office_id, color FROM tasks WHERE id = ?').get(oldId).office_id === null && d2.prepare('SELECT color FROM tasks WHERE id = ?').get(oldId).color === 'sky', '编辑时不带 office → 仍然没有归属（数据库只改了编辑的字段）');
    r = await A(`/api/tasks/${oldId}`, { title: '老任务', start: '13:00', end: '14:00', color: 'sky', office: o1 }, 'PUT');
    ok(r.ok && d2.prepare('SELECT office_id FROM tasks WHERE id = ?').get(oldId).office_id !== null && JSON.stringify(await B(`/api/o/${o1}/gantt?date=${td}`)).includes('老任务'), '本人选择归到当前办公室后（关掉开关），同事能在工作进度里看到');
    ok(!(await A(`/api/mywork?office=${o2}`)).days.flatMap(x => x.tasks).some(x => x.id === oldId), '归属之后只在那个办公室里显示');
    const d3 = new Database(process.env.DB_FILE);
    const old2 = d3.prepare("INSERT INTO tasks (user_id, date, title, start_min, end_min, overtime, color, office_id, private) VALUES (?, ?, '老任务二', 600, 660, 0, 'sage', NULL, 0)").run(A.me.id, td).lastInsertRowid;
    r = await A('/api/tasks/span', { ids: [old2], title: '老任务二', color: 'sage', from: td, to: plus(td, 1), weekends: true, office: o1 }, 'PUT');
    ok(r.ok && d3.prepare("SELECT COUNT(*) n FROM tasks WHERE title = '老任务二' AND office_id IS NULL").get().n === 2 && !JSON.stringify(await B(`/api/o/${o1}/gantt?date=${plus(td, 1)}`)).includes('老任务二'), '没有归属的老任务在按任务里延长：新加的日子同样没有归属，不上工作进度');
    d3.close();
    d2.close();
  } else console.log('  （没有 DB_FILE，跳过直接写库的部分）');

  console.log('重启不改任务数据（另起一个临时服务器）');
  await restartKeepsTasks(sfx);

  console.log('测试保护');
  const guard = (args, env = {}) => spawnSync(process.execPath, [path.join(__dirname, 'smoke.js'), ...args], { cwd: ROOT, env: { ...process.env, TEST_BASE: '', DB_FILE: '', ...env }, encoding: 'utf8', timeout: 10000 });
  let s = guard(['http://127.0.0.1:3100']); ok(s.status === 2 && /生产端口 3100/.test(s.stderr), '对生产端口 3100 拒绝运行（退出码 2）');
  s = guard(['http://example.com:3990']); ok(s.status === 2 && /不是本机测试服务器/.test(s.stderr), '对非本机地址拒绝运行');
  s = guard([BASE], { DB_FILE: path.join(ROOT, 'data', 'office.db') }); ok(s.status === 2 && /正式数据库/.test(s.stderr), '数据库指向 data/office.db 时拒绝运行');
  const G = require('./_guard');
  ok(G.PROD_PORT === 3100 && typeof G.base === 'function', '导出保护函数');
  console.log('\n  work 全部通过');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });

async function restartKeepsTasks(sfx) {
  const Database = require('better-sqlite3');
  const port = await new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  const db = path.join(os.tmpdir(), `lw-keep-${process.pid}-${port}.db`);
  const rm = () => { for (const x of ['', '-wal', '-shm']) fs.rmSync(db + x, { force: true }); };
  const base = `http://127.0.0.1:${port}`;
  let srv;
  const start = async () => {
    const env = { ...process.env, PORT: String(port), DB_FILE: db }; delete env.REPORTS_ENABLED;
    srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: ['ignore', 'ignore', 'inherit'] });
    for (let i = 0; i < 120; i++) { try { await fetch(base + '/api/site'); return; } catch { await new Promise(r => setTimeout(r, 100)); } }
    throw new Error('临时服务器没有启动');
  };
  const stop = () => new Promise(r => { srv.once('exit', r); srv.kill(); });
  const call = async (c, p, body) => {
    const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', cookie: c.cookie || '' }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
    return { status: r.status, ...(await r.json().catch(() => ({}))) };
  };
  rm();
  try {
    await start();
    const P = {}; const me = (await call(P, '/api/register', { username: 'kp' + sfx, password: 'pass1234', avatar: 'a1', agree: true, email: 'kp' + sfx + '@example.com' })).me;
    const o = (await call(P, '/api/offices', { name: '重启' + sfx, deskCount: 4 })).office;
    await stop();
    const d = new Database(db);
    const ins = d.prepare("INSERT INTO tasks (user_id, date, title, start_min, end_min, overtime, color, office_id, private) VALUES (?, '2026-11-02', ?, 600, 660, 0, 'sage', ?, 0)");
    ins.run(me.id, '没有归属', null);
    ins.run(me.id, '有归属', d.prepare('SELECT id FROM offices WHERE slug = ?').get(o.slug).id);
    const before = JSON.stringify(d.prepare('SELECT * FROM tasks ORDER BY id').all());
    d.close();
    await start();
    const d2 = new Database(db, { readonly: true });
    ok(JSON.stringify(d2.prepare('SELECT * FROM tasks ORDER BY id').all()) === before, '重启后任务表一行都没变（没有迁移）');
    d2.close();
    await call(P, '/api/login', { username: 'kp' + sfx, password: 'pass1234' });
    const ts = (await call(P, `/api/mywork?office=${o.slug}&month=2026-11`)).days.flatMap(x => x.tasks);
    ok(ts.some(t => t.title === '没有归属' && t.solo) && ts.some(t => t.title === '有归属' && !t.solo), '「我的工作」里两项都在，没有归属的标为 solo');
  } finally {
    if (srv && srv.exitCode === null) await stop();
    rm();
  }
}
