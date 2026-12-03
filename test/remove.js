// v0.14 移出办公室：只移出（不拉黑，还能回来） / 移出并拉黑（邀请、申请、公开加入都不行，解除后恢复）；权限；实时踢出；通知；操作日志
// node test/remove.js http://127.0.0.1:PORT （全新临时数据库）
//   设置 DB_FILE=<服务器用的数据库> 时额外测「管理员移出管理员」（没有设管理员的接口，直接改库）
const { ok, sleep, sse, user, office: mkOffice } = require('./_lib');
(async () => {
  const sfx = String(Date.now()).slice(-5);
  const adm = await user('admin', 'admin123');
  const [A, B, C, D] = await Promise.all(['a', 'b', 'c', 'd'].map(n => user('rm' + n + sfx)));
  const { slug, code } = await mkOffice(A, [B, C, D], { name: '移出测试' + sfx, deskCount: 6 });
  const audit = async () => (await adm('/api/admin/audit?q=member.remove')).logs || [];
  const members = async () => (await A.o('/members')).members.map(u => u.id);

  console.log('权限');
  ok((await B.o('/members/' + C.me.id, { ban: false }, 'DELETE')).status === 403, '普通成员不能移出别人');
  ok((await A.o('/members/' + A.me.id, { ban: false }, 'DELETE')).status === 400, '不能移出自己');
  const X = await user('rmx' + sfx);
  ok((await A.o('/members/' + X.me.id, { ban: false }, 'DELETE')).status === 400, '不是成员：400');
  X.slug = slug; ok((await X.o('/members/' + B.me.id, { ban: false }, 'DELETE')).status >= 400, '外人不能移出');

  console.log('只移出（不拉黑）');
  await B.o('/desks/2/claim', {});
  const live = await sse(B.cookie, `/api/o/${slug}/events`); await live.wait(m => m.type === 'hello');
  let r = await A.o('/members/' + B.me.id, { ban: false, reason: '项目结束' }, 'DELETE');
  ok(r.status === 200 && r.banned === false && !r.bans.some(u => u.id === B.me.id), '移出成功，黑名单里没有 TA');
  ok(!(await members()).includes(B.me.id), '已不是成员');
  const k = await live.wait(m => m.type === 'removed'); ok(/仍可以重新加入/.test(k.reason) && k.note === '项目结束', 'TA 实时收到 removed（提示可以再加入，带原因）');
  await live.untilEnded(); ok(true, 'TA 的实时连接被关闭');
  ok(!(await A.o('/')).desks.some(d => d.user && d.user.id === B.me.id), '工位已释放');
  let pz = await B('/api/plaza'); const nB = pz.notices.find(n => n.kind === 'removed');
  ok(nB && nB.office.slug === slug && nB.ban === false && nB.reason === '项目结束' && pz.unread >= 1, 'TA 收到「已被移出」通知（ban: false，带原因）');
  ok((await audit()).some(l => l.action === 'member.remove' && l.detail === '移出办公室：项目结束'), '操作日志：移出办公室');
  ok((await B('/api/join', { code })).office, 'TA 可以再用邀请码加入');
  ok((await members()).includes(B.me.id), '重新成为成员');

  console.log('只移出后可以申请 / 公开加入');
  await A.o('/members/' + B.me.id, { ban: false }, 'DELETE');
  r = await B(`/api/plaza/office/${slug}/apply`, {}); ok(r.applied, '可以申请加入');
  await A.o('/settings', { openJoin: true }, 'PUT');
  r = await B(`/api/plaza/office/${slug}/apply`, {}); ok(r.joined && r.direct, '公开办公室可以直接加入');
  await A.o('/settings', { openJoin: false }, 'PUT');

  console.log('移出并拉黑');
  r = await A.o('/members/' + C.me.id, { ban: true, reason: '刷屏' }, 'DELETE');
  ok(r.status === 200 && r.banned === true && r.bans.some(u => u.id === C.me.id), '移出并拉黑：在黑名单里');
  ok((await audit()).some(l => l.detail === '移出办公室并拉黑：刷屏'), '操作日志：移出办公室并拉黑');
  ok((await C('/api/plaza')).notices.some(n => n.kind === 'removed' && n.ban === true), 'TA 收到通知（ban: true）');
  ok((await C('/api/join', { code })).status === 403, '邀请码加入：403');
  ok((await C(`/api/plaza/office/${slug}/apply`, {})).status === 403, '申请：403');
  await A.o('/settings', { openJoin: true }, 'PUT');
  ok((await C(`/api/plaza/office/${slug}/apply`, {})).status === 403, '公开办公室也不能加入');
  await A.o('/settings', { openJoin: false }, 'PUT');
  ok((await A.o('/bans/' + C.me.id, null, 'DELETE')).status === 200, '解除拉黑');
  ok((await C('/api/join', { code })).office, '解除后可以用邀请码加入');

  console.log('旧前端不带 ban 字段：按以前「移出并拉黑」处理');
  r = await A.o('/members/' + D.me.id, { reason: '' }, 'DELETE');
  ok(r.banned === true && r.bans.some(u => u.id === D.me.id), '没带 ban → 拉黑');
  await A.o('/bans/' + D.me.id, null, 'DELETE'); await D('/api/join', { code });

  console.log('设施「不摆放」：添置人离开后摆回去');
  await adm(`/api/admin/users/${B.me.id}/adjust`, { delta: 1000, note: 'test' });
  const sofa = (await B.o('/shop')).items.find(i => i.slug === 'f_sofa');
  ok((await B.o('/shop/buy', { itemId: sofa.id })).me, 'B 添置沙发');
  await B.o('/shop/place', { itemId: sofa.id, placed: false });
  ok(!(await A.o('/')).office.facilities.sofa, '收起后办公室里没有沙发');
  await A.o('/members/' + B.me.id, { ban: false }, 'DELETE');
  const fac = (await A.o('/')).office.facilities;
  ok(fac.sofa && fac.sofa.byId === B.me.id, '移出 B 之后沙发摆回来了（添置人记录不变）');

  console.log('站点管理员只移出（不拉黑）');
  await B('/api/join', { code });
  const oid = (await adm('/api/admin/offices')).offices.find(o => o.slug === slug).id;
  r = await adm(`/api/admin/offices/${oid}/remove`, { uid: B.me.id, ban: false });
  ok(r.ok && !(await A.o('/members')).bans.some(u => u.id === B.me.id), '后台「移出」不拉黑');
  ok((await B('/api/join', { code })).office, '之后还能加入');

  if (process.env.DB_FILE) {
    console.log('管理员之间');
    const db = require('better-sqlite3')(process.env.DB_FILE);
    const id = db.prepare('SELECT id FROM offices WHERE slug = ?').get(slug).id;
    db.prepare("UPDATE office_members SET role = 'admin' WHERE office_id = ? AND user_id IN (?, ?)").run(id, B.me.id, C.me.id);
    ok((await B.o('/members/' + C.me.id, { ban: false }, 'DELETE')).status === 403, '管理员不能移出其他管理员');
    ok((await B.o('/members/' + A.me.id, { ban: false }, 'DELETE')).status === 400, '管理员不能移出创建者');
    ok((await B.o('/members/' + D.me.id, { ban: false }, 'DELETE')).status === 200, '管理员可以移出普通成员');
    ok((await A.o('/members/' + C.me.id, { ban: false }, 'DELETE')).status === 200, '创建者可以移出管理员');
    db.close();
  }
  await sleep(50);
  console.log('\nremove 全部通过');
})().catch(e => { console.error('✗', e.message); process.exit(1); });
