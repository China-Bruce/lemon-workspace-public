// Lemon Workspace v0.05（package.json 0.0.5）—— 版本号来自 package.json，不需要在这里改
// PM2 配置：pm2 start ecosystem.config.js
// 修改后执行：pm2 restart lemon-workspace --update-env
module.exports = {
  apps: [
    {
      name: 'lemon-workspace',
      script: 'server.js',
      cwd: __dirname,
      instances: 1,            // 必须单进程：SQLite 单文件 + 实时推送 / 语音信令在进程内存里
      exec_mode: 'fork',
      max_memory_restart: '400M',
      time: true,
      env: {
        NODE_ENV: 'production',
        HOST: '127.0.0.1',     // 只监听本机，由 Nginx 对外
        PORT: 3100,            // 与 Nginx 配置里的 proxy_pass 端口一致
        SITE_NAME: 'Lemon Workspace',
        PUBLIC_URL: 'https://lemonworkspace.com', // 邀请链接 / 二维码用的域名；不填就用浏览器当前访问的域名
        ADMIN_USERNAMES: 'admin', // 全站管理员用户名（逗号分隔），部署后立刻注册
        COOKIE_SECURE: '1',    // 上了 HTTPS 后保持为 1；仅 HTTP 调试时改为 0
        CHECKIN_POINTS: 10,
        SIGNUP_POINTS: 100,
        PAY_QRCODE: '/pay-qrcode.png',
        PAYEE_NAME: 'Lemon Workspace',
        MAX_OFFICES_PER_USER: 10,
        // —— 语音 ——（不填 TURN 也能用，但部分公司网络 / 4G 下可能连不上，见 README「语音与 TURN」）
        // TURN_URL: 'turn:turn.lemonworkspace.com:3478?transport=udp,turn:turn.lemonworkspace.com:3478?transport=tcp',
        // TURN_SECRET: '与 coturn 的 static-auth-secret 相同的一串随机字符',
        // —— 找回密码邮件 ——（不填 SMTP_HOST 就不发信，只把重设链接打印到 pm2 logs）
        // SMTP_HOST: 'smtp.exmail.qq.com',
        // SMTP_PORT: 465,           // 465 = 直接 TLS；587 = STARTTLS
        // SMTP_USER: 'no-reply@lemonworkspace.com',
        // SMTP_PASS: '邮箱的授权码',
        // SMTP_FROM: 'Lemon Workspace <no-reply@lemonworkspace.com>',
        // —— 治理 ——
        VOICE_LOG_DAYS: 180,      // 语音进出记录保留天数（只有谁/哪个办公室/进出时间/IP，不录音）
        VOICE_KICK_COOLDOWN: 120, // 被移出语音后多少秒内不能重新加入
        TERMS_VERSION: '2026-10-draft', // 用户协议版本号；律师定稿后改掉，记录每个人同意的是哪一版
        // RECHARGE_TIERS: '[{"id":"t6","yuan":6,"points":60},{"id":"t30","yuan":30,"points":330}]',
      },
    },
  ],
};
