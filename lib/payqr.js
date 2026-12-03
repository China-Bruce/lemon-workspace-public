// 按充值档位的收款码：public/pay/alipay-<金额>.webp / .png（真实收款码，不进仓库，见 .gitignore）。
// 某个档位有对应图片就用它（.webp 优先、.png 兜底），没有就回落到全局 PAY_QRCODE。
// 每次请求现查文件（只有 4 个档位，开销可以忽略），所以服务器上替换 / 新增图片不用重启。
const fs = require('fs');
const path = require('path');

function forTier(dir, yuan, urlBase = '/pay') {
  const name = `alipay-${String(yuan).replace(/[^\d.]/g, '')}`;
  const has = ext => { try { return fs.statSync(path.join(dir, name + ext)).isFile(); } catch { return false; } };
  const png = has('.png') ? `${urlBase}/${name}.png` : null, webp = has('.webp') ? `${urlBase}/${name}.webp` : null;
  if (!png && !webp) return {};
  return { qrcode: png || webp, qrcodeWebp: webp && png ? webp : undefined };
}

/** 给档位列表补上各自的收款码地址（不改动 id / yuan / points） */
function tiers(dir, list) { return list.map(t => ({ ...t, ...forTier(dir, t.yuan) })); }

module.exports = { forTier, tiers };
