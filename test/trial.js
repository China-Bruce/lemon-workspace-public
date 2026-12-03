// v0.08：体验办公室 —— 新人注册后先坐在一间「体验办公室」里；网站管理员在后台设置人数（工位数）/ 场景 / 皮肤 / 示例同事 / 物品 / 设施
// 用法：node test/trial.js http://127.0.0.1:PORT（全新数据库）
const { ok, client, user, office, sse, sleep, BASE } = require('./_lib');
(async () => {
  const sfx = Math.random().toString(36).slice(2, 6);
  const ADM = client();
  let r = await ADM('/api/register', { username: 'admin', password: 'admin123', avatar: 'a7', agree: true, email: 'admin' + sfx + '@example.com' });
  if (r.status !== 200) r = await ADM('/api/login', { username: 'admin', password: 'admin123' });
  ADM.me = r.me;

  console.log('默认模板（第一次启动自动写入）');
  r = await ADM('/api/admin/trial');
  const T0 = r.template, O = r.options;
  ok(T0.enabled === true && T0.seats === 8 && T0.sceneId === 'n8-studio' && T0.coworkers === null && T0.items.length > 0 && T0.facilities.length > 0, '默认：开启、8 人、n8-studio、示例同事自动');
  ok(T0.name.zh === '体验办公室' && T0.name.en === 'Trial Office' && T0.welcome.zh && T0.welcome.en, '名称 / 欢迎语中英文都有');
  ok(JSON.stringify(O.seats) === JSON.stringify([1, 2, 3, 4, 5, 6, 7, 8, 12]), '人数选项 = 有布局的工位数：' + O.seats.join('/'));
  ok(O.scenes.length === 34 && O.scenes.filter(s => s.seats === 12).length === 8 && O.scenes.filter(s => s.seats === 8).length === 12 && O.scenes.every(s => s.style && s.styleName && typeof s.wide === 'boolean') && O.skins.length === 8 && O.items.every(i => i.category !== 'facility' && i.category !== 'music') && O.facilities.length === 10 && O.facilities.some(f => f.slug === 'f_foosball'), '选项：34 个场景（带人数 / 风格 / 窄宽桌）、8 种皮肤、个人物品、10 种设施（含桌上足球机）');
  ok(O.auto[8] === 5 && O.auto[12] === 7 && O.auto[4] === 2 && O.auto[1] === 0, '自动示例同事：约六成工位（8 人 → 5，12 人 → 7，4 人 → 2，1 人 → 0）');

  console.log('只有网站管理员能看 / 改');
  const someone = await user('路人' + sfx);
  ok((await someone('/api/admin/trial')).status === 403 && (await someone('/api/admin/trial', { seats: 4 }, 'PUT')).status === 403, '普通用户 403');

  console.log('新人：没有办公室 → 体验办公室');
  const nb = await user('新人' + sfx);
  r = await nb('/api/me');
  ok(r.trial === true && r.offices.length === 0, '/api/me 带 trial: true，offices 为空');
  let s = await nb('/api/o/trial/');
  ok(s.office.trial && s.office.slug === 'trial' && s.office.id === 0 && s.office.role === 'trial' && s.deskCount === 8 && s.desks.length === 8, '体验办公室：8 个工位');
  const npcs = s.desks.filter(d => d.user && d.user.npc);
  ok(npcs.length === 5 && npcs.every(d => d.user.id < 0 && d.decor.length > 0) && s.office.trial.npcs.length === 5, '5 位示例同事（id 为负数），桌上都摆了物品');
  ok(s.desks[0].user.id === nb.me.id && s.me.deskId === 1, '新人坐在 1 号工位');
  ok(Object.keys(s.office.facilities).sort().join() === 'bookshelf,meeting,plant,sofa,water,whiteboard', '设施按模板摆好');
  ok(s.voice.length === 0 && s.live.online.includes(nb.me.id) && Number.isFinite(s.live.site), '没有语音；在线名单是本机演示');
  ok((await nb('/api/o/trial/members')).members.length === 6, '成员列表：示例同事 + 自己');
  const g = await nb('/api/o/trial/gantt');
  ok(g.rows.length === 6 && g.rows.slice(1).every(x => x.user.npc && x.tasks.length === 2) && g.rows[0].tasks.length === 0, '甘特图：示例同事各有 2 条计划');
  const ge = await (async () => { const x = await fetch(BASE + '/api/o/trial/gantt', { headers: { cookie: nb.cookie, 'accept-language': 'en' } }); return x.json(); })();
  ok(ge.rows[1].tasks[0].title === 'Spec review', '英文界面：示例计划是英文');

  console.log('能做的：走动 / 状态（只回给自己）、兑换个人装饰（真的记在账号上）');
  r = await nb('/api/o/trial/activity', { type: 'sofa' });
  ok(r.activity && r.activity.type === 'sofa' && r.now, '去沙发：可以');
  r = await nb('/api/o/trial/activity', { type: 'coffee', from: { spot: 'sofa' } });
  ok(r.activity.from.spot === 'sofa', '从沙发出发去咖啡机');
  ok((await nb('/api/o/trial/activity', { type: 'fly' })).status === 400, '不支持的活动 400');
  ok((await nb('/api/o/trial/status', { status: 'focus' })).status === 'focus', '设状态：可以');
  const shop = (await nb('/api/o/trial/shop')).items;
  const cactus = shop.find(i => i.slug === 'cactus'), sofa = shop.find(i => i.slug === 'f_sofa'), coffee = shop.find(i => i.slug === 'f_coffee_pro');
  ok(sofa.owned && !coffee.owned && shop.filter(i => i.category === 'facility').every(i => !i.mine), '商店：模板里的设施显示「已有」');
  r = await nb('/api/o/trial/shop/buy', { itemId: cactus.id });
  ok(r.me && r.me.points === nb.me.points - cactus.price, '兑换仙人掌：扣积分');
  r = await nb('/api/o/trial/shop/buy', { itemId: coffee.id });
  ok(r.status === 403 && /公共设施/.test(r.error), '公共设施不能在体验办公室买：' + r.error);
  s = await nb('/api/o/trial/');
  ok(s.desks[0].decor.some(d => d.slug === 'cactus'), '我的工位上摆着仙人掌');

  console.log('不能做的：一律 403（中英文）');
  for (const [p, b] of [['/desks/2/claim', {}], ['/desks/release', {}], ['/wave', { to: -1 }], ['/voice/join', {}], ['/settings', { name: 'x' }], ['/reports', { userId: -1, reason: 'x' }], ['/music', null]]) {
    const x = await nb('/api/o/trial' + p, b || undefined);
    ok(x.status === 403 && x.code === 'trial', `${p} → 403`);
  }
  const en = await (await fetch(BASE + '/api/o/trial/wave', { method: 'POST', headers: { cookie: nb.cookie, 'accept-language': 'en', 'content-type': 'application/json' }, body: '{}' })).json();
  ok(/trial office/i.test(en.error), '英文提示：' + en.error);
  ok((await nb('/api/tasks', { office: 'trial', title: 'x', start: '10:00', end: '11:00', date: s.today })).status === 403, '不能把计划写到体验办公室');
  ok((await client()('/api/o/trial/')).status === 401, '没登录 401');

  console.log('v0.20 在场通道：坐在体验办公室里的真人计入全站在线（每人只算一次，示例同事不算），只下发数字');
  await sleep(4500); // 前面测试组断开的实时连接还在 4 秒宽限里，等它们落地，人数稳定了再数
  const base = (await nb('/api/o/trial/')).live.site;
  const st = await sse(nb.cookie, '/api/o/trial/events');
  const h1 = await st.wait(m => m.type === 'hello');
  ok(st.status === 200 && h1.site === base + 1, `连上后全站在线 +1：${base} → ${h1.site}`);
  ok(!('online' in h1) && !('activities' in h1) && !('statuses' in h1) && !('voice' in h1) && !h1.cid, 'hello 只有人数，没有任何办公室数据 / 别人的身份');
  ok((await nb('/api/o/trial/')).live.site === base + 1, '体验办公室接口的 live.site 也算上自己');
  let on = await ADM('/api/admin/trial/online');
  ok(on.users.length === 1 && on.users[0].id === nb.me.id && on.users[0].since > 0 && on.users[0].offices === 0 && on.users.every(u => u.id > 0), '后台「现在在里面」：只有这位新人（不含示例同事）');
  ok((await nb('/api/admin/trial/online')).status === 403 && (await client()('/api/admin/trial/online')).status === 403, '普通用户 / 没登录：403');
  const st2 = await sse(nb.cookie, '/api/o/trial/events');
  ok((await st2.wait(m => m.type === 'hello')).site === base + 1 && (await ADM('/api/admin/trial/online')).users.length === 1, '同一个人再开一个页面：还是只算一次');
  console.log('网站管理员（已有自己的办公室）也能进体验办公室：只读，同样计入');
  const own = await ADM('/api/offices', { name: '管理员的办公室' + sfx, deskCount: 4 });
  ok(own.office, '管理员有了自己的办公室');
  const as = await ADM('/api/o/trial/');
  ok(as.office.trial && as.office.role === 'trial' && as.config.trialEnabled === true && as.offices.some(o => o.slug === own.office.slug), '管理员打开 /api/o/trial：体验办公室（自己的办公室列表照常）');
  ok((await ADM('/api/o/trial/desks/2/claim', {})).status === 403 && (await ADM('/api/o/trial/settings', { name: 'x' })).status === 403, '管理员在里面也只能看：写操作 403');
  ADM.slug = own.office.slug;
  ok((await ADM.o('')).config.trialEnabled === true, '普通办公室的 config 带 trialEnabled（下拉菜单据此显示入口）');
  const sa = await sse(ADM.cookie, '/api/o/trial/events');
  await sa.wait(m => m.type === 'hello');
  ok((await st.wait(m => m.type === 'site' && m.online === base + 2, 3000)).online === base + 2, '管理员进来：里面的人收到 site 推送（+1）');
  on = await ADM('/api/admin/trial/online');
  ok(on.users.length === 2 && on.users.some(u => u.id === ADM.me.id && u.offices >= 1), '后台名单：新人 + 管理员（标出有几个办公室）');
  st.close(); st2.close(); const tc = Date.now();
  await sleep(300);
  ok((await ADM('/api/admin/trial/online')).users.length === 1, '新人关掉页面：马上从后台名单里消失');
  const down = await sa.wait(m => m.type === 'site' && m.online === base + 1 && m.now > tc, 7000);
  ok(down.now - tc >= 3500, `全站人数在 4 秒宽限后减回（${down.now - tc}ms）`);
  sa.close(); await sleep(200);
  ok((await ADM('/api/admin/trial/online')).users.length === 0, '都走了：名单为空');
  const dis = await ADM('/api/admin/offices/' + (await ADM('/api/admin/offices')).offices.find(o => o.slug === own.office.slug).id, { confirm: own.office.name }, 'DELETE');
  ok(dis.ok, '（清理：解散测试用的管理员办公室）' + (dis.error || ''));

  console.log('不出现在任何列表里');
  const all = await nb('/api/offices/all');
  ok(!all.offices.some(o => o.slug === 'trial' || o.id === 0), '「所有办公室」里没有它');
  const ao = await ADM('/api/admin/offices');
  ok(!(ao.offices || []).some(o => o.slug === 'trial'), '后台办公室列表里没有它');

  console.log('后台修改：人数 → 场景按人数筛选；保存后立刻生效');
  ok((await ADM('/api/admin/trial', { ...T0, seats: 10 }, 'PUT')).status === 400, '10 人（没有这个布局）被拒绝');
  ok((await ADM('/api/admin/trial', { ...T0, seats: 12, sceneId: 'n8-studio' }, 'PUT')).status === 400, '12 人配 8 人场景被拒绝');
  ok((await ADM('/api/admin/trial', { ...T0, seats: 4, sceneId: 'n4-garden', coworkers: 4 }, 'PUT')).status === 400, '4 人间示例同事最多 3 位');
  ok((await ADM('/api/admin/trial', { ...T0, items: ['nope'] }, 'PUT')).status === 400 && (await ADM('/api/admin/trial', { ...T0, facilities: ['f_rocket'] }, 'PUT')).status === 400, '不存在的物品 / 设施被拒绝');
  ok((await ADM('/api/admin/trial', { ...T0, skin: 'neon' }, 'PUT')).status === 400, '不存在的皮肤被拒绝');
  const sc12 = O.scenes.find(x => x.id === 'f12w-walnut');
  r = await ADM('/api/admin/trial', { ...T0, seats: 12, sceneId: sc12.id, skin: 'green', coworkers: 3, items: ['tulip', 'pet_cat'], facilities: ['f_coffee_pro', 'f_sofa'], name: { zh: '新人体验间', en: 'Starter Room' } }, 'PUT');
  ok(r.template && r.template.seats === 12 && r.template.sceneId === 'f12w-walnut' && r.template.skin === 'green' && r.template.coworkers === 3, '保存：12 人 · f12w-walnut · 皮肤 green · 3 位示例同事');
  s = await nb('/api/o/trial/');
  ok(s.deskCount === 12 && s.office.sceneId === 'f12w-walnut' && s.office.skin === 'green' && s.office.name === '新人体验间' && s.desks.filter(d => d.user && d.user.npc).length === 3, '新人这边立刻变成新的布置');
  ok(Object.keys(s.office.facilities).sort().join() === 'coffee_pro,sofa' && s.desks.filter(d => d.user && d.user.npc).every(d => d.decor.every(x => ['tulip', 'pet_cat'].includes(x.slug))), '物品 / 设施按新模板');
  const enS = await (await fetch(BASE + '/api/o/trial/', { headers: { cookie: nb.cookie, 'accept-language': 'en' } })).json();
  ok(enS.office.name === 'Starter Room', '英文名称');
  const audit = await ADM('/api/admin/audit?scope=site');
  ok(JSON.stringify(audit).includes('site.trial'), '审计日志记了一笔');
  ok((await ADM('/api/admin/trial', { ...T0, coworkers: 0 }, 'PUT')).template.coworkers === 0 && (await nb('/api/o/trial/')).desks.filter(d => d.user).length === 1, '示例同事设为 0：只有自己');

  console.log('关掉体验办公室：新人回到大厅');
  await ADM('/api/admin/trial', { ...T0, enabled: false }, 'PUT');
  ok((await nb('/api/me')).trial === false && (await nb('/api/o/trial/')).status === 404, '关闭后：trial: false，/api/o/trial 404');
  await ADM('/api/admin/trial', T0, 'PUT');

  console.log('有办公室的人 / 邀请注册的人：不受影响');
  const boss = await user('老板' + sfx);
  const o = await office(boss, [], { name: '真办公室' + sfx });
  const viaInvite = client();
  await viaInvite('/api/register', { username: '受邀' + sfx, password: 'pass1234', avatar: 'a2', agree: true, email: 'inv' + sfx + '@example.com' });
  r = await viaInvite('/api/join', { code: o.code });
  ok(r.office && r.office.slug === o.slug, '邀请链接注册 → 直接加入真办公室');
  ok((await viaInvite('/api/me')).offices.length === 1 && (await boss('/api/me')).offices.length === 1, '他们的办公室列表照常');
  console.log('新人创建自己的办公室：装饰跟过去');
  r = await nb('/api/offices', { name: '新人的办公室' + sfx, deskCount: 4 });
  nb.slug = r.office.slug;
  await nb.o('/desks/1/claim', {});
  s = await nb.o('');
  ok(s.desks[0].decor.some(d => d.slug === 'cactus') && (await nb('/api/me')).offices.length === 1, '在体验办公室兑换的仙人掌摆在新办公室的工位上');
  ok((await ADM('/api/admin/trial', T0, 'PUT')).template.enabled === true, '恢复默认模板');
  console.log('trial ok');
})().catch(e => { console.error(e); process.exit(1); });
