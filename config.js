// 所有可配置项：优先读取环境变量（可在 ecosystem.config.js 里设置）
const num = (v, d) => (v === undefined || v === '' || isNaN(Number(v)) ? d : Number(v));

function parseTiers(raw) {
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

// 版本号：package.json 里是 semver（0.0.5），对外显示成 v0.05（页面右上角用户面板底部、管理后台标题旁、启动日志、/api/site）
const semver = (() => { try { return require('./package.json').version || '0.0.0'; } catch { return '0.0.0'; } })();
const displayVersion = (v => { const [a, b, c] = v.split('.').map(Number); return a === 0 && b === 0 ? `v0.${String(c).padStart(2, '0')}` : `v${v}`; })(semver);

module.exports = {
  version: displayVersion,   // 显示用版本号，如 v0.05
  semver,                    // package.json 的 version，如 0.0.5
  // 网站名称（可随时修改）
  siteName: process.env.SITE_NAME || 'Lemon Workspace',
  publicUrl: String(process.env.PUBLIC_URL || '').trim().replace(/\/+$/, ''), // 邀请链接用的域名（如 https://lemonworkspace.com）；不填 = 用浏览器当前访问的域名
  port: num(process.env.PORT, 3100),
  host: process.env.HOST || '127.0.0.1',
  dbFile: process.env.DB_FILE || require('path').join(__dirname, 'data', 'office.db'),
  timezone: process.env.TZ_NAME || 'Asia/Shanghai',
  deskCount: Math.min(8, Math.max(1, num(process.env.DESK_COUNT, 8))), // 初始工位数（1–8），之后可在页面「办公室设置」里改
  // 时间轴默认范围（小时）
  dayStartHour: num(process.env.DAY_START_HOUR, 8),
  dayEndHour: num(process.env.DAY_END_HOUR, 18),
  // 积分
  signupPoints: num(process.env.SIGNUP_POINTS, 100),
  checkinPoints: num(process.env.CHECKIN_POINTS, 10),
  streakBonusPerDay: num(process.env.STREAK_BONUS_PER_DAY, 2), // 连续签到每多一天额外 +2
  streakBonusMax: num(process.env.STREAK_BONUS_MAX, 10),       // 连续奖励封顶
  // 充值
  payQrcode: process.env.PAY_QRCODE || '/pay-qrcode.png',
  payeeName: process.env.PAYEE_NAME || process.env.SITE_NAME || 'Lemon Workspace',
  rechargeTiers: parseTiers(process.env.RECHARGE_TIERS) || [
    { id: 't6', yuan: 6, points: 60 },
    { id: 't30', yuan: 30, points: 330 },
    { id: 't68', yuan: 68, points: 780 },
    { id: 't128', yuan: 128, points: 1500 },
  ],
  // 管理员用户名，逗号分隔
  admins: (process.env.ADMIN_USERNAMES || 'admin').split(',').map(s => s.trim()).filter(Boolean),
  sessionDays: num(process.env.SESSION_DAYS, 30),
  cookieSecure: process.env.COOKIE_SECURE === '1',
  // 多办公室
  defaultOfficeName: process.env.DEFAULT_OFFICE_NAME || '我们的办公室', // 旧数据迁移出来的默认办公室名称
  maxOfficesPerUser: num(process.env.MAX_OFFICES_PER_USER, 10),         // 每人最多创建几个办公室
  // 语音（WebRTC）ICE 服务器
  stunUrls: (process.env.STUN_URLS || 'stun:stun.cloudflare.com:3478,stun:stun.miwifi.com:3478,stun:stun.l.google.com:19302').split(',').map(s => s.trim()).filter(Boolean),
  turnUrls: (process.env.TURN_URL || '').split(',').map(s => s.trim()).filter(Boolean), // 例如 turn:turn.lemonworkspace.com:3478?transport=udp,turns:turn.lemonworkspace.com:5349?transport=tcp
  turnSecret: process.env.TURN_SECRET || '',  // 推荐：coturn use-auth-secret 的 static-auth-secret，下发临时凭证
  turnUser: process.env.TURN_USER || '',      // 或者：固定用户名 / 密码
  turnPass: process.env.TURN_PASS || '',
  turnTtl: num(process.env.TURN_TTL, 6 * 3600), // 临时凭证有效期（秒）
  voiceMax: 8,
  foosDailyCap: num(process.env.FOOS_DAILY_CAP, 20), // 桌上足球「同事对战」每人每天最多几局（0 = 不限）；单人练习不限、不涉及积分
  // 安全与治理
  voiceLogDays: num(process.env.VOICE_LOG_DAYS, 180),        // 语音进出记录保留天数（只记谁/哪个办公室/进出时间/IP，不录音）
  voiceKickCooldownSec: num(process.env.VOICE_KICK_COOLDOWN, 120), // 被踢出语音后多久内不能重新加入
  termsVersion: process.env.TERMS_VERSION || '2026-10-draft',
  // 举报功能开关：默认关闭（不显示举报入口，举报接口返回「举报功能已关闭」）；代码和已有举报记录都保留，设 REPORTS_ENABLED=1 即可重新打开
  reportsEnabled: /^(1|true|on|yes)$/i.test(String(process.env.REPORTS_ENABLED || '')),
  // 3D 自习室与室外菜地：默认仅对指定办公室开启（逗号分隔 slug，或 '*' 表示全部开启）
  office3dSlugs: String(process.env.OFFICE_3D_SLUGS !== undefined ? process.env.OFFICE_3D_SLUGS : '6w46nnm').split(',').map(s => s.trim().toLowerCase()).filter(Boolean),
  // 菜地生长时间倍率（默认 1；仅测试时可设极小值加速成熟）
  farmTimeScale: Math.max(0.00001, num(process.env.FARM_TIME_SCALE, 1)),
};
