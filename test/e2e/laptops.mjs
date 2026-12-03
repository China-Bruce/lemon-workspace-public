// 笔记本朝向检查：每个场景 × 斜视 / 正面，把桌组放大截图（屏幕应朝向坐着的人，键盘在屏幕和人之间，背面灯标朝对面）
//   用法：SHOT_DIR=/workspace node laptops.mjs http://127.0.0.1:PORT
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
const list = await p.evaluate(() => Scenes.SCENES.map(s => s.id));
const cells = [];
for (const id of list) for (const view of ['iso', 'front']) cells.push([id, view]);
const PER = 6;
for (let g = 0; g * PER < cells.length; g++) {
  const part = cells.slice(g * PER, g * PER + PER);
  const res = await p.evaluate(part => {
    document.body.innerHTML = '<div id="sheet" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:8px;background:#F6F3EC;width:1264px"></div>';
    const sheet = document.getElementById('sheet'), info = [];
    for (const [id, view] of part) {
      const sc = Scenes.byId[id];
      const cell = document.createElement('div');
      cell.style.cssText = 'background:#fff;border-radius:10px;padding:4px 6px;font:12px sans-serif;color:#555';
      cell.innerHTML = `<div>${id} · ${view}</div><svg width="616" height="250" style="display:block"></svg>`;
      sheet.appendChild(cell);
      const svg = cell.querySelector('svg');
      // 偶数工位有人（屏幕亮），奇数空着
      const desks = Array.from({ length: sc.seats }, (_, i) => ({ id: i + 1, user: i % 2 === 0 || i === 1 ? { id: 100 + i, username: 'u' + i } : null, decor: [] }));
      Office.render(svg, { sceneId: id, desks, view, facilities: {} });
      const tops = [...svg.querySelectorAll('.desk-top')];
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      tops.forEach(t => { const bb = t.getBBox(); x0 = Math.min(x0, bb.x); y0 = Math.min(y0, bb.y); x1 = Math.max(x1, bb.x + bb.width); y1 = Math.max(y1, bb.y + bb.height); });
      svg.querySelectorAll('.desk').forEach(t => { const bb = t.getBBox(); x0 = Math.min(x0, bb.x); y0 = Math.min(y0, bb.y); x1 = Math.max(x1, bb.x + bb.width); y1 = Math.max(y1, bb.y + bb.height); });
      svg.setAttribute('viewBox', `${x0 - 10} ${y0 - 10} ${x1 - x0 + 20} ${y1 - y0 + 20}`);
      info.push({ id, view, laptops: tops.length, actual: svg.dataset.view });
    }
    return info;
  }, part);
  for (const r of res) if (!r.laptops) { console.log('  ✗', r.id, r.view, '没有笔记本'); fails++; }
  await p.locator('#sheet').screenshot({ path: `${OUT}/lemon-v4b-laptops-${g + 1}.png` });
  console.log('  ✓', res.map(r => `${r.id}/${r.actual}`).join(' '));
}
await b.close();
if (fails) { console.log(`✗ ${fails} 项失败`); process.exit(1); }
console.log('✓ 笔记本截图完成');
