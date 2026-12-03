// 安全与治理：举报 / 踢出语音 / 移出并拉黑 / 全站封号即时断开 / 冻结与解散 / 语音进出记录 / 操作日志
// 举报：服务器用 REPORTS_ENABLED=1 启动时测完整举报流程；默认（举报关闭）只测关闭后接口返回 403，其余治理功能照常全测
// node test/moderation.js [baseUrl]   （请用全新的临时数据库启动服务；用户名 admin 是网站管理员）
const { ok, client, sse, user, office, sleep } = require('./_lib');
(async () => {
  const sfx = Date.now().toString(36).slice(-4);
  const SITE = await user('admin', 'admin123');
  const OWN = await user('主管' + sfx), M = await user('成员' + sfx), BAD = await user('捣乱' + sfx), OUT = await user('外人' + sfx);
  const o = await office(OWN, [M, BAD], { name: '治理测试' + sfx });
  const conn = async c => { const s = await sse(c.cookie, `/api/o/${o.slug}/events`); c.cid = (await s.wait(m => m.type === 'hello')).cid; c.ev = s; return s; };
  await conn(OWN); await conn(M); await conn(BAD);
  await M.o('/voice/join', { cid: M.cid });
  let r = await BAD.o('/voice/join', { cid: BAD.cid });
  ok(r.members.length === 2, '成员和捣乱者加入语音');

  // 举报功能默认关闭（REPORTS_ENABLED 没设）：按 /api/site 的 reportsEnabled 决定测哪一套，两种部署都能跑
  const REP = !!(await client()('/api/site')).reportsEnabled;
  let reportId = null;
  console.log(REP ? '举报' : '举报（功能已关闭：只测关闭后的行为；设 REPORTS_ENABLED=1 启动可测完整举报流程）');
  if (!REP) {
    r = await M.o('/reports', { targetId: BAD.me.id, reason: 'abuse' });
    ok(r.status === 403 && r.code === 'reports_disabled', '举报关闭：成员举报返回 403 reports_disabled');
    r = await OWN.o('/reports');
    ok(r.status === 403 && r.code === 'reports_disabled', '举报关闭：办公室管理员的举报列表 403');
    r = await SITE('/api/admin/reports?status=pending');
    ok(r.status === 403 && r.code === 'reports_disabled', '举报关闭：后台举报列表 403');
  } else {
    r = await M.o('/reports', { targetId: BAD.me.id });
    ok(r.status === 400 && /原因/.test(r.error), '必须选择举报原因');
    r = await M.o('/reports', { targetId: BAD.me.id, reason: 'other' });
    ok(r.status === 400 && /说明/.test(r.error), '选「其他」必须写说明');
    r = await M.o('/reports', { targetId: M.me.id, reason: 'abuse' });
    ok(r.status === 400, '不能举报自己');
    r = await OUT(`/api/o/${o.slug}/reports`, { targetId: BAD.me.id, reason: 'abuse' });
    ok(r.status === 403, '非成员不能举报');
    r = await M.o('/reports', { targetId: OUT.me.id, reason: 'abuse' });
    ok(r.status === 404, '不能举报不在这个办公室的人');
    r = await M.o('/reports', { targetId: BAD.me.id, reason: 'abuse', detail: '语音里一直骂人' });
    ok(r.id > 0, '成员举报捣乱者（辱骂、人身攻击 + 补充说明）');
    reportId = r.id;
    r = await M.o('/reports', { targetId: BAD.me.id, reason: 'harass' });
    ok(r.status === 429, '24 小时内同一人对同一对象只能举报一次');
    r = await SITE('/api/admin/reports?status=pending');
    const rep = r.reports.find(x => x.id === reportId);
    ok(rep && rep.reporter.username === M.me.username && rep.target.username === BAD.me.username && rep.office.name === '治理测试' + sfx && rep.createdAt > 0, '网站管理员看到举报人、被举报人、办公室、时间');
    ok(rep.reasonText === '辱骂、人身攻击' && rep.detail === '语音里一直骂人', '原因和补充说明');
    ok(rep.voice.target.inVoiceNow && rep.voice.target.logs.length === 1 && rep.voice.target.logs[0].joined_at && !rep.voice.target.logs[0].left_at && 'ip' in rep.voice.target.logs[0], '附带被举报人的语音进出记录（含 IP，正在语音中）');
    ok(rep.voice.reporter.logs.length === 1, '附带举报人的语音进出记录');
    r = await OWN.o('/reports');
    const orep = r.reports.find(x => x.id === reportId);
    ok(orep && !orep.reporter && !orep.voice.reporter && !('ip' in orep.voice.target.logs[0]), '办公室管理员能看到本办公室的举报，但看不到举报人和 IP');
    ok((await M.o('/reports')).status === 403, '普通成员看不到举报列表');
    ok((await SITE('/api/admin/reports/' + reportId, { status: 'bogus' })).status === 400, '处理结果必须有效');
    r = await SITE('/api/admin/reports/' + reportId, { status: 'resolved', note: '已警告' });
    ok(r.ok, '网站管理员把举报标记为已处理');
    r = await SITE('/api/admin/reports?status=resolved');
    ok(r.reports.find(x => x.id === reportId).handledBy === 'admin', '记录处理人');
    r = await BAD.o('/reports', { targetId: M.me.id, reason: 'spam' });
    r = await SITE('/api/admin/reports/' + r.id, { status: 'rejected', note: '恶意举报' });
    ok(r.ok, '可以驳回举报');
  }

  console.log('办公室管理员：踢出语音');
  r = await M.o('/voice/kick', { uid: BAD.me.id });
  ok(r.status === 403, '普通成员不能踢人');
  r = await OWN.o('/voice/kick', { uid: BAD.me.id });
  ok(r.members && !r.members.some(x => x.uid === BAD.me.id), '管理员把捣乱者踢出语音');
  const kicked = await BAD.ev.wait(m => m.type === 'voice-kicked');
  ok(/管理员/.test(kicked.reason), '被踢的人立即收到通知（前端随即断开所有 WebRTC 连接）');
  await M.ev.wait(m => m.type === 'voice' && !m.members.some(x => x.uid === BAD.me.id));
  ok(true, '其他人立即收到新的成员列表（关闭与 TA 的连接）');
  r = await BAD.o('/voice/join', { cid: BAD.cid });
  ok(r.status === 403 && /秒后/.test(r.error), '被踢后短时间内不能重新加入语音');
  r = await OWN.o('/voice/kick', { uid: OWN.me.id });
  ok(r.status === 400, '不能踢自己');

  console.log('办公室管理员：移出办公室并拉黑');
  const code = (await OWN.o('/members')).inviteCode;
  await BAD.o('/desks/3/claim', {});
  r = await OWN.o('/members/' + BAD.me.id, { reason: '多次辱骂' }, 'DELETE');
  ok(r.bans.some(b => b.id === BAD.me.id && b.reason === '多次辱骂'), '移出办公室，自动加入黑名单');
  const rm = await BAD.ev.wait(m => m.type === 'removed');
  ok(rm && /移出/.test(rm.reason), '被移出的人立即收到通知');
  await BAD.ev.untilEnded();
  ok(true, '实时连接被关闭');
  ok(!(await OWN.o('')).desks.find(d => d.id === 3).user, '工位被释放');
  ok((await BAD.o('')).status === 403, '再也打不开这个办公室');
  r = await BAD('/api/join', { code });
  ok(r.status === 403 && /移出/.test(r.error), '被拉黑后不能用邀请码重新加入');
  ok((await M.o('/members')).bans === undefined, '普通成员看不到黑名单');
  r = await OWN.o('/bans/' + BAD.me.id, null, 'DELETE');
  ok(r.bans.length === 0, '管理员解除拉黑');
  r = await BAD('/api/join', { code });
  ok(r.office, '解除后可以重新加入');
  BAD.slug = o.slug;
  r = await OWN.o('/members/' + OWN.me.id, null, 'DELETE');
  ok(r.status === 400, '不能移出自己 / 创建者');

  console.log('网站管理员：全站封号即时断开');
  await conn(BAD);
  await BAD.o('/voice/join', { cid: BAD.cid }).then(x => x); // 冷却中，加不进去也无妨
  const other = await office(BAD, [], { name: '捣乱者自己的办公室' });
  const ev2 = await sse(BAD.cookie, `/api/o/${other.slug}/events`);
  const cid2 = (await ev2.wait(m => m.type === 'hello')).cid;
  r = await BAD(`/api/o/${other.slug}/voice/join`, { cid: cid2 });
  ok(r.members.length === 1, '捣乱者在自己的办公室里开着语音');
  BAD.slug = o.slug;
  r = await OWN('/api/admin/users/' + BAD.me.id + '/ban', { days: 7 });
  ok(r.status === 403, '办公室管理员不能全站封号');
  r = await SITE('/api/admin/users/' + BAD.me.id + '/ban', { days: 7, reason: '辱骂他人' });
  ok(r.bannedUntil > Date.now() + 6 * 86400000, '网站管理员封号 7 天');
  const bm = await ev2.wait(m => m.type === 'voice-kicked' || m.type === 'banned');
  ok(bm, '被封的人立即收到通知');
  await ev2.untilEnded(); await BAD.ev.untilEnded();
  ok(true, '所有办公室的实时连接都被关闭');
  ok(!(await SITE(`/api/o/${other.slug}/voice`)).members.length, '语音被断开');
  r = await BAD('/api/me');
  ok(!r.me && (await BAD(`/api/o/${other.slug}`)).status === 401, '会话立即失效（被登出）');
  r = await client()('/api/login', { username: BAD.me.username, password: 'pass1234' });
  ok(r.status === 403 && /封禁至/.test(r.error), '封号期间不能登录，提示截止时间');
  r = await SITE('/api/admin/users?q=' + encodeURIComponent(BAD.me.username));
  ok(r.users[0].banned && /封禁/.test(r.users[0].banned), '用户列表显示封号状态');
  ok((await SITE('/api/admin/users/' + SITE.me.id + '/ban', { permanent: true })).status === 400, '不能封网站管理员');
  await SITE('/api/admin/users/' + BAD.me.id + '/ban', { permanent: true, reason: '屡教不改' });
  r = await client()('/api/login', { username: BAD.me.username, password: 'pass1234' });
  ok(r.status === 403 && /永久/.test(r.error), '永久封号');
  r = await SITE('/api/admin/users/' + BAD.me.id + '/unban', {});
  const back = client();
  r = await back('/api/login', { username: BAD.me.username, password: 'pass1234' });
  ok(r.me, '解封后可以重新登录');

  console.log('网站管理员：跨办公室踢人 / 冻结 / 解散');
  await M.o('/voice/leave', { cid: M.cid });
  r = await M.o('/voice/join', { cid: M.cid });
  r = await SITE(`/api/admin/offices/${(await SITE('/api/admin/offices')).offices.find(x => x.slug === o.slug).id}/voice-kick`, { uid: M.me.id });
  ok(r.members && !r.members.length, '网站管理员把任意办公室里的人踢出语音');
  const oid = (await SITE('/api/admin/offices')).offices.find(x => x.slug === o.slug).id;
  r = await SITE(`/api/admin/offices/${oid}/remove`, { uid: M.me.id });
  ok(r.ok && (await M.o('')).status === 403, '网站管理员把人移出任意办公室');
  r = await SITE(`/api/admin/offices/${oid}/freeze`, { frozen: true, reason: '违规调查中' });
  let info = await OWN.o('');
  ok(info.office.frozen && info.office.frozen.reason === '违规调查中', '冻结办公室：成员看到冻结提示');
  r = await OWN.o('/settings', { name: 'x' }, 'PUT');
  ok(r.status === 423, '冻结期间不能修改');
  r = await OWN.o('/voice/join', { cid: OWN.cid });
  ok(r.status === 423, '冻结期间不能进语音');
  ok((await OUT('/api/join', { code })).status === 423, '冻结期间不能通过邀请加入');
  await SITE(`/api/admin/offices/${oid}/freeze`, { frozen: false });
  ok(!(await OWN.o('')).office.frozen, '解除冻结');
  r = await SITE(`/api/admin/offices/${oid}`, { confirm: '错误名字' }, 'DELETE');
  ok(r.status === 400, '解散需要输入办公室名称确认');
  r = await SITE(`/api/admin/offices/${oid}`, { confirm: '治理测试' + sfx, reason: '测试' }, 'DELETE');
  const gone = await OWN.ev.wait(m => m.type === 'removed');
  ok(r.ok && /解散/.test(gone.reason), '解散办公室：在线的人立即收到通知');
  ok((await OWN.o('')).status === 404, '办公室不存在了');
  if (REP) {
    r = await SITE('/api/admin/reports?status=all');
    ok(r.reports.find(x => x.id === reportId).office.name === '治理测试' + sfx, '举报记录保留（含办公室名）');
  }

  console.log('语音进出记录 / 操作日志');
  r = await SITE('/api/admin/voice-logs?user=' + encodeURIComponent(BAD.me.username));
  ok(r.logs.length >= 2 && r.logs.every(l => l.joined_at && l.left_at && l.ip !== undefined && !('audio' in l)) && r.retentionDays === 180, '只记录 谁/哪个办公室/加入和离开时间/IP，默认保留 180 天');
  ok(r.logs.some(l => l.leave_reason === 'kicked') && r.logs.some(l => l.leave_reason === 'banned'), '记录离开原因（被踢 / 封号）');
  ok((await OWN('/api/admin/voice-logs')).status === 403, '只有网站管理员能查询语音记录');
  r = await SITE('/api/admin/audit');
  const acts = r.logs.map(l => l.action);
  ok(['voice.kick', 'member.remove', 'member.unban', 'user.ban', 'user.unban', 'office.freeze', 'office.unfreeze', 'office.dissolve', ...(REP ? ['report.resolve', 'report.reject'] : [])].every(a => acts.includes(a)), '所有管理操作都写入操作日志');
  ok(r.logs.some(l => l.scope === 'office' && l.actor_name === OWN.me.username && l.action === 'member.remove' && l.target_name === BAD.me.username), '日志记录操作人、对象、办公室');
  [OWN, M].forEach(c => c.ev.close());
  console.log('\n全部通过 ✅');
  process.exit(0);
})().catch(e => { console.error('\n失败 ❌', e.message); process.exit(1); });
