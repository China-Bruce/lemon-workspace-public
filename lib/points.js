// 积分账户：所有积分变动都必须经过 change()，保证余额与流水一致
const db = require('./db');

const getUser = db.prepare('SELECT id, points FROM users WHERE id = ?');
const setPoints = db.prepare('UPDATE users SET points = ? WHERE id = ?');
const insLog = db.prepare(`INSERT INTO point_logs (user_id, delta, balance_after, type, note, ref_id, operator)
  VALUES (?,?,?,?,?,?,?)`);

class PointsError extends Error {}

/** 在事务内调用。delta 可正可负；余额不足抛 PointsError */
function change(userId, delta, type, note = '', refId = null, operator = null) {
  const u = getUser.get(userId);
  if (!u) throw new PointsError('用户不存在');
  const balance = u.points + delta;
  if (balance < 0) throw new PointsError('积分不足');
  setPoints.run(balance, userId);
  insLog.run(userId, delta, balance, type, note, refId, operator);
  return balance;
}

module.exports = { change, PointsError };
