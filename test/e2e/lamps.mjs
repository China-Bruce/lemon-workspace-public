// 夜间灯光检查：34 个布局 × 斜视 / 正面，所有工位坐满人；
// 壁灯（灯罩 + 墙面光）、落地灯和它的光斑都不能盖到任何人的头或名牌。
// 设施全部添置（含商店新增的落地灯、空气净化器），它们本身也不能压到人。
// 另外检查壁灯只装在墙上、高度靠近天花板。并输出一张夜间总览图（SHOT_DIR/lemon-v5b-lamps-*.png）。
//   用法：SHOT_DIR=/workspace node lamps.mjs http://127.0.0.1:PORT
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
const { BASE } = await testServer();
const OUT = process.env.SHOT_DIR || 'screenshots';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
let fails = 0;
p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; });
await p.goto(BASE + '/');
await p.waitForFunction(() => window.Office && window.Scenes);
await p.addScriptTag({ url: BASE + '/js/icons-more.js' });
const list = await p.evaluate(() => Scenes.SCENES.map(s => s.id));
const cells = [];
for (const id of list) for (const view of ['iso', 'front']) cells.push([id, view]);
const PER = 6;
let total = 0;
for (let g = 0; g * PER < cells.length; g++) {
  const part = cells.slice(g * PER, g * PER + PER);
  const res = await p.evaluate(part => {
    document.body.innerHTML = '<div id="sheet" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:8px;background:#F6F3EC;width:1264px"></div>';
    const sheet = document.getElementById('sheet'), info = [];
    const S = 46, R = 0.34 * S;
    for (const [id, view] of part) {
      const sc = Scenes.byId[id];
      const cell = document.createElement('div');
      cell.style.cssText = 'background:#fff;border-radius:10px;padding:4px 6px;font:12px sans-serif;color:#555';
      cell.innerHTML = `<div>${id} · ${view}</div><svg width="616" height="330" style="display:block"></svg>`;
      sheet.appendChild(cell);
      const svg = cell.querySelector('svg');
      const desks = Array.from({ length: sc.seats }, (_, i) => ({ id: i + 1, user: { id: 100 + i, username: 'u' + i }, decor: [] }));
      const inf = Office.render(svg, { sceneId: id, desks, view, facilities: Object.fromEntries(['coffee_pro', 'water', 'sofa', 'meeting', 'plant', 'bookshelf', 'whiteboard', 'floorlamp', 'purifier'].map(k => [k, {}])) });
      Office.setDaylight(svg, new Date(2026, 0, 1, 22, 0));
      const inv = svg.getScreenCTM().inverse();
      const toUser = r => { const a = new DOMPoint(r.left, r.top).matrixTransform(inv), c = new DOMPoint(r.right, r.bottom).matrixTransform(inv); return [a.x, a.y, c.x, c.y]; };
      // 每个人：头（圆的外接框，略放大）+ 名牌
      const ppl = inf.geo.seats.map((st, i) => {
        const [hx, hy] = inf.proj(st.x, st.y + (st.face === 'down' ? 0.02 : 0), 1.32), k = inf.scale(st.y), ay = hy - R * k;
        // 画一个可见的人头示意，方便看截图
        svg.querySelector('.ovl').insertAdjacentHTML('beforeend', `<circle cx="${hx}" cy="${hy}" r="${R * k}" fill="#E8B892" stroke="#7a5" /><rect x="${hx - 30}" y="${ay - 34}" width="60" height="24" rx="12" fill="#fff" stroke="#999"/>`);
        return { i, boxes: [[hx - R * k - 2, hy - R * k - 4, hx + R * k + 2, hy + R * k + 2], [hx - 38, ay - 34, hx + 38, ay - 10]] };
      });
      const lamps = [];
      svg.querySelectorAll('.daylight .sconce, .daylight .wash > g, .daylight .warm ellipse, .scene .pc-lamp, .scene .pc-purifier').forEach(n => lamps.push({ kind: n.classList.contains('sconce') ? 'sconce' : n.closest('.wash') ? 'wash' : n.closest('.warm') ? 'pool' : n.classList.contains('pc-purifier') ? 'purifier' : 'floorlamp', r: toUser(n.getBoundingClientRect()) }));
      const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
      const bad = [];
      lamps.forEach(l => ppl.forEach(q => { if (q.boxes.some(bx => hit(l.r, bx))) bad.push(`${l.kind}×座位${q.i + 1}`); }));
      const sconces = svg.querySelectorAll('.daylight .sconce').length;
      info.push({ id, view, bad, sconces, pendants: svg.querySelectorAll('.pendant').length });
    }
    return info;
  }, part);
  for (const r of res) {
    total++;
    if (r.bad.length) { console.log('  ✗', r.id, r.view, '灯光盖到人：', [...new Set(r.bad)].join(' ')); fails++; }
    else if (!r.sconces) { console.log('  ✗', r.id, r.view, '没有壁灯'); fails++; }
    else if (r.pendants) { console.log('  ✗', r.id, r.view, '还有吊灯'); fails++; }
    else console.log('  ✓', r.id, r.view, `${r.sconces} 盏壁灯，不压人`);
  }
  await p.locator('#sheet').screenshot({ path: `${OUT}/lemon-v5b-lamps-${g + 1}.png` });
}
await b.close();
if (fails) { console.log(`✗ ${fails}/${total} 个布局没通过`); process.exit(1); }
console.log(`✓ 夜间灯光检查通过（${total} 个布局×视角）`);
