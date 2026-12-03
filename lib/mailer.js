// 发邮件（找回密码用）：手写的极简 SMTP 客户端，只依赖 Node 自带的 net / tls，不需要装任何包
//   SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS / SMTP_FROM 都在环境变量里配置
//   465 端口 = 直接 TLS（SMTPS）；其它端口（587 / 25）先明文连接，服务器支持就自动 STARTTLS
//   没配置 SMTP_HOST 时不发信，只把邮件内容（含重置链接）打印到服务器日志里
const net = require('net');
const tls = require('tls');
const os = require('os');
const crypto = require('crypto');

const env = () => ({
  host: String(process.env.SMTP_HOST || '').trim(),
  port: Number(process.env.SMTP_PORT) || (String(process.env.SMTP_SECURE) === '1' ? 465 : 587),
  user: String(process.env.SMTP_USER || ''),
  pass: String(process.env.SMTP_PASS || ''),
  from: String(process.env.SMTP_FROM || process.env.SMTP_USER || ''),
  secure: String(process.env.SMTP_SECURE || '') === '1' || Number(process.env.SMTP_PORT) === 465,
  // 自签名证书的内网邮件服务器可以设 SMTP_INSECURE=1（不校验证书）
  insecure: String(process.env.SMTP_INSECURE || '') === '1',
});
const configured = () => !!env().host;

// RFC 2047：非 ASCII 的邮件头（中文主题 / 发件人名字）用 UTF-8 Base64 编码
const encWord = s => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, 'utf8').toString('base64')}?=`);
const fmtAddr = a => { const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(a); return m && m[1] ? `${encWord(m[1].replace(/^"|"$/g, ''))} <${m[2]}>` : a.trim(); };
const bareAddr = a => { const m = /<([^>]+)>/.exec(a); return (m ? m[1] : a).trim(); };
const b64lines = s => Buffer.from(s, 'utf8').toString('base64').replace(/.{1,76}/g, '$&\r\n');

function buildMessage({ from, to, subject, text, html }) {
  const boundary = 'lw_' + crypto.randomBytes(12).toString('hex');
  const domain = (bareAddr(from).split('@')[1] || os.hostname()).replace(/[^\w.-]/g, '');
  const head = [
    `From: ${fmtAddr(from)}`, `To: ${fmtAddr(to)}`, `Subject: ${encWord(subject)}`,
    `Date: ${new Date().toUTCString()}`, `Message-ID: <${crypto.randomBytes(16).toString('hex')}@${domain}>`, 'MIME-Version: 1.0',
  ];
  if (!html) return [...head, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', b64lines(text)].join('\r\n');
  return [...head, `Content-Type: multipart/alternative; boundary="${boundary}"`, '',
    `--${boundary}`, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', b64lines(text),
    `--${boundary}`, 'Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', b64lines(html),
    `--${boundary}--`, ''].join('\r\n');
}

/** 和服务器一问一答：读取完整的（可能多行的）响应 */
function session(sock) {
  let buf = '', waiting = null, err = null;
  const lines = [];
  const pump = () => {
    if (!waiting) return;
    if (err) { const w = waiting; waiting = null; return w.rej(err); }
    // 多行响应：250-xxx … 250 xxx（第 4 个字符是空格表示最后一行）
    const idx = lines.findIndex(l => /^\d{3}( |$)/.test(l));
    if (idx < 0) return;
    const got = lines.splice(0, idx + 1), w = waiting; waiting = null;
    w.res({ code: Number(got[idx].slice(0, 3)), lines: got });
  };
  const onData = d => { buf += d.toString('utf8'); let i; while ((i = buf.indexOf('\n')) >= 0) { lines.push(buf.slice(0, i).replace(/\r$/, '')); buf = buf.slice(i + 1); } pump(); };
  const onErr = e => { err = e; pump(); };
  const onClose = () => { err = err || new Error('SMTP 连接被关闭'); pump(); };
  const attach = s => { s.on('data', onData); s.on('error', onErr); s.on('close', onClose); };
  const detach = s => { s.off('data', onData); s.off('error', onErr); s.off('close', onClose); };
  attach(sock);
  const api = {
    sock,
    read: () => new Promise((res, rej) => { waiting = { res, rej }; pump(); }),
    async cmd(line, expect) {
      api.sock.write(line + '\r\n');
      const r = await api.read();
      if (expect && !expect.includes(r.code)) throw new Error(`SMTP ${line.split(' ')[0]} 失败：${r.lines.join(' | ')}`);
      return r;
    },
    swap(newSock) { detach(api.sock); api.sock = newSock; attach(newSock); },
  };
  return api;
}

async function send({ to, subject, text, html }) {
  const c = env();
  if (!c.host) {
    console.log(`[mail] 未配置 SMTP_HOST，邮件没有真正发出，内容如下：\n  收件人：${to}\n  主题：${subject}\n  ${text.replace(/\n/g, '\n  ')}`);
    return { logged: true };
  }
  const from = c.from || c.user;
  if (!from) throw new Error('请设置 SMTP_FROM（发件人地址）');
  const tlsOpts = { host: c.host, servername: c.host, rejectUnauthorized: !c.insecure };
  const sock = await new Promise((res, rej) => {
    const s = c.secure ? tls.connect({ ...tlsOpts, port: c.port }) : net.connect({ host: c.host, port: c.port });
    s.setTimeout(20000, () => s.destroy(new Error('SMTP 连接超时')));
    s.once(c.secure ? 'secureConnect' : 'connect', () => res(s));
    s.once('error', rej);
  });
  const S = session(sock);
  try {
    const greet = await S.read();
    if (greet.code !== 220) throw new Error('SMTP 问候失败：' + greet.lines.join(' | '));
    const me = os.hostname().replace(/[^\w.-]/g, '') || 'localhost';
    let ehlo = await S.cmd(`EHLO ${me}`, [250]);
    if (!c.secure && ehlo.lines.some(l => /STARTTLS/i.test(l))) {
      await S.cmd('STARTTLS', [220]);
      const t = await new Promise((res, rej) => { const x = tls.connect({ ...tlsOpts, socket: S.sock }, () => res(x)); x.once('error', rej); });
      S.swap(t);
      ehlo = await S.cmd(`EHLO ${me}`, [250]);
    }
    if (c.user) {
      const caps = ehlo.lines.join(' ').toUpperCase();
      if (/AUTH[ =][^\n]*PLAIN/.test(caps) || !/AUTH[ =][^\n]*LOGIN/.test(caps)) {
        await S.cmd('AUTH PLAIN ' + Buffer.from(`\0${c.user}\0${c.pass}`).toString('base64'), [235]);
      } else {
        await S.cmd('AUTH LOGIN', [334]);
        await S.cmd(Buffer.from(c.user).toString('base64'), [334]);
        await S.cmd(Buffer.from(c.pass).toString('base64'), [235]);
      }
    }
    await S.cmd(`MAIL FROM:<${bareAddr(from)}>`, [250]);
    await S.cmd(`RCPT TO:<${bareAddr(to)}>`, [250, 251]);
    await S.cmd('DATA', [354]);
    // 点号转义：正文里以 "." 开头的行前面再加一个 "."
    const body = buildMessage({ from, to, subject, text, html }).replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');
    await S.cmd(body + '\r\n.', [250]);
    await S.cmd('QUIT').catch(() => {});
    return { sent: true };
  } finally { S.sock.destroy(); }
}

module.exports = { send, configured, buildMessage };
