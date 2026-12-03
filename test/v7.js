// v0.07：12 人办公室（两个新布局）+ 换布局规则 + 语音硬上限 8 人（和工位数无关）
// 用法：node test/v7.js http://127.0.0.1:PORT（全新数据库）
const { ok, sse, user, office } = require('./_lib');
(async () => {
  const sfx = Math.random().toString(36).slice(2, 6);
  console.log('建 12 人办公室：工位数只能是有布局的人数（1–8、12）');
  const own = await user('十二房主' + sfx);
  let r = await own('/api/offices', { name: '坏工位' + sfx, deskCount: 10 });
  ok(r.status === 400 && /1 \/ 2 \/ 3 \/ 4 \/ 5 \/ 6 \/ 7 \/ 8 \/ 12/.test(r.error), '10 个工位被拒绝：' + r.error);
  r = await own('/api/offices', { name: '坏场景' + sfx, deskCount: 12, sceneId: 'n8-studio' });
  ok(r.status === 400, '12 个工位配 8 人布局被拒绝');
  const crowd = [];
  for (let i = 1; i <= 11; i++) crowd.push(await user(`十二_${i}_${sfx}`));
  await office(own, crowd, { name: '十二人间' + sfx, deskCount: 12 });
  let st = await own.o('');
  ok(st.deskCount === 12 && st.desks.length === 12 && st.office.sceneId === 'n12-studio', '默认布局 n12-studio，12 个工位');
  const all = [own, ...crowd];
  for (let i = 0; i < 12; i++) { r = await all[i].o(`/desks/${i + 1}/claim`, {}); if (r.status !== 200) throw new Error(`第 ${i + 1} 号工位认领失败：${r.error}`); }
  st = await own.o('');
  ok(st.desks.filter(d => d.user).length === 12, '12 人全部入座');
  r = await crowd[0].o('/desks/13/claim', {});
  ok(r.status >= 400, '没有 13 号工位');

  console.log('同为 12 人的两个布局可以互换，工位不动');
  r = await own.o('/settings', { sceneId: 'f12-lemon' }, 'PUT');
  st = await own.o('');
  ok(r.status === 200 && st.office.sceneId === 'f12-lemon' && st.desks.filter(d => d.user).length === 12, '换到 f12-lemon（正面）');

  console.log('12 人布局换回 8 人：入座的人多于 8 个就拒绝；坐得下就把 9–12 号挪到空位，不请人离座');
  r = await own.o('/settings', { deskCount: 8 }, 'PUT');
  ok(r.status === 409 && /12 人已入座/.test(r.error), '12 人入座时不能换 8 人布局：' + r.error);
  st = await own.o('');
  ok(st.deskCount === 12 && st.office.sceneId === 'f12-lemon', '被拒绝后什么都没变');
  for (const i of [1, 3, 5, 7]) await all[i].o('/desks/leave', {});
  st = await own.o('');
  const seated = st.desks.filter(d => d.user).length;
  ok(seated === 8, '4 人让出工位，剩 8 人入座');
  const before = new Set(st.desks.filter(d => d.user).map(d => d.user.id));
  r = await own.o('/settings', { deskCount: 8 }, 'PUT');
  st = await own.o('');
  ok(r.status === 200 && st.deskCount === 8 && st.office.sceneId === 'n8-studio', '换到 8 人（默认布局 n8-studio）');
  const after = new Set(st.desks.filter(d => d.user).map(d => d.user.id));
  ok(after.size === 8 && [...before].every(id => after.has(id)), '原来 9–12 号的同事被挪到 1–8 号空位，没人被请离');
  r = await own.o('/settings', { deskCount: 12, sceneId: 'f12-lemon' }, 'PUT');
  st = await own.o('');
  ok(r.status === 200 && st.deskCount === 12 && st.desks.filter(d => d.user).length === 8, '再换回 12 人，8 人都还在');

  console.log('8 人及以下办公室行为不变：减少工位仍按原规则请回未入座');
  const o8 = await user('八房主' + sfx), m8 = [];
  for (let i = 1; i <= 7; i++) m8.push(await user(`八_${i}_${sfx}`));
  await office(o8, m8, { name: '八人间' + sfx, deskCount: 8 });
  const all8 = [o8, ...m8];
  for (let i = 0; i < 8; i++) await all8[i].o(`/desks/${i + 1}/claim`, {});
  r = await o8.o('/settings', { deskCount: 4 }, 'PUT');
  st = await o8.o('');
  ok(r.status === 200 && r.released === 4 && st.desks.length === 4, '8 → 4：4 人被请回未入座（和以前一样）');
  r = await o8.o('/settings', { deskCount: 12 }, 'PUT');
  st = await o8.o('');
  ok(r.status === 200 && st.deskCount === 12 && st.desks.length === 12 && st.office.sceneId === 'n12-studio', '8 人办公室可以升级到 12 人（自动补 9–12 号工位）');

  console.log('语音：12 人办公室也最多 8 人同时在语音（服务端硬上限）');
  const streams = [];
  for (const c of all) { const s = await sse(c.cookie, `/api/o/${c.slug}/events`); c.cid = (await s.wait(m => m.type === 'hello')).cid; streams.push(s); }
  for (let i = 0; i < 8; i++) { r = await all[i].o('/voice/join', { cid: all[i].cid }); if (!r.members) throw new Error(r.error); }
  ok(r.members.length === 8 && r.max === 8, '8 人在语音');
  r = await all[8].o('/voice/join', { cid: all[8].cid });
  ok(r.status === 409 && r.code === 'voice_full' && r.error === '语音已满 8 人，有人离开后就能加入', '第 9 人：409 voice_full「' + r.error + '」');
  r = await all[9].o('/voice/join', { cid: all[9].cid });
  ok(r.status === 409, '第 10 人也进不去');
  r = await all[0].o('/voice', null);
  ok(r.members.length === 8 && r.max === 8, 'GET /voice：8/8');
  await all[0].o('/voice/leave', { cid: all[0].cid });
  r = await all[8].o('/voice/join', { cid: all[8].cid });
  ok(r.members && r.members.length === 8, '有人离开后第 9 人可以进来');
  r = await all[9].o('/voice/join', { cid: all[9].cid });
  ok(r.status === 409, '又满了');
  streams.forEach(s => s.close());
  console.log('\n全部通过 ✅');
  process.exit(0);
})().catch(e => { console.error('\n失败 ❌', e.message); process.exit(1); });
