// 室外公共菜地（8 块长方形菜地，谁先种归谁）+ 种子背包 + 浇水加速 + 系统固定价回收
// - 积分变动全部走 points.change()，在 SQLite 事务内保证原子性
// - 3D 模式与菜地默认按 config.office3dSlugs（默认 6w46nnm）按办公室开启
const db = require('./db');
const config = require('../config');
const points = require('./points');
const nick = require('./nick');

const PLOT_COUNT = 8;
const WATER_COOLDOWN_BASE_MS = 30 * 60e3; // 默认每块地 30 分钟可浇水一次（受 FARM_TIME_SCALE 缩放）
const WATER_BOOST_RATIO = 0.20;           // 每次浇水减少至少 20% 剩余时间（或至少 30 分钟 * scale）

// price = 种子成本；sellPrice = 系统回收价（全部 ≤ 100）；净收益 sellPrice - price 为偶数，别人帮忙摘时可以正好平分
const CROPS = [
  { key: 'lettuce',    name: '生菜', price: 10, growMs: 3  * 3600e3, sellPrice: 20,  color: '#6FB96A' },
  { key: 'radish',     name: '萝卜', price: 20, growMs: 6  * 3600e3, sellPrice: 36,  color: '#E36B6B' },
  { key: 'tomato',     name: '番茄', price: 30, growMs: 12 * 3600e3, sellPrice: 54,  color: '#D94B3D' },
  { key: 'corn',       name: '玉米', price: 40, growMs: 16 * 3600e3, sellPrice: 72,  color: '#E8C24A' },
  { key: 'eggplant',   name: '茄子', price: 45, growMs: 20 * 3600e3, sellPrice: 85,  color: '#6A3A96' },
  { key: 'strawberry', name: '草莓', price: 50, growMs: 24 * 3600e3, sellPrice: 100, color: '#E04868' },
].map(c => ({ ...c, seedPrice: c.price }));
const CROP_MAP = Object.fromEntries(CROPS.map(c => [c.key, c]));

const err = (msg, status = 400) => Object.assign(new Error(msg), { status, expose: true });

function enabledFor(slug) {
  if (!slug) return false;
  const list = config.office3dSlugs || [];
  if (list.includes('*')) return true;
  return list.includes(String(slug).toLowerCase());
}

function timeScale() {
  return config.farmTimeScale > 0 ? config.farmTimeScale : 1;
}

function waterCooldownMs() {
  return Math.max(300, Math.round(WATER_COOLDOWN_BASE_MS * timeScale()));
}

const qPlots = db.prepare(`
  SELECT p.plot_id, p.user_id, p.crop, p.planted_at, p.ready_at, p.watered_at, p.water_count, u.username, u.avatar
  FROM farm_plots p
  LEFT JOIN users u ON u.id = p.user_id
  WHERE p.office_id = ? AND p.plot_id BETWEEN 1 AND ?
  ORDER BY p.plot_id
`);
const qPlotOne = db.prepare('SELECT plot_id, user_id, crop, planted_at, ready_at, watered_at, water_count FROM farm_plots WHERE office_id = ? AND plot_id = ?');
const qUpsertPlot = db.prepare(`
  INSERT INTO farm_plots (office_id, plot_id, user_id, crop, planted_at, ready_at, watered_at, water_count)
  VALUES (?, ?, ?, ?, ?, ?, NULL, 0)
  ON CONFLICT(office_id, plot_id) DO UPDATE SET
    user_id = excluded.user_id,
    crop = excluded.crop,
    planted_at = excluded.planted_at,
    ready_at = excluded.ready_at,
    watered_at = NULL,
    water_count = 0
`);
const qWaterPlot = db.prepare(`
  UPDATE farm_plots
  SET ready_at = ?, watered_at = ?, water_count = COALESCE(water_count, 0) + 1
  WHERE office_id = ? AND plot_id = ?
`);
const qDeletePlot = db.prepare('DELETE FROM farm_plots WHERE office_id = ? AND plot_id = ?');
const qSeeds = db.prepare('SELECT crop, qty FROM farm_seeds WHERE user_id = ?');
const qSeedOne = db.prepare('SELECT qty FROM farm_seeds WHERE user_id = ? AND crop = ?');
const qAddSeed = db.prepare(`
  INSERT INTO farm_seeds (user_id, crop, qty) VALUES (?, ?, ?)
  ON CONFLICT(user_id, crop) DO UPDATE SET qty = qty + excluded.qty
`);
const qDecSeed = db.prepare('UPDATE farm_seeds SET qty = qty - 1 WHERE user_id = ? AND crop = ? AND qty > 0');

function seedsOf(userId) {
  const out = {};
  for (const c of CROPS) out[c.key] = 0;
  if (!userId) return out;
  for (const r of qSeeds.all(userId)) {
    if (r.crop in out) out[r.crop] = Math.max(0, Number(r.qty) || 0);
  }
  return out;
}

function formatPlot(plotId, row, now) {
  if (!row || !row.crop || !CROP_MAP[row.crop]) {
    return {
      plotId,
      crop: null,
      userId: null,
      ownerName: null,
      ownerAvatar: null,
      plantedAt: null,
      readyAt: null,
      wateredAt: null,
      waterCount: 0,
      watered: false,
      canWater: false,
      waterCooldownMs: 0,
      stage: 0,
      progress: 0,
      mature: false,
      remainingMs: 0,
    };
  }
  const plantedAt = Number(row.planted_at) || now;
  const readyAt = Number(row.ready_at) || plantedAt;
  const total = Math.max(1, readyAt - plantedAt);
  const progress = Math.max(0, Math.min(1, (now - plantedAt) / total));
  const mature = now >= readyAt;
  const stage = mature ? 3 : progress >= 0.45 ? 2 : 1;
  const ownerName = row.user_id ? (nick.nickOf(row.user_id) || row.username || '') : '';
  const wateredAt = row.watered_at ? Number(row.watered_at) : null;
  const waterCount = Number(row.water_count) || 0;
  const cdMs = waterCooldownMs();
  const nextWaterAt = wateredAt ? wateredAt + cdMs : 0;
  const remCd = wateredAt && nextWaterAt > now ? nextWaterAt - now : 0;
  const watered = !!(wateredAt && remCd > 0);
  const canWater = !mature && remCd === 0;
  return {
    plotId,
    crop: row.crop,
    userId: row.user_id || null,
    ownerName,
    ownerAvatar: row.avatar || 'a1',
    plantedAt,
    readyAt,
    wateredAt,
    waterCount,
    watered,
    canWater,
    waterCooldownMs: remCd,
    stage,
    progress: Number(progress.toFixed(4)),
    mature,
    remainingMs: mature ? 0 : Math.max(0, readyAt - now),
  };
}

function plotsOf(officeId, now = Date.now()) {
  const rows = qPlots.all(officeId, PLOT_COUNT);
  const byId = new Map(rows.map(r => [r.plot_id, r]));
  const plots = [];
  for (let i = 1; i <= PLOT_COUNT; i++) {
    plots.push(formatPlot(i, byId.get(i), now));
  }
  return plots;
}

function state(officeId, userId, now = Date.now()) {
  const scale = timeScale();
  return {
    plotCount: PLOT_COUNT,
    crops: CROPS.map(c => ({
      ...c,
      effectiveGrowMs: Math.max(500, Math.round(c.growMs * scale)),
    })),
    plots: plotsOf(officeId, now),
    seeds: seedsOf(userId),
    now,
  };
}

const buySeedTx = db.transaction((userId, crop, qty) => {
  const cost = crop.price * qty;
  const balance = points.change(userId, -cost, 'farm_seed', `购买种子：${crop.name} ×${qty}`);
  qAddSeed.run(userId, crop.key, qty);
  return { crop: crop.key, cropName: crop.name, qty, cost, balance, seeds: seedsOf(userId) };
});

function buySeed(userId, cropKey, rawQty = 1) {
  const crop = CROP_MAP[String(cropKey || '')];
  if (!crop) throw err('没有这种种子');
  const qty = Math.floor(Number(rawQty));
  if (!Number.isFinite(qty) || qty < 1 || qty > 99) throw err('购买数量须在 1–99 之间');
  return buySeedTx(userId, crop, qty);
}

const plantTx = db.transaction((officeId, userId, plotId, crop, autoBuy, now) => {
  const existing = qPlotOne.get(officeId, plotId);
  if (existing && existing.crop) throw err('这块菜地已经被种上了', 409);

  const owned = qSeedOne.get(userId, crop.key);
  let balance = null;
  if (owned && owned.qty > 0) {
    const upd = qDecSeed.run(userId, crop.key);
    if (!upd.changes) throw err('还没有这种种子，先买一颗吧');
  } else if (autoBuy) {
    balance = points.change(userId, -crop.price, 'farm_seed', `购买并播种：${crop.name}`);
  } else {
    throw err('还没有这种种子，先买一颗吧');
  }

  const growMs = Math.max(500, Math.round(crop.growMs * timeScale()));
  const readyAt = now + growMs;
  qUpsertPlot.run(officeId, plotId, userId, crop.key, now, readyAt);
  const plots = plotsOf(officeId, now);
  return {
    plot: plots[plotId - 1],
    plots,
    seeds: seedsOf(userId),
    balance,
    now,
  };
});

function plant(officeId, userId, rawPlotId, cropKey, autoBuy = false, now = Date.now()) {
  const plotId = Math.floor(Number(rawPlotId));
  if (!Number.isFinite(plotId) || plotId < 1 || plotId > PLOT_COUNT) throw err('无效的菜地编号');
  const crop = CROP_MAP[String(cropKey || '')];
  if (!crop) throw err('没有这种种子');
  return plantTx(officeId, userId, plotId, crop, !!autoBuy, now);
}

const waterTx = db.transaction((officeId, userId, plotId, now) => {
  const row = qPlotOne.get(officeId, plotId);
  if (!row || !row.crop) throw err('这块菜地还是空的');
  const readyAt = Number(row.ready_at) || now;
  if (now >= readyAt) throw err('这棵菜已经成熟啦，可以直接采摘');
  const cdMs = waterCooldownMs();
  if (row.watered_at && now < Number(row.watered_at) + cdMs) {
    throw err('刚刚浇过水啦，过一会儿再浇吧', 429);
  }
  const remaining = readyAt - now;
  const minBoost = Math.max(200, Math.round(WATER_COOLDOWN_BASE_MS * timeScale()));
  const boostMs = Math.min(remaining, Math.max(Math.round(remaining * WATER_BOOST_RATIO), minBoost));
  const newReadyAt = Math.max(now, readyAt - boostMs);
  qWaterPlot.run(newReadyAt, now, officeId, plotId);
  const plots = plotsOf(officeId, now);
  const crop = CROP_MAP[row.crop];
  return {
    plotId,
    crop: row.crop,
    cropName: crop ? crop.name : row.crop,
    ownerId: row.user_id,
    wateredBy: userId,
    boostMs,
    mature: newReadyAt <= now,
    plot: plots[plotId - 1],
    plots,
    now,
  };
});

function water(officeId, userId, rawPlotId, now = Date.now()) {
  const plotId = Math.floor(Number(rawPlotId));
  if (!Number.isFinite(plotId) || plotId < 1 || plotId > PLOT_COUNT) throw err('无效的菜地编号');
  return waterTx(officeId, userId, plotId, now);
}

const qUserName = db.prepare('SELECT username FROM users WHERE id = ?');
const nameOf = uid => nick.nickOf(uid) || ((qUserName.get(uid) || {}).username) || '';

const harvestTx = db.transaction((officeId, userId, plotId, now) => {
  const row = qPlotOne.get(officeId, plotId);
  if (!row || !row.crop) throw err('这块菜地还是空的');
  // 成熟后办公室成员都可以摘（v0.32）；没成熟谁都不能摘
  if (now < Number(row.ready_at)) throw err('还没成熟呢，再等等吧');
  const crop = CROP_MAP[row.crop];
  if (!crop) throw err('未知作物');

  const planterId = row.user_id;
  const byOther = !!planterId && planterId !== userId;
  const cost = crop.price;
  const profit = Math.max(0, crop.sellPrice - cost);
  const pickerEarned = byOther ? Math.floor(profit / 2) : crop.sellPrice;
  const planterEarned = byOther ? cost + (profit - pickerEarned) : 0;

  const del = qDeletePlot.run(officeId, plotId);
  if (!del.changes) throw err('这块菜地还是空的');
  let balance, planterBalance = null;
  if (byOther) {
    balance = points.change(userId, pickerEarned, 'farm_harvest', `帮忙采摘：${crop.name}（净收益一半）`);
    planterBalance = points.change(planterId, planterEarned, 'farm_harvest', `${crop.name}被同事采摘：成本 + 净收益一半`);
  } else {
    balance = points.change(userId, crop.sellPrice, 'farm_harvest', `收获回收：${crop.name}`);
  }
  const plots = plotsOf(officeId, now);
  return {
    plotId,
    crop: crop.key,
    cropName: crop.name,
    earned: pickerEarned,
    balance,
    harvestedByOther: byOther,
    pickerId: userId,
    pickerName: nameOf(userId),
    planterId: planterId || null,
    planterName: planterId ? nameOf(planterId) : '',
    sellPrice: crop.sellPrice,
    cost,
    profit,
    planterEarned,
    pickerEarned,
    planterBalance,
    plots,
    now,
  };
});

function harvest(officeId, userId, rawPlotId, now = Date.now()) {
  const plotId = Math.floor(Number(rawPlotId));
  if (!Number.isFinite(plotId) || plotId < 1 || plotId > PLOT_COUNT) throw err('无效的菜地编号');
  return harvestTx(officeId, userId, plotId, now);
}

module.exports = { PLOT_COUNT, CROPS, CROP_MAP, enabledFor, timeScale, waterCooldownMs, state, plotsOf, seedsOf, buySeed, plant, water, harvest };
