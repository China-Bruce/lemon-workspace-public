// v0.13：允许陌生人加入（公开办公室）、官方办公室、广场「所有办公室」、体验办公室「可以加入的办公室」：node test/directory.js [baseUrl]
const { ok, client, user, office: mkOffice } = require('./_lib');
(async () => {
  const sfx = String(Date.now()).slice(-5);
  const adm = await user('admin', 'admin123');
  const A = await user('da' + sfx), M = await user('dm' + sfx), S = await user('ds' + sfx), T = await user('dt' + sfx), W = await user('dw' + sfx);
  const pub = await mkOffice(A, [M], { name: '公开间' + sfx, deskCount: 4 });
  const B = await user('db' + sfx), C = await user('dc' + sfx), V = await user('dv' + sfx);
  const off = await mkOffice(B, [], { name: '官方间' + sfx, deskCount: 4 });
  const priv = await mkOffice(C, [], { name: '私密间' + sfx, deskCount: 4 });
  const view = await mkOffice(V, [], { name: '参观间' + sfx, deskCount: 4 });
  await V(`/api/o/${view.slug}/settings`, { scenePublic: true }, 'PUT');
  const ids = Object.fromEntries((await adm('/api/admin/offices')).offices.map(o => [o.slug, o]));

  console.log('默认值与权限');
  ok(ids[pub.slug].openJoin === false && ids[pub.slug].official === false, '新办公室默认不允许陌生人加入、不是官方');
  ok((await A(`/api/o/${pub.slug}/`)).office.openJoin === false, '办公室状态里带 openJoin');
  ok((await M(`/api/o/${pub.slug}/settings`, { openJoin: true }, 'PUT')).status === 403, '普通成员不能开「允许陌生人加入」');
  ok((await S(`/api/o/${pub.slug}/settings`, { openJoin: true }, 'PUT')).status === 403, '外人不能改');
  ok((await A(`/api/o/${pub.slug}/settings`, { openJoin: true }, 'PUT')).status === 200, '办公室管理员可以开');
  ok((await A(`/api/o/${pub.slug}/`)).office.openJoin === true, '开了');
  const audit = async q => (await adm('/api/admin/audit?q=' + encodeURIComponent(q))).logs || [];
  ok((await audit('公开间' + sfx)).some(l => /允许陌生人加入/.test(l.detail || '')) || (await audit('允许陌生人加入')).length > 0, '审计日志记了「允许陌生人加入」');
  const offId = ids[off.slug].id;
  ok((await A(`/api/admin/offices/${offId}/official`, { official: true })).status === 403, '普通用户不能设官方');
  ok((await adm(`/api/admin/offices/${offId}/official`, { official: 'yes' })).status === 400, '参数必须是布尔值');
  ok((await adm(`/api/admin/offices/${offId}/official`, { official: true, sort: 10000 })).status === 400, '排序超出 0–9999 被拒绝');
  ok((await adm(`/api/admin/offices/${offId}/official`, { official: true, sort: 'x' })).status === 400, '排序不是数字被拒绝');
  let r = await adm(`/api/admin/offices/${offId}/official`, { official: true, sort: 3 });
  ok(r.ok && r.sort === 3, '网站管理员设为官方（排序 3）');
  ok((await audit('官方间' + sfx)).some(l => l.action === 'office.official' && /排序 3/.test(l.detail)), '审计日志：office.official');
  ok((await adm('/api/admin/offices')).offices.find(o => o.id === offId).official === true, '后台列表显示官方');

  console.log('下拉菜单：官方办公室');
  r = await S('/api/me');
  ok(Array.isArray(r.officials) && r.officials.some(o => o.slug === off.slug && o.official && !o.open), '/api/me 带官方办公室（官方不等于开放）');
  ok(!(await B('/api/me')).officials.some(o => o.slug === off.slug), '我在的官方办公室不重复列');
  ok(!r.officials.some(o => o.slug === pub.slug), '公开办公室不进下拉菜单');

  console.log('所有办公室');
  r = await S('/api/plaza/offices');
  ok(r.sections.map(s => s.tier).join() === 'official,open,view,private', '四组顺序：官方 → 公开 → 仅参观 → 私密');
  const sec = t => r.sections.find(s => s.tier === t);
  ok(sec('official').items.some(o => o.slug === off.slug), '官方组');
  ok(sec('open').items.some(o => o.slug === pub.slug) && !sec('official').items.some(o => o.slug === pub.slug), '公开组');
  ok(!sec('open').items.some(o => o.slug === off.slug) && !sec('private').items.some(o => o.slug === off.slug), '官方的不再出现在别的组');
  r = await S('/api/plaza/offices?q=' + encodeURIComponent(sfx));
  ok(r.sections.find(s => s.tier === 'view').items.some(o => o.slug === view.slug), '仅参观组');
  const pc = r.sections.find(s => s.tier === 'private').items.find(o => o.slug === priv.slug);
  ok(pc && pc.sceneId === null && typeof pc.members === 'number' && typeof pc.online === 'number', '私密卡片只有名称和人数');
  ok(r.sections.every(s => s.items.every(o => o.name.includes(sfx))), '按名称搜索');
  ok(!r.sections.some(s => s.items.some(o => o.slug === 'trial')), '不列体验办公室');
  ok((await S('/api/plaza/offices?q=' + encodeURIComponent('%_'))).sections.every(s => s.items.every(o => /[%_]/.test(o.name))), '搜索里的 % _ 按字面匹配');
  ok((await S('/api/plaza/offices?tier=nope')).status === 400, '分组无效');
  ok((await client()('/api/plaza/offices')).status === 401, '要登录');
  r = await S('/api/plaza/offices?tier=private&limit=1&q=' + encodeURIComponent(sfx));
  ok(r.sections.length === 1 && r.sections[0].items.length <= 1, '单组分页');
  // 冻结的不列
  await adm(`/api/admin/offices/${ids[view.slug].id}/freeze`, { frozen: true, reason: '测试' });
  ok(!(await S('/api/plaza/offices?q=' + encodeURIComponent(sfx))).sections.some(s => s.items.some(o => o.slug === view.slug)), '冻结的办公室不列');
  ok((await S(`/api/plaza/office/${view.slug}/apply`, {})).status === 423, '冻结的办公室不能申请');
  await adm(`/api/admin/offices/${ids[view.slug].id}/freeze`, { frozen: false });

  console.log('体验办公室：可以加入的办公室');
  r = await S('/api/plaza/joinable');
  const js = r.offices.map(o => o.slug);
  ok(js.indexOf(off.slug) >= 0 && js.indexOf(pub.slug) > js.indexOf(off.slug), '先官方、再公开');
  ok(!js.includes(priv.slug) && !js.includes(view.slug) && r.offices.length <= 5, '不列私密 / 仅参观，最多 5 个');
  r = await S('/api/o/trial/');
  ok(r.status === 200 && r.office.trial && r.office.trial.joinCard === true, '体验办公室默认显示卡片');
  const tt = (await adm('/api/admin/trial')).template;
  ok(tt.joinCard === true, '后台模板 joinCard 默认开');
  await adm('/api/admin/trial', { ...tt, joinCard: false }, 'PUT');
  ok((await S('/api/o/trial/')).office.trial.joinCard === false, '后台可以关掉卡片');
  await adm('/api/admin/trial', { ...tt, joinCard: true }, 'PUT');

  console.log('加入');
  r = await S(`/api/plaza/office/${pub.slug}/apply`, {});
  ok(r.joined && r.direct, '公开办公室：直接加入，不用审批');
  ok((await S(`/api/o/${pub.slug}/`)).office.role === 'member', '成了成员');
  ok(!(await S('/api/plaza/joinable')).offices.some(o => o.slug === pub.slug), '加入后不再出现在可加入列表');
  await T(`/api/plaza/office/${pub.slug}/apply`, {}); // 4 个工位：A M S T
  r = await W(`/api/plaza/office/${pub.slug}/apply`, {});
  ok(r.status === 409, '坐满了：已满（409）');
  ok((await W('/api/plaza/offices?tier=open&q=' + encodeURIComponent(sfx))).sections[0].items.find(o => o.slug === pub.slug).full === true, '卡片显示已满');
  ok(!(await W('/api/plaza/joinable')).offices.some(o => o.slug === pub.slug), '坐满的公开办公室不进可加入列表');
  r = await W(`/api/plaza/office/${off.slug}/apply`, {});
  ok(r.applied && !r.joined, '官方但没开放：走申请');
  ok((await W(`/api/o/${off.slug}/`)).status === 403, '申请后还进不去');
  r = await W(`/api/plaza/office/${priv.slug}/apply`, {});
  ok(r.applied && !r.joined, '私密办公室：申请加入');
  ok((await W(`/api/o/${view.slug}/`)).status === 200 && (await W(`/api/o/${view.slug}/`)).office.role === 'viewer', '仅参观：进去是旁观');
  await A(`/api/o/${pub.slug}/settings`, { openJoin: false }, 'PUT');
  ok((await W(`/api/plaza/office/${pub.slug}/apply`, {})).applied, '关掉「允许陌生人加入」后又要审批');
  ok((await adm(`/api/admin/offices/${offId}/official`, { official: false })).ok, '取消官方');
  ok((await audit('官方间' + sfx)).some(l => l.action === 'office.unofficial'), '审计日志：office.unofficial');
  ok(!(await S('/api/me')).officials.some(o => o.slug === off.slug), '取消后不再出现在下拉菜单');
  console.log('\n全部通过');
})().catch(e => { console.error('✗', e.message); process.exit(1); });
