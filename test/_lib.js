// 测试公共工具：HTTP 客户端（带 Cookie）、SSE 监听、注册/登录、建办公室并邀请
const assert = require('assert');
const BASE = require('./_guard').base();
const ok = (c, m) => { assert(c, m); console.log('  ✓', m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
function client() {
  const c = async (path, body, method) => {
    const r = await fetch(BASE + path, { method: method || (body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json', cookie: c.cookie }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
    return { status: r.status, ...(await r.json().catch(() => ({}))) };
  };
  c.cookie = '';
  /** 办公室内接口：c.o('/desks/1/claim', {}) → /api/o/<slug>/desks/1/claim */
  c.o = (path, body, method) => c(`/api/o/${c.slug}${path}`, body, method);
  return c;
}
/** 打开 SSE，收集消息。s.ended：连接是否已被服务器关闭 */
async function sse(cookie, path) {
  const ctl = new AbortController();
  const r = await fetch(BASE + path, { headers: { cookie }, signal: ctl.signal });
  const msgs = [], waiters = [];
  const s = { msgs, headers: r.headers, status: r.status, ended: false, close: () => ctl.abort() };
  s.wait = (pred, ms = 3000) => new Promise((res, rej) => {
    const hit = msgs.find(pred); if (hit) return res(hit);
    const t = setTimeout(() => rej(new Error('等待实时消息超时')), ms);
    waiters.push({ pred, res: m => { clearTimeout(t); res(m); } });
  });
  s.untilEnded = (ms = 3000) => new Promise((res, rej) => { const t0 = Date.now(); const tick = () => (s.ended ? res(true) : Date.now() - t0 > ms ? rej(new Error('连接没有被关闭')) : setTimeout(tick, 30)); tick(); });
  (async () => {
    const dec = new TextDecoder(); let buf = '';
    try {
      for await (const chunk of r.body) {
        buf += dec.decode(chunk, { stream: true });
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, i); buf = buf.slice(i + 2);
          const line = block.split('\n').find(l => l.startsWith('data: '));
          if (!line) continue;
          const m = JSON.parse(line.slice(6)); msgs.push(m);
          for (const w of waiters.splice(0)) (w.pred(m) ? w.res(m) : waiters.push(w));
        }
      }
    } catch {}
    s.ended = true;
  })();
  return s;
}
/** 注册（已存在则登录） */
async function user(name, pw = 'pass1234', avatar = 'a1') {
  const c = client();
  let r = await c('/api/register', { username: name, password: pw, avatar, agree: true, email: 'u' + Math.random().toString(36).slice(2, 10) + '@example.com' });
  if (r.status !== 200) r = await c('/api/login', { username: name, password: pw });
  assert(r.me, `用户 ${name} 登录失败：${r.error}`);
  c.me = r.me; return c;
}
/** owner 建一个办公室，其他人用邀请码加入；所有人的 c.slug 指向它 */
async function office(owner, others = [], opts = {}) {
  const r = await owner('/api/offices', { name: opts.name || '测试办公室' + Math.random().toString(36).slice(2, 6), deskCount: opts.deskCount || 8 });
  assert(r.office, '建办公室失败：' + r.error);
  owner.slug = r.office.slug;
  const code = (await owner.o('')).office.inviteCode;
  for (const c of others) { const j = await c('/api/join', { code }); assert(j.office, '加入失败：' + j.error); c.slug = r.office.slug; }
  return { slug: r.office.slug, code };
}
module.exports = { BASE, ok, sleep, client, sse, user, office, assert };
