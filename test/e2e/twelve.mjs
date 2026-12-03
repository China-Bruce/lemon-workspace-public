// v0.07：12 人办公室（n12-studio 斜视 / f12-lemon 正面）+ 语音满 8 人提示
// 每个 12 人布局：斜视 / 正面 / 桌面视角 / 夜间都能画，人和道具与 8 人布局同一尺寸；1280×800、1440×900、手机都放得下
// 宠物、设施、空位名牌、换布局；渲染耗时和内存（和 8 人布局对比）；第 9 个人看到「语音已满 8 人」，有人离开后能加入
// 用法：DB_FILE=/tmp/x.db node server.js 后，SHOT_DIR=/workspace node twelve.mjs http://127.0.0.1:PORT /tmp/x.db
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed, client } from './seed.mjs';
import { DatabaseSync } from 'node:sqlite';
const { BASE, DB: DBF } = await testServer();
const OUT = n => `${process.env.SHOT_DIR || '/tmp'}/${n}.png`;
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 5000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) return v; await sleep(100); } };
const S = await seed(BASE), U = S.U, slug = S.o1.slug;
const reg = async u => { const c = client(BASE); const x = await c('/api/register', { username: u, password: 'secret123', avatar: 'a' + (1 + u.length % 9), agree: true, email: 'u' + Math.random().toString(36).slice(2, 10) + '@example.com' }); c.me = x.me; U[u] = c; return c; };

console.log('12 人办公室：Bruce 把「柠檬产品部」从 6 人换成 12 人布局，坐 11 人、留 1 个空位');
let r = await U.Bruce(`/api/o/${slug}/settings`, { deskCount: 12, sceneId: 'n12-studio' }, 'PUT');
ok(r.office && r.office.sceneId === 'n12-studio' && r.office.deskCount === 12, '换到 n12-studio（12 个工位）');
await U['老K']('/api/join', { code: S.o1.code }); await U['老K'](`/api/o/${slug}/desks/6/claim`, {});
const extra = ['Nana', 'Kiki', 'Tom', 'Yuki', 'Ray'];
for (let i = 0; i < extra.length; i++) { const c = await reg(extra[i]); await c('/api/join', { code: S.o1.code }); const x = await c(`/api/o/${slug}/desks/${7 + i}/claim`, {}); ok(!x.error, `${extra[i]} 认领 ${7 + i} 号${x.error ? '：' + x.error : ''}`); }
const viewer9 = await reg('Zoe'); await viewer9('/api/join', { code: S.o1.code }); // 第 9 个要进语音的人（没坐）
if (DBF) { // 设施全部添置 + 积分（领宠物）
  const db = new DatabaseSync(DBF); const o = db.prepare('SELECT id FROM offices WHERE slug = ?').get(slug);
  const MAP = { f_water: 'water', f_sofa: 'sofa', f_meeting: 'meeting', f_plant: 'plant', f_bookshelf: 'bookshelf', f_whiteboard: 'whiteboard', f_floorlamp: 'floorlamp', f_purifier: 'purifier' };
  for (const [sl, key] of Object.entries(MAP)) { const it = db.prepare('SELECT id FROM items WHERE slug = ?').get(sl); if (it) db.prepare('INSERT OR IGNORE INTO office_facilities (office_id, key, item_id, user_id) VALUES (?,?,?,?)').run(o.id, key, it.id, U.Bruce.me.id); }
  db.exec('UPDATE users SET points = 3000'); db.close();
}
const shop = (await U.Bruce(`/api/o/${slug}/shop`)).items, pick = s => shop.find(i => i.slug === s);
for (const [u, s] of [['Bruce', 'pet_corgi'], ['Leo', 'pet_cat'], ['Mia', 'pet_shiba'], ['Nana', 'pet_rabbit']]) { const x = await U[u](`/api/o/${slug}/shop/buy`, { itemId: pick(s).id }); ok(!x.error, `${u} 领养 ${s}`); }
for (const s of ['pothos', 'lemonlamp', 'polaroid']) if (pick(s)) await U.Bruce(`/api/o/${slug}/shop/buy`, { itemId: pick(s).id });

const b = await chromium.launch();
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
async function page(user, path, vp = { width: 1280, height: 800 }, mobile = false, locale = 'zh-CN') {
  const ctx = await b.newContext({ locale, viewport: vp, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('ckHint', '1'); } catch {} });
  await ctx.addCookies([cookieOf(user)]);
  const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; });
  await p.goto(BASE + path); await p.waitForSelector('#office .person', { state: 'attached' }); await sleep(500); return p;
}
const setView = async (p, v) => { await p.click(`#viewCtl [data-vc="${v}"]`); await sleep(v === 'desk' ? 900 : 400); };
// 画面：房间整体在画布里（不裁掉）、每单位像素（和 8 人布局比，道具没缩小，只是镜头拉远）
const fit = p => p.evaluate(() => {
  const svg = document.querySelector('#office'), wr = svg.parentElement.getBoundingClientRect(), sr = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
  const k = Math.min(sr.width / vb.width, sr.height / vb.height);
  const room = svg.querySelector('.bg').getBoundingClientRect();
  return { k, inside: room.left >= wr.left - 1 && room.right <= wr.right + 1 && room.top >= wr.top - 1 && room.bottom <= wr.bottom + 1, people: svg.querySelectorAll('.person').length, empty: svg.querySelectorAll('.empty-tag').length,
    pets: Pets.state().office.length, view: svg.dataset.view, piece: svg.__info.geo.seats.length, W: svg.__info.scene.W };
});

const VPS = [['1280', { width: 1280, height: 800 }, false], ['1440', { width: 1440, height: 900 }, false], ['mobile', { width: 390, height: 844 }, true]];
const perf = {};
for (const sid of ['n12-studio', 'f12-lemon']) {
  console.log(`\n== ${sid} ==`);
  await U.Bruce(`/api/o/${slug}/settings`, { deskCount: 12, sceneId: sid }, 'PUT');
  for (const [vn, vp, mob] of VPS) {
    const p = await page(U.Bruce, `/o/${slug}`, vp, mob);
    await p.evaluate(() => __app.setClock('10:00')); await sleep(300);
    for (const v of ['iso', 'front']) {
      await setView(p, v);
      const f = await fit(p);
      ok(f.view === v && f.piece === 12 && f.inside, `${vn} ${v}：12 个工位，整个房间都在画面里（${(f.k).toFixed(2)} px/单位）`);
      if (vn === '1280') {
        ok(f.empty === 1 && f.people >= 11, `${v}：11 人入座 + 1 个空位名牌（${f.people} 个人物节点）`);
        ok(f.pets === 4, `${v}：4 只宠物在公共区域溜达`);
      }
      await p.screenshot({ path: OUT(`v07-${sid}-${v}-${vn}`) });
      if (vn === 'mobile') { // 手机上房间更宽 → 双指放大看细节
        const z = await p.evaluate(() => { const r = document.querySelector('#office').getBoundingClientRect(); __app.zoom.set(2, -r.width * 0.25, -r.height * 0.1); return __app.zoom.get().k; });
        ok(z === 2, `${vn} ${v}：可以放大到 2×`); await sleep(200);
        await p.screenshot({ path: OUT(`v07-${sid}-${v}-${vn}-zoom`) }); await p.evaluate(() => __app.zoom.set(1));
      }
    }
    if (vn !== 'mobile' || sid === 'f12-lemon') {
      await setView(p, 'desk');
      const d = await p.evaluate(() => { const s = document.querySelector('#deskView'); return { shown: !s.hidden, mates: new Set([...s.querySelectorAll('[data-uid]')].map(e => e.dataset.uid)).size }; });
      ok(d.shown && d.mates >= 3, `${vn} 桌面视角：看得到 ${d.mates} 位同事`);
      await p.screenshot({ path: OUT(`v07-${sid}-desk-${vn}`) });
      await p.evaluate(() => __app.setClock('22:30')); await sleep(500);
      await p.screenshot({ path: OUT(`v07-${sid}-desk-night-${vn}`) });
      await p.evaluate(() => __app.setClock('10:00'));
    }
    if (vn === '1280') {
      await setView(p, sid === 'f12-lemon' ? 'front' : 'iso');
      await p.evaluate(() => __app.setClock('22:30')); await sleep(500);
      const n = await p.evaluate(() => { const sv = document.querySelector('#office'), H = Office.H; return { sc: sv.querySelectorAll('.daylight .sconce').length, lit: +sv.querySelector('.daylight .lit').getAttribute('opacity') }; });
      ok(n.sc >= 4 && n.lit > 0.5, `夜间：${n.sc} 盏壁灯亮起（加长的后墙上壁灯也多了）`);
      await p.screenshot({ path: OUT(`v07-${sid}-night-1280`) });
      // 性能：同一页面里渲染 12 人布局和对应的 8 人原型各 30 次
      const base8 = sid === 'n12-studio' ? 'n8-studio' : 'f8-lemon';
      perf[sid] = await p.evaluate(([a, bb]) => {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); document.body.appendChild(svg);
        const st = __app.state, out = {};
        for (const id of [bb, a, bb, a]) {
          const n = Scenes.byId[id].seats, desks = Array.from({ length: n }, (_, i) => ({ id: i + 1, user: { id: 9000 + i, username: 'u' + i, avatar: 'a' + (1 + i % 9) }, decor: [] }));
          const fac = Object.fromEntries(['water', 'sofa', 'meeting', 'plant', 'bookshelf', 'whiteboard', 'floorlamp', 'purifier'].map(k => [k, {}]));
          const t0 = performance.now(); for (let i = 0; i < 30; i++) Office.render(svg, { sceneId: id, desks, me: st.me, facilities: fac, view: Scenes.byId[id].view });
          out[id] = { ms: +((performance.now() - t0) / 30).toFixed(2), nodes: svg.querySelectorAll('*').length };
        }
        svg.remove(); out.heapMB = performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null; out.domNodes = document.querySelectorAll('*').length; return out;
      }, [sid, base8]);
      const P8 = perf[sid][base8], P12 = perf[sid][sid];
      console.log(`  性能：${base8} ${P8.ms} ms / ${P8.nodes} 节点；${sid} ${P12.ms} ms / ${P12.nodes} 节点；整页 JS 堆 ${perf[sid].heapMB} MB、${perf[sid].domNodes} 个 DOM 节点`);
      ok(P12.ms < Math.max(P8.ms * 1.8, P8.ms + 4) && P12.nodes < P8.nodes * 1.7, `${sid} 渲染耗时 / 节点数和 8 人布局同一量级`);
    }
    await p.context().close();
  }
}

console.log('\n同样的道具尺寸：12 人布局只是房间更宽，桌组 / 设施用同一套尺寸');
{ const p = await page(U.Bruce, `/o/${slug}`);
  const sz = await p.evaluate(() => ['n8-studio', 'n12-studio', 'f8-lemon', 'f12-lemon'].map(id => { const g = Geo.build(Scenes.byId[id], new Set(['sofa', 'meeting'])); const t = g.pods[0].table; return [id, +(t.x1 - t.x0).toFixed(2), +(t.y1 - t.y0).toFixed(2), Scenes.byId[id].W]; }));
  ok(sz[0][1] === sz[1][1] && sz[0][2] === sz[1][2] && sz[2][1] === sz[3][1], '桌子尺寸一样：' + sz.map(x => `${x[0]} 桌 ${x[1]}×${x[2]} 房宽 ${x[3]}`).join('；'));
  // 办公室设置：工位数多了 12，选 12 时只列出 12 人布局
  await p.evaluate(() => { __app.officeSettings(); }); await p.waitForSelector('#osScenes .sc', { timeout: 5000 }).catch(() => {});
  if (await p.$('#osN')) {
    const ns = await p.$$eval('#osN button', a => a.map(e => +e.dataset.n));
    ok(ns.join(',') === '1,2,3,4,5,6,7,8,12', '工位数可选 1–8、12');
    const scs = await p.$$eval('#osScenes .sc', a => a.map(e => e.dataset.sc));
    ok(scs.sort().join(',') === 'f12-lemon,f12-walnut,f12w-lemon,f12w-walnut,n12-green,n12-studio,n12w-green,n12w-studio', '12 人可选布局（4 个风格 × 窄桌 / 宽桌）：' + scs.join(' / '));
    await p.screenshot({ path: OUT('v07-settings-12') });
  } else console.log('  （找不到设置弹窗入口，跳过 UI 检查）');
  await p.context().close(); }

console.log('\n换布局规则：12 人入座 > 8 时不能换 8 人布局');
r = await U.Bruce(`/api/o/${slug}/settings`, { deskCount: 8 }, 'PUT');
ok(r.status === 409, '11 人入座 → 换 8 人布局被拒绝：' + r.error);

console.log('\n语音：8 人在语音，第 9 个人看到「语音已满 8 人」，有人离开后可以加入');
async function sseCid(c) {
  const ctl = new AbortController(); const res = await fetch(`${BASE}/api/o/${slug}/events`, { headers: { cookie: c.cookie }, signal: ctl.signal });
  const rd = res.body.getReader(), dec = new TextDecoder(); let buf = '';
  for (;;) { const { value } = await rd.read(); buf += dec.decode(value, { stream: true }); const m = /data: (\{.*"type":"hello".*\})/.exec(buf); if (m) { c.close = () => ctl.abort(); return JSON.parse(m[1]).cid; } }
}
const eight = ['Leo', '阿青', '周周', 'Mia', '老K', 'Nana', 'Kiki', 'Tom'].map(u => U[u]);
for (const c of eight) { c.cid = await sseCid(c); const x = await c(`/api/o/${slug}/voice/join`, { cid: c.cid }); if (!x.members) throw new Error(x.error); }
for (const [loc, nm] of [['zh-CN', 'zh'], ['en-US', 'en']]) {
  const p = await page(viewer9, `/o/${slug}`, { width: 1280, height: 800 }, false, loc);
  await p.waitForSelector('#voiceDock #vJoin');
  const d = await until(() => p.evaluate(() => { const j = document.querySelector('#vJoin'), w = document.querySelector('#voiceDock .vd-full'); return j && j.disabled && w ? { btn: j.textContent.trim(), warn: w.textContent.trim() } : null; }));
  ok(d && (nm === 'zh' ? d.btn === '已满 8 人' && d.warn === '语音已满 8 人，有人离开后就能加入' : /Full \(8 people\)/.test(d.btn) && /Voice is full \(8 people\)/.test(d.warn)), `${nm}：加入按钮禁用「${d && d.btn}」+ 提示「${d && d.warn}」`);
  if (nm === 'zh') { // 服务端硬上限：第 9 个人绕过界面直接调接口也进不去
    viewer9.cid = await sseCid(viewer9); const x = await viewer9(`/api/o/${slug}/voice/join`, { cid: viewer9.cid });
    ok(x.code === 'voice_full' && x.error === '语音已满 8 人，有人离开后就能加入', `服务端拒绝第 9 个人：${x.code}「${x.error}」`);
    viewer9.close();
  }
  await p.locator('#voiceDock').screenshot({ path: OUT(`v07-voice-full-${nm}`) });
  if (nm === 'en') {
    await eight[0](`/api/o/${slug}/voice/leave`, { cid: eight[0].cid });
    const en = await until(() => p.evaluate(() => { const j = document.querySelector('#vJoin'); return j && !j.disabled && !document.querySelector('#voiceDock .vd-full'); }));
    ok(en, '有人离开 → 第 9 个人的加入按钮马上可用');
    await p.locator('#voiceDock').screenshot({ path: OUT('v07-voice-freed-en') });
  }
  await p.context().close();
}
eight.forEach(c => c.close && c.close());
await b.close();
console.log('\nPERF ' + JSON.stringify(perf));
console.log(fails ? `\n${fails} 项失败` : '\n全部通过'); process.exit(fails ? 1 : 0);
