// v0.26 办公室聊天：校验（长度 / 一行 / 控制 & 不可见字符 / emoji）、权限（只有成员；旁观者、陌生人不行；体验办公室只读示例）、
//   限流、实时推送只给成员（旁观者的连接收不到）、办公室之间隔离、历史条数上限、HTML 原样存（页面按纯文本显示）、冻结时不能发
// node test/chat.js http://127.0.0.1:PORT （全新临时数据库）
const { ok, sleep, sse, user, office: mkOffice } = require('./_lib');
const chat = require('../lib/chat');
(async () => {
  const sfx = String(Date.now()).slice(-5);
  console.log('校验（lib/chat.js）');
  const bad = s => { try { chat.clean(s); return false; } catch (e) { return e.status === 400; } };
  ok(chat.clean('  你好   世界 ') === '你好 世界', '首尾空格去掉、中间连续空格合成一个');
  ok(chat.clean('<b>x</b> & "q"') === '<b>x</b> & "q"', '符号原样保留（页面按纯文本显示，不解析 HTML）');
  ok(chat.clean('👨‍💻 开工') === '👨‍💻 开工', '组合 emoji 可以发');
  ok(bad('') && bad('   ') && bad(null) && bad(12), '空消息 / 不是文字 → 拒绝');
  ok(bad('a\nb') && bad('a\rb'), '只能一行');
  ok(bad('a\u0000b') && bad('a\u200Bb') && bad('a\u202Eb') && bad('\u3164'), '控制 / 零宽 / 方向控制 / 占位字符 → 拒绝');
  ok(chat.clean('字'.repeat(200)).length === 200 && bad('字'.repeat(201)), '最多 200 个字');
  ok(chat.clean('😀'.repeat(200)) && bad('😀'.repeat(201)), 'emoji 按「看起来的字」算：200 个可以、201 个不行');

  const A = await user('cha' + sfx), B = await user('chb' + sfx), C = await user('chc' + sfx), D = await user('chd' + sfx), V = await user('chv' + sfx);
  const { slug } = await mkOffice(A, [B, C], { name: '聊天室甲' + sfx });
  const o2 = await mkOffice(D, [], { name: '聊天室乙' + sfx });

  console.log('收发 + 权限');
  let r = await A.o('/chat'); ok(r.status === 200 && Array.isArray(r.messages) && r.messages.length === 0 && r.max === 200, '新办公室：没有消息');
  const sa = await sse(A.cookie, `/api/o/${slug}/events`), sb = await sse(B.cookie, `/api/o/${slug}/events`), sd = await sse(D.cookie, `/api/o/${o2.slug}/events`);
  await sa.wait(m => m.type === 'hello'); await sb.wait(m => m.type === 'hello'); await sd.wait(m => m.type === 'hello');
  r = await A.o('/chat', { text: '大家早 <script>alert(1)</script>' });
  ok(r.status === 200 && r.message.text === '大家早 <script>alert(1)</script>' && r.message.uid === A.me.id && r.message.name && r.message.at > 0, 'A 发一条（HTML 原样存）');
  const got = await sb.wait(m => m.type === 'chat'); ok(got.msg.id === r.message.id && got.msg.text === r.message.text && got.msg.uid === A.me.id, 'B 实时收到');
  ok(sa.msgs.some(m => m.type === 'chat' && m.msg.id === r.message.id), '发的人自己也从实时通道收到（页面按 id 去重）');
  await sleep(30);
  ok(!sd.msgs.some(m => m.type === 'chat'), '别的办公室收不到');
  ok((await C.o('/chat')).messages.length === 1 && (await C.o('/chat')).messages[0].text.includes('<script>'), 'C（成员）取到历史');
  ok((await D.o('/chat')).messages.length === 0, '别的办公室的历史互不相通');
  const X = await user('chy' + sfx); X.slug = slug;
  r = await X.o('/chat', { text: '我不是成员' }); ok(r.status === 403 && /成员/.test(r.error), '非成员不能发（403）');
  ok((await X.o('/chat')).status === 403, '非成员不能看（403）');
  const anon = require('./_lib').client(); anon.slug = slug; ok((await anon.o('/chat')).status === 401, '没登录 → 401');
  r = await A.o('/chat', {}); ok(r.status === 400, '没有 text → 400');
  r = await A.o('/chat', { text: '字'.repeat(201) }); ok(r.status === 400 && /200/.test(r.error), '超长 → 400');
  r = await A.o('/chat', { text: 'x' }); ok(r.status === 429 && /太快/.test(r.error), '连发太快 → 429');
  await sleep(750);
  r = await B.o('/chat', { text: 'B 回复' }); ok(r.status === 200 && r.message.uid === B.me.id, 'B 也能发');
  ok((await A.o('/chat')).messages.map(m => m.text).join('|').endsWith('B 回复') && (await A.o('/chat')).messages.length === 2, '历史按时间顺序（旧的在前）');

  console.log('旁观者');
  await A.o('/settings', { scenePublic: true }, 'PUT');
  V.slug = slug;
  ok((await V.o('/')).office.role === 'viewer', 'V 是旁观者');
  ok((await V.o('/chat')).status === 403 && (await V.o('/chat', { text: 'hi' })).status === 403, '旁观者不能看也不能发');
  const sv = await sse(V.cookie, `/api/o/${slug}/events`); await sv.wait(m => m.type === 'hello');
  await sleep(750); await A.o('/chat', { text: '旁观者看不到这条' });
  await sb.wait(m => m.type === 'chat' && m.msg.text === '旁观者看不到这条'); await sleep(50);
  ok(!sv.msgs.some(m => m.type === 'chat'), '实时消息只推给成员（旁观者的连接收不到）');
  sv.close();

  console.log('冻结 / 移出');
  // 移出成员后不能再发 / 看
  r = await A.o('/members/' + C.me.id, { ban: false }, 'DELETE'); ok(r.status === 200, 'A 把 C 移出办公室');
  ok((await C.o('/chat')).status === 403 && (await C.o('/chat', { text: 'x' })).status === 403, '被移出的人不能看也不能发');

  console.log('条数上限');
  if (process.env.DB_FILE) {
    const { DatabaseSync } = require('node:sqlite');
    const d = new DatabaseSync(process.env.DB_FILE);
    const oid = d.prepare('SELECT id FROM offices WHERE slug = ?').get(slug).id;
    const ins = d.prepare('INSERT INTO office_chat (office_id, user_id, text, created_at) VALUES (?,?,?,?)');
    for (let i = 0; i < 310; i++) ins.run(oid, A.me.id, '灌水 ' + i, Date.now());
    d.close();
    await sleep(750);
    r = await A.o('/chat', { text: '触发清理' }); ok(r.status === 200, '继续发');
    const d2 = new DatabaseSync(process.env.DB_FILE);
    const n = d2.prepare('SELECT COUNT(*) AS n FROM office_chat WHERE office_id = ?').get(oid).n; d2.close();
    ok(n === chat.KEEP, `只留最近 ${chat.KEEP} 条（现在 ${n} 条）`);
    r = await A.o('/chat'); ok(r.messages.length === chat.PAGE && r.messages[r.messages.length - 1].text === '触发清理', `一次最多取 ${chat.PAGE} 条，最新的在最后`);
    const first = r.messages[0].id; r = await A.o('/chat?before=' + first + '&limit=20');
    ok(r.messages.length === 20 && r.messages.every(m => m.id < first), '往前翻更早的记录');
  } else console.log('  - 未设置 DB_FILE，跳过条数上限');

  console.log('冻结');
  const SITE = await user('admin', 'admin123'), oid2 = (await SITE('/api/admin/offices')).offices.find(x => x.slug === slug).id;
  r = await SITE(`/api/admin/offices/${oid2}/freeze`, { frozen: true, reason: '测试' }); ok(r.ok, '管理员冻结办公室');
  await sleep(750); r = await B.o('/chat', { text: '冻结中' }); ok(r.status === 423, '办公室被冻结：不能发（423）');
  ok((await B.o('/chat')).status === 200, '冻结时还能看');
  await SITE(`/api/admin/offices/${oid2}/freeze`, { frozen: false });
  await sleep(750); ok((await B.o('/chat', { text: '解冻了' })).status === 200, '解冻后又能发');

  console.log('体验办公室');
  const T = await user('cht' + sfx); T.slug = 'trial';
  r = await T.o('/chat');
  ok(r.status === 200 && r.trial === true && r.messages.length >= 3 && r.messages.every(m => m.npc && m.text && m.name && m.id < 0), '示例对话（示例同事说的）');
  r = await T.o('/chat', { text: '我想说话' }); ok(r.status === 403 && r.code === 'trial', '体验办公室不能发（和其他写操作一样 403）');
  ok(chat.trialSamples([], 'zh').length === 0, '没有示例同事时没有示例对话');
  ok(chat.trialSamples([{ id: 1, name: 'A' }], 'en').every(m => /[A-Za-z]/.test(m.text)), '英文界面给英文示例');
  [sa, sb, sd].forEach(s => s.close());
  console.log('\nchat 全部通过');
})().catch(e => { console.error('✗', e.message); process.exit(1); });
