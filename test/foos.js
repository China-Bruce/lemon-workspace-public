// 桌上足球「同事对战」服务器测试：node test/foos.js http://127.0.0.1:PORT
// 请用全新的临时数据库、FOOS_DAILY_CAP=3 启动服务（DB_FILE=/tmp/x.db FOOS_DAILY_CAP=3 node server.js）。约 35 秒。
const { ok, sleep, sse, user, office: mkOffice } = require('./_lib');
(async () => {
  const sfx = String(Date.now()).slice(-5);
  const adm = await user('admin', 'admin123');
  const [A, B, C, D, E] = await Promise.all(['a', 'b', 'c', 'd', 'e'].map(n => user('fz' + n + sfx)));
  await mkOffice(adm, [A, B, C, D, E]);
  const pts = async c => (await c('/api/me')).me.points;
  const live = {};
  for (const [n, c] of Object.entries({ A, B, C, D, E })) { live[n] = await sse(c.cookie, `/api/o/${c.slug}/events`); live[n].cid = (await live[n].wait(m => m.type === 'hello')).cid; }
  const ev = (n, e, extra = () => true) => live[n].wait(m => m.type === 'foos' && m.ev === e && extra(m), 4000);

  console.log('没有球桌');
  let r = await A.o('/foos/challenge', { cid: live.A.cid, to: B.me.id });
  ok(r.status === 403 && /桌上足球机/.test(r.error), '办公室没添置桌上足球机：不能发起对战');
  ok((await A.o('/foos')).table === false, 'GET /foos：table false');

  console.log('添置');
  const item = (await adm.o('/shop')).items.find(i => i.slug === 'f_foosball');
  ok(item && item.category === 'facility' && item.price === 400, '商店「公共设施」里有桌上足球机，400 积分');
  await adm(`/api/admin/users/${adm.me.id}/adjust`, { delta: 400, note: 'test' });
  r = await adm.o('/shop/buy', { itemId: item.id });
  ok(r.me && (await adm.o('')).office.facilities.foosball, '管理员添置后办公室有球桌');
  let st = await A.o('/foos');
  ok(st.table && st.rules.stake === 1 && st.cap === 3 && st.used === 0, 'GET /foos：table、押注 1、每日上限 3');
  ok(st.peers.some(p => p.id === B.me.id) && !st.peers.some(p => p.id === A.me.id), 'peers：在线同事（不含自己）');

  console.log('发起 / 拒绝');
  ok((await A.o('/foos/challenge', { cid: 'nope', to: B.me.id })).status === 400, '连接 id 不对：拒绝');
  ok((await A.o('/foos/challenge', { cid: live.B.cid, to: C.me.id })).status === 400, '冒用别人的连接 id：拒绝');
  ok((await A.o('/foos/challenge', { cid: live.A.cid, to: A.me.id })).status === 400, '不能挑战自己');
  const F = await user('fzf' + sfx);
  ok((await A.o('/foos/challenge', { cid: live.A.cid, to: F.me.id })).status === 404, '不能挑战办公室外的人');
  r = await A.o('/foos/challenge', { cid: live.A.cid, to: B.me.id });
  ok(r.match && r.match.status === 'invite', 'A 向 B 发起挑战');
  const inv = await ev('B', 'invite');
  ok(inv.from === A.me.id && inv.stake === 1, 'B 实时收到邀请');
  ok((await C.o('/foos/challenge', { cid: live.C.cid, to: B.me.id })).status === 409, 'B 有待处理的邀请时别人不能再约');
  ok((await C.o('/foos/accept', { cid: live.C.cid, id: inv.id })).status === 410, '别人不能替 B 接受');
  ok((await B.o('/foos/decline', { id: inv.id })).ok, 'B 婉拒');
  ok((await ev('A', 'declined')).reason === 'declined', 'A 收到婉拒');
  ok((await A.o('/foos/challenge', { cid: live.A.cid, to: B.me.id })).status === 429, '3 秒内不能连续发起');

  console.log('积分不足');
  await adm(`/api/admin/users/${E.me.id}/adjust`, { delta: -(await pts(E)), note: 'test' });
  ok((await C.o('/foos/challenge', { cid: live.C.cid, to: E.me.id })).status === 402, '对方 0 积分：不能对战');
  ok((await E.o('/foos/challenge', { cid: live.E.cid, to: D.me.id })).status === 402, '自己 0 积分：不能发起');

  console.log('开赛（押注）');
  await sleep(3100);
  const [a0, b0, c0, d0] = await Promise.all([A, B, C, D].map(pts));
  const start = async (X, Y, nx, ny) => {
    const ch = await X.o('/foos/challenge', { cid: live[nx].cid, to: Y.me.id });
    const iv = await ev(ny, 'invite', m => m.id === ch.match.id);
    const ac = await Y.o('/foos/accept', { cid: live[ny].cid, id: iv.id });
    await ev(nx, 'start', m => m.match.id === ac.match.id);
    return ac.match.id;
  };
  const m1 = await start(A, B, 'A', 'B');
  const m2 = await start(C, D, 'C', 'D');
  ok(m1 > 0 && m2 > 0 && m1 !== m2, '两局同时开赛（数据库里有记录）');
  ok((await pts(A)) === a0 - 1 && (await pts(B)) === b0 - 1, '开赛时双方各扣 1 积分押注');
  st = await B.o('/foos');
  ok(st.match && st.match.id === m1 && st.match.host === A.me.id, 'GET /foos：当前对局，A 是主机');
  ok((await A.o('/foos/challenge', { cid: live.A.cid, to: E.me.id })).status === 409, '对局中不能再发起');

  console.log('实时转发');
  ok((await A.o('/foos/relay', { id: m1, data: { t: 's', b: [500, 280, 0, 0] } })).ok, '主机发局面快照');
  ok((await ev('B', 'relay', m => m.id === m1)).data.t === 's', '只转给对手');
  ok((await B.o('/foos/relay', { id: m1, data: { t: 'i', y: 1, pad: 'x'.repeat(2000) } })).status === 400, '数据太大：拒绝');
  ok((await C.o('/foos/relay', { id: m1, data: { t: 's' } })).status === 410, '局外人不能往这局发数据');
  ok(!live.C.msgs.some(m => m.type === 'foos' && m.ev === 'relay' && m.id === m1), '局外人收不到这局的数据');

  console.log('比分合理性检查');
  ok((await A.o('/foos/report', { id: m1, score: [5, 0] })).status === 400, '开赛几秒就 5:0：太快，拒绝');
  ok((await A.o('/foos/report', { id: m1, score: [2, 1] })).status === 400, '没到时间、没人进满 5 球：拒绝');
  ok((await A.o('/foos/report', { id: m1, score: [6, 0] })).status === 400 && (await A.o('/foos/report', { id: m1, score: [-1, 5] })).status === 400 && (await A.o('/foos/report', { id: m1, score: 'x' })).status === 400, '越界 / 负数 / 格式错的比分：拒绝');
  ok((await C.o('/foos/report', { id: m1, score: [5, 0] })).status === 410, '局外人不能上报');
  console.log('  （等 16 秒让比赛时长合理）'); await sleep(16000);

  console.log('结算');
  const [ra, rb] = await Promise.all([A.o('/foos/report', { id: m1, score: [5, 2] }), B.o('/foos/report', { id: m1, score: [5, 2] })]);
  const end1 = ra.ev === 'end' ? ra : rb;
  ok(end1.ev === 'end' && end1.winner === A.me.id && end1.reason === 'agree', '双方上报一致：A 获胜');
  ok((await pts(A)) === a0 + 1 && (await pts(B)) === b0 - 1, '结算：A 净 +1，B 净 −1（只结算一次）');
  ok((await ev('B', 'end', m => m.id === m1)).delta[B.me.id] === -1, 'B 实时收到结果');
  ok((await B.o('/foos/report', { id: m1, score: [5, 2] })).status === 410 && (await A.o('/foos/forfeit', { id: m1 })).status === 410, '结算后不能再上报 / 认输');
  await C.o('/foos/report', { id: m2, score: [5, 1] });
  r = await D.o('/foos/report', { id: m2, score: [5, 0] });
  ok(r.ev === 'end' && r.winner === null && r.reason === 'mismatch', '双方比分对不上：作废');
  ok((await pts(C)) === c0 && (await pts(D)) === d0, '作废：押注退回');

  console.log('认输');
  const m3 = await start(A, B, 'A', 'B');
  const [f1, f2] = await Promise.all([B.o('/foos/forfeit', { id: m3 }), B.o('/foos/forfeit', { id: m3 })]);
  ok([f1, f2].filter(x => x.ev === 'end').length === 1, '并发认输两次：只结算一次');
  ok((await pts(A)) === a0 + 2 && (await pts(B)) === b0 - 2, 'B 认输：A +1，B −1');

  console.log('断线');
  await sleep(3100);
  const m4 = await start(C, D, 'C', 'D');
  live.D.close();
  ok((await ev('C', 'peer-drop', m => m.id === m4)).uid === D.me.id, '对手断线：C 收到提示');
  const e4 = await live.C.wait(m => m.type === 'foos' && m.ev === 'end' && m.id === m4, 12000);
  ok(e4.winner === C.me.id && e4.reason === 'disconnect', '断线超过 8 秒：判 C 获胜');
  ok((await pts(C)) === c0 + 1 && (await pts(D)) === d0 - 1, '断线结算：C +1，D −1');

  console.log('每日上限');
  await sleep(3100);
  await start(A, B, 'A', 'B').then(id => B.o('/foos/forfeit', { id }));
  st = await A.o('/foos');
  ok(st.used === 3, 'A 今天打了 3 局（作废的不算）');
  await sleep(3100);
  r = await A.o('/foos/challenge', { cid: live.A.cid, to: C.me.id });
  ok(r.status === 429 && /3/.test(r.error), '达到每日上限：不能再发起');
  r = await C.o('/foos/challenge', { cid: live.C.cid, to: A.me.id });
  ok(r.status === 429, '对方达到上限：也不能约他');

  console.log('积分流水 / 体验办公室');
  const logs = (await adm('/api/admin/logs?q=fza' + sfx)).logs;
  ok(logs.length && logs.filter(l => l.type === 'game').length >= 6, '积分流水里记成 game 类型');
  const N = await user('fzn' + sfx);
  st = await N('/api/o/trial/foos');
  ok(st.trial === true && st.match === null, '体验办公室：GET /foos 标记 trial');
  r = await N('/api/o/trial/foos/challenge', { to: 1 });
  ok(r.status === 403 && /单人练习/.test(r.error), '体验办公室不能积分对战（只能单人练习）');
  for (const s of Object.values(live)) s.close();
  console.log('\n全部通过 ✓'); process.exit(0);
})().catch(e => { console.error('✗', e.message); process.exit(1); });
