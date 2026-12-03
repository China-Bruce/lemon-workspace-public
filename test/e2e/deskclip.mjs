// 桌面视角：别的桌子的桌腿 / 桌沿、椅子的下半截不能画到自己的桌面上（应被自己的桌面挡住）
// 34 个布局 × 每个工位（工位都坐满人），在自己桌面的投影多边形里取点做命中测试：最上层不能是「低于桌面」的别人家具。
// 用法：node deskclip.mjs http://127.0.0.1:PORT   （全新的临时数据库）  SHOT_DIR=… 时保存 Bruce 那种情况的截图
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed } from './seed.mjs';
const { BASE } = await testServer();
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const S = await seed(BASE), slug = S.o1.slug;
const b = await chromium.launch();
const ctx = await b.newContext({ locale: 'zh-CN', viewport: { width: 1600, height: 900 } });
const c = S.U.Bruce.cookie; await ctx.addCookies([{ name: c.split('=')[0], value: c.split('=').slice(1).join('='), url: BASE }]);
const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; });
await p.goto(`${BASE}/o/${slug}`); await p.waitForSelector('.person');
// 商店扩充的物品图（icons-more.js）也一起加载：新绿植 / 花 / 台灯 / 相框 / 杯子都摆上，落地灯、空气净化器等设施全部添置
await p.addScriptTag({ url: BASE + '/js/icons-more.js' });
await p.evaluate(() => new Promise((res, rej) => { if (window.DeskView) return res(); const s = document.createElement('script'); s.src = '/js/desk.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); }));
const res = await p.evaluate(() => {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('style', 'position:fixed;left:0;top:0;width:1600px;height:900px;z-index:99999;background:#EDE8E1');
  document.body.appendChild(svg);
  const FOC = 640, NEAR = 0.06, { VW, VH } = DeskView, Tz = 0.78;
  const inPoly = (pt, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c; } return c; };
  const out = [];
  for (const sc of Scenes.SCENES) {
    const FAC = ['coffee_pro', 'water', 'sofa', 'meeting', 'plant', 'bookshelf', 'whiteboard', 'floorlamp', 'purifier'];
    const n = sc.seats, geo = Geo.build(sc, new Set(FAC));
    const NEW = { plant: ['succulent', 'pothos', 'snake', 'terrarium', 'bonsai'], flower: ['daisy', 'babysbreath', 'lavender', 'rose', 'hydrangea', 'cherry'], lamp: ['lemonlamp', 'lantern', 'saltlamp', 'cloudlamp', 'moonlamp', 'banker'], frame: ['polaroid', 'pcat', 'stars', 'wave', 'abstract', 'herbarium', 'calli'], cup: ['americano', 'soda', 'lemontea', 'cocoa', 'boba', 'gaiwan'] };
    const desks = Array.from({ length: n }, (_, i) => ({ idx: i, user: { id: 1000 + i, username: 'u' + i, nick: '', avatar: 'a' + (1 + i % 8) }, decor: Object.entries(NEW).map(([category, l]) => ({ category, slug: l[i % l.length] })) }));
    for (let i = 0; i < n; i++) {
      const me = desks[i].user;
      const info = DeskView.render(svg, { sceneId: sc.id, desks, me, facilities: Object.fromEntries(FAC.map(k => [k, {}])), live: { online: desks.map(d => d.user.id) } });
      const seat = geo.seats[i], tb = geo.pods[seat.pod].table, cam = DeskView.camera(seat);
      const toCam = q => { const rx = q[0] - cam.x, ry = q[1] - cam.y, rz = q[2] - cam.z, h = rx * cam.dx + ry * cam.dy; return [-rx * cam.dy + ry * cam.dx, h * cam.sp + rz * cam.cp, h * cam.cp - rz * cam.sp]; };
      // 自己桌面（z = Tz）的投影：在桌面矩形上取格点再投影（只取相机前方的），保证取样点都在桌面上
      // 桌面四角投影成多边形，往里缩 3px，屏幕上每 5px 取一个点
      const P = [[tb.x0, tb.y0], [tb.x1, tb.y0], [tb.x1, tb.y1], [tb.x0, tb.y1]].map(([x, y]) => { const q = toCam([x, y, Tz]); return [VW / 2 + FOC * q[0] / q[2], VH / 2 - FOC * q[1] / q[2]]; });
      const cx = P.reduce((s, q) => s + q[0], 0) / 4, cy = P.reduce((s, q) => s + q[1], 0) / 4;
      const Pin = P.map(([x, y]) => { const d = Math.hypot(x - cx, y - cy) || 1; return [x - (x - cx) / d * 3, y - (y - cy) / d * 3]; });
      const pts = [];
      for (let sy = 3; sy < VH - 3; sy += 5) for (let sx = 3; sx < VW - 3; sx += 5) if (inPoly([sx, sy], Pin)) pts.push([sx, sy]);
      const r = svg.getBoundingClientRect(), kx = r.width / VW, ky = r.height / VH;
      const bad = {};
      for (const [sx, sy] of pts) {
        const el = document.elementFromPoint(r.left + sx * kx, r.top + sy * ky); if (!el) continue;
        const tbl = el.closest('.dk-table'), under = el.closest('.dk-under');
        let why = '';
        if (tbl && +tbl.dataset.pod !== seat.pod) why = '邻桌 ' + tbl.dataset.pod + (el.closest('.dk-leg') ? ' 桌腿' : ' 桌沿');
        else if (under && !(tbl && +tbl.dataset.pod === seat.pod && !el.closest('.dk-leg'))) why = under.dataset.what || 'under';
        if (why) bad[why] = (bad[why] || 0) + 1;
      }
      out.push({ sc: sc.id, seat: i, face: seat.face, pts: pts.length, bad, ms: info && info.ms });
    }
  }
  svg.remove(); return out;
});
const byScene = {};
res.forEach(r => { (byScene[r.sc] = byScene[r.sc] || []).push(r); });
for (const [id, rs] of Object.entries(byScene)) {
  const badSeats = rs.filter(r => Object.keys(r.bad).length);
  ok(!badSeats.length, `${id}：${rs.length} 个工位，自己桌面上没有穿模` + (badSeats.length ? '：' + badSeats.map(r => `#${r.seat}(${r.face}) ${JSON.stringify(r.bad)}`).join('; ') : ''));
}
ok(res.every(r => r.pts > 40), '每个工位都在桌面上取到足够的点（' + Math.min(...res.map(r => r.pts)) + '+）');
console.log(`  共 ${res.length} 个工位，最长渲染 ${Math.max(...res.map(r => r.ms || 0)).toFixed(1)} ms`);
await b.close();
console.log(fails ? `\n${fails} 项失败` : '\n全部通过'); process.exit(fails ? 1 : 0);
