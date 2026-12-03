// v0.14 今日状态：校验（字数、一行、控制 / 不可见字符、emoji）；权限（旁观者只读）；改得太快；清除；
//   办公室设置「展示今日状态」开关（关掉后不下发、不能写、记操作日志）；实时推送；移出成员时删掉 TA 的；体验办公室
// node test/mood.js http://127.0.0.1:PORT （全新临时数据库）；设置 DB_FILE=<服务器用的数据库> 时额外测「过了零点自动作废」
const { ok, sleep, sse, user, office: mkOffice } = require('./_lib');
const mood = require('../lib/mood');
(async () => {
  const sfx = String(Date.now()).slice(-5);
  console.log('校验（lib/mood.js）');
  const bad = s => { try { mood.clean(s); return false; } catch (e) { return e.message; } };
  ok(mood.clean('  今天专注写代码   💻 ') === '今天专注写代码 💻', '首尾空白去掉，中间连续空白合成一个');
  ok(mood.clean('') === '' && mood.clean('   ') === '' && mood.clean(null) === '', '空 = 清除');
  ok(mood.clean('一二三四五六七八九十一二三四五六七八九十') === '一二三四五六七八九十一二三四五六七八九十', '正好 20 个字可以');
  ok(/最多 20 个字/.test(bad('一二三四五六七八九十一二三四五六七八九十一')), '21 个字不行');
  ok(mood.clean('👨‍💻👨‍💻👨‍💻👨‍💻👨‍💻👨‍💻👨‍💻👨‍💻👨‍💻👨‍💻🇨🇳🇨🇳🇨🇳🇨🇳🇨🇳👍🏽👍🏽👍🏽👍🏽é').length > 0, '组合 emoji / 国旗 / 肤色 / 带附加符号的字母各算一个字');
  ok(/只能写一行/.test(bad('第一行\n第二行')) && /只能写一行/.test(bad('a\rb')), '不能换行');
  for (const [s, m] of [['a\u200Bb', '零宽空格'], ['\u3164', '韩文填充符'], ['a\u202Eb', '从右到左覆盖'], ['a\u200Db', '字母之间的零宽连接符'], ['a\u0007', '控制字符'], ['a\u2028b', '行分隔符'], ['\uE000', '私用区字符'], ['\u2800\u2800', '盲文空白']])
    ok(/控制字符或不可见字符/.test(bad(s)), '拒绝' + m);
  ok(/一行文字/.test(bad(123)) && /一行文字/.test(bad({})), '不是字符串不行');
  ok(/最多 20 个字/.test(bad('x'.repeat(500))), '超长直接拒绝');

  const adm = await user('admin', 'admin123');
  const [A, B, C, V] = await Promise.all(['a', 'b', 'c', 'v'].map(n => user('md' + n + sfx)));
  const { slug } = await mkOffice(A, [B, C], { name: '状态测试' + sfx, deskCount: 6 });
  V.slug = slug;

  console.log('写 / 读 / 实时');
  let r = await A.o('/');
  ok(r.office.showMoods === true && Array.isArray(r.live.moods) && r.live.moods.length === 0, '默认开启，今天还没人写');
  const lb = await sse(B.cookie, `/api/o/${slug}/events`);
  ok((await lb.wait(m => m.type === 'hello')).moods.length === 0, 'hello 里带今日状态（空）');
  r = await A.o('/mood', { text: ' 今天专注写代码 💻 ' }, 'PUT');
  ok(r.status === 200 && r.text === '今天专注写代码 💻' && r.moods.length === 1 && r.moods[0].uid === A.me.id && r.moods[0].name === A.me.username, '成员写自己的（返回清理后的文字和全部列表）');
  const pm = await lb.wait(m => m.type === 'moods');
  ok(pm.moods.length === 1 && pm.moods[0].text === '今天专注写代码 💻', '办公室里其他人实时收到');
  r = await B.o('/mood', { text: '咖啡续命中 ☕' }, 'PUT');
  ok(r.moods.map(m => m.uid).join() === [A.me.id, B.me.id].join(), '按写的先后排');
  ok((await C.o('/')).live.moods.length === 2, '没工位的成员也能看到');
  ok((await C.o('/mood', { text: '没有工位也能写' }, 'PUT')).status === 200, '没工位的成员也能写');
  r = await A.o('/mood', { text: '第一行\n第二行' }, 'PUT'); ok(r.status === 400 && /只能写一行/.test(r.error), '服务器同样校验');
  await sleep(1050);
  r = await A.o('/mood', { text: '改一下' }, 'PUT'); ok(r.status === 200 && r.moods.find(m => m.uid === A.me.id).text === '改一下', '再写一次 = 覆盖自己的');
  r = await A.o('/mood', { text: '又改' }, 'PUT'); ok(r.status === 429 && /太快/.test(r.error), '一秒内连续改：429');
  await sleep(1050);
  r = await A.o('/mood', { text: '' }, 'PUT'); ok(r.status === 200 && r.text === '' && !r.moods.some(m => m.uid === A.me.id), '写空 = 清除自己的');
  ok((await lb.wait(m => m.type === 'moods' && m.moods.length === 2 && !m.moods.some(x => x.uid === A.me.id))), '清除也实时推送');
  lb.close();

  console.log('旁观者只读');
  ok((await V.o('/mood', { text: 'hi' }, 'PUT')).status === 403, '非成员不能写');
  await A.o('/settings', { scenePublic: true }, 'PUT');
  r = await V.o('/'); ok(r.office.role === 'viewer' && r.live.moods.length === 2, '场景公开：旁观者能看到');
  ok((await V.o('/mood', { text: 'hi' }, 'PUT')).status === 403, '旁观者不能写');
  await A.o('/settings', { scenePublic: false }, 'PUT');

  console.log('设置开关');
  ok((await B.o('/settings', { showMoods: false }, 'PUT')).status === 403, '普通成员不能改开关');
  const la = await sse(C.cookie, `/api/o/${slug}/events`); await la.wait(m => m.type === 'hello');
  r = await A.o('/settings', { showMoods: false }, 'PUT');
  ok(r.office && r.office.showMoods === false, '管理员关掉「展示今日状态」');
  ok(await la.wait(m => m.type === 'office'), '成员实时收到办公室变化（重新加载）');
  la.close();
  r = await B.o('/'); ok(r.office.showMoods === false && r.live.moods.length === 0, '关掉后不下发');
  const lc = await sse(B.cookie, `/api/o/${slug}/events`); ok((await lc.wait(m => m.type === 'hello')).moods.length === 0, '关掉后 hello 里也是空的'); lc.close();
  r = await B.o('/mood', { text: '还能写吗' }, 'PUT'); ok(r.status === 403 && /没有开启/.test(r.error), '关掉后不能写');
  let logs = (await A.o('/audit')).logs;
  ok(logs.some(l => /关闭「展示今日状态」/.test(l.detail || '')), '操作日志：关闭');
  r = await A.o('/settings', { showMoods: true }, 'PUT');
  ok(r.office.showMoods === true && (await B.o('/')).live.moods.length === 2, '重新打开：今天写过的还在');
  logs = (await A.o('/audit')).logs;
  ok(logs.some(l => /开启「展示今日状态」/.test(l.detail || '')), '操作日志：开启');
  const n0 = logs.length; await A.o('/settings', { showMoods: true }, 'PUT');
  ok((await A.o('/audit')).logs.length === n0, '没变化不记日志');

  console.log('移出成员');
  r = await A.o('/members/' + C.me.id, { ban: false }, 'DELETE');
  ok(r.status === 200 && !(await A.o('/')).live.moods.some(m => m.uid === C.me.id), '移出后 TA 的今日状态一起删掉');
  ok((await C('/api/join', { code: (await A.o('')).office.inviteCode })).office && !(await A.o('/')).live.moods.some(m => m.uid === C.me.id), '再加入也不会恢复');

  if (process.env.DB_FILE) {
    console.log('过了零点');
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(process.env.DB_FILE);
    db.prepare("UPDATE office_moods SET day = '2000-01-01' WHERE user_id = ?").run(B.me.id);
    db.close();
    r = await A.o('/');
    ok(!r.live.moods.some(m => m.uid === B.me.id) && r.live.moods.length === 0, '不是今天写的不再显示');
    await sleep(1050);
    r = await B.o('/mood', { text: '新的一天' }, 'PUT'); ok(r.status === 200 && r.moods.length === 1, '新的一天可以重新写');
  }

  console.log('体验办公室');
  const T = await user('mdt' + sfx); T.slug = 'trial';
  r = await T.o('/');
  ok(r.status === 200 && r.office.showMoods === true && r.live.moods.length >= 2 && r.live.moods.every(m => m.npc && m.text), '示例同事有示例状态');
  const npcs = r.live.moods.length;
  r = await T.o('/mood', { text: '第一天来体验 👋' }, 'PUT');
  ok(r.status === 200 && r.moods.length === npcs + 1 && r.moods.some(m => m.uid === T.me.id && m.text === '第一天来体验 👋'), '新人可以写自己的');
  ok((await T.o('/')).live.moods.some(m => m.uid === T.me.id), '刷新后还在');
  ok((await T.o('/mood', { text: 'a\u200Bb' }, 'PUT')).status === 400, '体验办公室同样校验');
  r = await T.o('/mood', { text: '' }, 'PUT'); ok(r.moods.length === npcs, '可以清除');
  await sleep(50);
  console.log('\nmood 全部通过');
})().catch(e => { console.error('✗', e.message); process.exit(1); });
