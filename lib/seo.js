// 页面渲染与 SEO：在服务端给 HTML 加上标题 / 描述 / canonical / hreflang / Open Graph / Twitter / JSON-LD，
// 首页（未登录）直接输出品牌页正文，搜索引擎不用执行 JS 也能读到；带哈希的静态文件名在这里替换进 HTML。
// 中英文：?lang=en|zh > lang cookie > Accept-Language（和前端 i18n.js 的规则一致），英文文案来自同一份词典。
const fs = require('node:fs');
const path = require('node:path');
const I18N = require('../public/js/i18n.js');

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 公开页面（会出现在 sitemap 里）
const PUBLIC = {
  '/': { file: 'index.html', title: 'Lemon Workspace · 远程办公室', desc: 'Lemon Workspace 是一间看得见彼此的 2.5D 远程办公室：认领工位、同步每天的工作进度、随手开个语音，远程团队也像坐在一起。' },
  '/terms': { file: 'terms.html', title: '用户协议 · Lemon Workspace', desc: 'Lemon Workspace 用户协议：账号、办公室、积分、语音等服务的使用规则。' },
  '/privacy': { file: 'privacy.html', title: '隐私政策 · Lemon Workspace', desc: 'Lemon Workspace 隐私政策：我们收集哪些信息、如何使用和保护，以及你拥有的权利。' },
};
// 由前端按需加载的脚本（app.js 的 need()、i18n.js 的英文词典），其余脚本直接写在 HTML 里
const LAZY = ['/js/hero.js', '/js/desk.js', '/js/invite.js', '/js/vendor/qrcode-generator.js', '/js/logo.js', '/js/i18n-en.js', '/js/icons-more.js', '/js/photo.js', '/js/pets.js', '/js/music.js', '/js/trial.js', '/js/foosball.js', '/js/plaza.js'];
const OG_IMAGE = { path: '/brand/og-image.png', w: 1200, h: 630 };

function create({ publicDir, config }) {
  // 构建产物里的 asset-manifest.json：{ "/js/app.js": "/js/app.1a2b3c4d.js", ... }；开发环境没有，原样输出
  let assets = {};
  try { assets = JSON.parse(fs.readFileSync(path.join(publicDir, 'asset-manifest.json'), 'utf8')); } catch { /* 开发环境 */ }
  const hasAssets = Object.keys(assets).length > 0;
  const tpl = {};
  const read = f => {
    const abs = path.join(publicDir, f);
    const mt = fs.statSync(abs).mtimeMs;
    if (!tpl[f] || tpl[f].mt !== mt) {
      let html = fs.readFileSync(abs, 'utf8');
      if (hasAssets) {
        html = html.replace(/(src|href)="(\/(?:js|css)\/[^"?#]+\.(?:js|css))"/g, (m, a, p) => (assets[p] ? `${a}="${assets[p]}"` : m));
        // 按需加载的脚本（desk.js、invite.js、英文词典……）也要知道带哈希的文件名
        const lazy = Object.fromEntries(Object.entries(assets).filter(([k]) => LAZY.includes(k)));
        const map = JSON.stringify(lazy).replace(/</g, '\\u003c');
        html = html.replace(/<script src="\/js\/i18n\.[0-9a-f]{8}\.js"><\/script>/, s => `<script>self.__ASSETS=${map}</script>${s}`);
      }
      tpl[f] = { mt, html };
    }
    return tpl[f].html;
  };

  const langOf = req => {
    const q = req.query && req.query.lang;
    return q === 'en' || q === 'zh' ? q : req.lang || 'zh';
  };
  const baseOf = req => config.publicUrl || `${req.protocol}://${req.get('host')}`;

  function head(req, page, lang, { index }) {
    const T = s => I18N.translateFor(lang, s);
    const base = baseOf(req), p = page.path;
    const q = req.query && (req.query.lang === 'en' || req.query.lang === 'zh') ? `?lang=${req.query.lang}` : '';
    const url = base + (p === '/' ? '/' : p);
    const title = T(page.title), desc = T(page.desc);
    const tags = [
      `<meta name="description" content="${esc(desc)}">`,
      index ? `<link rel="canonical" href="${esc(url + q)}">` : '<meta name="robots" content="noindex, nofollow">',
    ];
    if (index) {
      tags.push(
        `<link rel="alternate" hreflang="zh-CN" href="${esc(url)}?lang=zh">`,
        `<link rel="alternate" hreflang="en" href="${esc(url)}?lang=en">`,
        `<link rel="alternate" hreflang="x-default" href="${esc(url)}">`,
        `<meta property="og:type" content="website">`,
        `<meta property="og:site_name" content="${esc(config.siteName)}">`,
        `<meta property="og:title" content="${esc(title)}">`,
        `<meta property="og:description" content="${esc(desc)}">`,
        `<meta property="og:url" content="${esc(url + q)}">`,
        `<meta property="og:image" content="${esc(base + OG_IMAGE.path)}">`,
        `<meta property="og:image:width" content="${OG_IMAGE.w}"><meta property="og:image:height" content="${OG_IMAGE.h}">`,
        `<meta property="og:image:alt" content="${esc(config.siteName)}">`,
        `<meta property="og:locale" content="${lang === 'en' ? 'en_US' : 'zh_CN'}"><meta property="og:locale:alternate" content="${lang === 'en' ? 'zh_CN' : 'en_US'}">`,
        `<meta name="twitter:card" content="summary_large_image">`,
        `<meta name="twitter:title" content="${esc(title)}">`,
        `<meta name="twitter:description" content="${esc(desc)}">`,
        `<meta name="twitter:image" content="${esc(base + OG_IMAGE.path)}">`,
      );
    }
    if (p === '/' && index) {
      const ld = [
        { '@context': 'https://schema.org', '@type': 'Organization', name: config.siteName, url: base + '/', logo: base + '/brand/icon-512.png' },
        { '@context': 'https://schema.org', '@type': 'WebSite', name: config.siteName, url: base + '/', inLanguage: lang === 'en' ? 'en' : 'zh-CN', description: desc },
      ];
      tags.push(`<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`);
    }
    return { title, tags: tags.join('\n') };
  }

  // 首页主视觉：先占好位置（aspect-ratio 与场景 viewBox 一致，CLS = 0），首屏绘制后再由 hero.js 画出办公室
  const heroHtml = T => `<figure class="ld-hero" role="img" aria-label="${T('一间 8 人的 Lemon Workspace 远程办公室：几位同事在工位上忙，一位起身去倒咖啡')}"><svg class="ld-scene" xmlns="http://www.w3.org/2000/svg" viewBox="-367 -174 869 664" aria-hidden="true" focusable="false"></svg></figure>`;
  // 品牌首页正文（与 app.js 的 showLanding() 输出一致，前端接管时不会跳动）
  function landing(lang) {
    const T = s => I18N.translateFor(lang, s);
    const sw = [['zh', '中文'], ['en', 'English']].map(([k, l]) => `<a href="?lang=${k}" hreflang="${k === 'zh' ? 'zh-CN' : 'en'}" data-setlang="${k}" class="${lang === k ? 'on' : ''}">${l}</a>`).join('·');
    return `<div class="ld-card ld-home"><h1 class="ld-h1"><img class="ld-logo" src="/brand/lemon-workspace-horizontal.svg" alt="Lemon Workspace" width="320" height="65" fetchpriority="high"></h1>
      <p class="ld-sub">${T('一间看得见彼此的 2.5D 远程办公室：认领工位、同步进度、随手开个语音。')}</p>
      <div class="ld-btns"><button class="btn primary" data-l="register">${T('注册账号')}</button><button class="btn light" data-l="login">${T('登录')}</button></div>
      ${heroHtml(T)}
      <ul class="ld-feat"><li><b>${T('多个办公室')}</b>${T('每个团队一间，彼此完全隔离')}</li><li><b>${T('工位与进度')}</b>${T('谁在、在忙什么，一眼看到')}</li><li><b>${T('办公室语音')}</b>${T('最多 8 人，点一下就能聊')}</li></ul>
      <p class="ld-legal"><a href="/terms" target="_blank">${T('用户协议')}</a> · <a href="/privacy" target="_blank">${T('隐私政策')}</a></p><div class="auth-lang" translate="no">${sw}</div></div>`;
  }

  /** 渲染页面。key：'/'、'/terms'、'/privacy'（公开，可索引）或 'app' / 'admin'（私有，noindex） */
  function render(req, key) {
    const lang = langOf(req);
    const pub = PUBLIC[key];
    const page = pub ? { ...pub, path: key } : { file: key === 'admin' ? 'admin.html' : 'index.html', title: key === 'admin' ? '管理后台 · Lemon Workspace' : 'Lemon Workspace · 远程办公室', desc: PUBLIC['/'].desc, path: req.path };
    let html = read(page.file);
    const h = head(req, page, lang, { index: !!pub });
    html = html.replace(/<html lang="[^"]*"/, `<html lang="${lang === 'en' ? 'en' : 'zh-CN'}"`)
      .replace(/<title>[^<]*<\/title>/, `<title>${esc(h.title)}</title>\n${h.tags}`);
    // 未登录访问首页：直接输出品牌页（可被抓取、首屏不用等 JS 和 /api/me）
    if (key === '/' && !req.user) {
      html = html.replace('<body>', '<body class="no-office">')
        .replace('<section class="landing" id="landing" hidden></section>', `<section class="landing" id="landing" data-ssr="${lang}">${landing(lang)}</section>`)
        .replace('<main class="stage" id="officeView">', '<main class="stage" id="officeView" hidden>')
        .replace('<nav class="nav-tabs" id="navTabs">', '<nav class="nav-tabs" id="navTabs" hidden>');
    }
    return html;
  }

  function robots(req) {
    const base = baseOf(req);
    return ['User-agent: *', 'Allow: /', 'Disallow: /admin', 'Disallow: /api/', 'Disallow: /o/', 'Disallow: /join/', 'Disallow: /forgot', 'Disallow: /reset', '', `Sitemap: ${base}/sitemap.xml`, ''].join('\n');
  }
  function sitemap(req) {
    const base = baseOf(req);
    const urls = Object.entries(PUBLIC).map(([p, pg]) => {
      let mod = '';
      try { mod = fs.statSync(path.join(publicDir, pg.file)).mtime.toISOString().slice(0, 10); } catch { /* ignore */ }
      const loc = base + p;
      return `  <url><loc>${esc(loc)}</loc>${mod ? `<lastmod>${mod}</lastmod>` : ''}
    <xhtml:link rel="alternate" hreflang="zh-CN" href="${esc(loc)}?lang=zh"/><xhtml:link rel="alternate" hreflang="en" href="${esc(loc)}?lang=en"/><xhtml:link rel="alternate" hreflang="x-default" href="${esc(loc)}"/></url>`;
    });
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
  }
  function manifest(req) {
    const lang = langOf(req), T = s => I18N.translateFor(lang, s);
    return JSON.stringify({
      name: `${config.siteName} · ${T('远程办公室')}`, short_name: config.siteName, description: T(PUBLIC['/'].desc),
      lang: lang === 'en' ? 'en' : 'zh-CN', start_url: '/', scope: '/', display: 'standalone', background_color: '#F6F3EC', theme_color: '#26352D',
      icons: [
        { src: '/brand/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
        { src: '/brand/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/brand/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    }, null, 2);
  }
  return { render, robots, sitemap, manifest, landing, assets };
}

module.exports = { create, PUBLIC };
