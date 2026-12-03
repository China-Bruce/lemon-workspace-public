// 生成品牌图片（一次性工具，结果提交在 public/brand/ 里）：
//   og-image.png 1200×630（Open Graph / Twitter 分享卡片）、icon-192/512.png、icon-maskable-512.png（web manifest）
// 用法：cd test/e2e && node brand-images.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BRAND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/brand');
const svg = f => fs.readFileSync(path.join(BRAND, f), 'utf8');
const b = await chromium.launch();
const shot = async (w, h, html, file) => {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.setContent(`<!doctype html><html><head><style>html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden}</style></head><body>${html}</body></html>`);
  await p.screenshot({ path: path.join(BRAND, file), omitBackground: false });
  await p.close();
  console.log(file, fs.statSync(path.join(BRAND, file)).size, 'bytes');
};
const logoH = svg('lemon-workspace-horizontal.svg').replace(/width="[^"]*" height="[^"]*"/, 'width="720" height="146"');
await shot(1200, 630, `<div style="width:1200px;height:630px;background:#F6F3EC;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:'Noto Sans CJK SC','Noto Sans SC','PingFang SC',sans-serif">
  <div style="background:#fff;border-radius:40px;box-shadow:0 30px 80px rgba(38,53,45,.12);padding:70px 90px 56px;display:flex;flex-direction:column;align-items:center">
  ${logoH}
  <div style="margin-top:34px;font-size:34px;color:#5D6468;letter-spacing:1px">一间看得见彼此的 2.5D 远程办公室</div>
  <div style="margin-top:10px;font-size:26px;color:#9A9690">A 2.5D remote office where your team can see each other</div></div></div>`, 'og-image.png');
const icon = (size, pad, bg) => `<div style="width:${size}px;height:${size}px;background:${bg};display:flex;align-items:center;justify-content:center">${svg('lemon-workspace-icon.svg').replace(/width="[^"]*" height="[^"]*"/, `width="${size - pad * 2}" height="${size - pad * 2}"`)}</div>`;
await shot(192, 192, icon(192, 6, '#FFFFFF'), 'icon-192.png');
await shot(512, 512, icon(512, 16, '#FFFFFF'), 'icon-512.png');
await shot(512, 512, icon(512, 92, '#F6F3EC'), 'icon-maskable-512.png');   // maskable：图形在中间 64% 的安全区里
await b.close();
