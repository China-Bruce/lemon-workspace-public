// 全站在线人数（顶栏「N 人在线」）：node test/site.js [baseUrl]   （请用全新的临时数据库单独启动一个服务）
// - 所有办公室里打开着页面的登录用户，按人去重；只推一个数字（不带任何人的身份）
// - 人数变化才推（合并 1 秒）；关页面后留 4 秒宽限，刷新不会闪
const { ok, sleep, sse, user, office } = require('./_lib');
(async () => {
  const sfx = Date.now().toString(36).slice(-4);
  const A = await user('全站甲' + sfx), B = await user('全站乙' + sfx), C = await user('全站丙' + sfx), D = await user('全站丁' + sfx);
  const o1 = await office(A, [B, D]); const o2 = await office(C);
  const sites = s => s.msgs.filter(m => m.type === 'site');

  const sa = await sse(A.cookie, `/api/o/${o1.slug}/events`);
  const hello = await sa.wait(m => m.type === 'hello');
  ok(hello.site === 1, `hello 带全站在线人数：${hello.site}`);
  const rest = await A.o('');
  ok(rest.live && rest.live.site === 1, '办公室接口的 live 快照也带全站在线人数');

  const sc = await sse(C.cookie, `/api/o/${o2.slug}/events`);
  const t0 = Date.now(), m2 = await sa.wait(m => m.type === 'site' && m.online === 2, 3000);
  ok(true, `另一个办公室有人上线：甲收到 2 人（${Date.now() - t0}ms，合并 1 秒推送）`);
  ok(Object.keys(m2).sort().join() === 'now,online,type', '推送里只有数字，没有任何人的身份：' + JSON.stringify(m2));
  ok(!sites(sc).some(m => m.uid || m.users || m.online instanceof Array), '别的办公室也只收到数字');

  const before = sites(sa).length;
  const sa2 = await sse(A.cookie, `/api/o/${o1.slug}/events`);
  const h2 = await sa2.wait(m => m.type === 'hello');
  await sleep(1600);
  ok(h2.site === 2 && sites(sa).length === before, '同一个人再开一个页面：还是 2 人，不推送');

  const sb = await sse(B.cookie, `/api/o/${o1.slug}/events`), sd = await sse(D.cookie, `/api/o/${o1.slug}/events`);
  await sa.wait(m => m.type === 'site' && m.online === 4, 3000); await sleep(1300);
  const after = sites(sa).slice(before);
  ok(after.length === 1 && after[0].online === 4, `两人同时上线：只推一次（${after.map(m => m.online).join(' → ')}）`);

  sd.close(); await sleep(400);
  const sd2 = await sse(D.cookie, `/api/o/${o1.slug}/events`); await sd2.wait(m => m.type === 'hello'); await sleep(1500);
  ok(sites(sa).length === before + 1, '刷新页面（断开后马上连回）：人数不闪、不推送');

  sc.close(); sb.close(); const tc = Date.now();
  await sleep(2500);
  ok(sites(sa).length === before + 1, '关页面后 4 秒宽限内不减');
  const m3 = await sa.wait(m => m.type === 'site' && m.now > tc, 5000);
  ok(m3.now - tc >= 3900 && m3.now - tc < 6500, `宽限过后减到 2 人（关页面后 ${m3.now - tc}ms）`);

  sa.close(); sa2.close(); sd2.close();
  console.log('\n全部通过'); process.exit(0);
})().catch(e => { console.error('✗', e.message); process.exit(1); });
