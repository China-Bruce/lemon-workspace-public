// 演示数据：管理员 + 6 人，两个办公室
export function client(BASE) { const c = async (p, body, method) => { const r = await fetch(BASE + p, { method: method || (body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json', cookie: c.cookie }, body: body ? JSON.stringify(body) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0]; return { status: r.status, ...(await r.json().catch(() => ({}))) }; }; c.cookie = ''; return c; }
export async function seed(BASE) {
  const T = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date());
  const U = {};
  const reg = async (u, a) => { const c = client(BASE); const r = await c('/api/register', { username: u, password: 'secret123', avatar: a, agree: true, email: 'u' + Math.random().toString(36).slice(2, 10) + '@example.com' }); if (!r.me) throw new Error(u + ' ' + r.error); c.me = r.me; U[u] = c; return c; };
  const adm = await reg('admin', 'a7'); await adm('/api/login', { username: 'admin', password: 'secret123' });
  const bruce = await reg('Bruce', 'a4');
  const o1 = (await bruce('/api/offices', { name: '柠檬产品部', deskCount: 6 })).office;
  const code1 = (await bruce(`/api/o/${o1.slug}`)).office.inviteCode;
  const people = [['Leo', 'a3', 1], ['阿青', 'a2', 2], ['周周', 'a9', 4], ['Mia', 'a6', 5]];
  await bruce(`/api/o/${o1.slug}/desks/3/claim`, {});
  for (const [u, a, d] of people) { const c = await reg(u, a); await c('/api/join', { code: code1 }); await c(`/api/o/${o1.slug}/desks/${d}/claim`, {}); }
  const tasks = { Bruce: [['Lemon Workspace 开发', '09:00', '12:00', 'sand'], ['移动端联调', '14:00', '18:00', 'sky']], Leo: [['产品需求评审', '09:00', '11:00', 'sky'], ['用户访谈整理', '13:30', '17:30', 'lilac']], 阿青: [['视觉稿 v2', '10:00', '16:00', 'rose']], 周周: [['数据看板接口', '10:00', '18:00', 'slate']], Mia: [['客户支持', '09:00', '12:30', 'sage']] };
  for (const [u, ts] of Object.entries(tasks)) for (const [title, start, end, color] of ts) await U[u]('/api/tasks', { date: T, title, start, end, color, office: o1.slug });
  const k = await reg('老K', 'a5');
  const o2 = (await k('/api/offices', { name: '运维小屋', deskCount: 4 })).office;
  const code2 = (await k(`/api/o/${o2.slug}`)).office.inviteCode;
  await k(`/api/o/${o2.slug}/desks/1/claim`, {});
  await bruce('/api/join', { code: code2 });
  return { U, o1: { ...o1, code: code1 }, o2: { ...o2, code: code2 }, T };
}
