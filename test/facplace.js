// 公共设施「不摆放」：只有添置人能收起 / 摆回；收起后不出现在办公室、不能用，但仍归办公室所有
// node test/facplace.js http://127.0.0.1:PORT （全新临时数据库）
const { ok, sleep, sse, user, office: mkOffice } = require('./_lib');
(async () => {
  const sfx = String(Date.now()).slice(-5);
  const adm = await user('admin', 'admin123');
  const [A, B] = await Promise.all(['a', 'b'].map(n => user('fp' + n + sfx)));
  await mkOffice(adm, [A, B]);           // adm = 办公室管理员 + 网站管理员
  for (const c of [adm, A]) await adm(`/api/admin/users/${c.me.id}/adjust`, { delta: 1000, note: 'test' });
  const shop = async c => Object.fromEntries((await c.o('/shop')).items.filter(i => i.category === 'facility').map(i => [i.slug, i]));
  const s0 = await shop(A), sofa = s0.f_sofa, water = s0.f_water, plant = s0.f_plant;

  console.log('添置');
  ok((await A.o('/shop/buy', { itemId: sofa.id })).me, 'A 添置沙发');
  ok((await adm.o('/shop/buy', { itemId: water.id })).me, '管理员添置饮水机');
  let sa = await shop(A), sb = await shop(B);
  ok(sa.f_sofa.mine && sa.f_sofa.placed && sa.f_sofa.equipped && !sa.f_water.mine && sa.f_water.placed, 'A：沙发是我的、摆放中；饮水机不是我的');
  ok(!sb.f_sofa.mine && sb.f_sofa.owned, 'B：沙发不是 B 的');

  console.log('权限（403）');
  let r = await B.o('/shop/place', { itemId: sofa.id, placed: false });
  ok(r.status === 403, '同事不能收起别人添置的设施');
  r = await adm.o('/shop/place', { itemId: sofa.id, placed: false });
  ok(r.status === 403, '办公室管理员也不能收起别人添置的设施');
  r = await A.o('/shop/place', { itemId: water.id, placed: false });
  ok(r.status === 403, 'A 不能收起管理员添置的饮水机');
  r = await A.o('/shop/place', { itemId: plant.id, placed: false });
  ok(r.status === 400, '办公室还没有的设施：400');
  const O = await user('fpo' + sfx); O.slug = A.slug;
  ok((await O.o('/shop/place', { itemId: sofa.id, placed: false })).status === 403, '办公室外的人：403');
  ok((await adm.o('')).office.facilities.sofa, '以上都没生效：沙发还在');

  console.log('收起');
  await B.o('/desks/2/claim', {});
  ok((await B.o('/activity', { type: 'sofa', from: 'seat' })).activity, 'B 去沙发歇会儿');
  const liveB = await sse(B.cookie, `/api/o/${B.slug}/events`);
  await liveB.wait(m => m.type === 'hello');
  r = await A.o('/shop/place', { itemId: sofa.id, placed: false });
  ok(r.placed === false && r.facility === 'sofa', 'A 选择「不摆放」');
  await liveB.wait(m => m.type === 'office', 3000);
  ok(true, 'B 实时收到办公室更新（SSE）');
  ok(await liveB.wait(m => m.type === 'activity' && m.uid === B.me.id && m.activity === null, 3000), '正坐在沙发上的 B 被送回工位');
  const of = (await B.o('')).office;
  ok(!of.facilities.sofa && of.facilities.water, '办公室里不再显示沙发，饮水机不受影响');
  sa = await shop(A); sb = await shop(B);
  ok(sa.f_sofa.owned && sa.f_sofa.mine && sa.f_sofa.placed === false && !sa.f_sofa.equipped, '商店：仍归办公室所有（已添置），未摆放');
  ok(sb.f_sofa.owned && !sb.f_sofa.mine && sb.f_sofa.placed === false, '同事看到「已添置 · 未摆放」，没有按钮权限');
  ok((await A.o('/shop/buy', { itemId: sofa.id })).status === 400, '收起后不能重复购买');
  r = await B.o('/activity', { type: 'sofa', from: 'seat' });
  ok(r.status === 400, '收起后不能去沙发');
  ok((await A.o('/shop/place', { itemId: sofa.id, placed: false })).placed === false, '重复收起：幂等');

  console.log('摆回');
  ok((await B.o('/shop/place', { itemId: sofa.id, placed: true })).status === 403, '同事也不能替 A 摆回');
  r = await A.o('/shop/place', { itemId: sofa.id, placed: true });
  ok(r.placed === true, 'A 摆回沙发');
  ok((await B.o('')).office.facilities.sofa && (await shop(A)).f_sofa.placed, '办公室里又有沙发了');
  await sleep(700);
  ok((await B.o('/activity', { type: 'sofa', from: 'seat' })).activity, '又能去沙发了');
  liveB.close();

  console.log('换场景（窄桌 ↔ 宽桌），球桌一直在');
  const foos = (await shop(adm)).f_foosball;
  ok((await adm.o('/shop/buy', { itemId: foos.id })).me, '管理员添置桌上足球');
  const Scenes = require('../public/js/scenes.js'), Geo = require('../public/js/geo.js');
  for (const [n, sid] of [[8, 'n8-studio'], [8, 'n8w-nordic'], [8, 'f8w-walnut'], [12, 'n12w-green'], [12, 'f12-walnut'], [12, 'f12w-lemon'], [8, 'n8w-studio'], [4, 'n4-cream']]) {
    r = await adm.o('/settings', { deskCount: n, sceneId: sid }, 'PUT');
    const s = await B.o('');
    const g = Geo.build(Scenes.byId[sid], Object.keys(s.office.facilities));
    ok((r.status || 200) === 200 && s.office.sceneId === sid && s.office.facilities.foosball && (await B.o('/foos')).table && g.fac.foosball && g.seats.length === n,
      `${sid}${Scenes.isWide(Scenes.byId[sid]) ? '（宽桌）' : ''}：球桌还在、能开局，${n} 个工位不变`);
  }

  console.log('体验办公室');
  const T = await user('fpt' + sfx);
  const T0 = (await adm('/api/admin/trial')).template;
  for (const sid of ['n8w-nordic', 'f8w-cream']) {
    ok(((await adm('/api/admin/trial', { ...T0, seats: 8, sceneId: sid, facilities: [...T0.facilities, 'f_foosball'] }, 'PUT')).status || 200) === 200, `体验办公室改成宽桌 ${sid} + 桌上足球`);
    const s = await T('/api/o/trial/');
    ok(s.office.sceneId === sid && s.office.facilities.foosball && (await T('/api/o/trial/foos')).table && s.desks.length === 8, `体验办公室 ${sid}：球桌在、8 个工位`);
  }
  ok(((await adm('/api/admin/trial', T0, 'PUT')).status || 200) === 200, '体验办公室模板恢复原样');
  const ts = (await T('/api/o/trial/shop')).items.filter(i => i.category === 'facility');
  ok(ts.every(i => !i.mine), '体验办公室：模板设施都不是「我的」');
  const tsofa = ts.find(i => i.owned);
  ok((await T('/api/o/trial/shop/place', { itemId: tsofa.id, placed: false })).status === 403, '体验办公室模板设施不能收起（403）');
  console.log('全部通过');
  process.exit(0);
})().catch(e => { console.error('✗', e.message); process.exit(1); });
