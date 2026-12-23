// 3D 室外公共菜地单元测试：按办公室开启开关、买种子、播种、防抢占、成熟校验、收获回收、SSE 广播与权限隔离
const assert = require('assert');
const { spawn } = require('child_process');
const fs = require('fs'), net = require('net'), os = require('os'), path = require('path');

const ROOT = path.join(__dirname, '..');
const ok = (c, m) => { assert(c, m); console.log('  ✓', m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function startServer(extraEnv = {}) {
  const port = await new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  const db = path.join(os.tmpdir(), `lw-farm-${process.pid}-${port}.db`);
  const rm = () => { for (const x of ['', '-wal', '-shm']) fs.rmSync(db + x, { force: true }); };
  rm();
  const env = { ...process.env, PORT: String(port), DB_FILE: db, ...extraEnv };
  const srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: ['ignore', 'ignore', 'inherit'] });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    try { await fetch(base + '/api/site'); break; } catch { await sleep(80); }
  }
  return { base, stop: () => { try { srv.kill(); } catch {} rm(); } };
}

function makeClient(base) {
  const c = async (p, body, method) => {
    const r = await fetch(base + p, {
      method: method || (body ? 'POST' : 'GET'),
      headers: { 'Content-Type': 'application/json', cookie: c.cookie },
      body: body ? JSON.stringify(body) : undefined,
    });
    const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
    return { status: r.status, ...(await r.json().catch(() => ({}))) };
  };
  c.cookie = '';
  c.o = (p, body, method) => c(`/api/o/${c.slug}${p}`, body, method);
  return c;
}

async function openSse(base, cookie, p) {
  const ctl = new AbortController();
  const r = await fetch(base + p, { headers: { cookie }, signal: ctl.signal });
  const msgs = [], waiters = [];
  const s = { msgs, close: () => ctl.abort() };
  s.wait = (pred, ms = 3000) => new Promise((res, rej) => {
    const hit = msgs.find(pred); if (hit) return res(hit);
    const t = setTimeout(() => rej(new Error('等待 SSE 消息超时')), ms);
    waiters.push({ pred, res: m => { clearTimeout(t); res(m); } });
  });
  (async () => {
    const dec = new TextDecoder(); let buf = '';
    try {
      for await (const ch of r.body) {
        buf += dec.decode(ch, { stream: true });
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const blk = buf.slice(0, i); buf = buf.slice(i + 2);
          const ln = blk.split('\n').find(l => l.startsWith('data: '));
          if (!ln) continue;
          const m = JSON.parse(ln.slice(6)); msgs.push(m);
          for (const w of waiters.splice(0)) (w.pred(m) ? w.res(m) : waiters.push(w));
        }
      }
    } catch {}
  })();
  return s;
}

async function reg(base, name) {
  const c = makeClient(base);
  const r = await c('/api/register', { username: name, password: 'pass1234', avatar: 'a1', agree: true, email: name + '@example.com' });
  assert(r.me, '注册失败: ' + r.error);
  c.me = r.me;
  return c;
}

(async () => {
  // Part 1: default OFFICE_3D_SLUGS=6w46nnm gating check
  console.log('1) 默认 OFFICE_3D_SLUGS=6w46nnm 开关校验');
  const farmMod = require('../lib/farm');
  ok(farmMod.enabledFor('6w46nnm') === true, '默认对 6w46nnm 开启 3D 与菜地');
  ok(farmMod.enabledFor('6W46NNM') === true, 'slug 大小写不敏感');
  ok(farmMod.enabledFor('other99') === false, '默认对其他办公室关闭 3D 与菜地');

  // Part 2: full farming loop on a temp server with OFFICE_3D_SLUGS=* and fast FARM_TIME_SCALE
  console.log('2) 完整菜地闭环与权限校验');
  const S = await startServer({ OFFICE_3D_SLUGS: '*', FARM_TIME_SCALE: '0.0001' });
  try {
    const A = await reg(S.base, 'farma');
    const B = await reg(S.base, 'farmb');
    const Outsider = await reg(S.base, 'farmx');

    const oc = await A('/api/offices', { name: '菜地测试办公室', deskCount: 12 });
    assert(oc.office, '建办公室失败');
    A.slug = B.slug = Outsider.slug = oc.office.slug;
    const inv = (await A.o('/')).office.inviteCode;
    await B('/api/join', { code: inv });

    const info = await A.o('/');
    ok(info.office.has3d === true, '开启后 office.has3d 为 true');

    // Initial state: 16 empty plots, 4 crops
    const st0 = await A.o('/farm');
    ok(st0.status === 200 && st0.plotCount === 16 && st0.plots.length === 16, '返回 16 块公共菜地');
    ok(st0.crops.length === 4 && st0.crops[0].price === 20 && st0.crops[0].sellPrice === 35, '生菜 20 积分买 / 35 积分回收');
    ok(st0.crops[3].key === 'strawberry' && st0.crops[3].price === 140 && st0.crops[3].sellPrice === 270, '草莓 140 积分买 / 270 积分回收');

    // Non-member & unauthenticated rejection
    ok((await Outsider.o('/farm')).status === 403, '非成员访问 /farm → 403');
    ok((await Outsider.o('/farm/seeds/buy', { crop: 'lettuce', qty: 1 })).status === 403, '非成员买种子 → 403');
    ok((await Outsider.o('/farm/plant', { plotId: 1, crop: 'lettuce', autoBuy: true })).status === 403, '非成员播种 → 403');
    const anon = makeClient(S.base); anon.slug = A.slug;
    ok((await anon.o('/farm')).status === 401, '未登录访问 /farm → 401');

    // Buy seed (signupPoints = 100)
    const startPts = A.me.points;
    const buy1 = await A.o('/farm/seeds/buy', { crop: 'lettuce', qty: 1 });
    ok(buy1.status === 200 && buy1.balance === startPts - 20 && buy1.seeds.lettuce === 1, '买生菜种子扣 20 积分且背包 +1');

    // Reject insufficient points (strawberry = 140 > 80)
    const buyPoor = await A.o('/farm/seeds/buy', { crop: 'strawberry', qty: 1 });
    ok(buyPoor.status === 400 && /积分不足/.test(buyPoor.error), '积分不足买草莓种子 → 400');

    // Open SSE for B to verify live broadcast
    const sb = await openSse(S.base, B.cookie, `/api/o/${B.slug}/events`);
    await sb.wait(m => m.type === 'hello');

    // Plant on empty plot #5 using owned seed
    const pl1 = await A.o('/farm/plant', { plotId: 5, crop: 'lettuce' });
    ok(pl1.status === 200 && pl1.plot.plotId === 5 && pl1.plot.crop === 'lettuce' && pl1.plot.userId === A.me.id, 'A 在 5 号地种下生菜');
    ok(pl1.seeds.lettuce === 0, '播种后消耗 1 颗种子');

    const evPlant = await sb.wait(m => m.type === 'farm' && m.action === 'plant' && m.plotId === 5);
    ok(evPlant.uid === A.me.id && evPlant.crop === 'lettuce', 'B 通过 SSE 实时收到 A 的播种事件');

    // B cannot overwrite occupied plot #5
    const plConflict = await B.o('/farm/plant', { plotId: 5, crop: 'radish', autoBuy: true });
    ok(plConflict.status === 409 && /已经被种上/.test(plConflict.error), 'B 不能在已占用的 5 号地重复播种（409）');

    // A cannot harvest immature plot #5
    const hvEarly = await A.o('/farm/harvest', { plotId: 5 });
    ok(hvEarly.status === 400 && /还没成熟/.test(hvEarly.error), '未成熟时不能采摘（400）');

    // Wait for lettuce to mature (3h * 0.0001 = 1.08s)
    await sleep(1250);

    // B cannot harvest A's mature plot #5
    const hvSteal = await B.o('/farm/harvest', { plotId: 5 });
    ok(hvSteal.status === 403 && /别人种的/.test(hvSteal.error), 'B 不能采摘 A 种的菜（403）');

    // A harvests mature plot #5 → system buyback +35 pts, plot freed
    const hvOk = await A.o('/farm/harvest', { plotId: 5 });
    ok(hvOk.status === 200 && hvOk.earned === 35 && hvOk.balance === startPts - 20 + 35, 'A 收获生菜，系统按 35 积分回收并入账');
    ok(hvOk.plots[4].crop === null && hvOk.plots[4].stage === 0, '收获后 5 号地恢复空地');

    const evHarvest = await sb.wait(m => m.type === 'farm' && m.action === 'harvest' && m.plotId === 5);
    ok(evHarvest.uid === A.me.id, 'B 通过 SSE 实时收到 A 的收获事件');

    // B can now claim freed plot #5 with autoBuy=true (radish = 40 pts)
    const bStart = B.me.points;
    const plB = await B.o('/farm/plant', { plotId: 5, crop: 'radish', autoBuy: true });
    ok(plB.status === 200 && plB.plot.userId === B.me.id && plB.balance === bStart - 40, '地空出来后 B 可直接购买并种下萝卜');

    sb.close();
    console.log('\n✓ 全部菜地单元测试通过');
  } finally {
    S.stop();
  }
})().catch(e => { console.error('✗', e); process.exit(1); });
