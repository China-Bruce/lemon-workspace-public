// 生产构建：把服务端和前端代码压缩/混淆后输出到 dist/，只把 dist/ 上传到服务器。
// 用法：npm run build   （需要 devDependency esbuild；Node 22）
// - 前端 public/js/**、public/css/**：逐个文件 esbuild minify（压缩 + 局部变量混淆）。
//   页面用 <script src> 按文件名加载、靠全局变量互相调用，所以不打包、不改文件名，顶层名字保持不变。
// - 服务端 server.js、config.js、lib/**：逐个文件 minify，保持 CommonJS 和原目录结构，
//   所以相对 require、__dirname/public、__dirname/data、node:sqlite、node_modules 都不受影响。
// - 不生成 sourcemap；不输出 test/、README、deploy/、scripts/。
// - 缓存与压缩（v0.05 起）：每个 js/css 额外生成带内容哈希的副本 name.<hash8>.ext（原文件名也保留），
//   映射表写到 public/asset-manifest.json，服务端渲染 HTML 时替换成带哈希的地址，这些文件可以缓存一年（immutable）。
//   文本类文件（js/css/svg/json/ico…）预先压缩成 .br（brotli 11）和 .gz（gzip 9），服务端按 Accept-Encoding 直接发。
//   SVG 去掉注释、标签间空白和多余的 0。
// - 输出目录默认 dist/，可用环境变量 BUILD_OUT 改（如测性能时 BUILD_OUT=/tmp/x，不动工作区里的 dist/）。
import { transform } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import zlib from 'node:zlib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.BUILD_OUT ? path.resolve(process.env.BUILD_OUT) : path.join(ROOT, 'dist');
const rel = p => path.relative(ROOT, p);
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const stats = { js: 0, css: 0, copied: 0, before: 0, after: 0, hashed: 0, br: 0, gz: 0, svg: 0 };
const assets = {};

async function minifyFile(src, dst, loader, platform) {
  const code = fs.readFileSync(src, 'utf8');
  const r = await transform(code, {
    loader, minify: true, sourcemap: false, legalComments: 'inline', charset: 'utf8',
    ...(loader === 'js' ? { platform, target: platform === 'node' ? 'node22' : 'es2020' } : {}),
  });
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, r.code);
  stats[loader]++; stats.before += code.length; stats.after += r.code.length;
}
// SVG 轻量压缩：去注释、标签间空白、小数末尾的 0（不改变图形）
function minSvg(s) {
  return s.replace(/<!--[\s\S]*?-->/g, '').replace(/>\s+</g, '><').replace(/(\d+)\.(\d*?)0+(?!\d)/g, (m, a, b) => (b ? `${a}.${b}` : a)).trim();
}
const copy = (src, dst) => { fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(src, dst); stats.copied++; };

if (OUT === path.parse(OUT).root || !path.relative(OUT, ROOT).startsWith('..')) throw new Error('BUILD_OUT 不能是项目目录本身或它的上级目录：' + OUT);
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT);

// 服务端
for (const f of ['server.js', 'config.js', ...walk(path.join(ROOT, 'lib')).map(rel)]) {
  if (!f.endsWith('.js')) throw new Error('lib/ 下出现非 .js 文件，请确认是否需要发布：' + f);
  await minifyFile(path.join(ROOT, f), path.join(OUT, f), 'js', 'node');
}
// 前端
for (const abs of walk(path.join(ROOT, 'public'))) {
  const f = rel(abs), dst = path.join(OUT, f);
  if (f.endsWith('.map')) continue;
  if (f.endsWith('.js')) await minifyFile(abs, dst, 'js', 'browser');
  else if (f.endsWith('.css')) await minifyFile(abs, dst, 'css');
  else if (f.endsWith('.svg')) { fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.writeFileSync(dst, minSvg(fs.readFileSync(abs, 'utf8'))); stats.svg++; }
  else copy(abs, dst);
  // 带哈希的副本（js / css）
  if (/\.(js|css)$/.test(f)) {
    const buf = fs.readFileSync(dst), h = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 8);
    const hashed = dst.replace(/\.(js|css)$/, `.${h}.$1`);
    fs.writeFileSync(hashed, buf); stats.hashed++;
    const url = '/' + path.relative(path.join(OUT, 'public'), dst).split(path.sep).join('/');
    assets[url] = url.replace(/\.(js|css)$/, `.${h}.$1`);
  }
}
fs.writeFileSync(path.join(OUT, 'public', 'asset-manifest.json'), JSON.stringify(assets, null, 1) + '\n');
// 预压缩（服务端 lib/web.js 优先发 .br / .gz；Nginx 也可以 gzip_static on 直接用 .gz）
for (const abs of walk(path.join(OUT, 'public'))) {
  if (!/\.(js|css|svg|json|ico|txt|xml|webmanifest)$/.test(abs)) continue;
  const buf = fs.readFileSync(abs);
  if (buf.length < 1024) continue;
  fs.writeFileSync(abs + '.br', zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length } })); stats.br++;
  fs.writeFileSync(abs + '.gz', zlib.gzipSync(buf, { level: 9 })); stats.gz++;
}
// package.json（只保留运行需要的字段；devDependencies 保留以便和 package-lock 一致，服务器上 npm ci --omit=dev 不会安装）
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const outPkg = { name: pkg.name, version: pkg.version, private: true, main: 'server.js', type: pkg.type, scripts: { start: 'node server.js' },
  engines: { node: '>=22.13' }, dependencies: pkg.dependencies, optionalDependencies: pkg.optionalDependencies, devDependencies: pkg.devDependencies };
fs.writeFileSync(path.join(OUT, 'package.json'), JSON.stringify(outPkg, null, 2) + '\n');
copy(path.join(ROOT, 'package-lock.json'), path.join(OUT, 'package-lock.json'));
copy(path.join(ROOT, 'ecosystem.config.js'), path.join(OUT, 'ecosystem.config.template.js'));
// 按档位的真实收款码 public/pay/（不进仓库）：上面已经随 public/ 一起原样复制；这里只提示一下有没有带上
const payDir = path.join(ROOT, 'public', 'pay');
const payQr = fs.existsSync(payDir) ? fs.readdirSync(payDir).filter(f => /^alipay-[\d.]+\.(png|webp)$/.test(f)) : [];
console.log(payQr.length ? `public/pay/: ${payQr.length} 个按档位的收款码已复制到构建目录（真实收款码，不进仓库）` : 'public/pay/ 不存在：充值弹窗使用统一收款码 PAY_QRCODE');
fs.writeFileSync(path.join(OUT, 'BUILD_INFO'), `built ${new Date().toISOString()}\n`);

console.log(`${OUT.startsWith(ROOT + path.sep) ? rel(OUT) : OUT}/: ${stats.js} js + ${stats.css} css minified (${(stats.before / 1024).toFixed(0)} KB → ${(stats.after / 1024).toFixed(0)} KB), ${stats.svg} svg, ${stats.hashed} hashed copies, ${stats.br} .br + ${stats.gz} .gz, ${stats.copied} files copied`);
