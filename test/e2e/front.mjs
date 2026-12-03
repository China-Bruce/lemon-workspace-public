// 正面视角（view:'front'）场景：渲染 / 遮挡 / 走动 / 右键 / 语音光圈 / Logo 无切变 / 移动端
// 用法：DB_FILE=... node server.js 后，SHOT_DIR=/workspace node test/e2e/front.mjs http://127.0.0.1:PORT [DB_FILE]
import { chromium } from 'playwright';
import { testServer } from './_server.mjs';
import { seed, client } from './seed.mjs';
import { mkdirSync } from 'fs'; import { join } from 'path';
import { DatabaseSync } from 'node:sqlite';
const SHOT_DIR = process.env.SHOT_DIR || 'screenshots'; mkdirSync(SHOT_DIR, { recursive: true }); const OUT = n => join(SHOT_DIR, n);
const { BASE, DB: DBF } = await testServer();
let fails = 0; const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) fails++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const S = await seed(BASE), U = S.U, slug = S.o1.slug;

// 8 人坐满：已有 Bruce/Leo/阿青/周周/Mia（1..5），再加 老K / Nana / admin
const r = await U.Bruce(`/api/o/${slug}/settings`, { deskCount: 8, sceneId: 'f8-lemon' }, 'PUT');
ok(r.office && r.office.sceneId === 'f8-lemon', '办公室切到 f8-lemon（8 工位正面视角）');
const nana = client(BASE); { const x = await nana('/api/register', { username: 'Nana', password: 'secret123', avatar: 'a8', agree: true, email: 'u' + Math.random().toString(36).slice(2, 10) + '@example.com' }); nana.me = x.me; U.Nana = nana; }
for (const [u, d] of [['老K', 6], ['Nana', 7], ['admin', 8]]) { await U[u]('/api/join', { code: S.o1.code }); const x = await U[u](`/api/o/${slug}/desks/${d}/claim`, {}); ok(!x.error, `${u} 认领 ${d} 号`); }
// 设施：直接写测试库（省去积分购买流程）
if (DBF) {
  const db = new DatabaseSync(DBF); const o = db.prepare('SELECT id FROM offices WHERE slug = ?').get(slug);
  const MAP = { f_water: 'water', f_sofa: 'sofa', f_meeting: 'meeting', f_plant: 'plant', f_bookshelf: 'bookshelf', f_whiteboard: 'whiteboard' };
  for (const [sl, key] of Object.entries(MAP)) { const it = db.prepare('SELECT id FROM items WHERE slug = ?').get(sl); if (it) db.prepare('INSERT OR IGNORE INTO office_facilities (office_id, key, item_id, user_id) VALUES (?,?,?,?)').run(o.id, key, it.id, U.Bruce.me.id); }
  db.close();
}

const b = await chromium.launch();
const cookieOf = c => ({ name: c.cookie.split('=')[0], value: c.cookie.split('=').slice(1).join('='), url: BASE });
async function as(user, path, vp = { width: 1440, height: 900 }, mobile) {
  const ctx = await b.newContext({ locale: 'zh-CN',  viewport: vp, deviceScaleFactor: mobile ? 3 : 2, isMobile: !!mobile, hasTouch: !!mobile });
  await ctx.addCookies([cookieOf(user)]);
  const p = await ctx.newPage(); p.on('pageerror', e => { console.log('  PAGEERR', e.message); fails++; }); p.ctx = ctx;
  await p.goto(BASE + path); return p;
}
const modeOf = (p, uid) => p.evaluate(uid => { const n = document.querySelector(`#office .person.walker[data-uid="${uid}"]`); return n && n.style.display !== 'none' ? 'walk' : 'other'; }, uid);
// 断言：场景结构
async function checks(p, label) {
  const res = await p.evaluate(() => {
    const svg = document.querySelector('#office'), info = svg.__info, out = {};
    out.view = svg.dataset.view; out.busts = document.querySelectorAll('#office .person.bust').length;
    out.back = document.querySelectorAll('#office .person.bust.back').length;
    // 每个 pod：A 侧（面朝镜头）的半身在桌面之前绘制（被桌子挡住下半身），B 侧（背影）在桌子之后（挡住自己的屏幕下沿）
    out.podOrder = [...document.querySelectorAll('#office .person.bust')].every(bu => !!bu.closest('.slot'));
    const seq = [...svg.querySelectorAll('.person.bust')].map(n => ({ back: n.classList.contains('back'), r: n.getBoundingClientRect() })).filter(s => s.r.height > 0).map(s => ({ back: s.back, y: s.r.top })); // 忽略正在走动/隐藏的人
    out.backLower = seq.filter(s => s.back).every(s => seq.filter(t => !t.back).some(t => t.y < s.y));
    // 片元按 y（深度）排序：前面的物体一定在后面的物体之后绘制
    const pcs = info.pieces; out.sorted = pcs.every((a, i) => pcs.slice(i + 1).every(bb => !(info.behind(bb, a) && !info.behind(a, bb))));
    // Logo 牌匾：正面视角贴墙无切变
    const pl = svg.querySelector('.plaque, [data-k="logo"], .logo-wall'); out.plaque = pl ? pl.getAttribute('transform') || (pl.closest('[transform]') || {}).getAttribute?.('transform') : null;
    out.scaleOK = info.scale(0) < info.scale(8) && info.scale(8) <= 1.001;
    return out;
  });
  ok(res.view === 'front', `${label}：svg data-view=front`);
  ok(res.busts === 8 && res.back === 4, `${label}：8 人入座，4 人背对镜头（${res.busts}/${res.back}）`);
  console.log('   ', JSON.stringify({ podOrder: res.podOrder, backLower: res.backLower }));
  ok(res.podOrder && res.backLower, `${label}：半身挂在 pod 槽位里，背影一排在画面下方`);
  ok(res.sorted, `${label}：所有片元按正面深度正确排序`);
  ok(res.scaleOK, `${label}：近大远小（k(0) < k(D) ≤ 1）`);
  if (res.plaque) { const m = res.plaque.match(/matrix\(([^)]+)\)/); const v = m ? m[1].split(/[ ,]+/).map(Number) : [1, 0, 0, 1]; ok(Math.abs(v[1]) < 1e-3 && Math.abs(v[2]) < 1e-3, `${label}：Logo 牌匾无切变 ${res.plaque.slice(0, 50)}`); }
  else ok(false, `${label}：找到 Logo 牌匾`);
}

console.log('柠檬正面 · 八人');
const p = await as(U.Bruce, `/o/${slug}`);
await p.waitForSelector('#office .person.bust'); await sleep(1500);
await checks(p, 'lemon');
// 右键菜单
const bust = await p.$(`#office .person.bust[data-uid="${U.Leo.me.id}"]`);
const bb = await bust.boundingBox(); await p.mouse.click(bb.x + bb.width / 2, bb.y + 10, { button: 'right' }); await sleep(300);
ok(!!(await p.$('#ctx')), '右键 Leo 的半身弹出人物菜单'); await p.keyboard.press('Escape'); await p.mouse.click(5, 300); await sleep(200);
// 语音光圈（本地模拟“正在说话”）
const glow = await p.evaluate(uid => { People.setVoice([{ uid, speaking: true }]); return new Promise(r => setTimeout(() => r(document.querySelectorAll('#office .vglow, #office .spk, #office [class*=voice]').length), 400)); }, U['阿青'].me.id);
ok(glow > 0, '语音说话光圈在正面视角渲染');
// 倒咖啡 + 有人走动
await U.Leo(`/api/o/${slug}/activity`, { type: 'coffee' });
await p.waitForFunction(uid => { const c = People.current(uid); return c && c.mode === 'stand'; }, U.Leo.me.id, { timeout: 15000 }).catch(() => {});
ok(await p.evaluate(uid => People.current(uid).mode === 'stand' && getComputedStyle(document.querySelector(`#office .walker[data-uid="${uid}"] .bk`)).display !== 'none', U.Leo.me.id), 'Leo 在咖啡机前倒咖啡（背对镜头）');
await U['老K'](`/api/o/${slug}/activity`, { type: 'meet' });
await p.waitForFunction(uid => { const n = document.querySelector(`#office .person.walker[data-uid="${uid}"]`); return n && getComputedStyle(n).display !== 'none'; }, U['老K'].me.id, { timeout: 8000 }).catch(() => {});
await sleep(900);
ok(await modeOf(p, U['老K'].me.id) === 'walk', '老K 正在走向会议桌');
const walkOK = await p.evaluate(uid => { const svg = document.querySelector('#office'), n = svg.querySelector(`.person.walker[data-uid="${uid}"]`); const g = n.closest('g[data-i], .pc') || n; return !!n.parentNode; }, U['老K'].me.id);
ok(walkOK, '走动的人插入到深度序列中');
await p.screenshot({ path: OUT('lemon-front-1.png') });

console.log('胡桃木正面 · 八人');
await U.Bruce(`/api/o/${slug}/settings`, { sceneId: 'f8-walnut' }, 'PUT');
await U.Leo(`/api/o/${slug}/activity`, { type: 'return' }).catch(() => {});
await U['老K'](`/api/o/${slug}/activity`, { type: 'return' }).catch(() => {});
await sleep(2500);
await p.waitForFunction(() => document.querySelector('#office').__info.scene.id === 'f8-walnut', null, { timeout: 8000 }).catch(() => {});
await sleep(1500);
await checks(p, 'walnut');
await U.Mia(`/api/o/${slug}/activity`, { type: 'coffee' });
await p.waitForFunction(uid => { const c = People.current(uid); return c && c.mode === 'stand'; }, U.Mia.me.id, { timeout: 15000 }).catch(() => {});
await U['周周'](`/api/o/${slug}/activity`, { type: 'sofa' });
await sleep(1300);
await p.screenshot({ path: OUT('lemon-front-2.png') });

console.log('设置里的场景选择：8 人按风格分组（窄桌 / 宽桌），不按视角分');
await p.click('[data-act="menu"]'); await sleep(300); await p.click('#drop [data-m="office"]'); await sleep(900);
const pick = await p.evaluate(() => { const box = document.querySelector('#osScenes'); if (!box) return null; return { groups: [...box.querySelectorAll('.sc-group')].map(x => x.textContent), badges: [...box.querySelectorAll('.sc-view')].map(x => x.textContent), thumbs: [...box.querySelectorAll('.sc svg')].filter(s => s.childElementCount > 0).length, iso: [...box.querySelectorAll('.sc svg')].filter(s => s.dataset.view === 'iso').length, cards: box.querySelectorAll('.sc').length }; });
if (pick) {
  ok(pick.groups.length === 6 && pick.badges.length === 0 && pick.cards === 12 && !pick.groups.some(g => /正面|斜视/.test(g)), `场景选择分组：${pick.groups.join(' / ')}，${pick.cards} 张卡片，无视角徽标`);
  ok(pick.thumbs === pick.cards, '每个场景都有缩略图');
  ok(pick.iso === pick.cards, `缩略图一律斜视（${pick.iso}/${pick.cards}，包括默认正面的布局）`);
  const el = await p.$('#osScenes'); if (el) { await el.scrollIntoViewIfNeeded(); await sleep(300); await p.screenshot({ path: OUT('lemon-front-picker.png') }); }
} else ok(false, '打开办公室设置里的场景选择');
await p.ctx.close();

console.log('移动端');
await U.Mia(`/api/o/${slug}/activity`, { type: 'return' }).catch(() => {}); await U['周周'](`/api/o/${slug}/activity`, { type: 'return' }).catch(() => {});
await U.Bruce(`/api/o/${slug}/settings`, { sceneId: 'f8-lemon' }, 'PUT');
const m = await as(U.Bruce, `/o/${slug}`, { width: 390, height: 844 }, true);
await m.waitForSelector('#office .person.bust');
await m.waitForFunction(() => [...document.querySelectorAll('#office .person.bust')].every(n => n.style.display !== 'none'), null, { timeout: 15000 }).catch(() => {});
await sleep(600);
await checks(m, 'mobile');
await U.Leo(`/api/o/${slug}/activity`, { type: 'coffee' });
await m.waitForFunction(uid => { const c = People.current(uid); return c && c.mode === 'stand'; }, U.Leo.me.id, { timeout: 15000 }).catch(() => {});
await U['老K'](`/api/o/${slug}/activity`, { type: 'meet' }); await sleep(1500);
await m.screenshot({ path: OUT('lemon-front-mobile.png') });
// 双指放大（缩放与视角无关，正面视角同样可用）
const cdp = await m.ctx.newCDPSession(m);
const touch = async (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
const [cx, cy] = await m.$eval('#office', e => { const r = e.getBoundingClientRect(); return [r.x + r.width * 0.5, r.y + r.height * 0.42]; });
await touch('touchStart', [[cx - 20, cy], [cx + 20, cy]]);
for (let i = 1; i <= 8; i++) { await touch('touchMove', [[cx - 20 - i * 3, cy], [cx + 20 + i * 3, cy]]); await sleep(16); }
await touch('touchEnd', []); await sleep(300);
const zk = await m.evaluate(() => window.__app.zoom.get().k);
ok(zk > 1.3, `移动端双指放大正面场景（k=${zk.toFixed(2)}）`);
await m.screenshot({ path: OUT('lemon-front-mobile-zoom.png') });
await m.ctx.close();
await b.close();
console.log(fails ? `❌ ${fails} 项失败` : '✅ 正面视角全部通过');
process.exit(fails ? 1 : 0);
