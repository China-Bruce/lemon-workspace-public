// 广场（v0.12）接口与权限测试：node test/plaza.js [baseUrl]   （请用全新的临时数据库启动服务，DB_FILE=/tmp/x.db）
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process');
const { BASE, ok, client, user, office: mkOffice } = require('./_lib');
(async () => {
  const sfx = String(Date.now()).slice(-5);
  const adm = await user('admin', 'admin123');                    // 网站管理员
  const A = await user('pa' + sfx), M = await user('pm' + sfx);    // A：办公室管理员；M：普通成员
  const S = await user('ps' + sfx), X = await user('px' + sfx), Y = await user('py' + sfx), Z = await user('pz' + sfx);
  const { slug } = await mkOffice(A, [M], { name: '广场测试' + sfx });

  console.log('登录与基本校验');
  const anon = client();
  ok((await anon('/api/plaza')).status === 401, '未登录不能看广场');
  ok((await anon('/api/plaza', { kind: 'seek', body: '求收留一下' })).status === 401, '未登录不能发帖');
  let r = await S('/api/plaza');
  ok(Array.isArray(r.posts) && r.limits.daily === 3 && r.limits.max === 40 && r.limits.days === 30, '广场返回帖子列表和限制（每天 3 条、40 字、30 天归档）');
  ok((await S('/api/plaza', { kind: 'chat', body: '你好你好' })).status === 400, '帖子类型必须是招募 / 求收留');
  ok((await S('/api/plaza', { kind: 'seek', body: '啊' })).status === 400, '太短的帖子被拒绝');
  ok((await S('/api/plaza', { kind: 'seek', body: '字'.repeat(41) })).status === 400, '超过 40 字被拒绝');
  ok((await S('/api/plaza', { kind: 'seek', body: '隐藏\u200b字符' })).status === 400, '不可见字符被拒绝');
  ok((await S('/api/plaza', { kind: 'recruit', body: '来我这里吧', office: slug })).status === 403, '不是成员不能替别人的办公室招募');

  console.log('发帖、筛选、删除');
  r = await A('/api/plaza', { kind: 'recruit', body: '招募考研搭子\n每天打卡', office: slug });
  const rp = r.post;
  ok(rp && rp.office && rp.office.slug === slug && rp.body === '招募考研搭子 每天打卡', '成员发招募帖，自动带上办公室，换行变空格');
  ok(rp.office.deskCount === 8 && rp.office.members === 2 && typeof rp.office.online === 'number' && typeof rp.office.seated === 'number', '招募卡片带工位、成员和在线人数');
  const sp = (await S('/api/plaza', { kind: 'seek', body: '求远程办公室收留' })).post;
  ok(sp && sp.kind === 'seek' && sp.recCount === 0 && sp.mine, '发求收留帖');
  r = await X('/api/plaza');
  ok(r.posts.some(p => p.id === rp.id) && r.posts.some(p => p.id === sp.id), '其他人刷新后能看到新帖');
  ok((await X('/api/plaza?kind=recruit')).posts.every(p => p.kind === 'recruit'), '筛选「招募」');
  ok((await X('/api/plaza?kind=seek')).posts.every(p => p.kind === 'seek') && (await X('/api/plaza?kind=seek')).posts.some(p => p.id === sp.id), '筛选「求收留」');
  const xp = (await X('/api/plaza', { kind: 'seek', body: '第一条' })).post;
  ok((await S('/api/plaza/' + xp.id, null, 'DELETE')).status === 403, '不能删别人的帖子');
  ok((await X('/api/plaza/' + xp.id, null, 'DELETE')).ok, '可以删自己的帖子');
  ok(!(await S('/api/plaza')).posts.some(p => p.id === xp.id), '删掉的帖子不再显示');
  ok((await X('/api/plaza/' + xp.id, null, 'DELETE')).status === 404, '重复删除返回 404');
  await X('/api/plaza', { kind: 'seek', body: '第二条' });
  const x3 = (await X('/api/plaza', { kind: 'seek', body: '第三条' })).post;
  r = await X('/api/plaza', { kind: 'seek', body: '第四条' });
  ok(r.status === 429, '24 小时内最多 3 条（删掉的也算）');
  ok((await X('/api/plaza')).limits.used === 3, '返回今天已发条数');
  ok((await adm('/api/plaza')).posts.find(p => p.id === x3.id).canDelete, '网站管理员可以删任何帖');
  ok((await adm('/api/plaza/' + x3.id, null, 'DELETE')).ok, '网站管理员删除别人的帖子');
  ok((await adm('/api/admin/audit?q=plaza.delete')).logs.some(l => l.action === 'plaza.delete'), '管理员删帖记在操作日志里');
  r = await adm('/api/admin/plaza');
  ok(r.posts.find(p => p.id === x3.id).status === 'deleted' && r.posts.find(p => p.id === rp.id).status === 'active', '后台能看到全部帖子和状态');
  ok((await X('/api/admin/plaza')).status === 403, '普通用户不能用后台广场接口');

  console.log('申请加入（招募帖）');
  r = await X('/api/plaza/office/' + slug);
  ok(r.office && r.office.slug === slug && !r.office.joined, '有招募帖时，非成员能看到办公室简介');
  ok((await X(`/api/o/${slug}/`)).status === 403, '私密办公室本身仍然进不去');
  r = await X(`/api/plaza/office/${slug}/apply`, {});
  ok(r.applied && !r.already, '申请加入');
  ok((await X(`/api/plaza/office/${slug}/apply`, {})).already, '重复申请不会重复创建');
  ok((await X('/api/plaza/office/' + slug)).office.applied, '简介里显示「已申请」');
  r = await A('/api/plaza');
  const req1 = r.requests.find(q => q.user.id === X.me.id);
  ok(req1 && r.notices.some(n => n.kind === 'request' && n.reqId === req1.id && n.status === 'pending'), '办公室管理员收到申请和通知');
  ok((await A('/api/me')).me.notices >= 1, '/api/me 带未读通知数');
  ok(!(await M('/api/plaza')).requests.length, '普通成员看不到申请');
  ok((await M('/api/join-requests/' + req1.id, { action: 'approve' })).status === 403, '普通成员不能同意申请');
  ok((await X('/api/join-requests/' + req1.id, { action: 'approve' })).status === 403, '申请人自己不能同意');
  ok((await A('/api/join-requests/' + req1.id, { action: 'maybe' })).status === 400, '处理结果必须是同意 / 拒绝');
  ok((await A('/api/join-requests/' + req1.id, { action: 'approve' })).ok, '管理员同意');
  ok((await A('/api/join-requests/' + req1.id, { action: 'decline' })).status === 409, '已处理的申请不能再处理');
  ok((await X(`/api/o/${slug}/`)).office, '同意后申请人成为成员，能进办公室');
  r = await X('/api/plaza');
  ok(r.notices.some(n => n.kind === 'approved' && n.office.slug === slug) && r.unread >= 1, '申请人收到「同意」通知');
  ok((await X('/api/notices/read', {})).ok && (await X('/api/me')).me.notices === 0, '打开广场后标记已读');
  ok((await A('/api/plaza')).notices.find(n => n.reqId === req1.id).status === 'approved', '管理员的通知显示处理结果');

  r = await Y(`/api/plaza/office/${slug}/apply`, {});
  const req2 = (await A('/api/plaza')).requests.find(q => q.user.id === Y.me.id);
  ok(r.applied && req2 && (await A('/api/join-requests/' + req2.id, { action: 'decline' })).ok, '管理员拒绝另一个申请');
  ok((await Y(`/api/o/${slug}/`)).status === 403 && (await Y('/api/plaza')).notices.some(n => n.kind === 'declined'), '被拒绝的人进不去，收到「没有通过」通知');

  // 被移出（拉黑）的人不能再申请
  await A.o('/members/' + X.me.id, { reason: '测试' }, 'DELETE');
  ok((await X(`/api/plaza/office/${slug}/apply`, {})).status === 403, '被办公室移出拉黑的人不能申请');
  ok((await X('/api/plaza/office/' + slug)).status === 404, '被拉黑的人也看不到简介');

  // v0.13 起：没有招募帖的私密办公室也能申请（广场「所有办公室」里都列出来了），简介里不给场景
  const B = await user('pb' + sfx);
  const ob = await mkOffice(B, [], { name: '无招募' + sfx });
  r = await Z('/api/plaza/office/' + ob.slug);
  ok(r.office && r.office.tier === 'private' && r.office.sceneId === null, '私密办公室的简介：只有名称和人数，不给场景');
  r = await Z(`/api/plaza/office/${ob.slug}/apply`, {});
  ok(r.applied && !r.joined, '没有招募帖的私密办公室也能申请（v0.13）');

  console.log('推荐办公室（求收留帖）');
  ok((await Z(`/api/plaza/${sp.id}/recommend`, { office: slug })).status === 403, '不是成员不能推荐这个办公室');
  ok((await A(`/api/plaza/${rp.id}/recommend`, { office: slug })).status === 404, '只能在求收留帖下推荐');
  // M 是普通成员，先打开「仅管理员可邀请」
  ok((await A.o('/settings', { inviteAdminOnly: true }, 'PUT')).office, '办公室开启仅管理员可邀请');
  r = await M(`/api/plaza/${sp.id}/recommend`, { office: slug });
  ok(r.ok, '普通成员推荐自己的办公室');
  ok((await A(`/api/plaza/${sp.id}/recommend`, { office: slug })).status === 409, '同一个办公室只能推荐一次');
  r = await S('/api/plaza');
  let mine = r.posts.find(p => p.id === sp.id);
  ok(mine.recCount === 1 && mine.recs.length === 1 && mine.recs[0].office.slug === slug && mine.recs[0].from.id === M.me.id, '发帖人在帖子上看到推荐');
  ok(mine.recs[0].invite === false, '推荐人没有邀请权限 → 标记为需要管理员同意');
  ok(r.notices.some(n => n.kind === 'rec' && n.office.slug === slug), '发帖人收到推荐通知');
  ok(!(await Z('/api/plaza')).posts.find(p => p.id === sp.id).recs, '其他人看不到推荐详情，只看到数量');
  r = await S('/api/plaza/recs/' + mine.recs[0].id + '/accept', {});
  ok(r.applied && r.slug === slug && (await S(`/api/o/${slug}/`)).status === 403, '点推荐 → 转成申请，还进不去');
  const req3 = (await A('/api/plaza')).requests.find(q => q.user.id === S.me.id);
  ok(req3 && req3.via === 'rec', '管理员收到来自推荐的申请');
  ok((await Z('/api/plaza/recs/' + mine.recs[0].id + '/accept', {})).status === 404, '别人不能替发帖人接受推荐');
  // 管理员推荐自己的另一个办公室 → 直接加入
  const oc = await mkOffice(B, [], { name: '直接进' + sfx });
  r = await B(`/api/plaza/${sp.id}/recommend`, { office: oc.slug });
  ok(r.ok, '办公室管理员推荐自己的办公室');
  mine = (await S('/api/plaza')).posts.find(p => p.id === sp.id);
  const rc = mine.recs.find(x => x.office.slug === oc.slug);
  ok(rc.invite === true, '推荐人有邀请权限 → 标记为可直接加入');
  r = await S('/api/plaza/recs/' + rc.id + '/accept', {});
  ok(r.joined && r.slug === oc.slug && (await S(`/api/o/${oc.slug}/`)).office, '点推荐直接加入');
  ok((await B('/api/plaza')).notices.some(n => n.kind === 'recJoined' && n.user.id === S.me.id), '推荐人收到「通过你的推荐加入」通知');
  ok((await S('/api/plaza')).posts.find(p => p.id === sp.id).recs.find(x => x.id === rc.id).used, '推荐标记为已使用');
  // 已经是成员的人不能再被推荐这个办公室
  const sp2 = (await S('/api/plaza', { kind: 'seek', body: '再求一个' })).post;
  ok((await B(`/api/plaza/${sp2.id}/recommend`, { office: oc.slug })).status === 400, 'TA 已经在这个办公室里，不能再推荐');
  ok((await S(`/api/plaza/${sp2.id}/recommend`, { office: oc.slug })).error === '不能给自己推荐', '不能给自己的帖子推荐');

  console.log('冻结的办公室');
  const offs = (await adm('/api/admin/offices')).offices;
  const oid = offs.find(o => o.slug === slug).id;
  await adm(`/api/admin/offices/${oid}/freeze`, { frozen: true, reason: '测试' });
  ok(!(await Z('/api/plaza')).posts.some(p => p.id === rp.id), '冻结后招募帖不显示');
  ok((await A('/api/plaza', { kind: 'recruit', body: '再招一次', office: slug })).status === 423, '冻结的办公室不能招募');
  ok((await A('/api/join-requests/' + req3.id, { action: 'approve' })).status === 423, '冻结时不能同意加入');
  await adm(`/api/admin/offices/${oid}/freeze`, { frozen: false });
  ok((await A('/api/join-requests/' + req3.id, { action: 'approve' })).ok && (await S(`/api/o/${slug}/`)).office, '解冻后同意，推荐来的人加入');

  console.log('30 天自动归档（直接改数据库里的发帖时间）');
  const f = `/tmp/lemon-plaza-${sfx}.db`;
  const run = code => execFileSync(process.execPath, ['-e', code], { cwd: path.join(__dirname, '..'), env: { ...process.env, DB_FILE: f }, encoding: 'utf8' });
  const out = JSON.parse(run(`const db = require('./lib/db'), plaza = require('./lib/plaza');
    const u = db.prepare("INSERT INTO users (username, password_hash, avatar) VALUES ('old', 'x', 'a1')").run().lastInsertRowid;
    const p = plaza.create(Number(u), { kind: 'seek', body: '很久以前的帖子' });
    const before = plaza.list(Number(u)).length;
    db.prepare('UPDATE plaza_posts SET created_at = ? WHERE id = ?').run(Date.now() - 31 * 86400000, p.id);
    const after = plaza.list(Number(u)).length, st = plaza.adminList().find(x => x.id === p.id).status;
    let rec = ''; try { plaza.recommend(p.id, 1, 'x'); } catch (e) { rec = e.message; }
    console.log(JSON.stringify({ before, after, st, rec, used: plaza.usedToday(Number(u)) }));`));
  ok(out.before === 1 && out.after === 0 && out.st === 'archived', '超过 30 天的帖子自动归档，后台显示「已归档」');
  ok(out.rec === '帖子不存在或已过期' && out.used === 0, '归档的帖子不能再推荐，也不占今天的名额');
  for (const x of ['', '-wal', '-shm']) fs.rmSync(f + x, { force: true });
  console.log('\n全部通过 ✅', BASE);
})().catch(e => { console.error('✗', e.message); process.exit(1); });
