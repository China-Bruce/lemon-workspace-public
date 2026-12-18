# Lemon Workspace · 2.5D 远程办公室（v0.28）

一个可以一起上班的虚拟办公室：工位、走动、语音、聊天、任务和商店都在同一个 2.5D 房间里。本仓库是面向公开的源码快照。

在线体验：[www.lemonworkspace.com](https://www.lemonworkspace.com)

## 功能

- **多办公室**：自己创建或加入办公室（8 / 12 个工位，多种场景和皮肤），办公室之间数据完全隔离。还没有办公室的新人会先进入体验办公室。
- **2.5D 房间**：认领工位、在房间里走动、倒咖啡等活动；昼夜随本机时间变化；可换视角和皮肤。桌上可以摆装饰，办公室可添置公共设施；宠物共 12 种（含小狐狸、小刺猬、小企鹅、小熊猫），买了多只可以同时放出来，每只单独收起 / 放出（其他装饰仍是每类只摆一件）；宠物会在空地上走，靠得太近时画面会轻轻错开；金刚鹦鹉会在房间上空飞一阵、停一阵，飞行时双翅展开扇动。
- **语音**：办公室成员可加入语音（最多 8 人）、开关麦克风。部分网络需要配置 TURN（见下方配置）。生产环境请使用 HTTPS，浏览器才允许使用麦克风。
- **聊天栏**：办公室右侧一条可收起的窄栏（手机上是底部抽屉），成员可发单行文字（最多 200 字，纯文本显示）。每个办公室一份记录，只保留最近 300 条；新消息通过已有的实时通道推给本办公室成员。旁观者看不到，体验办公室只显示示例对话。
- **我的工作**：按日期、按时间（周视图）、按任务三种看法，可拖动改时间或日期；另有工作进度。任务只属于当前办公室。
- **今日状态**：墙上的单行气泡，展示成员今天写的状态，可点开编辑。
- **广场与加入方式**：广场可发招募、浏览办公室；支持邀请链接 / 二维码、申请加入、公开旁观，以及管理员可选的「允许陌生人加入」。可把办公室设为官方。
- **商店与积分**：每日签到领积分，兑换个人装饰、照片头像、宠物和公共设施。支持充值（人工核对）；收款码请自行放置，不在本仓库中。
- **桌上足球**：可添置球桌，单人练习或与同事对战。
- **背景音乐**：全办公室同步播放（默认关闭收听，只影响自己）；管理员可限制谁能切歌，全站可在后台关闭。
- **账号**：用户名 + 密码 + 邮箱注册（邮箱只用于找回密码，不会公开）。支持昵称、中英双语、手机端操作。
- **管理**：办公室管理员可邀请、移出成员、管理设施和设置。全站管理员访问 `/admin`，可处理用户、办公室、积分和充值等。举报功能默认关闭。

## 安装与运行

需要 Node.js 18+（推荐 22 LTS）。

```bash
npm install
npm start                 # http://127.0.0.1:3100
```

- 首次启动会自动创建 `data/office.db`。
- 默认全站管理员用户名是 `admin`：先注册一个叫 `admin` 的账号，再打开 `/admin`。
- 本地用 `http://127.0.0.1` 或 `http://localhost` 可以使用麦克风；用局域网 IP 访问时，浏览器通常要求 HTTPS 才给麦克风。
- `DEMO_DATA=1 npm start` 会生成演示数据（密码 `demo123`）。不要在正式环境打开。

配置可用环境变量，或写在 `ecosystem.config.js` 的 `env` 里。仓库里的 `.env.example` 是一份占位示例，复制为 `.env` 后按需修改（不要把真实密钥或收款码提交进仓库）。改完 PM2 配置后执行 `pm2 restart lemon-workspace --update-env`。

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `SITE_NAME` | Lemon Workspace | 网站名称 |
| `PUBLIC_URL` | 未设置 | 邀请链接、二维码和 SEO 绝对地址用的域名，如 `https://lemonworkspace.com`。不填就用当前访问的域名，上线请填写 |
| `PORT` / `HOST` | 3100 / 127.0.0.1 | 监听地址。生产环境建议只听本机，前面再放反向代理 |
| `DB_FILE` | data/office.db | SQLite 路径 |
| `ADMIN_USERNAMES` | admin | 全站管理员用户名，逗号分隔。上线后请立刻注册这些名字 |
| `COOKIE_SECURE` | 未设置 | 设为 `1` 时 Cookie 只走 HTTPS，上线 HTTPS 后请打开 |
| `MAX_OFFICES_PER_USER` | 10 | 每人最多创建几个办公室 |
| `DAY_START_HOUR` / `DAY_END_HOUR` | 8 / 18 | 默认工作时段；更晚结束的任务需要勾选加班 |
| `SIGNUP_POINTS` / `CHECKIN_POINTS` | 100 / 10 | 注册赠送 / 每日签到积分 |
| `STREAK_BONUS_PER_DAY` / `STREAK_BONUS_MAX` | 2 / 10 | 连续签到奖励及封顶 |
| `PAY_QRCODE` / `PAYEE_NAME` | /pay-qrcode.png / 同 SITE_NAME | 统一收款码路径和收款方名称。把图片放在 `public/pay-qrcode.png`（本仓库不收录真实收款码）；按档位的码放 `public/pay/alipay-<金额>.png` 或 `.webp` |
| `RECHARGE_TIERS` | 6/60, 30/330, 68/780, 128/1500 | 充值档位 JSON，例如 `[{"id":"t6","yuan":6,"points":60}]` |
| `SMTP_HOST` | 未设置 | 找回密码邮件服务器。不填则不发信，只把重设链接打到日志里 |
| `SMTP_PORT` / `SMTP_SECURE` | 587（`SMTP_SECURE=1` 时 465） | 465 为直接 TLS；587 会尝试 STARTTLS |
| `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | 未设置 | 发信账号（多数邮箱要用授权码）和发件人 |
| `TURN_URL` / `TURN_SECRET` | 未设置 | 可选。部分网络下语音需要 TURN；推荐用 `TURN_SECRET` 让服务端签发临时凭证，不要把长期密码下发到浏览器 |
| `STUN_URLS` | 公共 STUN | 逗号分隔 |
| `TURN_USER` / `TURN_PASS` / `TURN_TTL` | 未设置 / 21600 | 固定 TURN 账号（不推荐）和临时凭证有效期（秒） |
| `VOICE_LOG_DAYS` / `VOICE_KICK_COOLDOWN` | 180 / 120 | 语音进出记录保留天数；被移出后的冷却秒数 |
| `FOOS_DAILY_CAP` | 20 | 桌上足球同事对战每日局数上限（`0` 为不限）；单人练习不限 |
| `SESSION_DAYS` | 30 | 登录有效天数 |
| `TZ_NAME` | Asia/Shanghai | 「今天」按哪个时区计算 |
| `TERMS_VERSION` | 2026-10-draft | 用户协议版本号，注册时记录 |
| `REPORTS_ENABLED` | 未设置（关闭） | 设为 `1` 或 `true` 打开举报功能 |
| `SQLITE_DRIVER` | auto | 可强制 `node` 或 `better` |
| `DEMO_DATA` | 未设置 | `1` 生成演示数据，`0` 删除演示数据 |

`deploy/nginx-lemonworkspace.conf` 是一份反向代理示例（把站点反代到本机 `3100`，并为实时推送关闭缓冲）。生产环境请自行准备域名、HTTPS 证书和进程管理（例如 PM2）。

### 测试

```bash
npm run test:all          # 在空闲端口起临时服务器和全新数据库，跑完整接口测试，跑完关闭并删库
node test/run.js smoke    # 只跑指定的一组
```

测试会注册账号、改数据，因此默认拒绝连接生产端口 3100、非本机地址，以及 `data/` 下或名为 `office.db` 的数据库。浏览器端到端测试在 `test/e2e/`（Playwright）。

## 许可证

代码以 MIT 协议授权（见 [LICENSE](LICENSE)）；音乐授权见 [LICENSES/MUSIC.md](LICENSES/MUSIC.md)。
