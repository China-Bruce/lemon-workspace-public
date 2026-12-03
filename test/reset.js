// 找回密码：自己启动一个带「假 SMTP 服务器」的站点，验证邮件发送、一次性 token、过期、限流、不暴露账号是否存在
//   用法：node test/reset.js            （不需要先启动服务）
const net = require('net');
const path = require('path');
const os = require('os');
const fs = require('fs');
const crypto = require('crypto');
const { spawn } = require('child_process');
const assert = require('assert');
const ok = (c, m) => { assert(c, m); console.log('  ✓', m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ROOT = path.join(__dirname, '..');

// ---- 假 SMTP：支持 EHLO / AUTH PLAIN / MAIL / RCPT / DATA，把收到的邮件存下来 ----
const mails = [];
let authSeen = null;
const smtp = net.createServer(sock => {
  let buf = '', data = null;
  sock.write('220 fake.smtp ESMTP\r\n');
  sock.on('data', d => {
    buf += d.toString();
    let i;
    while ((i = buf.indexOf('\r\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 2);
      if (data !== null) {
        if (line === '.') { mails.push(data.join('\r\n')); data = null; sock.write('250 OK queued\r\n'); }
        else data.push(line.replace(/^\.\./, '.'));
        continue;
      }
      const cmd = line.split(' ')[0].toUpperCase();
      if (cmd === 'EHLO') sock.write('250-fake.smtp\r\n250-AUTH PLAIN LOGIN\r\n250 8BITMIME\r\n');
      else if (cmd === 'AUTH') { authSeen = Buffer.from(line.split(' ')[2] || '', 'base64').toString(); sock.write('235 Authenticated\r\n'); }
      else if (cmd === 'MAIL' || cmd === 'RCPT') sock.write('250 OK\r\n');
      else if (cmd === 'DATA') { data = []; sock.write('354 go\r\n'); }
      else if (cmd === 'QUIT') { sock.write('221 bye\r\n'); sock.end(); }
      else sock.write('250 OK\r\n');
    }
  });
});
const listen = s => new Promise(r => s.listen(0, '127.0.0.1', () => r(s.address().port)));

async function boot(env) {
  const port = await new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  const db = path.join(os.tmpdir(), `lw-reset-${process.pid}-${port}.db`);
  const proc = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(port), DB_FILE: db, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; proc.stdout.on('data', d => (log += d)); proc.stderr.on('data', d => (log += d));
  for (let i = 0; i < 100 && !/已启动/.test(log); i++) await sleep(50);
  return { base: `http://127.0.0.1:${port}`, db, proc, log: () => log };
}
function client(BASE) {
  const c = async (p, body, method) => {
    const r = await fetch(BASE + p, { method: method || (body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json', cookie: c.cookie }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) c.cookie = sc.split(';')[0];
    return { status: r.status, ...(await r.json().catch(() => ({}))) };
  };
  c.cookie = ''; return c;
}
const textOf = raw => {
  // 取出 text/plain 部分的 base64 正文并解码
  const m = /Content-Type: text\/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n([\s\S]*?)\r\n(--|$)/.exec(raw);
  return m ? Buffer.from(m[1].replace(/\s+/g, ''), 'base64').toString('utf8') : '';
};
const waitMail = async (n, ms = 3000) => { for (let t = 0; t < ms && mails.length < n; t += 50) await sleep(50); return mails[n - 1]; };

(async () => {
  const smtpPort = await listen(smtp);
  const S = await boot({ SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtpPort), SMTP_USER: 'bot@lemon.test', SMTP_PASS: 'pw', SMTP_FROM: 'Lemon Workspace <bot@lemon.test>', PUBLIC_URL: 'https://lemon.test' });
  try {
    const { DatabaseSync } = require('node:sqlite');
    const D = new DatabaseSync(S.db);
    const U = client(S.base);
    const email = 'reset' + Date.now() + '@example.com';
    let r = await U('/api/register', { username: '重设' + Date.now().toString(36).slice(-4), password: 'oldpass1', avatar: 'a1', agree: true, email });
    ok(r.me && r.me.email === email, '注册（带邮箱）');
    const name = r.me.username;
    const G = client(S.base);
    console.log('不暴露账号是否存在');
    const a = await G('/api/password/forgot', { email: 'nobody' + Date.now() + '@example.com' });
    const b = await G('/api/password/forgot', { email: email.toUpperCase() });
    ok(a.status === 200 && b.status === 200 && a.message === b.message, '不存在的邮箱和存在的邮箱返回完全一样的提示');
    ok((await G('/api/password/forgot', { email: 'bad' })).status === 400, '邮箱格式不对会提示（不涉及账号是否存在）');
    console.log('发信');
    const m1 = await waitMail(1);
    ok(m1 && mails.length === 1, '只给真实存在的邮箱发了 1 封信');
    ok(authSeen === '\0bot@lemon.test\0pw', 'SMTP AUTH PLAIN 用的是 SMTP_USER / SMTP_PASS');
    ok(/^Subject: =\?UTF-8\?B\?/m.test(m1) && /^To: .*example\.com/m.test(m1), '中文主题按 RFC 2047 编码，收件人正确');
    const link1 = (/https:\/\/lemon\.test\/reset\?token=([a-f0-9]{64})/.exec(textOf(m1)) || [])[0];
    ok(link1, '邮件里有重设链接，并且使用 PUBLIC_URL：' + (link1 || '').slice(0, 40) + '…');
    const tok1 = link1.split('=')[1];
    const row = D.prepare('SELECT * FROM password_resets ORDER BY id DESC LIMIT 1').get();
    ok(row.token_hash === crypto.createHash('sha256').update(tok1).digest('hex') && !JSON.stringify(row).includes(tok1), '数据库里只存 token 的 sha256，不存明文');
    ok(row.expires_at - row.created_at === 30 * 60 * 1000, '有效期 30 分钟');
    ok((await G('/api/password/reset?token=' + tok1)).valid === true, '链接校验：有效');
    console.log('一次性 / 旧链接作废');
    await G('/api/password/forgot', { email });
    const tok2 = /token=([a-f0-9]{64})/.exec(textOf(await waitMail(2)))[1];
    ok((await G('/api/password/reset?token=' + tok1)).valid === false, '重新申请后，旧链接作废');
    ok((await G('/api/password/reset', { token: tok1, password: 'newpass1' })).status === 400, '用旧链接重设失败');
    ok((await G('/api/password/reset', { token: tok2, password: '123' })).status === 400, '新密码太短会被拒绝');
    r = await G('/api/password/reset', { token: tok2, password: 'newpass1' });
    ok(r.ok && r.username === name, '用新链接重设成功');
    ok((await U('/api/me')).me === null, '重设后所有旧会话失效（需要重新登录）');
    ok((await client(S.base)('/api/login', { username: name, password: 'oldpass1' })).status === 400, '旧密码不能再登录');
    ok((await client(S.base)('/api/login', { username: name, password: 'newpass1' })).me, '新密码可以登录');
    ok((await G('/api/password/reset', { token: tok2, password: 'again123' })).status === 400, '同一个链接不能用第二次');
    console.log('过期');
    await G('/api/password/forgot', { email });
    const tok3 = /token=([a-f0-9]{64})/.exec(textOf(await waitMail(3)))[1];
    D.prepare('UPDATE password_resets SET expires_at = ? WHERE token_hash = ?').run(Date.now() - 1000, crypto.createHash('sha256').update(tok3).digest('hex'));
    r = await G('/api/password/reset', { token: tok3, password: 'later123' });
    ok(r.status === 400 && /过期/.test(r.error), '超过 30 分钟的链接失效');
    console.log('限流');
    r = await G('/api/password/forgot', { email });
    await sleep(500);
    ok(r.status === 200 && r.message === a.message && mails.length === 3, '同一邮箱 1 小时内第 4 次：提示不变，但不再发信');
    r = await G('/api/password/forgot', { email: 'other' + Date.now() + '@example.com' });
    ok(r.status === 429, '同一 IP 15 分钟内第 6 次申请被限流');
    D.close();
  } finally { S.proc.kill(); }

  console.log('没配置 SMTP：链接打印在日志里');
  const S2 = await boot({ SMTP_HOST: '', PUBLIC_URL: '' });
  try {
    ok(/未配置 SMTP_HOST/.test(S2.log()), '启动日志提示未配置 SMTP');
    const U = client(S2.base), email = 'log' + Date.now() + '@example.com';
    await U('/api/register', { username: '日志' + Date.now().toString(36).slice(-4), password: 'secret123', avatar: 'a1', agree: true, email });
    await U('/api/password/forgot', { email });
    for (let i = 0; i < 40 && !/reset\?token=/.test(S2.log()); i++) await sleep(50);
    ok(new RegExp(S2.base.replace(/[.:/]/g, '\\$&') + '/reset\\?token=[a-f0-9]{64}').test(S2.log()), '日志里有完整的重设链接（未设 PUBLIC_URL 时用请求的域名）');
    ok((await fetch(S2.base + '/forgot')).status === 200 && (await fetch(S2.base + '/reset?token=x')).status === 200, '/forgot 与 /reset 页面可以打开');
  } finally { S2.proc.kill(); }
  smtp.close();
  console.log('\n找回密码 全部通过');
  process.exit(0);
})().catch(e => { console.error('✗', e.message); process.exit(1); });
