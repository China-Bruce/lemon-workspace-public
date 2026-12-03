/**
 * 充值 / 支付扩展点
 * ------------------------------------------------------------
 * 第一版：manual_qrcode —— 用户扫静态收款码付款并提交申请，管理员在后台核对到账后确认。
 * 以后接微信支付 / 支付宝：
 *   1. 在 providers 里新增 wechat / alipay，实现 createOrder()（调用官方下单接口，返回 code_url 或支付链接）
 *      和 verifyNotify()（验签 + 解密回调，返回 { requestId, tradeNo, amountYuan }）。
 *   2. 前端充值弹窗调用 POST /api/recharge 时带上 channel，拿到 code_url 渲染动态二维码。
 *   3. 支付平台回调 POST /api/pay/notify/:provider → verifyNotify → fulfill()，自动加积分。
 * fulfill() 是幂等的，人工确认和自动回调共用同一条到账逻辑。
 */
const db = require('./db');
const points = require('./points');

const providers = {
  manual_qrcode: {
    async createOrder(request) { return { type: 'static_qrcode' }; },
    async verifyNotify() { throw new Error('人工充值没有回调'); },
  },
  // wechat: { createOrder, verifyNotify },   // TODO: 微信支付 Native 下单 / APIv3 回调
  // alipay: { createOrder, verifyNotify },   // TODO: 支付宝当面付 precreate / 异步通知
};

const getReq = db.prepare('SELECT * FROM recharge_requests WHERE id = ?');
const markApproved = db.prepare(`UPDATE recharge_requests SET status='approved', points=?, handled_by=?, handled_at=datetime('now'), external_trade_no=COALESCE(?, external_trade_no)
  WHERE id=? AND status='pending'`);

/** 到账：把申请标记为已通过并给用户加积分（幂等） */
const fulfill = db.transaction((requestId, { operator = 'system', pointsOverride = null, tradeNo = null } = {}) => {
  const r = getReq.get(requestId);
  if (!r) throw new points.PointsError('充值申请不存在');
  if (r.status !== 'pending') return { already: true, request: r };
  const pts = pointsOverride != null ? pointsOverride : r.points;
  markApproved.run(pts, operator, tradeNo, requestId);
  const balance = points.change(r.user_id, pts, 'recharge', `充值 ¥${r.amount_yuan}`, r.id, operator);
  return { already: false, balance, request: getReq.get(requestId) };
});

module.exports = { providers, fulfill };
