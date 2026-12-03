// 「我的工作」/「工作进度」共用的纯函数（浏览器和服务端都用：服务端用来校验个人设置、算「按任务」改日期）
// - 个人设置 prefWork：{ tabs: { order, hidden }, cols: { task, day } }（v0.17 的 ranges 已不用，存着也不读）
// - 工作进度里同一时间段有多项任务：在这个人那一行里分成几道细条（stack），最多 4 道，更多时右边显示「+N」
// - 按任务：一行 = 一项任务（同名、每天一条记录），同一行同一天只放一条，同一天的第二条放到下一行
(function (root) {
  const TABS = ['date', 'time', 'task'];                 // 按日期 / 按时间（转置）/ 按任务
  const STEP = 30;
  const COLS = { task: [120, 420, 200], day: [56, 220, 92], time: [32, 420, null], timeAxis: [48, 180, null] }; // [最小, 最大, 默认]
  const DAYS = 20;                                     // 按任务默认显示 20 天（列），更多的往右滚动
  const MAX_SPAN = 92;                                 // 一项任务最长跨多少天
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function normTabs(t) {
    t = t && typeof t === 'object' ? t : {};
    const order = (Array.isArray(t.order) ? t.order : []).filter((k, i, a) => TABS.includes(k) && a.indexOf(k) === i);
    if (!order.includes('date')) order.push('date');
    if (!order.includes('time')) order.splice(order.indexOf('date') + 1, 0, 'time');
    TABS.forEach(k => { if (!order.includes(k)) order.push(k); });
    let hidden = (Array.isArray(t.hidden) ? t.hidden : []).filter((k, i, a) => TABS.includes(k) && a.indexOf(k) === i);
    if (hidden.length >= TABS.length) hidden = [];       // 至少留一个
    return { order, hidden };
  }
  function normCols(c) {
    c = c && typeof c === 'object' ? c : {};
    const one = k => { const v = Number(c[k]); return Number.isFinite(v) ? clamp(Math.round(v), COLS[k][0], COLS[k][1]) : COLS[k][2]; };
    return { task: one('task'), day: one('day'), time: c.time == null || c.time === '' ? null : one('time'), timeAxis: c.timeAxis == null || c.timeAxis === '' ? null : one('timeAxis') };
  }
  function normPrefs(p) {
    if (typeof p === 'string') { try { p = JSON.parse(p); } catch { p = null; } }
    p = p && typeof p === 'object' ? p : {};
    return { tabs: normTabs(p.tabs), cols: normCols(p.cols) };
  }
  const visibleTabs = p => p.tabs.order.filter(k => !p.tabs.hidden.includes(k));

  /** 叠放：时间上互相重叠的任务归为一组，组内贪心分道。返回 [{ tasks:[{…t, lane}], lanes, start, end }] */
  function stack(tasks) {
    const ts = tasks.slice().sort((a, b) => a.start_min - b.start_min || a.end_min - b.end_min || a.id - b.id);
    const groups = [];
    let cur = null, curEnd = -1;
    for (const t of ts) {
      if (!cur || t.start_min >= curEnd) { cur = { tasks: [], ends: [] }; groups.push(cur); curEnd = -1; }
      let i = cur.ends.findIndex(e => e <= t.start_min);
      if (i < 0) { i = cur.ends.length; cur.ends.push(0); }
      cur.ends[i] = t.end_min; curEnd = Math.max(curEnd, t.end_min);
      cur.tasks.push({ ...t, lane: i });
    }
    return groups.map(g => ({ tasks: g.tasks, lanes: g.ends.length, start: Math.min(...g.tasks.map(t => t.start_min)), end: Math.max(...g.tasks.map(t => t.end_min)) }));
  }
  /** 一组最多画几道：≤4 全画；更多时画 4 道，其余收进右边的「+N」 */
  const SHOW_LANES = 4;
  const shownLanes = n => Math.min(n, SHOW_LANES);
  /** 一行里 n 道细条的位置：第一道贴着行的上沿，n 道在整行高度里平均分开。返回 [{ top, h }] */
  function laneBoxes(n, rowH, pad = 4, gap = 3) {
    const h = (rowH - pad * 2 - gap * (n - 1)) / n;
    return Array.from({ length: n }, (_, i) => ({ top: pad + i * (h + gap), h }));
  }
  /** 工作进度一行要多高：1–3 道用原来的 68px，4 道放宽一点，保证每道都能写下任务名 */
  const rowHeight = n => Math.max(68, n >= 4 ? 8 + n * 18 + (n - 1) * 3 : 68);

  // ---------- 日期 ----------
  const addDays = (d, n) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const isDate = d => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && addDays(d, 0) === d;
  const weekend = d => { const w = new Date(d + 'T00:00:00Z').getUTCDay(); return w === 0 || w === 6; };
  const dayList = (from, to) => { const out = []; for (let d = from; d <= to && out.length <= MAX_SPAN; d = addDays(d, 1)) out.push(d); return out; };

  /** 按任务视图：一行 = 一项任务。同名任务放一行；同一天有两条同名的，第二条放到下一行（同一行同一天只有一条）。
   *  titles = 之前用过的任务名（没有安排的也给一行）。行：{ title, color, priv, mins, days:{date: task}, tasks, from, to } */
  /** rank = 这个人在这个办公室里所有任务名的上下顺序（服务器给：自己拖过的顺序 + 没拖过的按第一次添加的先后排在后面）。
   *  行的顺序只看 rank，跟当前看的是哪几天无关，所以翻周 / 滚动 / 刷新都不会变；不在 rank 里的（刚加的）排在最后 */
  function byTask(tasks, titles = [], rank = []) {
    const rows = [], byTitle = new Map();
    for (const t of tasks.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.start_min - b.start_min || a.id - b.id))) {
      const list = byTitle.get(t.title) || [];
      if (!list.length) byTitle.set(t.title, list);
      let r = list.find(x => !x.days[t.date]);
      if (!r) { r = { title: t.title, color: t.color, priv: true, mins: 0, days: {}, tasks: [], from: t.date, to: t.date }; list.push(r); rows.push(r); }
      r.days[t.date] = t; r.tasks.push(t); r.mins += t.end_min - t.start_min; r.color = t.color; r.priv = r.priv && !!t.private;
      if (t.date < r.from) r.from = t.date;
      if (t.date > r.to) r.to = t.date;
    }
    // 同名的几行排在一起
    const order = [...byTitle.keys()], out = [];
    order.forEach(k => out.push(...byTitle.get(k)));
    for (const x of titles) if (x && x.title && !byTitle.has(x.title)) { byTitle.set(x.title, []); out.push({ title: x.title, color: x.color || 'sage', priv: !!x.private, mins: 0, days: {}, tasks: [], from: null, to: null, old: true }); }
    const pos = new Map((rank || []).map((t, i) => [t, i])), at = new Map(out.map((r, i) => [r, i]));
    const key = r => (pos.has(r.title) ? pos.get(r.title) : Infinity);
    return out.sort((a, b) => key(a) - key(b) || at.get(a) - at.get(b)); // 同名的几行（同一天有两项）还是挨在一起
  }

  /** 拖动调整上下顺序：把 title 挪到 anchor 的前面（after = true 时挪到后面）。rank 里没有的名字先补到最后 */
  function moveTitle(rank, title, anchor, after = false, extra = []) {
    const r = [...(rank || [])];
    for (const t of [title, anchor, ...extra]) if (t && !r.includes(t)) r.push(t);
    if (title === anchor) return r;
    r.splice(r.indexOf(title), 1);
    r.splice(r.indexOf(anchor) + (after ? 1 : 0), 0, title);
    return r;
  }
  /** 存到服务器的顺序：去掉空的 / 重复的，名字最长 60 字，最多 ORDER_MAX 个 */
  const ORDER_MAX = 500;
  function normOrder(a) {
    if (!Array.isArray(a)) return [];
    const out = [];
    for (const x of a) { const t = typeof x === 'string' ? x.trim().slice(0, 60) : ''; if (t && !out.includes(t)) out.push(t); if (out.length >= ORDER_MAX) break; }
    return out;
  }

  /** 改一行任务的日期（几日到几日）：
   *  - 新范围外的那几天删掉
   *  - 往前 / 往后延长出来的日子补上（weekends = false 时跳过周六日），原来中间空着的日子不动
   *  - 新任务（tasks 为空）：范围里每一天都加
   *  返回 { del: [id], add: [date], keep: [task] }；日期不对抛出 Error */
  function spanPlan(tasks, from, to, weekends = true) {
    if (!isDate(from) || !isDate(to)) throw new Error('日期不对');
    if (from > to) throw new Error('结束日期不能早于开始日期');
    const all = dayList(from, to);
    if (all.length > MAX_SPAN) throw new Error(`一项任务最长 ${MAX_SPAN} 天`);
    const ts = tasks || [], have = new Set(ts.map(t => t.date));
    const o0 = ts.length ? ts.reduce((m, t) => (t.date < m ? t.date : m), ts[0].date) : null;
    const o1 = ts.length ? ts.reduce((m, t) => (t.date > m ? t.date : m), ts[0].date) : null;
    const del = ts.filter(t => t.date < from || t.date > to).map(t => t.id);
    const keep = ts.filter(t => t.date >= from && t.date <= to);
    const add = all.filter(d => !have.has(d) && (o0 == null || d < o0 || d > o1) && (weekends || !weekend(d)));
    if (!keep.length && !add.length) throw new Error('这段日期里没有可以安排的日子（都是周末）');
    return { del, add, keep };
  }

  const api = { TABS, STEP, COLS, DAYS, MAX_SPAN, normTabs, normCols, normPrefs, visibleTabs, stack, shownLanes, SHOW_LANES, laneBoxes, rowHeight, addDays, isDate, weekend, dayList, byTask, moveTitle, normOrder, ORDER_MAX, spanPlan };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.WorkKit = api;
})(typeof window !== 'undefined' ? window : globalThis);
