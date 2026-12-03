// 首页主视觉：一间 8 人办公室的演示（只读）。复用 Office / People 渲染器，数据全是本地写死的示例，
// 不调接口、不连 SSE；有人在工位上忙，有人起身去倒咖啡；窗外天色跟随本机真实时间。
// 首屏绘制之后才由 app.js 按需加载；标签页在后台或滚出视口时暂停动画。
(function () {
  const SCENE = 'f8-lemon';
  // [昵称, 头像]；第 6 个工位空着（显示「空位」）
  const CREW = [['Leo', 'a2'], ['Mia', 'a8'], ['阿青', 'a5'], ['Sam', 'a6'], ['Yuki', 'a9'], null, ['小林', 'a3'], ['Nora', 'a10']];
  const STATUS = { '-2': 'focus', '-5': 'focus' };
  const WALKERS = [-4, -7, -1]; // 轮流去咖啡机
  let fig = null, svg = null, timer = 0, dayTimer = 0, io = null, mo = null, visible = true, covered = false, turn = 0, clockAt = null;
  const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const now = () => (clockAt != null ? new Date(clockAt) : new Date());

  function paint() { Office.setDaylight(svg, now()); fig.dataset.phase = svg.dataset.daylight || ''; }
  function mount(el) {
    if (fig || !el || !el.isConnected || !window.Office || !window.People) return false;
    fig = el; svg = el.querySelector('svg');
    const desks = CREW.map((c, i) => ({ id: -100 - i, user: c ? { id: -(i + 1), username: c[0], nick: c[0], avatar: c[1] } : null }));
    const facilities = Object.fromEntries(['coffee', 'water', 'sofa', 'meeting', 'bookshelf', 'plant', 'whiteboard'].map(k => [k, {}]));
    const info = Office.render(svg, { sceneId: SCENE, view: 'iso', desks, facilities, siteName: 'Lemon Workspace' });
    const t = Date.now(), ids = desks.filter(d => d.user).map(d => d.user.id);
    People.mount(svg, info, { desks, me: null, live: { now: t, activities: {}, statuses: STATUS, online: ids } });
    paint();
    fig.classList.add('live');
    dayTimer = setInterval(() => { if (!document.hidden && svg) paint(); }, 60000);
    if (!reduced()) { walk(1800); }
    if ('IntersectionObserver' in window) { io = new IntersectionObserver(es => { visible = es[es.length - 1].isIntersecting; sync(); }); io.observe(fig); }
    document.addEventListener('visibilitychange', sync);
    // 弹窗（登录 / 注册）盖住时也暂停：背后是模糊遮罩，动画看不见，还会让浏览器每帧重新模糊
    const root = document.getElementById('modalRoot');
    if (root && 'MutationObserver' in window) { const chk = () => { covered = !!root.querySelector('.backdrop'); sync(); }; mo = new MutationObserver(chk); mo.observe(root, { childList: true }); chk(); }
    return true;
  }
  // 一个人去倒咖啡（约 15 秒走完一趟），回来后歇一会儿换下一个人
  function walk(delay) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!fig) return;
      if (!fig.isConnected) return stop();
      if (!running()) return walk(1500);
      const uid = WALKERS[turn++ % WALKERS.length];
      People.applyActivity(uid, { type: 'coffee', startedAt: Date.now() });
      walk(22000);
    }, delay);
  }
  const running = () => visible && !covered && !document.hidden;
  function sync() {
    if (!fig) return;
    const on = running();
    fig.classList.toggle('paused', !on);
    People.setPaused(!on);
  }
  // 离开首页（登录、进入办公室）时清掉，避免和真正的办公室抢 People 图层
  function stop() {
    if (!fig) return;
    clearTimeout(timer); clearInterval(dayTimer);
    if (io) io.disconnect(); io = null; if (mo) mo.disconnect(); mo = null; covered = false;
    document.removeEventListener('visibilitychange', sync);
    People.setPaused(false);
    if (svg) svg.innerHTML = '';
    fig.classList.remove('live', 'paused'); delete fig.dataset.phase; fig = svg = null;
  }
  // 截图 / 测试：Hero.setClock(Date) 模拟时间，不传恢复真实时间
  function setClock(d) { clockAt = d ? +d : null; if (svg) paint(); return svg && svg.dataset.daylight; }
  window.Hero = { mount, stop, setClock, get running() { return !!fig && running(); } };
})();
