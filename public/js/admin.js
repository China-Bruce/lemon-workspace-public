// Lemon Workspace 管理后台：举报处理 / 用户与封号 / 办公室（冻结、解散、踢语音、移出）/ 语音进出记录 / 操作日志 / 广场帖子 / 充值 / 积分流水
(function () {
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const av = k => Icons.uri(Icons.avatar(k));
  const TYPE = { signup: '见面礼', checkin: '登录奖励', purchase: '购买', recharge: '充值', admin: '管理员调整', game: '桌上足球' };
  const RST = { pending: '待确认', approved: '已到账', rejected: '已拒绝' };
  const PST = { pending: '待处理', resolved: '已处理', rejected: '已驳回', all: '全部' };
  const p2 = n => String(n).padStart(2, '0');
  const fmt = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
  const utc = s => (s ? fmt(new Date(String(s).replace(' ', 'T') + 'Z')) : '');          // SQLite datetime('now') 是 UTC
  const ms = v => (v ? fmt(new Date(Number(v))) : '');
  // 「3 分钟前」：最后使用时间（成员打开办公室、看甘特图、编辑任务都会更新，最多每分钟记一次）
  const ago = v => { const m = Math.max(0, Math.floor((Date.now() - Number(v)) / 60000)); return m < 1 ? I18N.t('刚刚') : m < 60 ? I18N.t('{} 分钟前', m) : m < 1440 ? I18N.t('{} 小时前', Math.floor(m / 60)) : I18N.t('{} 天前', Math.floor(m / 1440)); };                                   // 毫秒时间戳 → 本地（北京时间）
  async function api(path, body, method) {
    const r = await fetch(path, { method: method || (body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const d = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(d.error || '请求失败'), { status: r.status }); return d;
  }
  const site = api('/api/site').then(s => { if (s.version && $('#ver')) $('#ver').textContent = s.version; return s; }).catch(() => ({}));
  let tt; const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), 2400); };
  function modal(html, onMount) {
    const root = $('#modalRoot');
    root.innerHTML = `<div class="backdrop"></div><div class="modal wide"><button class="close">×</button>${html}</div>`;
    const m = root.querySelector('.modal'), b = root.querySelector('.backdrop');
    void m.offsetWidth;
    requestAnimationFrame(() => { b.classList.add('show'); m.classList.add('show'); });
    const close = () => { root.innerHTML = ''; };
    b.onclick = close; m.querySelector('.close').onclick = close;
    UI.stickyFoot(m);
    onMount && onMount(m, close);
  }
  let tab = (location.hash || '#reports').slice(1), rstatus = 'pending', pstatus = 'pending', uq = '', lq = '', aq = '', vq = { user: '', office: '', from: '', to: '' };
  let reportsOn = false; // 举报功能开关（服务器 REPORTS_ENABLED，默认关闭）：关闭时不显示「举报处理」
  let TABS = [['reports', '举报处理'], ['users', '用户与封号'], ['offices', '办公室'], ['voice', '语音记录'], ['audit', '操作日志'], ['plaza', '广场'], ['recharge', '充值申请'], ['logs', '积分流水'], ['trial', '体验办公室'], ['features', '功能开关']];
  const voiceLines = (logs, label) => !logs || !logs.length ? `<div class="vl muted">${label}：最近 24 小时没有语音记录</div>`
    : `<div class="vl"><b>${label}</b>：${logs.map(l => `${ms(l.joined_at)} → ${l.left_at ? ms(l.left_at).slice(11) : '仍在语音'}${l.ip ? ` <span class="muted">${esc(l.ip)}</span>` : ''}`).join('；')}</div>`;

  async function body() {
    if (tab === 'reports') {
      const r = await api('/api/admin/reports?status=' + pstatus);
      return { badge: r.counts.pending, html: `<div class="toolbar">${Object.keys(PST).map(s => `<button class="ghost ${s === pstatus ? 'active' : ''}" data-ps="${s}">${PST[s]}${s !== 'all' && r.counts[s] ? ` ${r.counts[s]}` : ''}</button>`).join('')}</div>
        <table><thead><tr><th>#</th><th>被举报人</th><th>原因</th><th>办公室 / 举报人</th><th>时间</th><th>语音进出（举报时快照）</th><th>处理</th></tr></thead><tbody>
        ${r.reports.map(x => `<tr><td class="num">${x.id}</td>
          <td><b>${x.target.username ? UI.fullHtml(x.target) : '已删除用户'}</b>${x.target.bannedUntil && x.target.bannedUntil > Date.now() ? '<div class="ban">已封禁</div>' : ''}</td>
          <td><span class="pill f">${esc(x.reasonText)}</span>${x.detail ? `<div style="margin-top:4px;max-width:220px;white-space:pre-wrap">${esc(x.detail)}</div>` : ''}</td>
          <td>${esc(x.office.name)}${x.office.exists ? '' : ' <span class="muted">（已解散）</span>'}<div class="rp-tgt">举报人：${x.reporter ? UI.fullHtml(x.reporter) : ''}</div></td>
          <td class="num">${ms(x.createdAt)}</td>
          <td style="min-width:240px">${voiceLines(x.voice.target && x.voice.target.logs, '被举报人')}${voiceLines(x.voice.reporter && x.voice.reporter.logs, '举报人')}
            ${x.voice.target && x.voice.target.inVoiceNow ? '<div class="vl"><span class="pill v">举报时被举报人正在语音中</span></div>' : ''}</td>
          <td>${x.status === 'pending' ? `<div class="act"><button class="btn sm" data-rp="${x.id}" data-t="${x.target.id}" data-o="${x.office.id}" data-ox="${x.office.exists ? 1 : ''}" data-n="${esc(UI.full(x.target))}">处理…</button><button class="btn sm light" data-rj="${x.id}">驳回</button></div>`
            : `<span class="st ${x.status}">${PST[x.status]}</span><div class="muted" style="font-size:12px">${esc(x.handledBy || '')} ${utc(x.handledAt)}</div>${x.handleNote ? `<div style="font-size:12px">${esc(x.handleNote)}</div>` : ''}`}</td></tr>`).join('') || `<tr><td colspan="7" class="empty-note">暂无${PST[pstatus]}的举报</td></tr>`}
        </tbody></table>` };
    }
    if (tab === 'users') {
      const u = await api('/api/admin/users?q=' + encodeURIComponent(uq));
      return { html: `<div class="toolbar"><input class="input" id="uq" placeholder="搜索用户名" value="${esc(uq)}"><button class="btn sm" id="uSearch">搜索</button></div>
        <table><thead><tr><th>用户</th><th>状态</th><th>积分</th><th>注册时间</th><th>调整积分</th><th>账号</th></tr></thead><tbody>
        ${u.users.map(x => `<tr><td><div class="u"><img src="${av(x.avatar)}">${UI.fullHtml(x)}${x.isAdmin ? ' <span class="pill v">管理员</span>' : ''}</div></td>
          <td>${x.banned ? `<div class="ban">${esc(x.banned)}</div>` : '<span class="muted">正常</span>'}</td>
          <td class="num" style="font-weight:700">${x.points}</td><td class="num">${utc(x.created_at)}</td>
          <td><div class="inline"><input class="input" type="number" placeholder="±积分" data-delta="${x.id}"><input class="input" style="width:120px" placeholder="原因（选填）" data-note="${x.id}"><button class="btn sm light" data-adj="${x.id}">提交</button></div></td>
          <td><div class="act">${x.isAdmin ? '' : x.banned ? `<button class="btn sm light" data-unban="${x.id}">解封</button>` : `<button class="btn sm danger" data-ban="${x.id}" data-n="${esc(UI.full(x))}">封号…</button>`}<button class="btn sm light" data-uoff="${x.id}" data-n="${esc(UI.full(x))}">所在办公室</button></div></td></tr>`).join('') || '<tr><td colspan="6" class="empty-note">没有找到用户</td></tr>'}
        </tbody></table>` };
    }
    if (tab === 'offices') {
      const o = await api('/api/admin/offices');
      return { html: `<table><thead><tr><th>办公室</th><th>创建者</th><th>成员 / 在线 / 语音</th><th>创建时间</th><th>最后使用</th><th>状态</th><th>操作</th></tr></thead><tbody>
        ${o.offices.map(x => `<tr><td><b>${esc(x.name)}</b><div class="muted" style="font-size:12px">/o/${esc(x.slug)} · ${x.deskCount} 个工位</div></td><td>${x.owner ? UI.fullHtml({ nick: x.ownerNick, username: x.owner }) : ''}</td>
          <td class="num">${x.members} / ${x.online} / ${x.voice}</td><td class="num">${utc(x.createdAt)}</td>
          <td class="num" data-last="${x.lastActiveAt || ''}">${x.lastActiveAt ? `${ms(x.lastActiveAt)}<div class="muted" style="font-size:12px">${ago(x.lastActiveAt)}</div>` : '<span class="muted">暂无记录</span>'}</td>
          <td>${x.frozen ? `<span class="pill f">已冻结</span><div class="muted" style="font-size:12px">${esc(x.frozen.reason)}</div>` : '<span class="muted">正常</span>'}${x.official ? `<div><span class="pill off">官方</span>${x.officialSort ? `<span class="muted" style="font-size:12px"> · ${esc(I18N.t('排序 {}', x.officialSort))}</span>` : ''}</div>` : ''}${x.openJoin ? '<div><span class="pill pub">公开（允许陌生人加入）</span></div>' : ''}${x.scenePublic ? '<div><span class="pill pub">场景公开</span></div>' : ''}${x.workPublic ? '<div><span class="pill pub">工作公开</span></div>' : ''}</td>
          <td><div class="act"><a class="btn sm light" href="/o/${esc(x.slug)}">旁观</a><button class="btn sm light" data-omem="${x.id}" data-slug="${esc(x.slug)}" data-n="${esc(x.name)}">成员 / 语音</button>
            ${x.official ? `<button class="btn sm light" data-unofficial="${x.id}" data-n="${esc(x.name)}">取消官方</button>` : `<button class="btn sm light" data-official="${x.id}" data-n="${esc(x.name)}">设为官方</button>`}
            ${x.frozen ? `<button class="btn sm light" data-unfreeze="${x.id}">解除冻结</button>` : `<button class="btn sm light" data-freeze="${x.id}" data-n="${esc(x.name)}">冻结</button>`}
            <button class="btn sm danger" data-dissolve="${x.id}" data-n="${esc(x.name)}">解散</button></div></td></tr>`).join('') || '<tr><td colspan="7" class="empty-note">还没有办公室</td></tr>'}
        </tbody></table>` };
    }
    if (tab === 'voice') {
      const qs = new URLSearchParams(Object.entries(vq).filter(([, v]) => v)).toString();
      const v = await api('/api/admin/voice-logs?' + qs);
      return { html: `<div class="toolbar"><input class="input" id="vUser" placeholder="用户名或用户 ID" value="${esc(vq.user)}"><input class="input" id="vOffice" placeholder="办公室 ID 或 slug" value="${esc(vq.office)}">
        <input class="input" type="date" id="vFrom" value="${esc(vq.from)}"><span class="muted">至</span><input class="input" type="date" id="vTo" value="${esc(vq.to)}"><button class="btn sm" id="vSearch">查询</button>
        <span class="muted" style="font-size:12px">只记录谁、在哪个办公室、何时进出语音和 IP，不含任何语音内容；保存 ${v.retentionDays} 天后自动删除。时间为北京时间。</span></div>
        <table><thead><tr><th>用户</th><th>办公室</th><th>加入</th><th>离开</th><th>时长</th><th>离开原因</th><th>IP</th></tr></thead><tbody>
        ${v.logs.map(l => `<tr><td>${l.username ? UI.fullHtml(l) : esc(l.user_id)}</td><td>${esc(l.office_name || l.office_id)}</td><td class="num">${ms(l.joined_at)}</td><td class="num">${l.left_at ? ms(l.left_at) : '<span class="pill v">仍在语音</span>'}</td>
          <td class="num">${l.left_at ? Math.max(1, Math.round((l.left_at - l.joined_at) / 60000)) + ' 分钟' : ''}</td><td>${esc({ leave: '主动离开', disconnect: '断线', kicked: '被移出', removed: '被移出办公室', banned: '封号', frozen: '办公室冻结', dissolved: '办公室解散' }[l.leave_reason] || l.leave_reason || '')}</td><td class="num">${esc(l.ip || '')}</td></tr>`).join('') || '<tr><td colspan="7" class="empty-note">没有记录</td></tr>'}
        </tbody></table>` };
    }
    if (tab === 'audit') {
      const a = await api('/api/admin/audit?q=' + encodeURIComponent(aq));
      return { html: `<div class="toolbar"><input class="input" id="aq" placeholder="按管理员 / 对象 / 办公室 / 动作筛选" value="${esc(aq)}"><button class="btn sm" id="aSearch">筛选</button></div>
        <table><thead><tr><th>时间</th><th>操作人</th><th>身份</th><th>办公室</th><th>动作</th><th>对象</th><th>说明</th></tr></thead><tbody>
        ${a.logs.map(l => `<tr><td class="num">${ms(l.created_at)}</td><td>${l.actor_name ? UI.fullHtml({ nick: l.actor_nick, username: l.actor_name }) : ''}</td><td>${l.scope === 'site' ? '<span class="pill f">网站管理员</span>' : l.scope === 'user' ? '<span class="pill">用户</span>' : '<span class="pill">办公室管理员</span>'}</td>
          <td>${esc(l.office_name || '')}</td><td class="num">${esc(l.action)}</td><td>${l.target_name ? UI.fullHtml({ nick: l.target_nick, username: l.target_name }) : ''}</td><td>${esc(l.detail || '')}</td></tr>`).join('') || '<tr><td colspan="7" class="empty-note">暂无日志</td></tr>'}
        </tbody></table>` };
    }
    if (tab === 'recharge') {
      const rc = await api('/api/admin/recharges?status=' + rstatus);
      return { html: `<div class="toolbar">${['pending', 'approved', 'rejected'].map(s => `<button class="ghost ${s === rstatus ? 'active' : ''}" data-rs="${s}">${RST[s]}</button>`).join('')}</div>
        <table><thead><tr><th>#</th><th>用户</th><th>金额</th><th>积分</th><th>用户备注</th><th>提交时间</th><th>${rstatus === 'pending' ? '操作' : '处理'}</th></tr></thead><tbody>
        ${rc.requests.map(r => `<tr><td class="num">${r.id}</td><td><div class="u"><img src="${av(r.avatar)}">${UI.fullHtml(r)}</div></td><td class="num">¥${r.amount_yuan}</td><td class="num">${r.points}</td>
          <td style="max-width:200px;color:var(--ink2)">${esc(r.note) || '<span class="muted">—</span>'}</td><td class="num">${utc(r.created_at)}</td>
          <td>${r.status === 'pending' ? `<div class="inline"><input class="input" type="number" min="1" value="${r.points}" data-pts="${r.id}" title="实际到账积分"><button class="btn sm" data-ok="${r.id}">确认到账</button><button class="btn sm light" data-no="${r.id}">拒绝</button></div>`
          : `<span class="status ${r.status}">${RST[r.status]}</span> <span class="muted" style="font-size:12px">${esc(r.handled_by || '')} ${utc(r.handled_at)}</span>`}</td></tr>`).join('') || `<tr><td colspan="7" class="empty-note">暂无${RST[rstatus]}的申请</td></tr>`}
        </tbody></table>` };
    }
    if (tab === 'plaza') {
      const pz = await api('/api/admin/plaza'), PZ = { active: '展示中', archived: '已归档', deleted: '已删除' };
      return { html: `<div class="toolbar"><span class="muted" style="font-size:12px">广场帖子（最近 300 条）：超过 30 天自动归档；网站管理员可以删除任何帖子，删除会记在操作日志里。</span></div>
        <table><thead><tr><th>#</th><th>类型</th><th>发帖人</th><th>内容</th><th>时间</th><th>状态</th><th></th></tr></thead><tbody>
        ${pz.posts.map(p => `<tr><td class="num">${p.id}</td><td>${p.kind === 'recruit' ? '招募' : '求收留'}</td><td>${UI.fullHtml(p.user)}</td>
          <td style="max-width:320px">${p.office ? `<b translate="no">${esc(p.office.name || '')}</b> ` : ''}<span translate="no">${esc(p.body)}</span></td><td class="num">${ms(p.createdAt)}</td>
          <td>${PZ[p.status]}</td><td>${p.status === 'deleted' ? '' : `<button class="btn sm danger" data-pzdel="${p.id}">删除</button>`}</td></tr>`).join('') || '<tr><td colspan="7" class="empty-note">暂无帖子</td></tr>'}
        </tbody></table>` };
    }
    if (tab === 'trial') return { html: await trialHtml() };
    if (tab === 'features') {
      const s = await api('/api/admin/settings');
      return { html: `<div class="feat"><div class="ft"><b>办公室背景音乐</b><span>右下角的音符按钮：办公室成员可以一起听同一首轻音乐（CC0 授权，音频由每个人的浏览器直接下载）。关闭后所有人立即看不到音乐按钮、正在播放的会停止，不用重启服务。</span></div>
        <label class="sw"><input type="checkbox" id="fMusic" ${s.musicEnabled ? 'checked' : ''}><i></i><span id="fMusicT">${s.musicEnabled ? '已开启' : '已关闭'}</span></label></div>` };
    }
    const l = await api('/api/admin/logs?q=' + encodeURIComponent(lq));
    return { html: `<div class="toolbar"><input class="input" id="lq" placeholder="按用户名筛选" value="${esc(lq)}"><button class="btn sm" id="lSearch">筛选</button></div>
      <table><thead><tr><th>时间</th><th>用户</th><th>类型</th><th>说明</th><th>变动</th><th>余额</th><th>操作人</th></tr></thead><tbody>
      ${l.logs.map(x => `<tr><td class="num">${utc(x.created_at)}</td><td>${UI.fullHtml(x)}</td><td><span class="li" style="padding:0;border:0"><span class="ty ${x.type}">${TYPE[x.type] || x.type}</span></span></td><td style="color:var(--ink2)">${esc(x.note)}</td>
        <td class="num" style="font-weight:700;color:${x.delta > 0 ? '#4E7A5B' : '#A0473A'}">${x.delta > 0 ? '+' : ''}${x.delta}</td><td class="num">${x.balance_after}</td><td class="muted">${esc(x.operator || '')}</td></tr>`).join('') || '<tr><td colspan="7" class="empty-note">暂无流水</td></tr>'}
      </tbody></table>` };
  }
  // ---------- 体验办公室：新人注册后、还没有办公室时先坐在这里。先选人数（工位数），场景按人数筛选 ----------
  let TR = null; // { t: 正在编辑的模板, o: 选项 }
  const TCAT = { plant: '绿植', flower: '花', lamp: '台灯', frame: '相框', cup: '杯子', pet: '宠物' };
  // 体验办公室的场景：每个布局斜视 / 正面都能看，不再标视角；有宽桌的人数按风格分组（窄桌 / 宽桌），否则平铺场景名
  function sceneChips(scenes, cur) {
    const b = (s, lb) => `<button class="tr-chip ${s.id === cur ? 'on' : ''}" data-tscene="${s.id}" data-desk="${s.wide ? 'wide' : 'narrow'}">${esc(lb)}</button>`;
    if (!scenes.some(s => s.wide)) return `<div class="tr-chips">${scenes.map(s => b(s, s.name)).join('')}</div>`;
    const g = new Map(); scenes.forEach(s => { if (!g.has(s.style)) g.set(s.style, { name: s.styleName, l: [] }); g.get(s.style).l.push(s); });
    return [...g.values()].map(x => `<div class="tr-cat tr-sty"><span class="muted">${esc(x.name)}</span><div class="tr-chips">${x.l.sort((a, c) => a.wide - c.wide).map(s => b(s, s.wide ? '宽桌' : '窄桌')).join('')}</div></div>`).join('');
  }
  async function trialHtml() {
    if (!TR) { const r = await api('/api/admin/trial'); TR = { t: r.template, o: r.options }; }
    const { t, o } = TR, scenes = o.scenes.filter(s => s.seats === t.seats), maxCo = Math.min(t.seats - 1, o.maxCoworkers);
    const cats = {}; o.items.forEach(i => (cats[i.category] = cats[i.category] || []).push(i));
    const row = (title, desc, ctl) => `<div class="feat tr-row"><div class="ft"><b>${title}</b>${desc ? `<span>${desc}</span>` : ''}</div><div class="tr-ctl">${ctl}</div></div>`;
    const chip = (attr, v, on, label) => `<label class="tr-chip ${on ? 'on' : ''}"><input type="checkbox" ${attr}="${esc(v)}" ${on ? 'checked' : ''}>${esc(label)}</label>`;
    // 现在坐在里面的真人（不含示例同事；关掉页面几秒后消失）：每次打开 / 重画这一页时取一次
    const here = (await api('/api/admin/trial/online').catch(() => ({ users: [] }))).users;
    const who = here.length ? `<div class="tr-chips">${here.map(u => `<span class="tr-chip tr-who"><img src="${av(u.avatar)}" alt="">${UI.fullHtml(u)}<small>${ago(u.since)}${u.offices ? ' · ' + I18N.t('有 {} 个办公室', u.offices) : ''}</small></span>`).join('')}</div>` : '<span class="muted">现在没有人</span>';
    return `<div class="tr-head"><span class="muted">没有任何办公室的新用户注册后会先坐进这里；示例同事不是真实用户。保存后立即生效。</span><a class="btn sm light" href="/o/trial" target="_blank" rel="noopener">进入体验办公室</a></div>
      ${row(I18N.t('现在在里面（{} 人）', here.length), '真实用户，不含示例同事；他们也计入顶栏的「N 人在线」', `${who}<button class="btn sm light tr-ref" id="tRefresh">刷新</button>`)}
      ${row('开启体验办公室', '关闭后，新用户注册后回到「创建 / 加入办公室」页面', `<label class="sw"><input type="checkbox" id="tEn" ${t.enabled ? 'checked' : ''}><i></i><span>${t.enabled ? '已开启' : '已关闭'}</span></label>`)}
      ${row('显示「可以加入的办公室」', '体验办公室左下角列出官方和公开办公室（最多 5 个），新人可以直接加入', `<label class="sw"><input type="checkbox" id="tJc" ${t.joinCard !== false ? 'checked' : ''}><i></i><span>${t.joinCard !== false ? '显示' : '隐藏'}</span></label>`)}
      ${row('人数', '办公室的工位数，下面的场景只列出这个人数的', `<div class="seg" id="tSeats">${o.seats.map(n => `<button data-tseats="${n}" class="${n === t.seats ? 'on' : ''}">${n}</button>`).join('')}</div>`)}
      ${row('场景', '', sceneChips(scenes, t.sceneId))}
      ${row('皮肤', '新人自己选过皮肤时以他自己的为准', `<select class="input tr-sel" id="tSkin"><option value="">场景默认</option>${o.skins.map(k => `<option value="${k.key}" ${k.key === t.skin ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select>`)}
      ${row('示例同事', '新人坐 1 号工位，示例同事从 2 号起依次坐', `<select class="input tr-sel" id="tCo"><option value="">自动（${o.auto[t.seats]} 位）</option>${Array.from({ length: maxCo + 1 }, (_, i) => `<option value="${i}" ${t.coworkers === i ? 'selected' : ''}>${i} 位</option>`).join('')}</select>`)}
      ${row('示例同事桌上的物品', '每位同事从中轮流摆几件（每类一件）；新人自己的工位摆的是他自己兑换的', Object.entries(TCAT).filter(([k]) => cats[k]).map(([k, n]) => `<div class="tr-cat"><span class="muted">${n}</span><div class="tr-chips">${cats[k].map(i => chip('data-titem', i.slug, t.items.includes(i.slug), i.name)).join('')}</div></div>`).join(''))}
      ${row('公共设施', '', `<div class="tr-chips">${o.facilities.map(f => chip('data-tfac', f.slug, t.facilities.includes(f.slug), f.name)).join('')}</div>`)}
      ${row('名称', '', `<div class="tr-two"><input class="input" data-tf="name.zh" maxlength="24" value="${esc(t.name.zh)}" placeholder="中文" translate="no"><input class="input" data-tf="name.en" maxlength="40" value="${esc(t.name.en)}" placeholder="English" translate="no"></div>`)}
      ${row('欢迎语', '新人第一次进来时显示在顶部提示条里', `<div class="tr-two"><textarea class="input" data-tf="welcome.zh" maxlength="300" rows="4" placeholder="中文">${esc(t.welcome.zh)}</textarea><textarea class="input" data-tf="welcome.en" maxlength="500" rows="4" placeholder="English">${esc(t.welcome.en)}</textarea></div>`)}
      <div class="tr-foot"><span class="err" id="tErr"></span><button class="btn" id="tSave">保存</button></div>`;
  }
  async function trialRedraw() { const y = scrollY; const c = document.querySelector('#app .card'); if (c) c.innerHTML = await trialHtml(); scrollTo(0, y); }
  function trialClick(t) {
    const d = t.dataset;
    if (d.tseats) { const n = +d.tseats; TR.t.seats = n; if (!TR.o.scenes.some(s => s.id === TR.t.sceneId && s.seats === n)) TR.t.sceneId = TR.o.scenes.find(s => s.seats === n).id; if (TR.t.coworkers != null && TR.t.coworkers > n - 1) TR.t.coworkers = null; return trialRedraw(), true; }
    if (d.tscene) { TR.t.sceneId = d.tscene; return trialRedraw(), true; }
    if (t.id === 'tRefresh') return trialRedraw(), true;
    if (t.id === 'tSave') {
      api('/api/admin/trial', TR.t, 'PUT').then(r => { TR.t = r.template; toast('已保存，新人打开体验办公室就是新的布置'); trialRedraw(); }, e => { $('#tErr').textContent = e.message; });
      return true;
    }
    return false;
  }
  function trialChange(el) {
    if (!TR) return false;
    if (el.id === 'tEn') { TR.t.enabled = el.checked; el.nextElementSibling.nextElementSibling.textContent = el.checked ? '已开启' : '已关闭'; return true; }
    if (el.id === 'tJc') { TR.t.joinCard = el.checked; el.nextElementSibling.nextElementSibling.textContent = el.checked ? '显示' : '隐藏'; return true; }
    if (el.id === 'tSkin') { TR.t.skin = el.value; return true; }
    if (el.id === 'tCo') { TR.t.coworkers = el.value === '' ? null : +el.value; return true; }
    const toggle = (list, v, on) => (on ? [...new Set([...list, v])] : list.filter(x => x !== v));
    if (el.dataset.titem) { TR.t.items = toggle(TR.t.items, el.dataset.titem, el.checked); el.parentNode.classList.toggle('on', el.checked); return true; }
    if (el.dataset.tfac) { TR.t.facilities = toggle(TR.t.facilities, el.dataset.tfac, el.checked); el.parentNode.classList.toggle('on', el.checked); return true; }
    return false;
  }
  document.addEventListener('input', e => { const f = e.target.dataset && e.target.dataset.tf; if (!f || !TR) return; const [a, b] = f.split('.'); TR.t[a][b] = e.target.value; });

  async function render() {
    const app = $('#app');
    let b, counts = {};
    try {
      b = await body();
      const [rp, rc] = await Promise.all([reportsOn ? api('/api/admin/reports?status=pending').catch(() => ({ counts: {} })) : { counts: {} }, api('/api/admin/recharges?status=pending').catch(() => ({}))]);
      counts = { reports: rp.counts.pending || 0, recharge: rc.pendingCount || 0 };
    } catch (e) {
      app.innerHTML = `<div class="card denied">${e.status === 403 || e.status === 401 ? '仅网站管理员账号可以访问。请先用管理员账号在首页登录。' : esc(e.message)}<br><br><a href="/" class="btn" style="text-decoration:none">返回首页</a></div>`;
      return;
    }
    app.innerHTML = `<div class="atabs">${TABS.map(([k, t]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${t}${counts[k] ? `<span class="badge">${counts[k]}</span>` : ''}</button>`).join('')}</div><div class="card">${b.html}</div>`;
  }

  // ---------- 弹窗操作 ----------
  function banModal(uid, name, then) {
    modal(`<h3>封禁 ${esc(name)}</h3><p class="desc">封禁后对方立即被登出、断开所有语音和实时连接，期间无法登录。</p>
      <div class="field"><label>时长</label><div class="seg" id="bDays">${[[1, '1 天'], [3, '3 天'], [7, '7 天'], [30, '30 天'], [0, '永久']].map(([d, t], i) => `<button data-d="${d}" class="${i === 2 ? 'on' : ''}">${t}</button>`).join('')}</div></div>
      <div class="field"><label>原因（会告诉对方）</label><input class="input" id="bWhy" maxlength="100" placeholder="例如：多次辱骂他人"></div>
      <div class="err" id="bErr"></div><div class="actions"><button class="btn light" data-x>取消</button><button class="btn danger" id="bGo">确认封禁</button></div>`, (m, close) => {
      let days = 7;
      m.querySelector('#bDays').onclick = e => { const b = e.target.closest('[data-d]'); if (!b) return; days = +b.dataset.d; m.querySelectorAll('#bDays button').forEach(x => x.classList.toggle('on', x === b)); };
      m.querySelector('[data-x]').onclick = close;
      m.querySelector('#bGo').onclick = async () => {
        try { await api(`/api/admin/users/${uid}/ban`, days ? { days, reason: m.querySelector('#bWhy').value } : { permanent: true, reason: m.querySelector('#bWhy').value }); close(); toast(`已封禁 ${name}`); then && then(); }
        catch (e) { m.querySelector('#bErr').textContent = e.message; }
      };
    });
  }
  async function membersModal(oid, slug, oname) {
    let r; try { r = await api(`/api/o/${slug}/members`); } catch (e) { return toast(e.message); }
    const inV = new Set(r.voice || []);
    modal(`<h3>${esc(oname)} · 成员与语音</h3><p class="desc">移出语音后对方短时间内不能重新加入；「移出」之后对方还能重新加入，「移出并拉黑」则不能再用邀请链接、申请或公开加入的方式回来。</p>
      <div>${r.members.map(u => `<div class="mem-row"><img src="${av(u.avatar)}" width="26" height="26" style="border-radius:50%"><b>${UI.fullHtml(u)}</b>${u.role === 'admin' ? '<span class="pill f">管理员</span>' : ''}${inV.has(u.id) ? '<span class="pill v">语音中</span>' : ''}<span class="sp"></span>
        ${inV.has(u.id) ? `<button class="btn sm light" data-vk="${u.id}">移出语音</button>` : ''}<button class="btn sm light" data-rm="${u.id}" data-ban="0" data-n="${esc(UI.full(u))}">移出</button><button class="btn sm danger" data-rm="${u.id}" data-ban="1" data-n="${esc(UI.full(u))}">移出并拉黑</button></div>`).join('')}</div>`, (m, close) => {
      m.onclick = async e => {
        const b = e.target.closest('button'); if (!b) return;
        try {
          if (b.dataset.vk) { await api(`/api/admin/offices/${oid}/voice-kick`, { uid: +b.dataset.vk }); toast('已移出语音'); close(); membersModal(oid, slug, oname); }
          if (b.dataset.rm) {
            const ban = b.dataset.ban === '1';
            const why = await UI.prompt(ban ? { title: '移出并拉黑', body: `把 ${b.dataset.n} 移出「${oname}」并拉黑。`, label: '原因（会记录在操作日志里）', okText: '移出并拉黑', danger: true }
              : { title: '移出办公室', body: `把 ${b.dataset.n} 移出「${oname}」。不会拉黑，之后 TA 还能重新加入。`, label: '原因（会记录在操作日志里）', okText: '移出' });
            if (why === null) return;
            await api(`/api/admin/offices/${oid}/remove`, { uid: +b.dataset.rm, ban, reason: why }); toast(ban ? '已移出并拉黑' : '已移出'); close(); membersModal(oid, slug, oname);
          }
        } catch (err) { toast(err.message); }
      };
    });
  }
  function handleReport(b) {
    const id = b.dataset.rp, uid = b.dataset.t, oid = b.dataset.o, name = b.dataset.n, inOffice = !!b.dataset.ox;
    modal(`<h3>处理举报 #${id}</h3><p class="desc">先选择对 ${esc(name)} 采取的措施（可多选，也可以不处罚只标记已处理），再填写处理说明。</p>
      <label class="check"><input type="checkbox" id="hVk" ${inOffice ? '' : 'disabled'}> 移出该办公室的语音</label><br>
      <label class="check"><input type="checkbox" id="hRm" ${inOffice ? '' : 'disabled'}> 移出该办公室并拉黑</label><br>
      <label class="check"><input type="checkbox" id="hBan"> 全站封号</label>
      <div class="seg sm" id="hDays" style="margin:6px 0 0 24px">${[[1, '1 天'], [7, '7 天'], [30, '30 天'], [0, '永久']].map(([d, t], i) => `<button data-d="${d}" class="${i === 1 ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="field" style="margin-top:14px"><label>处理说明（会记录在操作日志里；封号时也会告诉对方）</label><input class="input" id="hNote" maxlength="200" placeholder="例如：核实属实，封号 7 天"></div>
      <div class="err" id="hErr"></div><div class="actions"><button class="btn light" data-x>取消</button><button class="btn" id="hGo">完成处理</button></div>`, (m, close) => {
      let days = 7;
      m.querySelector('#hDays').onclick = e => { const x = e.target.closest('[data-d]'); if (!x) return; days = +x.dataset.d; m.querySelectorAll('#hDays button').forEach(y => y.classList.toggle('on', y === x)); };
      m.querySelector('[data-x]').onclick = close;
      m.querySelector('#hGo').onclick = async () => {
        const note = m.querySelector('#hNote').value.trim(), done = [];
        try {
          if (m.querySelector('#hVk').checked) { try { await api(`/api/admin/offices/${oid}/voice-kick`, { uid: +uid }); done.push('移出语音'); } catch (e) { if (!/不在/.test(e.message)) throw e; } }
          if (m.querySelector('#hRm').checked) { await api(`/api/admin/offices/${oid}/remove`, { uid: +uid, ban: true, reason: note }); done.push('移出办公室并拉黑'); }
          if (m.querySelector('#hBan').checked) { await api(`/api/admin/users/${uid}/ban`, days ? { days, reason: note } : { permanent: true, reason: note }); done.push(days ? `封号 ${days} 天` : '永久封号'); }
          await api(`/api/admin/reports/${id}`, { status: 'resolved', note: [done.join('、'), note].filter(Boolean).join('；') || '已处理' });
          close(); toast('举报已处理'); render();
        } catch (e) { m.querySelector('#hErr').textContent = e.message; }
      };
    });
  }

  document.addEventListener('click', async e => {
    const t = e.target.closest('button,a'); if (!t || t.closest('.modal')) return;
    const d = t.dataset;
    try {
      if (d.tab) { tab = d.tab; history.replaceState(null, '', '#' + tab); return render(); }
      if (tab === 'trial' && TR && trialClick(t)) return;
      if (d.rs) { rstatus = d.rs; return render(); }
      if (d.ps) { pstatus = d.ps; return render(); }
      if (d.rp) return handleReport(t);
      if (d.rj) { const note = await UI.prompt({ title: '驳回举报', label: '驳回原因（选填）', value: '核实不属实', okText: '驳回' }); if (note === null) return; await api(`/api/admin/reports/${d.rj}`, { status: 'rejected', note }); toast('已驳回'); return render(); }
      if (d.ok) { const pts = document.querySelector(`[data-pts="${d.ok}"]`).value; const r = await api(`/api/admin/recharges/${d.ok}/approve`, { points: pts }); toast(`已到账，用户余额 ${r.balance}`); return render(); }
      if (d.no) { if (!(await UI.confirm({ title: '拒绝充值', body: '确定拒绝这条充值申请？', okText: '拒绝', danger: true }))) return; await api(`/api/admin/recharges/${d.no}/reject`, {}); toast('已拒绝'); return render(); }
      if (t.id === 'uSearch') { uq = $('#uq').value; return render(); }
      if (t.id === 'lSearch') { lq = $('#lq').value; return render(); }
      if (t.id === 'aSearch') { aq = $('#aq').value; return render(); }
      if (t.id === 'vSearch') { vq = { user: $('#vUser').value.trim(), office: $('#vOffice').value.trim(), from: $('#vFrom').value, to: $('#vTo').value }; return render(); }
      if (d.adj) { const r = await api(`/api/admin/users/${d.adj}/adjust`, { delta: document.querySelector(`[data-delta="${d.adj}"]`).value, note: document.querySelector(`[data-note="${d.adj}"]`).value }); toast(`已调整，当前余额 ${r.balance}`); return render(); }
      if (d.ban) return banModal(d.ban, d.n, render);
      if (d.unban) { if (!(await UI.confirm({ title: '解封账号', body: '确定解封？', okText: '解封' }))) return; await api(`/api/admin/users/${d.unban}/unban`, {}); toast('已解封'); return render(); }
      if (d.uoff) {
        const r = await api(`/api/admin/users/${d.uoff}/offices`);
        return modal(`<h3>${esc(d.n)} 所在的办公室</h3>${r.offices.map(o => `<div class="mem-row"><b>${esc(o.name)}</b>${o.owner ? '<span class="pill f">创建者</span>' : ''}${o.inVoice ? '<span class="pill v">语音中</span>' : ''}<span class="sp"></span>
          ${o.inVoice ? `<button class="btn sm light" data-vk="${o.id}">移出语音</button>` : ''}${o.owner ? '' : `<button class="btn sm light" data-rm="${o.id}" data-ban="0">移出</button><button class="btn sm danger" data-rm="${o.id}" data-ban="1">移出并拉黑</button>`}</div>`).join('') || '<div class="empty">没有加入任何办公室</div>'}`, (m, close) => {
          m.onclick = async ev => { const b = ev.target.closest('button'); if (!b || b.classList.contains('close')) return;
            const ban = b.dataset.ban === '1';
            if (b.dataset.rm && !(await UI.confirm(ban ? { title: '移出并拉黑', body: `把 ${d.n} 移出这个办公室并拉黑？`, okText: '移出并拉黑', danger: true } : { title: '移出办公室', body: `把 ${d.n} 移出这个办公室？不会拉黑，之后 TA 还能重新加入。`, okText: '移出' }))) return;
            try { if (b.dataset.vk) await api(`/api/admin/offices/${b.dataset.vk}/voice-kick`, { uid: +d.uoff }); if (b.dataset.rm) await api(`/api/admin/offices/${b.dataset.rm}/remove`, { uid: +d.uoff, ban, reason: '' }); toast('已处理'); close(); } catch (err) { toast(err.message); } };
        });
      }
      if (d.omem) return membersModal(d.omem, d.slug, d.n);
      if (d.pzdel) { if (!(await UI.confirm({ title: '删除帖子', body: '删除后不能恢复。', okText: '删除', danger: true }))) return; await api('/api/plaza/' + d.pzdel, null, 'DELETE'); toast('已删除'); return render(); }
      if (d.freeze) { const why = await UI.prompt({ title: `冻结「${d.n}」`, body: '冻结后成员只能查看，不能编辑、认领工位或加入语音；语音会立即关闭。', label: '原因', okText: '冻结', danger: true }); if (why === null) return; await api(`/api/admin/offices/${d.freeze}/freeze`, { frozen: true, reason: why }); toast('已冻结'); return render(); }
      if (d.official) {
        const ok = await UI.prompt({ title: I18N.t('把「{}」设为官方办公室', d.n), body: '官方办公室会显示在所有人的办公室下拉菜单和广场「所有办公室」的最前面，并带「官方」标记。设为官方不会自动开放加入。', label: '排序（可选，数字越小越靠前）', value: '0', maxLength: 4, okText: '设为官方',
          check: v => api(`/api/admin/offices/${d.official}/official`, { official: true, sort: v.trim() === '' ? 0 : v.trim() }).then(() => '', e => e.message) });
        if (ok === null) return; toast('已设为官方办公室'); return render();
      }
      if (d.unofficial) { await api(`/api/admin/offices/${d.unofficial}/official`, { official: false }); toast('已取消官方'); return render(); }
      if (d.unfreeze) { await api(`/api/admin/offices/${d.unfreeze}/freeze`, { frozen: false }); toast('已解除冻结'); return render(); }
      if (d.dissolve) {
        const name = await UI.prompt({ title: `解散「${d.n}」`, body: '解散后办公室、工位、成员关系都会被删除且不可恢复（成员的个人任务会保留）。', label: '请输入办公室名称确认解散', placeholder: d.n, match: d.n, matchText: '名称不一致', okText: '下一步', danger: true }); if (name === null) return;
        const why = await UI.prompt({ title: `解散「${d.n}」`, label: '解散原因（会记录在操作日志里）', okText: '确认解散', danger: true }); if (why === null) return;
        await api(`/api/admin/offices/${d.dissolve}`, { confirm: name, reason: why }, 'DELETE'); toast('已解散'); return render();
      }
    } catch (err) { toast(err.message); }
  });
  document.addEventListener('change', async e => {
    if (tab === 'trial' && trialChange(e.target)) return;
    if (e.target.id !== 'fMusic') return;
    const on = e.target.checked;
    try { const r = await api('/api/admin/settings', { musicEnabled: on }); e.target.checked = r.musicEnabled; $('#fMusicT').textContent = r.musicEnabled ? '已开启' : '已关闭'; toast(r.musicEnabled ? '已开启办公室背景音乐' : '已关闭办公室背景音乐'); }
    catch (err) { e.target.checked = !on; toast(err.message); }
  });
  document.addEventListener('keydown', e => { const m = { uq: 'uSearch', lq: 'lSearch', aq: 'aSearch', vUser: 'vSearch', vOffice: 'vSearch' }; if (e.key === 'Enter' && m[e.target.id]) document.getElementById(m[e.target.id]).click(); });
  site.then(s => {
    reportsOn = !!s.reportsEnabled;
    if (!reportsOn) { TABS = TABS.filter(([k]) => k !== 'reports'); if (tab === 'reports') tab = 'users'; }
    render();
  });
})();
