// 办公室名称唯一 + 个人显示偏好测试：node test/names.js [baseUrl]   （请用全新的临时数据库启动服务）
// 另外会在 /tmp 下新建一个独立数据库，验证「历史重名数据」迁移（不依赖服务）
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const { ok, user } = require('./_lib');
(async () => {
  const sfx = String(Date.now()).slice(-6);
  const A = await user('na' + sfx), B = await user('nb' + sfx);
  console.log('办公室名称：创建');
  const base = '柠檬 Team ' + sfx;
  let r = await A('/api/offices', { name: '  ' + base + '  ', deskCount: 4 });
  ok(r.office && r.office.name === base, '创建时填写名称（首尾空格被去掉）');
  const slugA = r.office.slug;
  r = await B('/api/offices', { name: base, deskCount: 4 });
  ok(r.status === 409 && r.error === '该办公室名称已被使用', '其他人用完全相同的名称 → 「该办公室名称已被使用」');
  r = await B('/api/offices', { name: '柠檬  TEAM   ' + sfx, deskCount: 4 });
  ok(r.status === 409 && r.error === '该办公室名称已被使用', '大小写 / 多余空格不同也算重名');
  r = await B('/api/offices', { name: '柠檬 Ｔｅａｍ ' + sfx, deskCount: 4 });
  ok(r.status === 409, '全角字母也算重名');
  r = await B('/api/offices', { name: '运维 ' + sfx, deskCount: 2 });
  ok(r.office, '不重名的名称可以创建');
  const slugB = r.office.slug;
  r = await B('/api/offices', { name: '   ', deskCount: 2 });
  ok(r.status === 400, '空名称被拒绝');

  console.log('办公室名称：修改');
  r = await B(`/api/o/${slugB}/settings`, { name: base.toUpperCase() }, 'PUT');
  ok(r.status === 409 && r.error === '该办公室名称已被使用', '改名成别人已用的名称被拒绝');
  r = await A(`/api/o/${slugA}/settings`, { name: base.toLowerCase() }, 'PUT');
  ok(r.office && r.office.name === base.toLowerCase(), '改成自己当前名称的大小写变体可以');
  r = await A(`/api/o/${slugA}/settings`, { name: '新名字 ' + sfx }, 'PUT');
  ok(r.office && r.office.name === '新名字 ' + sfx, '创建人可以改名');
  r = await B('/api/offices', { name: base, deskCount: 4 });
  ok(r.office, '旧名称释放后别人可以使用');
  B.slug = slugA;
  const code = (await A(`/api/o/${slugA}`)).office.inviteCode;
  await B('/api/join', { code });
  r = await B(`/api/o/${slugA}/settings`, { name: '想改名 ' + sfx }, 'PUT');
  ok(r.status === 403, '普通成员不能改办公室名称');

  console.log('个人显示偏好');
  let me = (await A('/api/me')).me;
  ok(me.prefView === null && me.prefSkin === null, '默认跟随场景（没有个人偏好）');
  r = await A('/api/me/prefs', { view: 'front', skin: 'walnut' }, 'PUT');
  ok(r.me.prefView === 'front' && r.me.prefSkin === 'walnut', '保存个人视角和皮肤');
  me = (await A('/api/me')).me;
  ok(me.prefView === 'front' && me.prefSkin === 'walnut', '偏好存在服务器上，刷新后还在');
  const bme = (await B('/api/me')).me;
  ok(bme.prefView === null && bme.prefSkin === null, '只影响自己，其他成员不受影响');
  r = await A('/api/me/prefs', { view: 'top' }, 'PUT');
  ok(r.status === 400, '无效视角被拒绝');
  r = await A('/api/me/prefs', { view: 'desk' }, 'PUT');
  ok(r.me && r.me.prefView === 'desk', '可以保存「桌面」视角');
  r = await A('/api/me/prefs', { skin: 'nope' }, 'PUT');
  ok(r.status === 400, '无效皮肤被拒绝');
  r = await A('/api/me/prefs', { view: '', skin: '' }, 'PUT');
  ok(r.me.prefView === null && r.me.prefSkin === null, '可以恢复成「跟随场景」');

  console.log('中英双语');
  r = await A('/api/me/prefs', { lang: 'en' }, 'PUT');
  ok(r.me.prefLang === 'en', '保存界面语言（跟着账号走）');
  r = await A('/api/me/prefs', { lang: 'fr' }, 'PUT');
  ok(r.status === 400, '无效语言被拒绝');
  r = await A('/api/me/prefs', { lang: '' }, 'PUT');
  ok(r.me.prefLang === null, '可以恢复成「跟随浏览器」');
  const BASE = require('./_guard').base();
  const raw = async (headers) => {
    const res = await fetch(BASE + '/api/offices', { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: B.cookie, ...headers }, body: JSON.stringify({ name: base, deskCount: 4 }) });
    return { status: res.status, ...(await res.json()) };
  };
  r = await raw({ 'Accept-Language': 'en-US,en;q=0.9' });
  ok(r.status === 409 && r.error === 'This office name is already taken', '英文浏览器（Accept-Language: en）→ 英文错误信息');
  r = await raw({ 'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8' });
  ok(r.error === '该办公室名称已被使用', '中文浏览器 → 中文错误信息');
  r = await raw({ 'Accept-Language': 'zh-CN', cookie: B.cookie + '; lang=en' });
  ok(r.error === 'This office name is already taken', '界面手动切到 English（lang cookie）优先于浏览器语言');
  const un = await fetch(BASE + '/api/me/prefs', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'Accept-Language': 'en' }, body: '{}' }).then(x => x.json());
  ok(un.error === 'Please log in first', '未登录提示也会翻译');
  const I18N = require('../public/js/i18n.js');
  ok(I18N.translateFor('en', '要从 03 号工位换到 05 号吗？') === 'Move from desk 03 to desk 05?', '词典支持带占位符的句子');
  ok(I18N.translateFor('en', '龟背竹') === 'Monstera' && I18N.translateFor('en', '骚扰') === 'Harassment', '商品名、举报原因有英文');

  console.log('历史重名数据迁移');
  const f = `/tmp/lemon-names-mig-${sfx}.db`;
  const run = code => execFileSync(process.execPath, ['-e', code], { cwd: path.join(__dirname, '..'), env: { ...process.env, DB_FILE: f }, encoding: 'utf8' });
  run(`const db = require('./lib/db');
    db.exec('DROP INDEX idx_offices_name_key');
    const u = db.prepare("INSERT INTO users (username, password_hash, avatar) VALUES ('mig', 'x', 'a1')").run().lastInsertRowid;
    for (const n of ['重名办公室', ' 重名办公室 ', '重名办公室', 'ABC', 'abc', '一二三四五六七八九十一二三四五六七八九十一二三四'])
      db.prepare("INSERT INTO offices (slug, name, owner_id, invite_code) VALUES (?,?,?,?)").run(db.newSlug(), n, u, db.newInviteCode());`);
  const out = JSON.parse(run(`const db = require('./lib/db');
    console.log(JSON.stringify({ rows: db.prepare('SELECT name, name_key FROM offices ORDER BY id').all().map(r => r.name),
      idx: !!db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'idx_offices_name_key'").get() }));`));
  ok(out.idx, '重启后建立唯一索引');
  ok(JSON.stringify(out.rows) === JSON.stringify(['重名办公室', '重名办公室 (2)', '重名办公室 (3)', 'ABC', 'abc (2)', '一二三四五六七八九十一二三四五六七八九十一二三四']), '历史重名按创建顺序保留第一个，其余自动加 (2)(3)：' + out.rows.join(' / '));
  const dup = run(`const db = require('./lib/db'); try { db.prepare("INSERT INTO offices (slug, name, name_key, owner_id, invite_code) VALUES (?,?,?,?,?)").run(db.newSlug(), 'Abc', 'abc', 1, db.newInviteCode()); console.log('inserted'); } catch (e) { console.log('blocked'); }`).trim();
  ok(dup === 'blocked', '数据库层面也挡住重名（唯一索引）');
  for (const x of ['', '-wal', '-shm']) fs.rmSync(f + x, { force: true });
  console.log('\n全部通过 ✅');
})().catch(e => { console.error('\n❌', e.message); process.exit(1); });
