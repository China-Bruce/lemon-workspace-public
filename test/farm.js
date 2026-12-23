// 3D 室外公共菜地单元测试（v0.32：6 种作物、收益 ≤ 100、成熟后别人可摘并平分净收益）
// 3D 室外公共菜地单元测试（v0.30）：8 块长方形菜地、买种子、播种、浇水加速与冷却、同事帮浇水、成熟校验、收获回收、SSE 广播与权限隔离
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
  console.log('1) 默认 OFFICE_3D_SLUGS=6w46nnm 开关与 8 块地校验');
  const farmMod = require('../lib/farm');
  ok(farmMod.PLOT_COUNT === 8, 'PLOT_COUNT 为 8 块长方形菜地');
  ok(farmMod.enabledFor('6w46nnm') === true, '默认对 6w46nnm 开启 3D 与菜地');
  ok(farmMod.enabledFor('other99') === false, '默认对其他办公室关闭 3D 与菜地');
  const want = { lettuce: [10, 20, 3], radish: [20, 36, 6], tomato: [30, 54, 12], corn: [40, 72, 16], eggplant: [45, 85, 20], strawberry: [50, 100, 24] };
  ok(farmMod.CROPS.length === 6 && Object.keys(want).every(k => farmMod.CROP_MAP[k]), '共 6 种作物：生菜、萝卜、番茄、玉米、茄子、草莓');
  for (const c of farmMod.CROPS) {
    const w = want[c.key];
    ok(w && c.price === w[0] && c.sellPrice === w[1] && c.growMs === w[2] * 3600e3, c.name + '：种子 ' + c.price + '，回收 ' + c.sellPrice + '，' + (c.growMs / 3600e3) + ' 小时');
    ok(c.sellPrice <= 100 && c.sellPrice - c.price <= 100, c.name + ' 回收价与净收益都不超过 100');
    ok((c.sellPrice - c.price) % 2 === 0, c.name + ' 净收益是偶数，平分不会有零头');
  }

  // FARM_TIME_SCALE=0.00025 => lettuce 3h = 2.7s, water cooldown 30m = 0.45s
  console.log('2) 8 块菜地完整闭环 + 浇水加速 + 冷却 + 同事帮浇水 + SSE');
  const S = await startServer({ OFFICE_3D_SLUGS: '*', FARM_TIME_SCALE: '0.00025' });
  try {
    const A = await reg(S.base, 'farma');
    const B = await reg(S.base, 'farmb');
    const Outsider = await reg(S.base, 'farmx');

    const oc = await A('/api/offices', { name: '菜地测试办公室', deskCount: 12 });
    assert(oc.office, '建办公室失败');
    A.slug = B.slug = Outsider.slug = oc.office.slug;
    const inv = (await A.o('/')).office.inviteCode;
    await B('/api/join', { code: inv });

    const st0 = await A.o('/farm');
    ok(st0.status === 200 && st0.plotCount === 8 && st0.plots.length === 8, '返回 8 块公共菜地');
    ok((await A.o('/farm/plant', { plotId: 9, crop: 'lettuce', autoBuy: true })).status === 400, '超出 8 块地编号（plotId=9）→ 400');

    // Non-member & unauthenticated rejection
    ok((await Outsider.o('/farm')).status === 403, '非成员访问 /farm → 403');
    ok((await Outsider.o('/farm/water', { plotId: 1 })).status === 403, '非成员浇水 → 403');
    const anon = makeClient(S.base); anon.slug = A.slug;
    ok((await anon.o('/farm')).status === 401, '未登录访问 /farm → 401');

    // Buy seed & plant on plot #5
    const startPts = A.me.points;
    const buy1 = await A.o('/farm/seeds/buy', { crop: 'lettuce', qty: 1 });
    ok(buy1.status === 200 && buy1.balance === startPts - 10 && buy1.seeds.lettuce === 1, '买生菜种子扣 10 积分');

    const sb = await openSse(S.base, B.cookie, `/api/o/${B.slug}/events`);
    await sb.wait(m => m.type === 'hello');

    // Watering empty plot fails
    ok((await A.o('/farm/water', { plotId: 5 })).status === 400, '空地浇水 → 400');

    const pl1 = await A.o('/farm/plant', { plotId: 5, crop: 'lettuce' });
    ok(pl1.status === 200 && pl1.plot.plotId === 5 && pl1.plot.crop === 'lettuce', 'A 在 5 号地种下生菜');
    const readyBefore = pl1.plot.readyAt;

    // B cannot overwrite occupied plot #5
    ok((await B.o('/farm/plant', { plotId: 5, crop: 'radish', autoBuy: true })).status === 409, 'B 不能抢占已种的 5 号地（409）');

    // A waters plot #5 → speeds up growth & sets watered=true
    const w1 = await A.o('/farm/water', { plotId: 5 });
    ok(w1.status === 200 && w1.boostMs > 0 && w1.plot.readyAt < readyBefore, 'A 浇水成功并缩短成熟时间');
    ok(w1.plot.watered === true && w1.plot.waterCount === 1, '浇水后标记为湿润土壤且 waterCount=1');

    const evWater = await sb.wait(m => m.type === 'farm' && m.action === 'water' && m.plotId === 5);
    ok(evWater.uid === A.me.id, 'B 通过 SSE 实时收到浇水广播');

    // Immediate second water hits cooldown (429)
    const wCool = await A.o('/farm/water', { plotId: 5 });
    ok(wCool.status === 429 && /刚刚浇过水/.test(wCool.error), '冷却时间内重复浇水 → 429');

    // Wait past cooldown (0.45s), colleague B helps water A's plot #5!
    await sleep(520);
    const w2 = await B.o('/farm/water', { plotId: 5 });
    ok(w2.status === 200 && w2.plot.waterCount === 2 && w2.wateredBy === B.me.id, '冷却过后同事 B 可以帮 A 的菜地浇水（waterCount=2）');

    // Wait for maturity
    const waitMs = Math.max(100, (w2.plot.readyAt - Date.now()) + 120);
    await sleep(waitMs);

    // Mature plot cannot be watered again
    ok((await A.o('/farm/water', { plotId: 5 })).status === 400, '已成熟作物无需再浇水（400）');

    // B harvests A's mature plot #5: cost back to A + net profit split
    const ptsA0 = (await A.o('/')).me.points, ptsB0 = (await B.o('/')).me.points;
    const hvB = await B.o('/farm/harvest', { plotId: 5 });
    ok(hvB.status === 200 && hvB.harvestedByOther === true && hvB.planterId === A.me.id, 'B 可以采摘 A 种熟的菜');
    ok(hvB.cost === 10 && hvB.profit === 10 && hvB.pickerEarned === 5 && hvB.planterEarned === 15 && hvB.earned === 5, '生菜：成本 10、净收益 10，B 得 5，A 得 10 + 5 = 15');
    const ptsA1 = (await A.o('/')).me.points, ptsB1 = (await B.o('/')).me.points;
    ok(ptsA1 === ptsA0 + 15 && ptsB1 === ptsB0 + 5 && hvB.balance === ptsB1, 'A、B 双方积分都已入账（A +15，B +5）');
    ok(hvB.plots[4].crop === null, '收获后 5 号地恢复空地');
    const evH = await sb.wait(m => m.type === 'farm' && m.action === 'harvest' && m.plotId === 5);
    ok(evH.harvestedByOther === true && evH.planterId === A.me.id && evH.planterEarned === 15 && evH.pickerEarned === 5 && evH.planterBalance === ptsA1, 'SSE 广播带上平分结果和种植者余额');
    ok((await A.o('/farm/harvest', { plotId: 5 })).status === 400, '重复采摘已清空的菜地 → 400');

    // A plants plot #6, B cannot harvest before maturity
    await A.o('/farm/plant', { plotId: 6, crop: 'lettuce', autoBuy: true });
    const early = await B.o('/farm/harvest', { plotId: 6 });
    ok(early.status === 400 && /还没成熟/.test(early.error), '没成熟时别人不能摘（400）');
    const p6 = (await A.o('/farm')).plots[5];
    await sleep(Math.max(100, p6.readyAt - Date.now() + 150));

    // A harvests own mature plot #6 → full sell price 20
    const a0 = (await A.o('/')).me.points;
    const hvOk = await A.o('/farm/harvest', { plotId: 6 });
    ok(hvOk.status === 200 && hvOk.earned === 20 && hvOk.harvestedByOther === false && hvOk.balance === a0 + 20, 'A 收获自己的生菜，系统按 20 积分回收并入账');
    ok(hvOk.plots[5].crop === null, '收获后 6 号地恢复空地');
    ok((await B.o('/farm/harvest', { plotId: 6 })).status === 400, '再次重复采摘 → 400');

    sb.close();
    console.log('\n✓ 全部 v0.32 菜地与浇水单元测试通过');
  } finally {
    S.stop();
  }
})().catch(e => { console.error('✗', e); process.exit(1); });
