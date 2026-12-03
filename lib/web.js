// 网页与静态资源：压缩（brotli / gzip）、缓存头、带哈希的文件名、页面 SEO（标题、描述、canonical、hreflang、Open Graph、JSON-LD）、
// robots.txt、sitemap.xml、manifest.webmanifest。
//
// 缓存策略
//   /js/x.<hash8>.js、/css/x.<hash8>.css（npm run build 生成）  public, max-age=31536000, immutable
//   /brand/**、/favicon.ico                                     public, max-age=86400
//   其它静态文件（没带哈希的 js/css、pay-qrcode.png 等）         no-cache + ETag（每次协商，内容没变返回 304）
//   HTML 页面                                                   no-cache + ETag
//   /api/**                                                     no-store（个人数据；个别接口自己覆盖，如办公室 Logo）
// 压缩：构建时预先生成 .br / .gz（见 scripts/build.mjs）直接发；开发环境没有预压缩文件时现场压缩并缓存在内存（有上限）。
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');

const COMPRESSIBLE = new Set(['.js', '.css', '.svg', '.json', '.webmanifest', '.txt', '.xml', '.html', '.ico']);
const HASHED = /\.[0-9a-f]{8}\.(?:js|css)$/;
const MIN_COMPRESS = 1024;

function pickEncoding(req) {
  const ae = String(req.headers['accept-encoding'] || '');
  if (/\bbr\b/.test(ae)) return 'br';
  if (/\bgzip\b/.test(ae)) return 'gzip';
  return '';
}
const compressSync = (buf, enc, level) => (enc === 'br'
  ? zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: level || 5, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length } })
  : zlib.gzipSync(buf, { level: level ? Math.min(9, level) : 6 }));

/** 有上限的内存缓存（按插入顺序淘汰），开发环境现场压缩用 */
function boundedCache(maxBytes, maxItems) {
  const m = new Map(); let bytes = 0;
  return {
    get: k => { const v = m.get(k); if (v) { m.delete(k); m.set(k, v); } return v; },
    set(k, v) {
      if (m.has(k)) { bytes -= m.get(k).length; m.delete(k); }
      m.set(k, v); bytes += v.length;
      while ((bytes > maxBytes || m.size > maxItems) && m.size) { const [k0, v0] = m.entries().next().value; m.delete(k0); bytes -= v0.length; }
    },
    get size() { return m.size; }, get bytes() { return bytes; },
  };
}

function cacheControlFor(rel) {
  if (HASHED.test(rel)) return 'public, max-age=31536000, immutable';
  if (rel.startsWith('/brand/') || rel === '/favicon.ico') return 'public, max-age=86400';
  return 'no-cache';
}

/** 静态文件：预压缩 / 现场压缩 + 缓存头 + ETag。HTML 交给页面渲染（见 pages），这里不处理 */
function staticFiles(root) {
  root = path.resolve(root);
  const zcache = boundedCache(24 * 1024 * 1024, 400);
  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    let rel;
    try { rel = decodeURIComponent(req.path); } catch { return next(); }
    if (rel.includes('\0') || rel.endsWith('/')) return next();
    const file = path.join(root, path.normalize(rel));
    if (!file.startsWith(root + path.sep)) return next();
    const ext = path.extname(file).toLowerCase();
    if (ext === '.br' || ext === '.gz') return res.status(404).end();   // 预压缩文件只通过 Content-Encoding 发，不直接暴露
    if (ext === '.html') return next();
    let st;
    try { st = fs.statSync(file); } catch { return next(); }
    if (!st.isFile()) return next();
    const compressible = COMPRESSIBLE.has(ext) && st.size >= MIN_COMPRESS;
    const enc = compressible ? pickEncoding(req) : '';
    const etag = `W/"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}${enc ? '-' + enc : ''}"`;
    res.type(ext);
    res.set('Cache-Control', cacheControlFor(rel.replace(/\\/g, '/')));
    res.set('ETag', etag);
    res.set('Last-Modified', st.mtime.toUTCString());
    if (compressible) res.vary('Accept-Encoding');
    if (req.fresh) return res.status(304).end();
    let body;
    if (enc) {
      const pre = file + (enc === 'br' ? '.br' : '.gz');
      // 带哈希的文件内容不会变，直接用；其它文件要求 .br/.gz 不比原文件旧（原文件改过就退回现场压缩）
      try { const ps = fs.statSync(pre); if (HASHED.test(file) || ps.mtimeMs >= st.mtimeMs) body = fs.readFileSync(pre); } catch { /* 没有预压缩文件 */ }
      if (!body) {
        const k = file + '|' + enc + '|' + st.mtimeMs;
        body = zcache.get(k);
        if (!body) { body = compressSync(fs.readFileSync(file), enc, 9); zcache.set(k, body); }
      }
      res.set('Content-Encoding', enc);
    } else body = fs.readFileSync(file);
    res.set('Content-Length', String(body.length));
    if (req.method === 'HEAD') return res.end();
    res.end(body);
  };
}

/** 把 res.json 改成按需压缩（> 1 KB 才压，brotli 质量 5 / gzip 6，几毫秒内完成） */
function compressJson(req, res, next) {
  const enc = pickEncoding(req);
  if (!enc) return next();
  const json = res.json.bind(res);
  res.json = body => {
    const s = JSON.stringify(body);
    if (s === undefined || s.length < MIN_COMPRESS || res.get('Content-Encoding')) return json(body);
    res.set('Content-Type', 'application/json; charset=utf-8');
    res.set('Content-Encoding', enc);
    res.vary('Accept-Encoding');
    return res.send(compressSync(Buffer.from(s), enc));
  };
  next();
}

/** 发送 HTML：no-cache + ETag（按内容算），支持压缩和 304 */
function sendHtml(req, res, html, { cache = 'no-cache' } = {}) {
  const enc = pickEncoding(req);
  const tag = crypto.createHash('sha1').update(html).digest('base64url').slice(0, 20);
  res.set('Content-Type', 'text/html; charset=utf-8');
  res.set('Cache-Control', cache);
  res.vary('Accept-Encoding'); res.vary('Cookie'); res.vary('Accept-Language');
  res.set('ETag', `W/"${tag}${enc ? '-' + enc : ''}"`);
  if (req.fresh) return res.status(304).end();
  const buf = enc ? compressSync(Buffer.from(html), enc) : Buffer.from(html);
  if (enc) res.set('Content-Encoding', enc);
  res.set('Content-Length', String(buf.length));
  return req.method === 'HEAD' ? res.end() : res.end(buf);
}

module.exports = { staticFiles, compressJson, sendHtml, boundedCache, pickEncoding, cacheControlFor };
