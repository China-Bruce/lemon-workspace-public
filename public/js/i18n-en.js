/* Lemon Workspace i18n 英文词典（「中文|English」，{} 为占位符）。
 * 浏览器里只有界面语言是英文时才加载（i18n.js 在 <head> 里按需插入本文件），中文用户不下载；Node 端由 i18n.js require。
 * 新增文案：在这里加一行「中文|English」即可。 */
(function (root) {
  const RAW = String.raw`
Lemon Workspace · 远程办公室|Lemon Workspace · Remote Office
办公室|Office
我的工作|My Work
只显示你自己的安排|Only your own schedule is shown
‹ 上个月|‹ Prev month
本月|This month
下个月 ›|Next month ›
工作进度|Work Progress
每个人今天在做什么|What everyone is working on today
‹ 前一天|‹ Prev day
今天|Today
后一天 ›|Next day ›
菜单|Menu
放大|Zoom in
缩小|Zoom out
适应屏幕|Fit to screen
查看工作进度|View work progress
管理后台 · Lemon Workspace|Admin · Lemon Workspace
管理后台|Admin Console
← 返回办公室|← Back to office
{} · {}风格|{0} · {1} style
公共设施|Facilities
绿植|Plants
花|Flowers
台灯|Desk lamps
相框|Frames
杯子|Cups
音乐|Music
见面礼|Welcome gift
登录奖励|Login reward
购买|Purchase
充值|Top-up
管理员调整|Admin adjustment
请求失败|Request failed
{}月{}日|{0}/{1}
周日|Sun
周一|Mon
周二|Tue
周三|Wed
周四|Thu
周五|Fri
周六|Sat
{} · {}/{} 个工位有人|{0} · {1}/{2} desks taken
{}/{} 个工位有人|{0}/{1} desks taken
登录 / 注册|Log in / Sign up
装饰商店|Shop
商店|Shop
播放中|Playing
工位音乐|Desk music
邀请同事|Invite teammates
已领取 · 连续 {} 天|Claimed · {0}-day streak
已领取|Claimed
连续 {} 天|{0}-day streak
{} 积分 · 连续 {} 天|{0} points · {1}-day streak
视角和皮肤只影响你自己看到的画面|View and skin only change what you see
例如：柠檬设计部|e.g. Lemon Design Team
领取今日积分|Claim today's points
积分|Points
充值积分|Top up points
离开工位|Leave desk
成员与邀请|Members & invites
办公室设置|Office settings
本办公室的举报|Reports in this office
退出这个办公室|Leave this office
更换头像|Change avatar
退出登录|Log out
已离开工位|You left your desk
暂停|Pause
播放|Play
在你的工位上播放已购买的环境声，帮你进入专注状态。|Play the ambient sounds you bought at your desk to help you focus.
在线|Online
离线|Offline
同事|Teammate
登录后即可认领工位|Log in to claim a desk
要从 {} 号工位换到 {} 号吗？|Move from desk {0} to desk {1}?
你是以平台管理员身份旁观，不能认领工位|You're observing as a site admin and can't claim desks
已认领 {} 号工位|Desk {0} claimed
倒咖啡|Get coffee
去咖啡机倒一杯，倒完自动回工位|Grab a cup at the coffee machine, then head back automatically
走动一下|Take a walk
在办公室里随便走走，活动筋骨|Stroll around the office and stretch
去窗边放松|Relax by the window
站到窗边看看风景，点「回到工位」再回来|Enjoy the view by the window; tap "Back to desk" to return
喝水|Get water
去饮水机接杯水|Get a glass at the water dispenser
看会儿书|Read a bit
去书架翻一本书|Pick a book from the bookshelf
沙发小憩|Sofa break
去沙发坐一会儿|Sit on the sofa for a while
去会议桌|Go to meeting table
到会议桌聊几句|Have a quick chat at the meeting table
咖啡机|Coffee machine
饮水机|Water dispenser
沙发|Sofa
会议桌|Meeting table
书架|Bookshelf
活动|Activities
办公室还没有{}，可以去商店「公共设施」添置|This office has no {0} yet — add one under "Facilities" in the shop
办公室还没有{}，可以去商店「公共设施」里添置|This office has no {0} yet — add one under "Facilities" in the shop
需添置|Needs purchase
回到工位|Back to desk
状态|Status
清除状态|Clear status
认领工位后才能打招呼|Claim a desk to say hi
打招呼|Say hi
查看今日工作|View today's work
举报|Report
移出语音|Remove from voice
管理|Manage
移出办公室并拉黑|Remove & block
· 我|· me
{} 号工位|Desk {0}
号工位|Desk
你向 {} 打了个招呼 👋|You said hi to {0} 👋
把 {} 移出语音？TA 短时间内不能重新加入。|Remove {0} from voice? They won't be able to rejoin for a short while.
已把 {} 移出语音|Removed {0} from voice
返回办公室|Back to office
TA 今天还没有排计划|No plans for today yet
你的账号已被封禁|Your account has been banned
你已被移出这个办公室|You were removed from this office
{} 向你打了个招呼 👋|{0} said hi to you 👋
亚克力|Acrylic
木质|Wood
发光|Glow
当前 Logo 已上传，选择新图片可替换|A logo is uploaded — choose a new image to replace it
还没有上传 Logo，墙上默认挂 Lemon Workspace 品牌牌匾|No logo yet — the wall shows the Lemon Workspace plaque by default
移除 Logo|Remove logo
只影响「{}」。调小工位数时，多出来的工位上的同事会被请回“未入座”。|Only affects "{0}". When reducing desks, people on removed desks become "unseated".
办公室名称|Office name
邀请权限|Invite permission
仅管理员可邀请（勾选后普通成员看不到邀请码和邀请链接）|Only admins can invite (members won't see the invite code or link)
工位数量|Number of desks
场景风格|Scene style
Logo 墙|Logo wall
选择图片|Choose image
PNG / JPG / SVG / WebP，≤ 2MB；会自动裁掉空白边并适配铭牌|PNG / JPG / SVG / WebP, ≤ 2MB; blank margins are trimmed automatically to fit the plaque
去除白色背景（白底 JPG 推荐勾选）|Remove white background (recommended for white JPGs)
墙面效果预览|Wall preview
取消|Cancel
保存设置|Save settings
移除后墙上会挂默认的品牌牌匾，确定吗？|After removing, the wall shows the default brand plaque. Continue?
已移除 Logo|Logo removed
工位减到 {} 个后，{} 会被请回“未入座”，确定吗？|With {0} desks, {1} will become "unseated". Continue?
办公室设置已保存|Office settings saved
正面|Front
斜视|Oblique
{}风格 · {} 个工位|{0} style · {1} desks
欢迎回来|Welcome back
创建账号|Create account
登录后认领工位、记录今天的工作。|Log in to claim a desk and log today's work.
注册即送 {} 积分，每天登录还能再领。|Get {0} points for signing up, plus more every day you log in.
选择头像|Choose avatar
我已阅读并同意|I have read and agree to the
《用户协议》|Terms of Service
和|and
《隐私政策》|Privacy Policy
登录|Log in
注册并进入|Sign up & enter
注册|Sign up
用户名|Username
密码|Password
请先阅读并勾选同意《用户协议》和《隐私政策》|Please read and accept the Terms of Service and Privacy Policy first
选一个喜欢的形象。|Pick a look you like.
保存|Save
+{} 积分（含连续 {} 天奖励 +{}）|+{0} points (incl. {1}-day streak bonus +{2})
+{} 积分，今天也要好好工作|+{0} points — have a great day at work
还没有积分记录|No points history yet
我的积分|My points
积分可在装饰商店兑换工位装饰物。|Spend points in the shop on desk decorations.
当前余额|Balance
连续登录|Login streak
{} 天|{0} days
大家|Everyone
由 {} 添置|Added by {0}
添置|Add
摆放中|On desk
已拥有|Owned
收起|Put away
摆上|Display
兑换|Redeem
公共设施只属于「{}」，每件只需一人购买，本办公室的同事都能使用。|Facilities belong to "{0}" only. One person buys each and everyone in this office can use it.
个人装饰跟着你走：在你加入的每个办公室，你的工位上都会摆着它（同类只摆一件）。|Personal decor goes with you: it appears on your desk in every office you join (one per type).
先进入一个办公室再逛商店|Enter an office before visiting the shop
余额|Balance
全部|All
登录后即可兑换装饰|Log in to redeem decorations
旁观模式下不能购买|Can't buy while observing
用 {} 积分为整个办公室添置「{}」？\n添置后所有同事都能使用，并显示「由 {} 添置」。|Spend {0} points to add "{1}" for the whole office?\nEveryone can use it and it will show "Added by {2}".
已为办公室添置「{}」，大家都能用啦|"{0}" added to the office — everyone can use it now
已兑换「{}」，已摆到你的工位上|Redeemed "{0}" — it's on your desk
已兑换「{}」，认领工位后就能看到它|Redeemed "{0}" — claim a desk to see it
已兑换「{}」|Redeemed "{0}"
积分不足|Not enough points
积分不足，可以每日领取或充值|Not enough points — claim daily points or top up
登录后才能充值积分|Log in to top up points
待确认|Pending
已到账|Credited
未通过|Rejected
多送 {}|+{0} bonus
¥{} · {} 积分|¥{0} · {1} points
最近申请|Recent requests
扫码付款后提交申请，管理员核对到账后会为你加上积分。|Scan to pay, then submit a request. An admin will add the points once payment is confirmed.
选择档位，用微信或支付宝扫右侧收款码|Choose an amount and scan the QR code with WeChat or Alipay
付款时|When paying,
备注你的用户名「{}」|add your username "{0}" as the note
点击下方「我已付款，提交申请」|Click "I've paid, submit request" below
备注（选填，如付款账户昵称、付款时间）|Note (optional, e.g. payer nickname, payment time)
我已付款，提交申请|I've paid, submit request
收款方：{}|Payee: {0}
付款备注：|Payment note:
申请已提交，管理员确认后积分会自动到账|Request submitted — points will be credited once an admin confirms
昨天|Yesterday
明天|Tomorrow
加班|Overtime
未入座|Unseated
小时|h
还没有人入座|Nobody is seated yet
登录后可以编辑自己的那一行|Log in to edit your own row
成员 · {} 人|Members · {0}
（出现在这个办公室的团队甘特图上）|(shown on this office's team Gantt chart)
编辑任务|Edit task
添加任务|Add task
删除|Delete
{} · 只有你自己能编辑自己的任务|{0} · only you can edit your tasks
在做什么|What are you working on
开始|Start
结束|End
加班，可选{}后|Overtime, after {0}
登录后可以在这里按月份查看、安排自己每天的工作|Log in to view and plan your daily work by month
{}年{}月|{1}/{0}
本月还没有安排 · 点击任意一天的空白处添加任务|Nothing planned this month · click any day to add a task
{} 月 · {} 天|Month {0} · {1} days
登录后查看我的工作|Log in to see My Work
选择办公室|Choose office
旁观|Observe
管理员|Admin
成员|Member
{} 人 · {} 个工位|{0} people · {1} desks
还没有加入任何办公室|You haven't joined any office yet
所有办公室（平台管理）|All offices (site admin)
我的办公室|My offices
＋ 创建办公室|＋ Create office
用邀请码加入|Join with invite code
创建办公室|Create office
你会成为这个办公室的管理员。不同办公室之间的工位、甘特图、设施、实时状态和语音完全隔离。|You'll be this office's admin. Desks, Gantt charts, facilities, live status and voice are fully isolated between offices.
场景|Scene
创建并进入|Create & enter
加入办公室|Join office
向办公室里的同事要一个邀请码或邀请链接。|Ask a teammate for an invite code or link.
邀请码 / 邀请链接|Invite code / link
加入|Join
（你已经是成员）|(you're already a member)
将加入「|You'll join "
」· {} 位成员{}|" · {0} members{1}
未填写原因|No reason given
解除|Unblock
暂无|None
黑名单（{}）|Blocked ({0})
被移出并拉黑的人不能再用邀请链接或邀请码加入|Removed & blocked people can't rejoin with an invite link or code
重置邀请码|Reset invite code
本办公室设置了「仅管理员可邀请」。|This office is set to "only admins can invite".
邀请链接|Invite link
只发给你想邀请的人；打开后登录或注册即可加入|Only share it with people you want to invite; they can join after logging in or signing up
复制链接|Copy link
邀请码|Invite code
保存二维码图片|Save QR image
重置邀请码后，旧链接和旧二维码会立刻失效。|After resetting, old links and QR codes stop working immediately.
本办公室设置了「仅管理员可邀请」，请联系管理员获取邀请链接。|Only admins can invite in this office — ask an admin for the invite link.
（你）|(you)
· 语音中|· in voice
· 创建者|· creator
移出|Remove
成员与邀请 · {}|Members & invites · {0}
好的|OK
邀请链接已复制|Invite link copied
已选中链接，长按即可复制|Link selected — long-press to copy
重置后，旧的邀请码、链接和二维码立刻失效，确定吗？|After resetting, the old code, link and QR code stop working immediately. Continue?
邀请码已重置，旧链接和二维码已失效|Invite code reset — old links and QR codes no longer work
把 {} 移出黑名单？之后 TA 可以再用邀请链接加入。|Unblock {0}? They'll be able to join again with an invite link.
已解除|Unblocked
生成图片失败：|Failed to generate image:
Lemon-Workspace-邀请-{}.png|Lemon-Workspace-invite-{0}.png
邀请卡片已保存|Invite card saved
长按图片，选择「保存图片」或「发送给朋友」。|Long-press the image and choose "Save image" or "Send to friend".
长按图片保存到相册，或点下面的按钮下载。|Long-press to save to your photos, or tap the button below to download.
下载图片|Download image
邀请卡片|Invite card
返回|Back
移出 {}|Remove {0}
TA 会立刻被移出「{}」（包括语音），工位被释放，并加入本办公室黑名单，不能再用邀请链接加入。之后可以在「成员与邀请」里解除。|They'll be removed from "{0}" immediately (including voice), their desk freed, and blocked from rejoining via invite link. You can unblock them in "Members & invites".
原因（会告诉对方，并记录在操作日志里）|Reason (shown to them and recorded in the audit log)
移出并拉黑|Remove & block
已移出 {}|Removed {0}
确定退出「{}」吗？你的工位会被释放，之后需要邀请码才能重新加入。|Leave "{0}"? Your desk will be freed and you'll need an invite code to rejoin.
取消静音 TA|Unmute
只对我静音 TA|Mute for me only
{}语音音量|{0} voice volume
语音音量|Voice volume
{}，点右上角「···」选「在浏览器打开」|{0} — tap "···" at the top right and choose "Open in browser"
· 已闭麦|· muted
· 连接中…|· connecting…
{}/{} 人在聊|{0}/{1} talking
还没人，来开个头|No one yet — start the conversation
连接中…|Connecting…
已满 8 人|Full (8 people)
加入语音|Join voice
当前浏览器不支持语音|This browser doesn't support voice
办公室已冻结|Office frozen
旁观模式不能加入|Can't join while observing
办公室语音|Office voice
没有麦克风权限，只能收听|No microphone permission — listen only
点击开麦，或按住空格说话|Click to unmute, or hold Space to talk
点击闭麦|Click to mute
仅收听|Listen only
正在说话…|Speaking…
已闭麦|Muted
麦克风已开|Mic on
未获得麦克风权限|Microphone permission not granted
需要 HTTPS 才能用麦克风|HTTPS is required for the microphone
点左边按钮开麦|Click the button on the left to unmute
按住空格说话|Hold Space to talk
{}/{} 人|{0}/{1}
🔊 点击收听|🔊 Click to listen
微信里拿不到麦克风|The microphone isn't available inside WeChat
会议桌私聊中|Private chat at the meeting table
一间看得见彼此的 2.5D 远程办公室：认领工位、同步进度、随手开个语音。|A 2.5D remote office where you can see each other: claim a desk, share progress, hop on voice anytime.
注册账号|Sign up
多个办公室|Multiple offices
每个团队一间，彼此完全隔离|One per team, fully isolated
工位与进度|Desks & progress
谁在、在忙什么，一眼看到|See who's in and what they're on at a glance
最多 8 人，点一下就能聊|Up to 8 people, one click to talk
用户协议|Terms of Service
隐私政策|Privacy Policy
邀请链接无效|Invalid invite link
回到我的办公室|Back to my office
邀请码可能已被管理员重置，请向同事要一个新的邀请链接。|The invite code may have been reset by an admin — ask a teammate for a new link.
风格|style
你已被这个办公室的管理员移出，不能再通过邀请链接加入|You were removed by this office's admin and can't rejoin via invite link
回到首页|Back to home
当前账号：|Current account:
注册并加入|Sign up & join
已有账号，登录|I have an account — log in
登录或注册完成后会自动进入这个办公室|You'll enter this office automatically after logging in or signing up
邀请你加入|invites you to join
{} 邀请你加入|{0} invites you to join
{} 位成员 · {} 个工位 · {}|{0} members · {1} desks · {2}
{}后自动加入「{}」|After {0}, you'll automatically join "{1}"
加入中…|Joining…
选择一个办公室|Choose an office
你好，{}！先来一间办公室吧|Hi {0}! Let's get you an office
{} 人 · {} 个工位 · {}|{0} people · {1} desks · {2}
给团队开一间新的，你来当管理员|Open a new one for your team — you'll be the admin
同事发给你的邀请码或链接|An invite code or link from a teammate
辱骂、人身攻击|Abuse or personal attacks
反动或违法言论|Illegal or subversive content
色情低俗|Sexual or vulgar content
骚扰|Harassment
广告、诈骗|Spam or scams
暴力、威胁|Violence or threats
其他|Other
举报 {}|Report {0}
举报会发给平台管理员处理。为了核实，系统会附上你们两人在本办公室最近 24 小时的语音进出时间（不含任何语音内容，我们不录音）。|Reports go to the site admins. To verify, we attach when you two joined/left voice in this office over the last 24 hours (no audio content — we never record).
补充说明（选填）|Details (optional)
提交举报|Submit report
说明（必填）|Details (required)
请选择举报原因|Please choose a reason
选择「其他」时请填写说明|Please add details when choosing "Other"
举报已提交，感谢你的反馈|Report submitted — thanks for the feedback
待处理|Pending
已处理|Resolved
已驳回|Rejected
已注销用户|Deleted user
处理结果：{}|Outcome: {0}
还没有收到举报|No reports yet
本办公室的举报 · {}|Reports in this office · {0}
举报由平台管理员统一处理；这里只供你了解情况，不显示举报人。需要时可以在成员列表里把人移出并拉黑。|Reports are handled by site admins; this list is for your information and hides reporters. You can remove & block people from the member list if needed.
这个办公室已被平台冻结{}：只能查看，不能认领工位、编辑或加入语音。|This office has been frozen by the platform{0}: view only — no claiming desks, editing or voice.
这个办公室不存在（可能链接写错了）|This office doesn't exist (the link may be wrong)
已加入「{}」，点一个空工位坐下吧|Joined "{0}" — click a free desk to sit down
欢迎回来，{}|Welcome back, {0}
注册成功，送你一些积分，去认领一个工位吧|Signed up! Here are some points — go claim a desk
今天还没领积分，点右上角「领取今日积分」+{}|You haven't claimed today's points — open the Shop to claim +{0}
今天还没领积分，打开「商店」即可领取 +{}|You haven't claimed today's points — open the Shop to claim +{0}
已拒绝|Rejected
举报处理|Reports
用户与封号|Users & bans
语音记录|Voice logs
操作日志|Audit log
充值申请|Top-up requests
积分流水|Points ledger
{}：最近 24 小时没有语音记录|{0}: no voice activity in the last 24 hours
仍在语音|Still in voice
已删除用户|Deleted user
已封禁|Banned
（已解散）|(dissolved)
被举报人|Reported user
举报人|Reporter
举报时被举报人正在语音中|The reported user was in voice when reported
处理…|Handle…
驳回|Reject
举报人：{}|Reporter: {0}
暂无{}的举报|No reports ({0})
原因|Reason
办公室 / 举报人|Office / reporter
时间|Time
语音进出（举报时快照）|Voice joins/leaves (snapshot at report time)
处理|Handle
正常|Active
解封|Unban
封号…|Ban…
提交|Submit
所在办公室|Offices
没有找到用户|No users found
搜索|Search
用户|User
注册时间|Signed up
调整积分|Adjust points
账号|Account
已冻结|Frozen
解除冻结|Unfreeze
冻结|Freeze
/o/{} · {} 个工位|/o/{0} · {1} desks
成员 / 语音|Members / voice
解散|Dissolve
还没有办公室|No offices yet
创建者|Creator
成员 / 在线 / 语音|Members / online / voice
创建时间|Created
操作|Actions
分钟|min
主动离开|Left
断线|Disconnected
被移出|Removed
被移出办公室|Removed from office
封号|Banned
办公室冻结|Office frozen
办公室解散|Office dissolved
没有记录|No records
至|to
查询|Query
只记录谁、在哪个办公室、何时进出语音和 IP，不含任何语音内容；保存 {} 天后自动删除。时间为北京时间。|Only who, which office, when they joined/left voice and IP are recorded — no audio content; deleted automatically after {0} days. Times are Beijing time.
离开|Leave
时长|Duration
离开原因|Leave reason
网站管理员|Site admin
办公室管理员|Office admin
暂无日志|No logs
筛选|Filter
操作人|Actor
身份|Role
动作|Action
对象|Target
说明|Details
确认到账|Confirm
拒绝|Reject
暂无{}的申请|No requests ({0})
金额|Amount
用户备注|User note
提交时间|Submitted
暂无流水|No entries
类型|Type
变动|Change
仅网站管理员账号可以访问。请先用管理员账号在首页登录。|Site admins only. Please log in with an admin account on the home page first.
返回首页|Back to home
1 天|1 day
3 天|3 days
7 天|7 days
30 天|30 days
永久|Permanent
封禁 {}|Ban {0}
封禁后对方立即被登出、断开所有语音和实时连接，期间无法登录。|Once banned, they're logged out immediately, disconnected from voice and live updates, and can't log in.
原因（会告诉对方）|Reason (shown to them)
确认封禁|Confirm ban
已封禁 {}|Banned {0}
语音中|In voice
{} · 成员与语音|{0} · members & voice
移出语音后对方短时间内不能重新加入；移出办公室默认同时拉黑（不能再用邀请链接加入）。|People removed from voice can't rejoin for a short while; removing from the office also blocks them (no rejoining via invite link).
已移出语音|Removed from voice
把 {} 移出「{}」并拉黑。原因：|Remove {0} from "{1}" and block. Reason:
已移出并拉黑|Removed & blocked
处理举报 #{}|Handle report #{0}
先选择对 {} 采取的措施（可多选，也可以不处罚只标记已处理），再填写处理说明。|Choose actions for {0} (multiple allowed, or none to just mark resolved), then add a note.
移出该办公室的语音|Remove from this office's voice
移出该办公室并拉黑|Remove from this office & block
全站封号|Site-wide ban
处理说明（会记录在操作日志里；封号时也会告诉对方）|Note (recorded in the audit log; also shown to them if banned)
完成处理|Done
封号 {} 天|Ban for {0} days
永久封号|Permanent ban
举报已处理|Report resolved
驳回原因（选填）：|Rejection reason (optional):
核实不属实|Not substantiated
已到账，用户余额 {}|Credited — user balance {0}
确定拒绝这条充值申请？|Reject this top-up request?
已调整，当前余额 {}|Adjusted — balance is now {0}
确定解封？|Unban this user?
已解封|Unbanned
没有加入任何办公室|Not in any office
{} 所在的办公室|{0}'s offices
冻结「{}」：成员只能查看，不能编辑、认领工位或加入语音；语音会立即关闭。原因：|Freeze "{0}": members can only view — no editing, claiming desks or voice; voice closes immediately. Reason:
已解除冻结|Unfrozen
解散后办公室、工位、成员关系都会被删除且不可恢复（成员的个人任务会保留）。\n请输入办公室名称「{}」确认：|Dissolving permanently deletes the office, desks and memberships (members' personal tasks are kept).\nType the office name "{0}" to confirm:
解散原因（会记录在操作日志里）：|Reason for dissolving (recorded in the audit log):
已解散|Dissolved
图片加载失败：|Failed to load image:
扫码或打开链接，登录后即可加入|Scan or open the link and log in to join
看得见彼此的远程办公室|The remote office where you can see each other
当前浏览器不支持 WebRTC 语音|This browser doesn't support WebRTC voice
实时连接还没建立，稍等一下再试|Live connection isn't ready yet — try again in a moment
已加入语音（默认静音），点麦克风开麦|Joined voice (muted) — click the mic to unmute
已加入语音（默认静音）：点麦克风开麦，或按住空格说话|Joined voice (muted): click the mic to unmute, or hold Space to talk
当前不是 HTTPS 页面，浏览器不允许使用麦克风，已以「只听」模式加入|This page isn't HTTPS, so the browser blocks the microphone — joined in listen-only mode
没有拿到麦克风权限，已以「只听」模式加入|No microphone permission — joined in listen-only mode
需要 HTTPS（或 localhost）才能使用麦克风，现在只能收听|HTTPS (or localhost) is required for the microphone — listen only for now
浏览器没有给麦克风权限：请在地址栏左侧的权限设置里允许麦克风后重试|The browser denied microphone access: allow it in the site permissions next to the address bar and try again
你已离开语音|You left voice
你在别处加入了语音|You joined voice somewhere else
接水|Getting water
看书|Reading
窗边放松|By the window
小会议|Meeting
回工位|Back to desk
专注中|Focusing
休息中|On a break
开会中|In a meeting
空位|Free
一间 8 人的 Lemon Workspace 远程办公室：几位同事在工位上忙，一位起身去倒咖啡|A Lemon Workspace remote office with 8 desks: a few teammates busy at their desks, one heading to the coffee machine
点击认领这个工位|Click to claim this desk
登录后可认领|Log in to claim
只支持 PNG / JPG / SVG / WebP 图片|Only PNG / JPG / SVG / WebP images are supported
图片不能超过 2MB|Images must be 2MB or smaller
图片读取失败，换一张试试|Couldn't read the image — try another one
暖木|Warm Wood
Loft 红砖|Loft Brick
日式木质|Japanese Wood
极简白|Minimal White
工业风|Industrial
绿植系|Greenery
北欧|Nordic
奶油文创|Cream Studio
柠檬奶白|Lemon Cream
胡桃深木|Dark Walnut
暖木小书房|Warm Wood Study
日式茶室|Japanese Tea Room
极简白 · 双人间|Minimal White · 2 seats
绿植小屋 · 双人间|Green Nook · 2 seats
Loft 红砖 · 三人|Loft Brick · 3 seats
北欧 · 三人|Nordic · 3 seats
工业风 · 四人|Industrial · 4 seats
奶油文创 · 四人|Cream Studio · 4 seats
绿植系 · 五人|Greenery · 5 seats
极简白 · 五人|Minimal White · 5 seats
Loft 红砖 · 六人|Loft Brick · 6 seats
日式木质 · 六人|Japanese Wood · 6 seats
北欧 · 七人|Nordic · 7 seats
工业风 · 七人|Industrial · 7 seats
请先登录|Please log in first
需要管理员权限|Admin permission required
服务器出错了|Server error
用户名需为 2-16 位中英文、数字、下划线|Username must be 2–16 letters, Chinese characters, digits or underscores
密码至少 6 位|Password must be at least 6 characters
用户名已被占用|Username is already taken
新人见面礼|Welcome gift
用户名或密码错误|Wrong username or password
头像无效|Invalid avatar
视角无效|Invalid view
皮肤无效|Invalid skin
语言无效|Invalid language
今天已经领取过了|Already claimed today
每日登录 +{}，连续 {} 天 +{}|Daily login +{0}, {1}-day streak +{2}
每日登录奖励|Daily login reward
邀请码无效或已被重置|Invite code is invalid or has been reset
这个办公室已被冻结，暂时不能加入|This office is frozen and can't be joined right now
你已被这个办公室的管理员移出，不能再通过邀请码加入。如有误会请联系对方管理员解除|You were removed by this office's admin and can't rejoin with an invite code. If this is a mistake, ask their admin to unblock you
办公室不存在|Office not found
你不是这个办公室的成员|You're not a member of this office
这个办公室已被网站管理员冻结{}，暂时只能查看|This office has been frozen by a site admin{0} — view only for now
需要办公室管理员权限|Office admin permission required
工位不存在|Desk not found
这个工位已经有人了|This desk is taken
商品不存在|Item not found
办公室里已经有它了|The office already has it
你已经拥有它了|You already own it
先认领一个工位，才能在办公室里走动|Claim a desk before moving around the office
这个设施|this facility
先认领一个工位|Claim a desk first
对方不在办公室里|They're not in the office
不能踢自己，直接点「离开」就好|You can't remove yourself — just click "Leave"
不能把办公室创建者踢出语音|Can't remove the office creator from voice
你被办公室管理员移出了语音|An office admin removed you from voice
对方不在语音里|They're not in voice
不能移除自己，可以用「退出办公室」|You can't remove yourself — use "Leave office"
不能移除办公室创建者|Can't remove the office creator
对方不是成员|They're not a member
你已被办公室管理员移出这个办公室|An office admin removed you from this office
对方不在黑名单里|They're not blocked
只有办公室成员可以举报|Only office members can report
创建者不能退出自己的办公室|The creator can't leave their own office
你还没有这件物品|You don't own this item
请选择充值档位|Please choose a top-up amount
暂不支持该支付方式|This payment method isn't supported
你有多笔待确认的申请，请等待管理员处理|You have several pending requests — please wait for an admin
月份不正确|Invalid month
请填写内容|Please enter something
时间格式不正确|Invalid time format
结束时间需晚于开始时间|End time must be after start time
超过 {}:00 请勾选「加班」|After {0}:00, please tick "Overtime"
请选择归属的办公室|Please choose an office
只能编辑自己的任务|You can only edit your own tasks
只能删除自己的任务|You can only delete your own tasks
积分数需为正整数|Points must be a positive integer
该申请已处理|This request has already been handled
请输入非零整数|Please enter a non-zero integer
管理员加积分|Admin added points
管理员扣积分|Admin deducted points
用户不存在|User not found
你被网站管理员移出了语音|A site admin removed you from voice
对方不在这个办公室的语音里|They're not in this office's voice
不能移出创建者；如需处理可以冻结或解散办公室|Can't remove the creator; freeze or dissolve the office instead
对方不是这个办公室的成员|They're not a member of this office
你已被网站管理员移出这个办公室|A site admin removed you from this office
移出办公室|Remove from office
这个办公室已被网站管理员冻结，语音已关闭|This office was frozen by a site admin; voice is closed
请输入办公室名称确认解散|Type the office name to confirm dissolving
这个办公室已被网站管理员解散|This office was dissolved by a site admin
不能封禁网站管理员|Can't ban a site admin
龟背竹|Monstera
放在工位旁的大叶绿植|A big-leaf plant beside your desk
小仙人掌|Little cactus
耐旱、陪你熬夜|Drought-proof, keeps you company late
橄榄树|Olive tree
地中海的松弛感|Mediterranean chill
郁金香|Tulips
一束柔粉郁金香|A bunch of soft pink tulips
向日葵|Sunflower
永远朝向光|Always facing the light
北欧台灯|Nordic desk lamp
暖白光，专注时刻|Warm white light for focus
蘑菇氛围灯|Mushroom mood lamp
柔和的暖橘色光晕|A soft warm-orange glow
风景相框|Landscape frame
远山与湖|Distant mountains and a lake
拿铁|Latte
一杯热拿铁|A hot latte
抹茶|Matcha
清爽回甘|Fresh with a sweet finish
白噪音|White noise
屏蔽杂音的柔和白噪音|Soft white noise to mask distractions
雨声|Rain
窗外细雨|Light rain outside the window
深夜咖啡馆|Late-night café
低沉温暖的环境底噪|Low, warm ambient hum
意式咖啡机|Espresso machine
把茶水间的基础咖啡机升级成双头意式机|Upgrade the basic coffee maker to a dual-group espresso machine
解锁「喝水」：冷热两用，桶装山泉|Unlocks "Get water": hot & cold spring water
休息沙发|Lounge sofa
解锁「去沙发歇会儿」：软软的三人沙发和小茶几|Unlocks "Sofa break": a soft three-seat sofa and coffee table
小会议桌|Small meeting table
解锁「去会议桌」：圆桌配四张小凳，站会、讨论都方便|Unlocks "Go to meeting table": a round table with four stools for stand-ups and chats
大型绿植|Large plant
一棵一人高的琴叶榕，办公室立刻有了生气|A person-tall fiddle-leaf fig that brings the office to life
解锁「去书架翻翻书」：设计、产品、闲书都有|Unlocks "Read a bit": design, product and leisure books
白板|Whiteboard
挂在墙上的大白板，写满想法和便利贴|A big wall whiteboard full of ideas and sticky notes
不支持的活动|Unsupported activity
慢一点～|Slow down a little~
不支持的状态|Unsupported status
刚刚打过招呼啦|You just said hi
不能举报自己|You can't report yourself
被举报的用户不存在|The reported user doesn't exist
对方不在这个办公室里|They're not in this office
24 小时内你已经举报过 TA 了，我们会尽快处理|You already reported them in the last 24 hours — we'll handle it soon
处理结果无效|Invalid outcome
举报不存在|Report not found
请填写封号天数，或选择永久|Enter the number of ban days, or choose permanent
窗户|Window
办公室名称需 1–24 个字|Office name must be 1–24 characters
该办公室名称已被使用|This office name is already taken
工位数需在 1–8 之间|Desks must be between 1 and 8
场景和工位数不匹配|Scene doesn't match the number of desks
每人最多创建 {} 个办公室|You can create at most {0} offices
不支持的牌匾样式|Unsupported plaque style
Logo 需为浏览器处理后的 PNG/WebP|Logo must be a browser-processed PNG/WebP
Logo 处理后仍然太大，请换一张更简单的图|Logo is still too large after processing — try a simpler image
图片格式无效|Invalid image format
人工充值没有回调|Manual top-ups have no callback
充值申请不存在|Top-up request not found
充值 ¥{}|Top-up ¥{0}
购买「{}」|Bought "{0}"
为办公室「{}」添置「{}」|Added "{1}" to office "{0}"
实时连接已断开，请刷新页面后重试|Live connection lost — please refresh and try again
你刚被管理员移出语音，{} 秒后才能重新加入|An admin just removed you from voice — you can rejoin in {0} s
语音房间已满（最多 {} 人）|Voice room is full (max {0})
你在另一个页面加入了语音|You joined voice from another page
你还没有加入语音|You haven't joined voice
对方不在语音房间里|They're not in the voice room
信令格式错误|Invalid signaling message
对方连接已断开|Their connection dropped
演示账号初始积分|Demo account starting points
个人设置|Personal settings
视角|View
皮肤|Skin
场景默认|Scene default
语言|Language
跟随浏览器|Follow browser
已领取今日积分|Today's points claimed
领取 +{}|Claim +{0}
今日积分|Daily points
连续 {} 天 · 明天继续领取|{0}-day streak · come back tomorrow
积分明细|Points history
只影响你自己看到的画面|Only changes what you see
白天|Day
夜晚|Night
清晨|Dawn
傍晚|Dusk
名称会显示在顶栏和墙上，全站唯一|The name appears in the top bar and on the wall; it must be unique site-wide
已保存|Saved
账号已被永久封禁。如有异议请联系网站管理员。|This account has been permanently banned. Contact a site admin if you disagree.
账号已被永久封禁（原因：{}）。如有异议请联系网站管理员。|This account has been permanently banned (reason: {0}). Contact a site admin if you disagree.
账号已被封禁至 {}。如有异议请联系网站管理员。|This account is banned until {0}. Contact a site admin if you disagree.
账号已被封禁至 {}（原因：{}）。如有异议请联系网站管理员。|This account is banned until {0} (reason: {1}). Contact a site admin if you disagree.
踢出语音|Removed from voice
名称「{}」→「{}」|Name "{0}" → "{1}"
工位 {} → {}|Desks {0} → {1}
牌匾样式 → {}|Plaque style → {0}
开启「仅管理员可邀请」|Enabled "only admins can invite"
关闭「仅管理员可邀请」|Disabled "only admins can invite"
上传 Logo|Uploaded logo
解除拉黑|Unblocked
（改为 {} 积分）|(changed to {0} points)
充值申请 #{} 通过|Top-up request #{0} approved
充值申请 #{} 驳回|Top-up request #{0} rejected
# v4
刚刚|just now
{} 分钟前|{0} min ago
{} 小时前|{0} h ago
{} 天前|{0} d ago
最后使用|Last used
暂无记录|No record yet
场景公开|Scene public
工作公开|Work public
原因（会记录在操作日志里）|Reason (recorded in the audit log)
驳回举报|Reject report
驳回原因（选填）|Reason for rejection (optional)
拒绝充值|Reject top-up
解封账号|Unban account
把 {} 移出「{}」并拉黑。|Remove {0} from "{1}" and block them.
把 {} 移出这个办公室并拉黑？|Remove {0} from this office and block them?
冻结「{}」|Freeze "{0}"
冻结后成员只能查看，不能编辑、认领工位或加入语音；语音会立即关闭。|Once frozen, members can only view — no editing, claiming desks or joining voice. Voice will close immediately.
解散「{}」|Dissolve "{0}"
解散后办公室、工位、成员关系都会被删除且不可恢复（成员的个人任务会保留）。|Dissolving deletes the office, its desks and memberships permanently (members' personal tasks are kept).
名称不一致|The name doesn't match
下一步|Next
解散原因（会记录在操作日志里）|Reason for dissolving (recorded in the audit log)
确认解散|Dissolve
当前办公室在线人数|People online in this office
{} 人在线|{0} online
邮箱|Email
还没有填写，忘记密码时无法找回|Not set — you can't recover your password without it
修改|Change
填写|Add
旁观模式只能查看，不能认领工位|Spectating is view-only — you can't claim a desk
换工位|Switch desk
换过去|Switch
把 {} 移出语音？TA 短时间内不能重新加入。|Remove {0} from voice? They won't be able to rejoin for a while.
账号已被封禁|Account banned
你已被移出办公室|You were removed from the office
公开给其他人旁观|Let others spectate
所有登录用户都能看到办公室的布置、工位和谁在线（只读，不能互动或加入语音）|Any signed-in user can see the layout, desks and who's online (read-only — no interaction or voice)
工作内容公开|Work public
所有登录用户都能查看这里的工作进度（标为「仅自己看到」的任务显示为 ****）|Any signed-in user can view the work progress here (tasks marked "only me" show as ****)
移除|Remove
减少工位|Reduce desks
工位减到 {} 个后，{} 会被请回“未入座”，确定吗？|After reducing to {0} desks, {1} will be moved back to "not seated". Continue?
确定减少|Reduce
用于找回密码，不会公开|Used for password recovery, never shown publicly
忘记密码？|Forgot password?
修改邮箱|Change email
填写邮箱|Add email
邮箱只用于找回密码，不会公开给其他人。|Your email is only used for password recovery and is never shown to others.
当前密码|Current password
邮箱已保存|Email saved
昵称|Nickname
修改昵称|Edit nickname
未设置|Not set
显示昵称|Show nickname
打开后，其他人看到的是你的昵称|When on, others see your nickname
还没有昵称，打开后仍显示用户名|No nickname yet — your username is shown
打开后，其他人在工位、甘特图、成员列表等地方看到的是你的昵称|When on, others see your nickname on desks, the Gantt chart, member lists and more
昵称会显示在工位、甘特图和成员列表里，可以和别人重复；登录仍使用用户名。留空保存即清除昵称，24 小时内最多修改 5 次。|Your nickname appears on desks, the Gantt chart and member lists, and doesn't have to be unique. You still sign in with your username. Save it empty to clear it. You can change it up to 5 times in 24 hours.
1-16 位中英文、数字、下划线、短横线|1–16 letters, digits, _ or -
昵称已保存|Nickname saved
已清除昵称|Nickname cleared
已显示昵称|Showing your nickname
已打开，设置昵称后生效|On — takes effect once you set a nickname
已改为显示用户名|Showing your username
昵称不能包含控制字符或不可见字符|Nickname can't contain control or invisible characters
昵称需为 1-16 位中英文、数字、下划线、短横线，中间可以有空格|Nickname must be 1–16 letters, digits, underscores or hyphens; spaces are allowed in the middle
这个昵称和管理员的用户名太像了，换一个吧|That nickname is too close to an admin's username — please pick another
这个昵称和其他用户的用户名太像了，换一个吧|That nickname is too close to another user's username — please pick another
昵称 24 小时内最多修改 5 次，明天再来吧|You can change your nickname at most 5 times in 24 hours — try again tomorrow
昵称：{} → {}|Nickname: {0} → {1}
打开「显示昵称」|Turned on "Show nickname"
关闭「显示昵称」|Turned off "Show nickname"
（无）|(none)
补充一个邮箱，忘记密码时可以用它找回。|Add an email so you can recover your password if you forget it.
稍后|Later
关闭|Close
添置设施|Add facility
用 {} 积分为整个办公室添置「{}」？\n添置后所有同事都能使用，并显示「由 {} 添置」。|Spend {0} points to add "{1}" for the whole office?\nEveryone can use it, and it will show "Added by {2}".
仅自己可见|Only visible to me
文字仅自己看到，其他人看到为****|Text visible only to me — others see ****
文字仅自己看到，其他人看到为 ****|Text visible only to me — others see ****
文字仅自己看到，其他人看到为|Text visible only to me — others see
时间段对同事照常可见，只隐藏任务内容|Your colleagues still see the time slot; only the text is hidden
删除任务|Delete task
删除「{}」？删除后不能恢复。|Delete "{0}"? This can't be undone.
所有办公室（旁观）|All offices (spectate)
加载中…|Loading…
工作内容|Work
场景 · 工作内容|Scene · Work
公开：{}|Public: {0}
平台管理员可旁观|Site admin can spectate
有人在线|Someone is online
当前没人在线|Nobody is online
（私密办公室）|(private office)
公开办公室 · {}|Public offices · {0}
私密办公室 · {}|Private offices · {0}
旁观只能查看管理员公开的内容，不能互动，也不占成员名额。|Spectators only see what admins have made public — no interaction, and they don't take a member seat.
重置邀请|Reset invite
重置|Reset
把 {} 移出黑名单？之后 TA 可以再用邀请链接加入。|Remove {0} from the block list? They'll be able to join again with an invite link.
退出办公室|Leave office
确定退出「{}」吗？你的工位会被释放，之后需要邀请码才能重新加入。|Leave "{0}"? Your desk will be released and you'll need an invite code to rejoin.
退出|Leave
找回密码 · Lemon Workspace|Forgot password · Lemon Workspace
请查收邮件|Check your inbox
找回密码|Forgot password
输入注册时填写的邮箱，我们会发一封重设密码的邮件，链接 30 分钟内有效。|Enter the email you signed up with and we'll send you a reset link, valid for 30 minutes.
发送重设邮件|Send reset email
想起来了？|Remembered it?
返回登录|Back to sign in
重设密码 · Lemon Workspace|Reset password · Lemon Workspace
链接已失效|Link expired
重设链接无效或已过期（有效期 30 分钟，且只能使用一次），请重新申请。|This reset link is invalid or has expired (links last 30 minutes and work once). Please request a new one.
重新申请|Request again
设置新密码|Set a new password
设置完成后，所有设备上的登录都会失效，需要用新密码重新登录。|After this, you'll be signed out on every device and need to sign in with the new password.
新密码|New password
至少 6 位|At least 6 characters
再输入一次|Enter it again
保存新密码|Save new password
两次输入的密码不一致|The passwords don't match
密码已重设|Password reset
新密码已生效，请用新密码登录。|Your new password is active. Please sign in with it.
去登录|Sign in
平台管理员旁观中|Spectating as site admin
旁观模式 · 只能查看|Spectating · view only
旁观者|Spectator
这个办公室没有公开场景|This office's scene isn't public
管理员只公开了工作内容，可以查看大家的工作进度。|The admins only made work public — you can view everyone's progress.
管理员没有公开任何内容。|The admins haven't made anything public.
该邮箱已被注册|This email is already registered
请填写邮箱（用于找回密码）|Please enter an email (used for password recovery)
邮箱格式不正确|Invalid email address
当前密码不正确|Current password is incorrect
如果这个邮箱注册过账号，我们已经发送了重设密码的邮件，请在 30 分钟内查收（也请看看垃圾邮件）|If an account uses this email, we've sent a password reset email. Please check within 30 minutes (and look in spam too).
请求太频繁，请稍后再试|Too many requests, please try again later
重设链接无效或已过期，请重新申请|The reset link is invalid or has expired, please request a new one
旁观模式只能查看|Spectating is view-only
这个办公室没有公开这部分内容|This office hasn't made this public
开启「场景公开」|Turned on "Scene public"
关闭「场景公开」|Turned off "Scene public"
开启「工作内容公开」|Turned on "Work public"
关闭「工作内容公开」|Turned off "Work public"
提示|Notice
请输入|Please enter
确认操作|Confirm
知道了|Got it
确定|OK
这一项不能为空|This field is required
输入的内容不一致|The text doesn't match
桌面|Desk
坐在工位上看出去|See the office from your desk
认领工位后才能使用桌面视角|Claim a desk to use desk view
暂时离开|Away for now
远程办公室|Remote office
Lemon Workspace 是一间看得见彼此的 2.5D 远程办公室：认领工位、同步每天的工作进度、随手开个语音，远程团队也像坐在一起。|Lemon Workspace is a 2.5D remote office where your team can see each other: claim a desk, share daily progress and hop on voice anytime, so working remotely feels like sitting together.
Lemon Workspace 用户协议：账号、办公室、积分、语音等服务的使用规则。|Lemon Workspace Terms of Service: the rules for accounts, offices, points, voice and other services.
Lemon Workspace 隐私政策：我们收集哪些信息、如何使用和保护，以及你拥有的权利。|Lemon Workspace Privacy Policy: what we collect, how we use and protect it, and your rights.
脚本加载失败，请检查网络后重试|Failed to load part of the page. Check your connection and try again.
暖木 · 八人 · 窄桌|Warm Wood · 8 seats · Narrow desks
暖木 · 八人 · 宽桌|Warm Wood · 8 seats · Wide desks
绿植系 · 八人 · 窄桌|Greenery · 8 seats · Narrow desks
绿植系 · 八人 · 宽桌|Greenery · 8 seats · Wide desks
柠檬奶白 · 八人 · 窄桌|Lemon Cream · 8 seats · Narrow desks
柠檬奶白 · 八人 · 宽桌|Lemon Cream · 8 seats · Wide desks
胡桃深木 · 八人 · 窄桌|Dark Walnut · 8 seats · Narrow desks
胡桃深木 · 八人 · 宽桌|Dark Walnut · 8 seats · Wide desks
北欧 · 八人 · 窄桌|Nordic · 8 seats · Narrow desks
北欧 · 八人 · 宽桌|Nordic · 8 seats · Wide desks
奶油文创 · 八人 · 窄桌|Cream Studio · 8 seats · Narrow desks
奶油文创 · 八人 · 宽桌|Cream Studio · 8 seats · Wide desks
暖木 · 十二人 · 窄桌|Warm Wood · 12 seats · Narrow desks
暖木 · 十二人 · 宽桌|Warm Wood · 12 seats · Wide desks
绿植系 · 十二人 · 窄桌|Greenery · 12 seats · Narrow desks
绿植系 · 十二人 · 宽桌|Greenery · 12 seats · Wide desks
柠檬奶白 · 十二人 · 窄桌|Lemon Cream · 12 seats · Narrow desks
柠檬奶白 · 十二人 · 宽桌|Lemon Cream · 12 seats · Wide desks
胡桃深木 · 十二人 · 窄桌|Dark Walnut · 12 seats · Narrow desks
胡桃深木 · 十二人 · 宽桌|Dark Walnut · 12 seats · Wide desks
窄桌|Narrow desks
宽桌|Wide desks
桌子 3 × 1.5 m|Desks 3 × 1.5 m
桌子 3 × 3 m|Desks 3 × 3 m
这是体验办公室：创建或加入一个办公室后就能使用|This is a trial office: create or join an office to use this
体验办公室的公共设施由网站布置；创建自己的办公室后就能添置|Shared facilities in the trial office are set up by the site. Create your own office to add them.
体验办公室未开放|The trial office isn't open
体验办公室|Trial Office
体验|Trial
同事都是示例角色|Coworkers here are demo characters
体验办公室里的示例同事，不是真实用户|A demo coworker in the trial office, not a real user
注册成功，送你一些积分，先在体验办公室里逛逛吧|You're signed up and got some free points. Have a look around the trial office first
欢迎！这是一间体验办公室，里面的同事都是示例角色。你的工位是真的：在商店里兑换的装饰会一直跟着你。准备好了就创建自己的办公室，或者用邀请码加入同事的办公室。|Welcome! This is a trial office and the coworkers here are demo characters. Your desk is real: decor you get in the shop stays with you. When you're ready, create your own office or join your team's with an invite code.
人数需为 {}|Size must be one of {0}
场景和人数不匹配|The scene doesn't match the size
不支持的皮肤|Unsupported skin
示例同事需为 0–{} 位|Demo coworkers must be 0–{0}
物品不存在|Item not found
设施不存在|Facility not found
开启体验办公室|Enable the trial office
关闭后，新用户注册后回到「创建 / 加入办公室」页面|When off, new users go to the "Create / join an office" page after signing up
人数|Size
办公室的工位数，下面的场景只列出这个人数的|Number of desks. Only scenes of this size are listed below
新人自己选过皮肤时以他自己的为准|If the newcomer picked a skin, theirs is used
示例同事|Demo coworkers
新人坐 1 号工位，示例同事从 2 号起依次坐|The newcomer sits at desk 1; demo coworkers fill desks from 2
自动（{} 位）|Auto ({0})
{} 位|{0}
示例同事桌上的物品|Items on demo coworkers' desks
每位同事从中轮流摆几件（每类一件）；新人自己的工位摆的是他自己兑换的|Each coworker gets a few of these in turn (one per category). The newcomer's desk shows their own items
名称|Name
欢迎语|Welcome message
新人第一次进来时显示在顶部提示条里|Shown in the top bar when a newcomer first arrives
没有任何办公室的新用户注册后会先坐进这里；示例同事不是真实用户。保存后立即生效。|New users with no office land here after signing up. Demo coworkers aren't real users. Changes apply as soon as you save.
已保存，新人打开体验办公室就是新的布置|Saved. Newcomers will see the new setup in the trial office
语音已满 {} 人，有人离开后就能加入|Voice is full ({0} people) — you can join as soon as someone leaves
已满 {} 人|Full ({0} people)
工位数需为 {}|Desks must be one of {0}
办公室里有 {} 人已入座，{} 人布局坐不下：请先让部分同事让出工位|{0} people are seated, which won't fit a {1}-desk layout. Ask some teammates to leave their desks first.
办公室音乐|Office music
全办公室同步播放，听不听、音量大小只影响你自己|Everyone in the office hears the same track. Listening and volume only affect you.
收听|Listen
正在播放|Playing
已暂停|Paused
由 {} 切换|changed by {0}
下一首|Next
播放方式|Play mode
顺序|Loop
单曲|Repeat 1
随机|Shuffle
音量|Volume
钢琴|Piano
氛围|Ambient
旁观模式只能收听|Spectators can only listen
管理员已设为仅管理员可以切换|An admin has set music so only admins can change it
仅管理员可以切换|Only admins can change
音乐来源|Music credits
全部为 CC0 / 公有领域，可自由使用|All tracks are CC0 / public domain and free to use
音乐功能已关闭|Music is turned off
本办公室的音乐只有管理员可以切换|Only admins can change the music in this office
没有这首曲子|That track doesn't exist
不支持的播放方式|Unsupported play mode
不支持的操作|Unsupported action
功能开关|Features
办公室背景音乐|Office background music
右下角的音符按钮：办公室成员可以一起听同一首轻音乐（CC0 授权，音频由每个人的浏览器直接下载）。关闭后所有人立即看不到音乐按钮、正在播放的会停止，不用重启服务。|The music-note button in the bottom-right corner lets office members listen to the same light music together (CC0 licensed; each browser downloads the audio directly). Turning it off immediately hides the button for everyone and stops anything playing. No restart needed.
已开启|On
已关闭|Off
已开启办公室背景音乐|Office background music turned on
已关闭办公室背景音乐|Office background music turned off
开启办公室背景音乐|Turned on office background music
关闭办公室背景音乐|Turned off office background music
音乐设为仅管理员可切换|Music set to admins only
音乐恢复为成员都可切换|Music open to all members again
巴赫：C 大调前奏曲 BWV 846|Bach: Prelude in C major, BWV 846
巴赫：哥德堡变奏曲 · 咏叹调|Bach: Goldberg Variations · Aria
萨蒂：第一号吉姆诺佩迪|Satie: Gymnopédie No. 1
萨蒂：第一号格诺西安舞曲|Satie: Gnossienne No. 1
肖邦：降 E 大调夜曲 Op.9 No.2|Chopin: Nocturne in E-flat major, Op. 9 No. 2
肖邦：e 小调夜曲 Op.72 No.1|Chopin: Nocturne in E minor, Op. 72 No. 1
Softly（轻声）|Softly
Work（工作）|Work
Delicate（轻柔）|Delicate
氛围键盘（Yamaha CK61）|Ambient keys (Yamaha CK61)
J. S. Bach（作曲）· Kimiko Ishizaka（演奏，Open Well-Tempered Clavier）|J. S. Bach (composer) · Kimiko Ishizaka (piano, Open Well-Tempered Clavier)
J. S. Bach（作曲）· Kimiko Ishizaka（演奏，The Open Goldberg Variations）|J. S. Bach (composer) · Kimiko Ishizaka (piano, The Open Goldberg Variations)
Erik Satie（作曲）· Teknopazzo（演奏）|Erik Satie (composer) · Teknopazzo (performer)
Erik Satie（作曲）· Jaan Patterson（演奏）|Erik Satie (composer) · Jaan Patterson (performer)
Frédéric Chopin（作曲）· Peter Johnston（演奏，Musopen）|Frédéric Chopin (composer) · Peter Johnston (piano, Musopen)
Frédéric Chopin（作曲）· Luke Faulkner（演奏，Musopen）|Frédéric Chopin (composer) · Luke Faulkner (piano, Musopen)
Loyalty Freak Music（专辑 MELODIES WITH A BEAT）|Loyalty Freak Music (album MELODIES WITH A BEAT)
Monplaisir（专辑 Loops）|Monplaisir (album Loops)
举报功能已关闭|Reporting is turned off
溜达中|Out and about
起名|Name it
放出来|Let out
形象（决定衣服颜色和背影）|Character (sets your outfit colour and how you look from behind)
或者选一个形象|Or pick a character
换一张照片|Change photo
上传照片|Upload photo
JPG / PNG / WebP，会裁成方形|JPG / PNG / WebP, cropped to a square
调整照片|Adjust photo
拖动照片、滚轮或滑块缩放，把脸放进圆圈里。|Drag the photo and zoom with the wheel or slider to fit your face in the circle.
使用这张|Use this one
缩放|Zoom
头像已更新|Avatar updated
已移除照片|Photo removed
移除照片|Remove photo
移除后恢复成预设形象。|Your avatar goes back to the preset character.
无法读取这张图片，换一张试试|Couldn't read this image — try another one
请选择一张照片|Please choose a photo
只支持 JPG、PNG、WebP 格式的照片|Only JPG, PNG and WebP photos are supported
照片太大了（最大 200KB）|That photo is too large (max 200 KB)
宠物|Pets
我的|Mine
宠物跟着你走：放出来后它们会在办公室的空地上溜达，大家都看得到，多只可以一起放出来。可以给它们起名字。|Pets go wherever you go: let them out and they wander the open floor of the office for everyone to see — you can let out several at once. You can give them names.
你兑换过的物品，以及你为本办公室添置的设施。|Things you've redeemed, plus facilities you've added to this office.
还没有兑换过东西，去其他分类逛逛吧|Nothing redeemed yet — have a look around the other categories
这里还没有商品|Nothing here yet
已领养「{}」，它已经在办公室里溜达了，记得给它起个名字|Adopted "{0}" — it's already wandering the office. Don't forget to give it a name
给「{}」起个名字|Name your {0}
名字会显示在它头顶，大家都看得到（1-12 个字，留空 = 不起名）。|The name appears above it for everyone to see (1–12 characters; leave empty for no name).
比如：团子|e.g. Mochi
它现在叫「{}」了|It's now called "{0}"
已清除名字|Name cleared
你还没有这只宠物|You don't own this pet
名字需为 1-12 位中英文、数字、下划线、短横线，中间可以有空格|Names must be 1–12 letters, Chinese characters, digits, underscores or hyphens, with spaces allowed in between
名字不能包含控制字符或不可见字符|Names can't contain control or invisible characters
这个名字和管理员的用户名太像了，换一个吧|That name looks too much like an admin username — please pick another
仓鼠|Hamster
圆滚滚的小仓鼠，腮帮子里永远藏着瓜子|A round little hamster, cheeks always stuffed with seeds
小乌龟|Little Turtle
慢慢爬，不着急|Slow and steady, no rush
垂耳兔|Lop Rabbit
雪白的小兔子，走两步就停下来嗅一嗅|A snow-white bunny that stops to sniff every few hops
橘猫|Ginger Cat
橘色条纹，喜欢在你脚边打转|Orange stripes, loves weaving around your feet
小金毛|Golden Pup
戴着红项圈，见谁都摇尾巴|Wears a red collar and wags at everyone
金刚鹦鹉|Macaw
红绿相间，会在办公室上空飞一阵、停一阵|Red and green; flies around the office, then perches a while
柴犬|Shiba Inu
卷尾巴、白脸颊，自带微笑|Curly tail, white cheeks, always smiling
柯基|Corgi
短腿大耳朵，屁股一扭一扭|Short legs, big ears, wiggly bottom
小狐狸|Little Fox
橙红的大尾巴，尖耳朵，走路轻手轻脚|A big orange-red tail and pointy ears, padding around softly
小刺猬|Little Hedgehog
背上软软的小刺，缩成一团就不走了|Soft little spines on its back; curls up and stays put
小企鹅|Little Penguin
穿黑礼服的小企鹅，走起路来一摇一摆|A little penguin in a black tuxedo, waddling along
小熊猫|Little Panda
黑眼圈、圆耳朵，最爱坐下来歇一会儿|Dark eye patches and round ears, loves to sit and rest
多肉拼盆|Succulent Bowl
三株多肉挤在一只浅盆里|Three little succulents sharing one shallow bowl
绿萝|Pothos
垂下来的心形叶，好养不挑|Trailing heart-shaped leaves, easy to keep
虎皮兰|Snake Plant
挺拔的剑叶，夜里也在净化空气|Upright sword leaves that keep cleaning the air at night
苔藓微景观|Moss Terrarium
玻璃罩里的一小片森林|A tiny forest under a glass dome
松树盆景|Pine Bonsai
一棵慢慢长的小松树，适合发呆|A slow-growing little pine, perfect for daydreaming
雏菊|Daisies
玻璃罐里的一把小雏菊|A handful of daisies in a glass jar
满天星|Baby's Breath
细碎的白色小花，像一小片星空|Tiny white blossoms like a patch of stars
薰衣草|Lavender
淡淡的香气，帮你慢下来|A soft scent that helps you slow down
玫瑰|Roses
三朵玫瑰，送给认真工作的自己|Three roses for your hard-working self
绣球|Hydrangea
一大团蓝紫色的绣球花|A big cloud of blue and lilac blooms
樱花枝|Cherry Blossom
一枝早樱，桌上就是春天|A sprig of early blossom brings spring to your desk
柠檬小夜灯|Lemon Night Light
Lemon 家的招牌小夜灯|Lemon Workspace's signature night light
和纸灯|Paper Lantern
木框和纸，透出柔和的光|Washi paper on a wooden frame, softly glowing
盐晶灯|Salt Lamp
暖橘色的岩盐晶体|A warm amber rock-salt crystal
云朵灯|Cloud Lamp
一朵发光的小云|A little glowing cloud
月球灯|Moon Lamp
把月亮摆在桌上|Keep the moon on your desk
绿罩台灯|Banker's Lamp
黄铜灯座配墨绿玻璃灯罩|Brass base with a deep-green glass shade
拍立得|Polaroid
一张海边日落的拍立得|A polaroid of a seaside sunset
猫咪照片|Cat Photo
橘猫的标准坐姿照|A ginger cat in its best pose
夜空|Night Sky
弯月、星星和远山|Crescent moon, stars and distant hills
浪花|Wave
一道卷起的浪花|A curling ocean wave
色块小画|Color Blocks
柔和的几何色块|Soft geometric shapes in muted tones
植物标本|Pressed Fern
压平的蕨叶标本|A pressed fern specimen
圆相|Ensō
一笔画成的禅意圆|A zen circle in a single brushstroke
冰美式|Iced Americano
加冰，提神|On ice, for a clear head
青柠气泡水|Lime Soda
冒泡的青柠和薄荷|Fizzy lime with a sprig of mint
柠檬茶|Lemon Tea
冰红茶配一片柠檬|Iced black tea with a lemon slice
热可可|Hot Cocoa
上面漂着棉花糖|Topped with marshmallows
珍珠奶茶|Bubble Tea
下午三点的快乐|Happiness at 3 p.m.
盖碗茶|Gaiwan Tea
青瓷盖碗，慢慢喝|Tea in a celadon lidded bowl, sipped slowly
溪流|Stream
石头间流过的清水|Clear water running over stones
夏夜虫鸣|Summer Night
窗外草丛里的蟋蟀|Crickets in the grass outside
风铃|Wind Chimes
微风吹过风铃|A breeze through the wind chimes
海浪|Ocean Waves
一阵一阵涌上沙滩|Waves rolling onto the sand
林间鸟鸣|Forest Birds
树林里的风声和鸟叫|Wind in the trees and birdsong
壁炉|Fireplace
木柴噼啪作响|Crackling logs
落地灯|Floor Lamp
放在角落的亚麻灯罩落地灯，晚上亮起暖光|A linen-shaded floor lamp for the corner, glowing warm at night
空气净化器|Air Purifier
安静运转，办公室空气更清新|Runs quietly and keeps the office air fresh
全站在线人数|People online across Lemon Workspace
语音已重新连接|Voice reconnected
实时连接已断开，正在重连…|Connection lost, reconnecting…
已重新连接|Reconnected
邀请搭子|Invite
邀请搭子加入办公室|Invite buddies to this office
桌上足球机|Foosball Table
四人对战的经典桌上足球，点它开一局：单人练习或和同事积分对战|Classic table football. Click it to play: practice against the computer, or play a coworker for points
{} 邀请你来一局桌上足球|{0} challenged you to a game of foosball
今天已对战 {} / {} 局|Matches today: {0} / {1}
今天的对战已经打满 {} 局了，明天再来（单人练习不限）|You've hit today's limit of {0} matches. Come back tomorrow (practice is unlimited)
体验办公室里只能单人练习，积分对战要在正式办公室里玩|The trial office only has practice mode. Head-to-head matches for points need a real office
你已经发出了一个挑战|You already have a challenge pending
你已经在一局对战里了|You're already in a match
你是黄队，往上面的球门进攻|You're Yellow — attack the goal at the top
你有一局对战还没结束|You have a match in progress
你赢了！|You win!
先进 5 球获胜，或 2 分钟后比分高的一方获胜（平局进入 30 秒金球加时）。单人练习不涉及任何积分。|First to 5 goals wins, or whoever leads after 2 minutes (a tie goes to 30 seconds of golden-goal overtime). Practice never involves points.
再接再厉|Better luck next time
再来一局|Play again
刷新页面后没法接着打这一局了。可以认输结束（押注归对方），或者等它超时自动处理。|This match can't be resumed after a page reload. You can forfeit (your stake goes to your opponent) or wait for it to time out.
办公室还没有桌上足球机，可以去商店「公共设施」里添置|This office has no foosball table yet. You can add one under Facilities in the shop
单人练习|Practice
单人练习不涉及积分|Practice doesn't involve points
双方上报的比分不一致，本局作废，押注已退回|The two players reported different scores. The match was voided and stakes were refunded
双方各押 {} 积分，赢的一方 +{}。|Each player stakes {0} point. The winner gets +{1}.
双方各押 {} 积分，赢的一方拿回自己的押注并赢走对方的 {} 积分；平局或比分对不上则退回押注。|Each player stakes {0} point. The winner gets their stake back plus the opponent's {1} point. Stakes are refunded on a tie or if the scores don't match.
只有办公室成员才能对战|Only office members can play matches
同事对战|Vs. Coworker
和在线同事来一局|Play an online coworker
和电脑练练手|Practice against the computer
困难|Hard
太快了|Too fast
实时连接已断开|Live connection lost
实时连接还没建立好，稍等一下再试|The live connection isn't ready yet. Try again in a moment
对局中|In a match
对局已结束|The match is over
对局已超时|The match timed out
对局超时，本局作废，押注已退回|The match timed out and was voided. Stakes were refunded
对战需要押 {} 积分，你的积分不够|A match needs a {0}-point stake, and you don't have enough points
对方今天的对战已经打满 {} 局了|Your opponent has hit today's limit of {0} matches
对方婉拒了挑战|Your challenge was declined
对方已经离开了|Your opponent has left
对方掉线了|Your opponent disconnected
对方掉线了，{} 秒内没回来就判你获胜|Your opponent disconnected. If they're not back within {0} seconds, you win
对方正在对战中，稍后再试|They're in a match right now. Try again later
对方没有回应挑战|No response to your challenge
对方现在不在线|They're not online right now
对方积分不足，无法对战|Your opponent doesn't have enough points to play
对方赢了|Your opponent wins
已向 {} 发出挑战，等待对方接受…|Challenge sent to {0}. Waiting for them to accept…
已经上报过了|Already reported
已认输|Forfeited
平局|Draw
平局要打完金球加时|A tie has to go to golden-goal overtime
平局！进入 30 秒金球加时，先进球者胜|Tied! 30 seconds of golden-goal overtime. Next goal wins
平局，势均力敌|A draw. Evenly matched
平局，押注已退回|Draw. Stakes refunded
开球！|Kick-off!
当前 {} 积分|Balance: {0} points
惜败|So close
挑战|Challenge
接受|Accept
操作：A/D 或 ←/→ 左右移动摇杆，W/S 或 ↑/↓ 选杆（往前 / 往后），空格或点击踢球；鼠标 / 手指左右拖动也能移动。默认自动选离球最近的杆。|Controls: A/D or ←/→ move the rod left and right, W/S or ↑/↓ pick a rod (forward / back), Space or click to kick; you can also drag left and right with the mouse or a finger. The rod nearest the ball is picked automatically by default.
移动|Move
选杆|Rod
空格|Space
踢球|Kick
新手友好|Beginner friendly
有来有回|Even match
反应很快|Fast reflexes
未摆放|Not placed
不摆放|Don't place
办公室里还没有它|The office doesn't have this yet
只有添置这件设施的人可以选择摆不摆放|Only the person who added this facility can choose whether it's placed
体验办公室的公共设施由网站布置，不能收起|Shared facilities in the trial office are set up by the site and can't be put away
「{}」已摆回办公室|"{0}" is back in the office
「{}」已收起，随时可以再摆上|"{0}" put away — you can place it again any time
数据格式错误|Invalid data format
普通|Normal
有一方掉线超过 8 秒|A player was disconnected for more than 8 seconds
有一方积分不足，无法开赛|A player doesn't have enough points to start
有一方认输了|A player forfeited
本局不计输赢|No result for this match
桌上足球|Foosball
桌上足球对战中断（服务重启），退回押注|Foosball match interrupted (server restart). Stake refunded
桌上足球对战作废，退回押注|Foosball match voided. Stake refunded
桌上足球对战押注（对手 {}）|Foosball match stake (vs. {0})
桌上足球对战结束：{}|Foosball match over: {0}
桌上足球对战获胜（对手 {}，退回押注 + 赢 {} 分）|Foosball match won (vs. {0}, stake refunded + {1} won)
桌上足球对战：你赢了，+{} 积分|Foosball: you won, +{0} points
桌上足球对战：你输了，{} 积分|Foosball: you lost, {0} points
桌上足球机 · 点我开一局|Foosball Table · Click to play
比分不合理|Invalid score
比赛结束得太快了，比分不合理|The match ended too quickly for that score
漂亮！|Nice!
现在没有其他同事在线|No other coworkers are online right now
现在离开就算认输，押注的 1 积分归对方。确定吗？|Leaving now counts as a forfeit, and your 1-point stake goes to your opponent. Leave anyway?
电脑赢了这一局，再来！|The computer won this one. Try again!
电脑（{}）|Computer ({0})
确定认输吗？押注的 1 积分归对方。|Forfeit? Your 1-point stake goes to your opponent.
离开对战|Leave match
积分不变|Points unchanged
等待重连…|Waiting to reconnect…
简单|Easy
结束练习|End practice
结算中…|Settling…
背景音乐|Background music
认输|Forfeit
认输离开|Forfeit and leave
认输结束|Forfeit
请选择一位同事|Choose a coworker
赢了！要不要试试更难的？|You won! Try a harder level?
还没到时间，也没人进满 5 球|Time isn't up and nobody has 5 goals yet
进球！|Goal!
连接不稳定…|Unstable connection…
邀请已失效|This invitation has expired
音效|Sound effects
广场|Plaza
招募搭子，或者找个办公室落脚|Find teammates, or find an office to join
帖子 {} 天后自动归档|Posts are archived after {0} days
发帖|New post
今天还能发 {} 条|{0} posts left today
招募|Recruiting
求收留|Looking
招募搭子|Recruit
求办公室|Find an office
发布|Post
例如：招募考研搭子|e.g. Looking for study buddies
例如：求远程办公室收留|e.g. Remote worker looking for an office
办公室名会自动带上，点它就能进来|Your office name is added automatically; people can tap it to visit
别人可以把自己的办公室推荐给你|Others can recommend their office to you
已发布|Posted
内容需 2–{} 个字|Posts must be 2–{0} characters
内容不能包含控制字符或不可见字符|Posts can't contain control or invisible characters
请选择帖子类型|Choose a post type
只能为自己所在的办公室招募|You can only recruit for an office you're in
这个办公室已被冻结，暂时不能招募|This office is frozen and can't recruit right now
每人 24 小时内最多发 {} 条|You can post at most {0} times per 24 hours
帖子不存在或已删除|This post doesn't exist or was deleted
只能删除自己发的帖子|You can only delete your own posts
删除帖子|Delete post
删除后不能恢复。|This can't be undone.
已删除|Deleted
帖子不存在或已过期|This post doesn't exist or has expired
不能给自己推荐|You can't recommend to yourself
只能推荐自己所在的办公室|You can only recommend an office you're in
这个办公室已被冻结，暂时不能推荐|This office is frozen and can't be recommended right now
TA 已经在这个办公室里了|They're already in this office
这个办公室已经推荐过了|This office has already been recommended
每人 24 小时内最多推荐 {} 次|You can recommend at most {0} times per 24 hours
推荐不存在|Recommendation not found
这个办公室已经不在了|This office no longer exists
你已被这个办公室的管理员移出，不能再加入。如有误会请联系对方管理员解除|You were removed from this office by its admin and can't join again. If this is a mistake, ask the office admin to lift it
你已被这个办公室的管理员移出，不能再申请|You were removed from this office by its admin and can't apply again
每人 24 小时内最多申请 {} 次|You can apply at most {0} times per 24 hours
申请不存在|Request not found
推荐办公室|Recommend an office
推荐|Recommend
{} 个推荐|{0} recommendations
已推荐，对方会收到通知|Recommended. They'll be notified
你的办公室都推荐过了|You've already recommended all your offices
对方点推荐时：你有邀请权限就直接加入，否则需要管理员同意|If you can invite people, they join right away; otherwise an office admin needs to approve
工位 {}/{}|Desks {0}/{1}
{} 位成员|{0} members
收到的推荐|Recommendations
来自 {}|From {0}
还没有人推荐，有推荐时会通知你|No recommendations yet. You'll be notified when one comes in
进入|Enter
申请加入|Ask to join
已申请|Requested
已申请，等管理员同意|Requested, waiting for approval
已申请，等管理员同意后会通知你|Requested. You'll be notified when an admin approves
已同意|Approved
已同意，TA 已加入办公室|Approved. They've joined the office
已失效|Expired
同意|Approve
去看看|Take a look
通知|Notifications
{} 申请加入「{}」|{0} asked to join "{1}"
{} 给你推荐了办公室「{}」|{0} recommended the office "{1}" to you
{} 通过你的推荐加入了「{}」|{0} joined "{1}" through your recommendation
「{}」同意了你的加入申请|"{0}" approved your request to join
「{}」没有通过你的加入申请|"{0}" declined your request to join
还没有人求收留|Nobody is looking for an office yet
还没有办公室在招募|No offices are recruiting yet
广场上还没有帖子，来发第一条吧|No posts yet. Be the first!
管理员同意后会在「广场」通知你|You'll be notified in "Plaza" once an admin approves
这是一个私密办公室，管理员同意后就能进来|This is a private office. You can enter once an admin approves
回到广场|Back to Plaza
广场帖子（最近 300 条）：超过 30 天自动归档；网站管理员可以删除任何帖子，删除会记在操作日志里。|Plaza posts (latest 300): archived after 30 days. Site admins can delete any post; deletions are recorded in the audit log.
发帖人|Author
内容|Content
展示中|Live
已归档|Archived
暂无帖子|No posts
官方办公室|Official offices
浏览所有办公室 ›|Browse all offices ›
已满|Full
可加入|Open
参观|Visit
所有办公室|All offices
公开办公室|Public offices
仅参观办公室|View-only offices
私密办公室|Private offices
网站推荐的办公室|Recommended by the site
可以直接加入|Join right away
可以参观，申请后才能加入|Visit anytime; ask to join
申请后由管理员同意|Ask to join; an admin approves
{} 个|{0}
加载更多|Load more
没有找到办公室|No offices found
搜索办公室名称|Search offices by name
公开|Public
仅参观|View only
私密|Private
官方|Official
可以加入的办公室|Offices you can join
查看全部 ›|See all ›
加入方式|Joining
允许陌生人加入|Let anyone join
开启后这是一个公开办公室：任何登录用户都能在广场「所有办公室」里直接加入，不用审批；成员数达到工位数时显示「已满」|Makes this a public office: any signed-in user can join from Plaza → All offices without approval. Shows "Full" once every desk has a member.
这个办公室的工位已经坐满了|Every desk in this office is taken
这是一个公开办公室，点「加入」就能进来|This is a public office. Click "Join" to come in.
办公室已满|This office is full
分组无效|Invalid section
参数无效|Invalid parameters
排序需为 0–9999 的整数|Sort order must be a whole number from 0 to 9999
开启「允许陌生人加入」|Turned on "Let anyone join"
关闭「允许陌生人加入」|Turned off "Let anyone join"
设为官方办公室「{}」（排序 {}）|Marked "{0}" as an official office (sort {1})
取消官方办公室「{}」|Unmarked "{0}" as an official office
公开（允许陌生人加入）|Public (anyone can join)
排序 {}|Sort {0}
取消官方|Unmark official
设为官方|Mark official
把「{}」设为官方办公室|Mark "{0}" as an official office
官方办公室会显示在所有人的办公室下拉菜单和广场「所有办公室」的最前面，并带「官方」标记。设为官方不会自动开放加入。|Official offices appear in everyone's office menu and at the top of Plaza → All offices, with an "Official" badge. Marking an office official doesn't open it to new members.
排序（可选，数字越小越靠前）|Sort order (optional; lower comes first)
已设为官方办公室|Marked as official
已取消官方|Unmarked as official
显示「可以加入的办公室」|Show "Offices you can join"
体验办公室左下角列出官方和公开办公室（最多 5 个），新人可以直接加入|Lists up to 5 official and public offices in the bottom-left of the trial office so newcomers can join directly
显示|Shown
隐藏|Hidden
把 {} 移出「{}」。不会拉黑，之后 TA 还能重新加入。|Remove {0} from "{1}". They won't be blocked and can join again later.
已移出|Removed
把 {} 移出这个办公室？不会拉黑，之后 TA 还能重新加入。|Remove {0} from this office? They won't be blocked and can join again later.
TA 会立刻被移出「{}」（包括语音），工位被释放，并加入本办公室黑名单，不能再用邀请链接、申请或公开加入的方式回来。之后可以在「成员与邀请」里解除。|They'll be removed from "{0}" immediately (including voice), their desk freed, and blocked from coming back via invite link, request or open join. You can unblock them later in "Members & Invites".
TA 会立刻被移出「{}」（包括语音），工位被释放。不会拉黑：之后 TA 仍可以通过邀请链接、申请或公开加入再回来。|They'll be removed from "{0}" immediately (including voice) and their desk freed. They won't be blocked: they can still come back later via invite link, request or open join.
例如：多次辱骂同事|e.g. repeatedly insulting coworkers
例如：项目结束|e.g. the project ended
你已被移出「{}」，并被加入黑名单|You were removed from "{0}" and blocked
你已被移出「{}」，之后仍可以重新加入|You were removed from "{0}"; you can still join again later
只有创建者能移出其他管理员|Only the creator can remove other admins
你已被办公室管理员移出这个办公室，之后仍可以重新加入|An office admin removed you from this office; you can still join again later
移出语音后对方短时间内不能重新加入；「移出」之后对方还能重新加入，「移出并拉黑」则不能再用邀请链接、申请或公开加入的方式回来。|People removed from voice can't rejoin for a short while. People who are "Removed" can join again later; people who are "Removed & blocked" can't come back via invite link, request or open join.
原因（可不填；会告诉对方，并记录在操作日志里）|Reason (optional; shown to them and recorded in the audit log)
已离开「{}」。|You've left "{0}". 
已移出并拉黑 {}|Removed & blocked {0}
原因：{}|Reason: {0}
今日状态|Today's mood
{}：{}|{0}: {1}
写下今天的状态…|Share how today is going…
今日状态 · 点击修改我的|Today's mood · click to edit mine
今日状态 · 点击写下我的|Today's mood · click to add mine
写一句今天的心情或状态，办公室里的人都能在左墙上看到；明天零点自动清空。|Write a line about your mood or status today. Everyone in the office sees it on the left wall; it clears automatically at midnight.
例如：今天专注写代码 💻|e.g. Deep in code today 💻
清除|Clear
今日状态已更新|Mood updated
今日状态已清除|Mood cleared
展示今日状态|Show today's moods
在左墙顶上滚动显示大家今天写的一句状态（每天零点清空）；关掉后不显示，成员也不能写|Scrolls everyone's one-line mood for today along the top of the left wall (clears at midnight). When off, it's hidden and members can't post.
这个办公室没有开启「今日状态」|This office has turned off "Today's mood"
开启「展示今日状态」|Turned on "Show today's moods"
关闭「展示今日状态」|Turned off "Show today's moods"
今日状态最多 {} 个字|Today's mood can be at most {0} characters
今日状态只能写一行|Today's mood must be a single line
今日状态需要是一行文字|Today's mood must be a line of text
今日状态不能包含控制字符或不可见字符|Today's mood can't contain control or invisible characters
改得太快了，稍等一下再试|Too fast — please wait a moment and try again
按时间|By time
按日期|By date
按任务|By task
视图|Views
显示已隐藏|Show hidden
设为默认视图|Set as default view
不再显示|Hide
至少保留一个视图|Keep at least one view
往前一周|Previous week
拖动调整列宽|Drag to resize the column
新任务|New task
先进入一个办公室：这里只显示你在那个办公室里添加的任务|Enter an office first: this page only shows the tasks you added in that office
体验办公室里不能安排工作，创建或加入一个办公室后就可以用了|You can't plan work in the trial office. Create or join an office to use this
只在「我的工作」里显示|Only show in "My Work"
这项任务没有归属办公室；关掉后归到当前办公室，同事能在这里的工作进度里看到|This task has no office. Turn this off to move it to the current office so colleagues can see it in work progress
本月 {} 天有安排 · 共 {} 小时 · 点击任意一天添加任务|{0} days planned this month · {1} h total · click any day to add a task
共 {} 项|{0} items
任务 · {} 项|Tasks · {0}
{} 起|From {0}
设置格式不正确|Invalid settings
视图无效|Invalid view
请先进入一个办公室再添加任务|Enter an office before adding a task
往后一周|Next week
有人加班，时间轴已延长到 {}|Someone is working late — timeline extended to {0}
时间轴 {} – {} · 点击自己那一行添加任务|Timeline {0} – {1} · click your own row to add a task
· 加班 {} 天，时间轴已延长到 {}|· overtime on {0} days, timeline extended to {1}
本月 {} 天有安排 · 共 {} 小时{} · 点击任意一天添加任务|{0} days planned this month · {1} h total{2} · click any day to add a task
{} 项任务有安排 · 共 {} 小时 · 点一行修改日期，拖 ⋮⋮ 调整上下顺序|{0} tasks scheduled · {1} h total · click a row to change its dates, drag ⋮⋮ to reorder
拖动调整上下顺序|Drag to reorder
顺序格式不正确|Invalid order format
还没有任务 · 点击「＋ 新任务」这一行添加|No tasks yet · click the "+ New task" row to add one
一行是一项任务，可以跨好几天 · 只有你自己能编辑自己的任务|One row is one task and can span several days · only you can edit your tasks
例如：远程办公室程序开发|e.g. Remote office app development
从|From
到|To
每天 {}–{}，延长出来的日子也用这个时间|{0}–{1} each day; added days use the same hours
某一天的时间请在「按日期」里改|To change one day's hours, use "By date"
包括周六、周日|Include Saturday and Sunday
关掉后新加的日子跳过周末|When off, added days skip weekends
共 {} 天|{0} days
共 {} 天 · 新加 {} 天|{0} days · {1} added
共 {} 天 · 去掉 {} 天|{0} days · {1} removed
共 {} 天 · 新加 {} 天 · 去掉 {} 天|{0} days · {1} added · {2} removed
只改这一天|Edit this day only
拖动改开始日期|Drag to change the start date
拖动改结束日期|Drag to change the end date
删除「{}」这一行的 {} 天安排？删除后不能恢复。|Delete all {1} days of "{0}"? This can't be undone.
只能编辑当前办公室里的任务|You can only edit tasks in the current office
同一行同一天只能有一项任务|A row can have only one task per day
日期不对|Invalid date
结束日期不能早于开始日期|The end date can't be before the start date
一项任务最长 {} 天|A task can span at most {0} days
这段日期里没有可以安排的日子（都是周末）|There are no days to schedule in this range (only weekends)
新人还没有办公室时先坐这里 · 只能查看|Where newcomers sit before they have an office · view only
体|T
现在在里面（{} 人）|In here now ({0})
真实用户，不含示例同事；他们也计入顶栏的「N 人在线」|Real users only, no sample coworkers; they also count toward "N online" in the top bar
现在没有人|Nobody right now
有 {} 个办公室|has {0} office(s)
进入体验办公室|Open the trial office
刷新|Refresh
‹ 上周|‹ Last week
本周|This week
下周 ›|Next week ›
周：{} – {}|Week: {0} – {1}
本周 {} 天有安排 · 共 {} 小时{} · 点击任意一天添加任务|{0} days planned this week · {1} h total{2} · click any day to add a task
本周还没有安排 · 点击任意一天的空白处添加任务|Nothing planned this week · click any day to add a task
聊天|Chat
发送|Send
办公室聊天|Office chat
收起聊天|Hide chat
打开聊天|Open chat
说点什么…|Say something…
消息|Message
↓ 新消息|↓ New messages
还没有消息，打个招呼吧|No messages yet — say hi
聊天暂时打不开，稍后再试|Chat is unavailable right now; try again later
创建或加入办公室后才能聊天|Create or join an office to chat
请输入要发送的文字|Please enter a message
消息只能写一行|A message must be a single line
消息不能包含控制字符或不可见字符|Messages can't contain control or invisible characters
一条消息最多 {} 个字|A message can be at most {0} characters
发得太快了，稍等一下再发|Slow down — wait a moment before sending again
只有办公室成员可以使用聊天|Only office members can use chat

3D 视图|3D View
全景|Overview
室内|Study Room
菜地|Garden
种子|Seeds
菜地回收|Farm Buyback
生菜|Lettuce
萝卜|Radish
番茄|Tomato
草莓|Strawberry
空菜地|Empty Plot
点击播种|Click to plant
已成熟|Ready to harvest
菜地 #{}|Plot #{}
公共菜地，谁先种归谁|Shared public garden — first come, first served
播种|Plant
购买并播种|Buy & Plant
采摘并回收|Harvest & Sell
已有 {} 颗|Owned: {}
{} 小时成熟|Grows in {}h
回收 +{} 积分|Buyback +{} pts
种植者：{}|Planted by {}
生长进度 {}%|Growth {}%
约 {} 后成熟|Ready in ~{}
即将成熟|Almost ready
这是别人种的菜，不能采摘哦|Someone else planted this crop
这块菜地已经被种上了|This plot is already planted
这块菜地还是空的|This plot is empty
还没成熟呢，再等等吧|Not mature yet — check back soon
还没有这种种子，先买一颗吧|You don't have this seed yet
没有这种种子|Unknown seed type
无效的菜地编号|Invalid plot number
购买数量须在 1–99 之间|Quantity must be between 1 and 99
该办公室暂未开启 3D 菜地|3D garden is not enabled for this office yet
只有办公室成员可以使用菜地|Only office members can use the garden
在 3D 室外菜地种植，成熟后由系统按固定价格回收换取积分。|Plant in the 3D outdoor garden and sell mature crops back to the system for points.
已购买「{}」种子|Bought {} seed
已在 #{} 号菜地种下「{}」|Planted {} in Plot #{}
收获了「{}」，系统回收获得 +{} 积分|Harvested {} — sold for +{} pts
3D 渲染初始化失败，已切回 2D|WebGL unavailable — switched back to 2D

💧 浇水（加速生长）|💧 Water (Speed Up)
💧 已浇水|💧 Watered
已浇水 {} 次|Watered {}x
约 {} 后可再浇|Next water in ~{}
这棵菜已经成熟啦，可以直接采摘|This crop is already mature and ready to harvest
刚刚浇过水啦，过一会儿再浇吧|Recently watered — try again shortly
已为 #{} 号菜地浇水，加速生长啦 💧|Watered Plot #{} — growth sped up 💧
浇水后「{}」成熟啦，可以采摘了！|Watering finished growing {} — ready to harvest!
`;
  if (typeof module === 'object' && module.exports) module.exports = RAW;
  else root.I18N_RAW = RAW;
})(typeof self !== 'undefined' ? self : this);
