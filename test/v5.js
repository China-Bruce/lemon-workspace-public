// v0.05：昵称（修改昵称 + 「显示昵称」开关）：node test/v5.js [baseUrl]   （请用全新的临时数据库启动服务）
// 举报：服务器用 REPORTS_ENABLED=1 启动时测举报和后台显示字段；默认（举报关闭）只确认举报接口返回 403
const { ok, client, user, office } = require('./_lib');
(async () => {
  const sfx = Math.random().toString(36).slice(2, 6);
  const A = await user('nka' + sfx), B = await user('nkb' + sfx), C = await user('Bob' + sfx);
  const ADM = client();
  let r = await ADM('/api/login', { username: 'admin', password: 'admin123' });
  if (r.status !== 200) r = await ADM('/api/register', { username: 'admin', password: 'admin123', avatar: 'a7', agree: true, email: 'admin' + sfx + '@example.com' });
  const nk = (c, body) => c('/api/me/nick', body, 'PUT');

  console.log('版本号');
  { const pv = require('../package.json').version, [a, b, c] = pv.split('.').map(Number), want = a === 0 && b === 0 ? 'v0.' + String(c).padStart(2, '0') : 'v' + pv;
    const site = await ADM('/api/site'), me = await A('/api/me');
    ok(site.version === want && me.version === want, `/api/site 与 /api/me 返回版本 ${site.version}（package.json ${pv}）`); }

  console.log('默认状态');
  ok(A.me.nickname === null && A.me.showNick === false && A.me.nick === null, '新用户没有昵称、开关默认关闭');

  console.log('格式校验');
  r = await nk(A, { nickname: '柠檬 小A' });
  ok(r.me && r.me.nickname === '柠檬 小A' && r.me.nick === null, '可以设置昵称（中间可以有空格）；开关关闭时 nick 为空');
  r = await nk(A, { nickname: '  a   b  ' });
  ok(r.me && r.me.nickname === 'a b', '首尾空格去掉、中间连续空格合并');
  ok((await nk(A, { nickname: 'x'.repeat(17) })).status === 400, '17 个字符被拒绝');
  r = await nk(A, { nickname: '一二三四五六七八九十一二三四五六' });
  ok(r.me && r.me.nickname.length === 16, '16 个汉字可以');
  ok((await nk(A, { nickname: 'bad<b>' })).status === 400, '特殊符号被拒绝');
  r = await nk(A, { nickname: 'ab\u200bcd' });
  ok(r.status === 400 && /控制字符|不可见/.test(r.error), '零宽字符被拒绝：' + r.error);
  ok((await nk(A, { nickname: 'ab\ncd' })).status === 400, '换行等控制字符被拒绝');
  ok((await nk(A, { nickname: 123 })).status === 400, '非字符串被拒绝');

  console.log('不能冒充别人的用户名');
  r = await nk(B, { nickname: 'ＡDMIN' });
  ok(r.status === 400 && /管理员/.test(r.error), '全角 / 大小写变体的管理员用户名被拒绝：' + r.error);
  r = await nk(B, { nickname: ('bob' + sfx).toUpperCase() });
  ok(r.status === 400 && /其他用户/.test(r.error), '和其他用户的用户名（忽略大小写）相同被拒绝');
  r = await nk(B, { nickname: 'b o b' + sfx });
  ok(r.status === 400, '插空格冒充也被拒绝');
  r = await nk(B, { nickname: ('NKB' + sfx) });
  ok(r.me && r.me.nickname === 'NKB' + sfx, '可以用自己的用户名（大小写不同）当昵称');
  r = await nk(C, { nickname: '同名昵称' });
  const r2 = await nk(B, { nickname: '同名昵称' });
  ok(r.me && r2.me, '昵称之间可以重复');
  r = await client()('/api/register', { username: '同名昵称', password: 'secret123', avatar: 'a2', agree: true, email: 'x' + sfx + '@example.com' });
  ok(r.status >= 400 && /已被占用/.test(r.error), '注册的用户名不能和已有昵称相同（防止反向冒充）');

  console.log('显示昵称开关');
  const { slug } = await office(A, [B, C], { name: '昵称测试' + sfx });
  await A.o('/desks/1/claim', {}); await B.o('/desks/2/claim', {});
  let d = await B.o('');
  let da = d.desks.find(x => x.user && x.user.id === A.me.id);
  ok(da.user.username === 'nka' + sfx && !da.user.nick, '开关关闭：同事看到的是用户名');
  r = await nk(A, { show: true });
  ok(r.me.showNick === true && r.me.nick === '一二三四五六七八九十一二三四五六', '打开开关后 me.nick 为昵称');
  d = await B.o('');
  da = d.desks.find(x => x.user && x.user.id === A.me.id);
  ok(da.user.nick === '一二三四五六七八九十一二三四五六' && da.user.username === 'nka' + sfx, '工位数据：带 nick，username 不变');
  const g = await B.o('/gantt');
  ok(g.rows.find(x => x.user.id === A.me.id).user.nick === da.user.nick, '甘特图行带 nick');
  const m = await A.o('/members');
  ok(m.members.find(x => x.id === A.me.id).nick === da.user.nick && m.members.find(x => x.id === B.me.id).nick === null, '成员列表带 nick（B 没打开开关 → null）');
  r = await nk(C, { nickname: '', show: true });
  ok(r.me.nickname === null && r.me.showNick === true && r.me.nick === null, '开关打开但昵称为空 → 仍显示用户名');

  console.log('登录 / 管理员判断仍然按用户名');
  r = await client()('/api/login', { username: 'nka' + sfx, password: 'pass1234' });
  ok(r.me && r.me.username === 'nka' + sfx, '用用户名登录');
  r = await client()('/api/login', { username: '一二三四五六七八九十一二三四五六', password: 'pass1234' });
  ok(r.status !== 200, '不能用昵称登录');

  // 举报功能默认关闭（REPORTS_ENABLED 没设）时只确认接口已关闭；开着时测后台显示字段
  if ((await client()('/api/site')).reportsEnabled) {
    console.log('举报 / 后台显示「昵称（@用户名）」所需字段');
    r = await B.o('/reports', { targetId: A.me.id, reason: 'abuse', detail: 'v5' });
    ok(r.status === 200, '举报成功');
    r = await ADM('/api/admin/reports');
    const rp = r.reports.find(x => x.target.id === A.me.id);
    ok(rp && rp.target.username === 'nka' + sfx && rp.target.nick === da.user.nick, '后台举报：target 同时有 username 和 nick');
  } else {
    console.log('举报（功能已关闭）');
    r = await B.o('/reports', { targetId: A.me.id, reason: 'abuse', detail: 'v5' });
    ok(r.status === 403 && r.code === 'reports_disabled', '举报关闭：接口返回 403 reports_disabled');
  }
  r = await ADM('/api/admin/users?q=' + encodeURIComponent('一二三四'));
  ok(r.users && r.users.some(x => x.id === A.me.id && x.nick === da.user.nick), '后台用户搜索可以按昵称搜');

  console.log('操作日志 + 每天 5 次');
  r = await ADM('/api/admin/audit?q=' + encodeURIComponent('nka' + sfx));
  const logs = (r.logs || []).filter(l => l.action.startsWith('user.nick') && l.actor_name === 'nka' + sfx);
  ok(logs.length >= 2 && logs.some(l => /昵称：/.test(l.detail)) && logs.some(l => /显示昵称/.test(l.detail)), '修改昵称、切换开关都写入操作日志');
  ok(logs[0].actor_nick === da.user.nick && logs[0].scope === 'user', '日志带 actor_nick，scope=user');
  const D = await user('nkd' + sfx);
  for (let i = 1; i <= 5; i++) { r = await nk(D, { nickname: 'n' + i }); if (!r.me) break; }
  ok(r.me && r.me.nickname === 'n5', '24 小时内改 5 次都可以');
  r = await nk(D, { nickname: 'n6' });
  ok(r.status === 429 && /5 次/.test(r.error), '第 6 次 → 429：' + r.error);
  r = await nk(D, { show: true });
  ok(r.me && r.me.showNick, '超过次数后仍然可以切换显示开关');
  r = await nk(D, { nickname: 'n5' });
  ok(r.me, '保存和当前相同的昵称不算修改');
  console.log('\nv0.05 昵称测试全部通过');
})().catch(e => { console.error('✗', e.message); process.exit(1); });
