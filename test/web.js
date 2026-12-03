// v0.05：性能 / 缓存 / SEO：node test/web.js [baseUrl]（开发环境或 npm run build 之后的 dist 都可以跑）
const fs = require('fs');
const path = require('path');
const { BASE, ok, user, office } = require('./_lib');
const raw = (p, headers = {}) => fetch(BASE + p, { headers: { 'accept-encoding': 'br, gzip', ...headers }, redirect: 'manual' });
const H = (r, k) => r.headers.get(k) || '';
// 条件请求用 http 模块：fetch 带 If-None-Match 时会自动加 Cache-Control: no-cache，服务器按规范必须返回 200
const status = (p, headers = {}) => new Promise((res, rej) => require('http').get(BASE + p, { headers: { 'accept-encoding': 'br, gzip', ...headers } }, r => { r.resume(); res(r.statusCode); }).on('error', rej));
(async () => {
  console.log('首页（未登录）：服务端输出的 SEO 与正文');
  let r = await raw('/', { 'accept-language': 'zh-CN,zh;q=0.9' });
  let html = await r.text();
  ok(r.status === 200 && /no-cache/.test(H(r, 'cache-control')) && H(r, 'etag'), 'HTML：200，Cache-Control: no-cache，带 ETag');
  ok(/^(br|gzip)$/.test(H(r, 'content-encoding')) && /accept-encoding/i.test(H(r, 'vary')), 'HTML 压缩发送（' + H(r, 'content-encoding') + '），Vary: Accept-Encoding');
  ok((await status('/', { 'accept-language': 'zh-CN,zh;q=0.9', 'if-none-match': H(r, 'etag') })) === 304, '内容没变：If-None-Match → 304');
  ok(/<html lang="zh-CN"/.test(html) && /<title>Lemon Workspace · 远程办公室<\/title>/.test(html), 'lang="zh-CN"、中文标题');
  ok(/<meta name="description" content="[^"]{30,}">/.test(html), 'meta description');
  ok(/<link rel="canonical" href="https?:\/\/[^"]+\/">/.test(html), 'canonical 是绝对地址');
  ok(['zh-CN', 'en', 'x-default'].every(l => html.includes(`hreflang="${l}"`)), 'hreflang：zh-CN / en / x-default');
  ok(/property="og:image" content="https?:\/\/[^"]+\/brand\/og-image\.png"/.test(html) && /name="twitter:card" content="summary_large_image"/.test(html), 'Open Graph / Twitter 卡片（带分享图）');
  const ld = JSON.parse(/<script type="application\/ld\+json">([^<]+)<\/script>/.exec(html)[1]);
  ok(ld.some(x => x['@type'] === 'Organization') && ld.some(x => x['@type'] === 'WebSite'), 'JSON-LD：Organization + WebSite');
  ok(/<h1 class="ld-h1"><img[^>]+alt="Lemon Workspace"/.test(html) && html.includes('认领工位、同步进度') && html.includes('data-ssr="zh"'), '不执行 JS 也能读到品牌页正文（h1 + 简介 + 功能列表）');
  ok(/<link rel="manifest" href="\/manifest\.webmanifest">/.test(html), 'web manifest');
  ok(/<figure class="ld-hero" role="img" aria-label="[^"]*8 人[^"]*"><svg class="ld-scene"[^>]+viewBox="[-\d ]+"[^>]*aria-hidden="true"/.test(html), '首页主视觉：服务端先占位（role=img + 中文说明，svg 等首屏后再画）');
  ok(!/<script[^>]+src="\/js\/hero[.\w]*\.js"/.test(html), 'hero.js 不在首屏加载（首屏绘制后按需加载）');
  ok(!/i18n-en/.test(html.replace(/self\.__ASSETS=[^<]*/, '')), '中文页面不加载英文词典');
  ok(!/<script[^>]+src="\/js\/(desk|invite|logo|vendor\/qrcode-generator)[.\w]*\.js"/.test(html), 'desk.js / invite.js / 二维码库 / logo.js 不在首屏加载');
  ok(/<script defer src="\/js\/app[.\w]*\.js">/.test(html), '页面脚本 defer');

  console.log('英文');
  html = await (await raw('/?lang=en')).text();
  ok(/<html lang="en"/.test(html) && /<title>Lemon Workspace · Remote Office<\/title>/i.test(html), '?lang=en：lang="en"、英文标题');
  ok(html.includes('data-ssr="en"') && html.includes('Sign up') && /<link rel="canonical" href="[^"]+\/\?lang=en">/.test(html), '英文正文；canonical 指向 ?lang=en');
  ok(/class="ld-hero" role="img" aria-label="A Lemon Workspace remote office with 8 desks/.test(html), '主视觉的说明文字也是英文');
  html = await (await raw('/', { 'accept-language': 'en-US,en;q=0.9' })).text();
  ok(/<html lang="en"/.test(html) && /content="Lemon Workspace is a 2\.5D remote office/.test(html), 'Accept-Language: en → 英文描述');

  console.log('私有页面不进搜索引擎');
  for (const p of ['/o/abcdef', '/join/ABCDEF', '/forgot', '/reset?token=x', '/admin']) {
    r = await raw(p); html = await r.text();
    ok(r.status === 200 && /noindex/.test(H(r, 'x-robots-tag')) && /<meta name="robots" content="noindex, nofollow">/.test(html) && !/rel="canonical"/.test(html), p + '：X-Robots-Tag + meta robots noindex');
  }
  console.log('robots.txt / sitemap.xml / manifest');
  const rb = await (await raw('/robots.txt')).text();
  ok(['/admin', '/api/', '/o/', '/join/', '/forgot', '/reset'].every(p => rb.includes('Disallow: ' + p)) && /Sitemap: https?:\/\/\S+\/sitemap\.xml/.test(rb), 'robots.txt 屏蔽后台 / 接口 / 办公室 / 邀请 / 重设密码，并指向 sitemap');
  const sm = await (await raw('/sitemap.xml')).text();
  const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]).pathname);
  ok(locs.join(',') === '/,/terms,/privacy', 'sitemap：首页、用户协议、隐私政策（不含办公室）');
  const mf = await (await raw('/manifest.webmanifest')).json();
  ok(mf.name && mf.start_url === '/' && mf.icons.length >= 3, 'manifest.webmanifest');
  for (const ic of mf.icons) ok((await raw(ic.src)).status === 200, '图标 ' + ic.src);
  r = await raw('/brand/og-image.png');
  const png = Buffer.from(await r.arrayBuffer());
  ok(r.status === 200 && png.readUInt32BE(16) === 1200 && png.readUInt32BE(20) === 630 && png.length < 60000, `分享图 1200×630，${(png.length / 1024).toFixed(1)} KB`);
  for (const p of ['/terms', '/privacy']) {
    html = await (await raw(p + '?lang=en')).text();
    ok(/<meta name="description"/.test(html) && /rel="canonical"/.test(html) && /<html lang="en"/.test(html) && /<title>(Terms of Service|Privacy Policy) · Lemon Workspace<\/title>/.test(html), p + '：英文标题、描述、canonical');
  }

  console.log('静态资源缓存');
  html = await (await raw('/')).text();
  const appSrc = /<script defer src="(\/js\/app[.\w]*\.js)">/.exec(html)[1];
  r = await raw(appSrc);
  const hashed = /\.[0-9a-f]{8}\.js$/.test(appSrc);
  ok(r.status === 200 && /^(br|gzip)$/.test(H(r, 'content-encoding')), appSrc + ' 压缩发送（' + H(r, 'content-encoding') + '）');
  ok(hashed ? H(r, 'cache-control') === 'public, max-age=31536000, immutable' : /no-cache/.test(H(r, 'cache-control')), hashed ? '带哈希的文件：缓存一年 immutable' : '开发环境（没构建）：no-cache + ETag');
  ok((await status(appSrc, { 'if-none-match': H(r, 'etag') })) === 304, '静态文件 304');
  ok((await raw('/js/app.js.br')).status === 404, '预压缩文件不直接暴露');
  if (hashed) {
    // 按需加载的脚本也要用带哈希的文件名（漏掉的话每次都要回源校验，v0.12 之前 foosball.js 就漏了）
    const map = JSON.parse(/self\.__ASSETS=([^<]*)<\/script>/.exec(html)[1]);
    const lazy = [...new Set([...fs.readFileSync(path.join(__dirname, '../public/js/app.js'), 'utf8').matchAll(/'(\/js\/[\w/-]+\.js)'/g)].map(x => x[1]))];
    const miss = lazy.filter(p => !/\.[0-9a-f]{8}\.js$/.test(map[p] || ''));
    ok(lazy.length >= 10 && !miss.length, `按需加载的 ${lazy.length} 个脚本都有带哈希的文件名${miss.length ? '（缺 ' + miss.join(' ') + '）' : ''}`);
  }
  ok(/self\.__boot\s*=/.test(html), '首屏接口在 HTML 头部提前发出（self.__boot）');
  ok(/max-age=86400/.test(H(await raw('/brand/lemon-workspace-icon.svg'), 'cache-control')), '品牌图片缓存 1 天');

  console.log('接口');
  const A = await user('webt' + Math.random().toString(36).slice(2, 6));
  const { slug } = await office(A);
  r = await raw('/api/me', { cookie: A.cookie });
  ok(H(r, 'cache-control') === 'no-store', '/api/me：no-store');
  r = await raw('/api/o/' + slug, { cookie: A.cookie });
  const body = await r.json();
  ok(H(r, 'cache-control') === 'no-store' && body.office, '/api/o/<办公室>：no-store');
  ok(/^(br|gzip)$/.test(H(r, 'content-encoding')), '大于 1 KB 的 JSON 压缩发送（' + H(r, 'content-encoding') + '）');
  ok((await raw('/api/nope-404')).status >= 400, '未知接口照常返回错误');

  console.log('英文词典按需加载');
  const I18N = require('../public/js/i18n.js');
  ok(I18N._size().exact > 500 && I18N.tr('登录') === 'Log in', 'Node 端照常加载词典');
  const core = fs.statSync(path.join(__dirname, '../public/js/i18n.js')).size, dict = fs.statSync(path.join(__dirname, '../public/js/i18n-en.js')).size;
  ok(core < 16000 && dict > 30000, `i18n.js ${(core / 1024).toFixed(1)} KB（首屏），英文词典 i18n-en.js ${(dict / 1024).toFixed(1)} KB 只在英文界面加载`);
  console.log('按充值档位的收款码（public/pay/，不进仓库）');
  const payqr = require('../lib/payqr');
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'payqr-'));
  fs.writeFileSync(path.join(tmp, 'alipay-6.webp'), 'x'); fs.writeFileSync(path.join(tmp, 'alipay-6.png'), 'x'); fs.writeFileSync(path.join(tmp, 'alipay-30.png'), 'x');
  const T = [{ id: 't6', yuan: 6, points: 60 }, { id: 't30', yuan: 30, points: 330 }, { id: 't68', yuan: 68, points: 780 }];
  const got = payqr.tiers(tmp, T);
  ok(got[0].qrcode === '/pay/alipay-6.png' && got[0].qrcodeWebp === '/pay/alipay-6.webp' && got[1].qrcode === '/pay/alipay-30.png' && !got[1].qrcodeWebp && !got[2].qrcode, '有图的档位用自己的收款码（webp 优先、png 兜底），没图的回落到统一收款码');
  ok(got.every((t, i) => t.id === T[i].id && t.yuan === T[i].yuan && t.points === T[i].points) && payqr.tiers(path.join(tmp, 'none'), T).every(t => !t.qrcode), '档位的 id / 金额 / 积分不变；目录不存在也不报错');
  fs.rmSync(tmp, { recursive: true, force: true });
  const ignored = fs.readFileSync(path.join(__dirname, '../.gitignore'), 'utf8');
  ok(/^public\/pay\/$/m.test(ignored), '.gitignore 忽略 public/pay/（真实收款码不进仓库）');
  const rc = await (await raw('/api/recharge/config')).json();
  ok(rc.tiers.map(t => `${t.yuan}/${t.points}`).join(',') === '6/60,30/330,68/780,128/1500' && rc.qrcode, '/api/recharge/config：档位仍是 6/60、30/330、68/780、128/1500，统一收款码仍在');
  for (const t of rc.tiers.filter(t => t.qrcode)) {
    const pr = await raw(t.qrcode), wr = t.qrcodeWebp ? await raw(t.qrcodeWebp) : null;
    ok(pr.status === 200 && /^image\//.test(H(pr, 'content-type')) && (!wr || (wr.status === 200 && H(wr, 'content-type') === 'image/webp')), `¥${t.yuan} 的收款码可以访问（${t.qrcode}${t.qrcodeWebp ? ' + webp' : ''}）`);
  }
  console.log('\n全部通过');
})().catch(e => { console.error('✗', e.message); process.exit(1); });
