// 活动 / 状态 / 实时通道测试：node test/activity.js [baseUrl]   （请用全新的临时数据库启动服务，DB_FILE=/tmp/x.db）
const { BASE, ok, sleep, client, sse: sseRaw, user, office: mkOffice, assert } = require('./_lib');
(async () => {
  const sfx = Date.now().toString(36).slice(-4);
  const A = client(), B = client(), C = client();
  await A('/api/register', { username: '阿走' + sfx, password: 'secret123', avatar: 'a4', agree: true, email: 'u' + Math.random().toString(36).slice(2, 10) + '@example.com' });
  await B('/api/register', { username: '阿看' + sfx, password: 'secret123', avatar: 'a5', agree: true, email: 'u' + Math.random().toString(36).slice(2, 10) + '@example.com' });
  await C('/api/register', { username: '无座' + sfx, password: 'secret123', avatar: 'a6', agree: true, email: 'u' + Math.random().toString(36).slice(2, 10) + '@example.com' });
  await mkOffice(A, [B, C]);
  const meA = (await A('/api/me')).me, meB = (await B('/api/me')).me;

  console.log('活动 API');
  let r = await A.o('/activity', { type: 'coffee', from: 'seat' });
  ok(r.status === 400 && /工位/.test(r.error), '没有工位时不能走动');
  const free = (await A.o('')).desks.filter(d => !d.user).map(d => d.id);
  assert(free.length >= 2, '需要至少 2 个空工位');
  await A.o(`/desks/${free[0]}/claim`, {});
  await B.o(`/desks/${free[1]}/claim`, {});

  const sb = await sseRaw(B.cookie, `/api/o/${B.slug}/events`);
  ok(/text\/event-stream/.test(sb.headers.get('content-type')) && sb.headers.get('x-accel-buffering') === 'no', 'SSE 响应头正确（含 X-Accel-Buffering: no）');
  const hello = await sb.wait(m => m.type === 'hello');
  ok(typeof hello.now === 'number' && Array.isArray(hello.online), '连上后先收到 hello 快照（服务器时间 + 在线列表）');
  const pres = await sb.wait(m => m.type === 'presence' && m.online.includes(meB.id)).catch(() => null) || hello;
  ok(pres.online.includes(meB.id), 'B 打开页面后显示为在线');

  const t0 = Date.now();
  r = await A.o('/activity', { type: 'coffee', from: 'seat' });
  ok(r.activity && r.activity.type === 'coffee' && r.activity.from === 'seat', 'A 去倒咖啡');
  const ev = await sb.wait(m => m.type === 'activity' && m.uid === meA.id);
  ok(ev.activity.type === 'coffee' && Date.now() - t0 < 2000, `B 在 ${Date.now() - t0}ms 内收到 A 的活动`);
  let o = await B.o('');
  ok(o.live.activities[meA.id].type === 'coffee', '新打开页面的人也能从 /api/office 拿到活动');

  r = await A.o('/activity', { type: 'fly' });
  ok(r.status === 400, '不支持的活动被拒绝');
  await new Promise(res => setTimeout(res, 650));
  r = await A.o('/activity', { type: 'window', from: { x: 5.5, y: 4.25 } });
  ok(r.activity.from.x === 5.5 && r.activity.from.y === 4.25, '从当前位置（走到一半）改去窗边');
  await new Promise(res => setTimeout(res, 650));
  r = await A.o('/activity', { type: 'return' });
  ok(r.activity.type === 'return' && r.activity.from.spot === 'window', '回到工位：没给出发点时，从上一个停留地点出发');
  await new Promise(res => setTimeout(res, 650));
  r = await A.o('/activity', { type: 'wander', from: 'seat' });
  ok(r.activity.type === 'wander' && Number.isInteger(r.activity.arg), '走动一下：服务器给出随机种子，所有人看到同一条路线');
  r = await A.o('/activity', { type: 'coffee', from: 'seat' });
  ok(r.status === 429, '点太快会被限流');

  console.log('状态');
  r = await A.o('/status', { status: 'focus' });
  ok(r.status === 'focus', 'A 设为「专注中」');
  ok((await sb.wait(m => m.type === 'status' && m.uid === meA.id)).status === 'focus', 'B 实时收到状态');
  r = await A.o('/status', { status: 'sleeping' });
  ok(r.status === 400, '不支持的状态被拒绝');
  o = await B.o('');
  ok(o.live.statuses[meA.id] === 'focus', '状态保存在服务器上');

  console.log('打招呼');
  r = await A.o('/wave', { to: meB.id });
  ok(r.ok, 'A 向 B 打招呼');
  const w = await sb.wait(m => m.type === 'wave');
  ok(w.from === meA.id && w.to === meB.id, 'B 实时收到 👋');
  r = await A.o('/wave', { to: meB.id });
  ok(r.status === 429, '短时间内重复打招呼被限流');
  r = await A.o('/wave', { to: meA.id });
  ok(r.status === 400, '不能跟自己打招呼');

  console.log('办公室变化 / 离开工位');
  await A.o('/desks/leave', {});
  ok((await sb.wait(m => m.type === 'activity' && m.uid === meA.id && m.activity === null)), '离开工位会清除活动');
  ok(await sb.wait(m => m.type === 'office'), '工位变化会通知其他人刷新办公室');
  o = await B.o('');
  ok(!o.live.activities[meA.id], '快照里不再有 A 的活动');
  r = await A.o('/activity', { type: 'coffee' });
  ok(r.status === 400, '离开工位后不能再走动');
  r = await C.o('/status', { status: 'rest' });
  ok(r.status === 400, '没有工位不能设状态');
  r = await client()(`/api/o/${A.slug}/activity`, { type: 'coffee' });
  ok(r.status === 401, '未登录不能走动');

  sb.close();
  await new Promise(res => setTimeout(res, 300));
  const sa = await sseRaw(A.cookie, `/api/o/${A.slug}/events`);
  const off = await sa.wait(m => m.type === 'presence' && !m.online.includes(meB.id), 7000);
  ok(off, 'B 关闭页面几秒后显示为离线');
  sa.close();
  // 收尾：B 也离开工位，方便重复运行
  await B.o('/desks/leave', {});
  console.log('\n全部通过 ✅');
  process.exit(0);
})().catch(e => { console.error('\n失败 ❌', e.message); process.exit(1); });
