import crypto from 'node:crypto';
import express from 'express';
import { db } from '../../common/server/db.js';
import { config } from '../../common/server/config.js';
import { gameData, fishIndex, mapIndex } from '../../common/server/game-data.js';
import { getSave, saveSave, updateSave } from '../../common/server/save.js';
import { signToken, verifyToken } from '../../common/server/auth.js';
import { requireAuth } from '../../common/server/middleware/auth.js';
import { ok, fail, ERR } from '../../common/server/utils/response.js';
import {
  getEquipment,
  getMapModifiers,
  rollFish,
  rollWeight,
  calcPrice,
  buildMapList,
} from './logic.js';
import { grantMapRewardIfComplete } from './collection.js';

const router = express.Router();

/** 已抛竿但未结算的凭证（内存保存，进程重启即失效） */
const pendingCasts = new Map();
const CAST_TTL_MS = 10 * 60 * 1000;

function sweepExpiredCasts() {
  const now = Date.now();
  for (const [nonce, entry] of pendingCasts) {
    if (entry.exp < now) pendingCasts.delete(nonce);
  }
}

/**
 * 钓鱼主界面初始化数据：金币、装备、当前地图、地图总览、仓库与图鉴概要。
 */
router.get('/fishing/state', requireAuth, (req, res) => {
  const userId = req.userId;
  const save = getSave(userId);
  const equipment = getEquipment(save);
  const map = mapIndex.get(save.currentMap) || gameData.maps[0];

  const warehouseCount = db
    .prepare("SELECT COUNT(*) AS c FROM warehouse_items WHERE user_id = ? AND status = 'stored'")
    .get(userId).c;
  const collected = db
    .prepare('SELECT COUNT(*) AS c FROM collection WHERE user_id = ?')
    .get(userId).c;

  ok(res, {
    dev: config.isDev,
    coins: save.coins,
    rod: equipment.rod,
    chicken: equipment.chicken,
    stats: save.stats,
    currentMap: {
      id: map.id,
      name: map.name,
      difficulty: map.difficulty,
      reactionWindowMs: map.reactionWindowMs,
      mechanism: map.mechanism,
    },
    maps: buildMapList(save, equipment),
    warehouse: { count: warehouseCount },
    collection: { collected, total: fishIndex.size },
  });
});

/**
 * 抛竿：服务端生成鱼种 / 重量 / 售价，返回一次性钓鱼凭证。
 * 鱼种不返回给前端，避免提前看到结果。
 */
router.post('/fishing/cast', requireAuth, (req, res) => {
  const userId = req.userId;
  const save = getSave(userId);
  const mapId = req.body?.mapId || save.currentMap;
  const map = mapIndex.get(mapId);

  if (!map) return fail(res, ERR.BAD_REQUEST, '地图不存在');
  if (!save.unlockedMaps.includes(mapId)) {
    return fail(res, ERR.FORBIDDEN, '该地图尚未解锁');
  }

  sweepExpiredCasts();

  const equipment = getEquipment(save);
  const mods = getMapModifiers(mapId);
  const { fish, rarity } = rollFish(map, equipment.stats.luck, mods.rareBonus);
  const weight = rollWeight(fish, mods.weightBias);
  const price = calcPrice(fish, weight);

  const nonce = crypto.randomUUID();
  const exp = Date.now() + CAST_TTL_MS;
  pendingCasts.set(nonce, { uid: userId, mapId, fishId: fish.id, weight, price, exp });

  // 记录当前所在地图
  if (save.currentMap !== mapId) {
    save.currentMap = mapId;
    saveSave(userId, save);
  }

  const ticket = signToken({ type: 'cast', uid: userId, nonce, mapId }, CAST_TTL_MS / 86400000);
  const reactionWindowMs = Math.max(
    300,
    Math.round(map.reactionWindowMs * equipment.stats.stamina * mods.windowFactor),
  );
  const waitMs = Math.max(600, Math.round((1000 + Math.random() * 2000) / equipment.stats.luck));

  ok(res, {
    ticket,
    mapId,
    mapName: map.name,
    mechanic: map.mechanism,
    difficulty: map.difficulty,
    legendary: rarity === 'legendary',
    waitMs,
    reactionWindowMs,
    reelSpeed: equipment.reelSpeed,
    tension: {
      ...gameData.constants.tension,
      greenMin: equipment.tension.greenMin,
      greenMax: equipment.tension.greenMax,
    },
  });
});

/**
 * 上鱼结算：校验凭证后写入仓库、图鉴、流水，并更新存档。
 */
router.post('/fishing/catch', requireAuth, (req, res) => {
  const userId = req.userId;
  const payload = verifyToken(req.body?.ticket);

  if (!payload || payload.type !== 'cast' || payload.uid !== userId) {
    return fail(res, ERR.BAD_REQUEST, '无效的钓鱼凭证');
  }

  const entry = pendingCasts.get(payload.nonce);
  pendingCasts.delete(payload.nonce);

  if (!entry || entry.uid !== userId || entry.exp < Date.now()) {
    return fail(res, ERR.BAD_REQUEST, '钓鱼凭证已失效，请重新抛竿');
  }

  const fish = fishIndex.get(entry.fishId);
  const map = mapIndex.get(entry.mapId);
  if (!fish || !map) return fail(res, ERR.BAD_REQUEST, '鱼种不存在');

  const prev = db
    .prepare('SELECT max_weight FROM collection WHERE user_id = ? AND fish_id = ?')
    .get(userId, fish.id);
  const newSpecies = !prev;
  const newRecord = newSpecies || entry.weight > prev.max_weight;

  db.exec('BEGIN');
  try {
    const info = db
      .prepare(
        `INSERT INTO warehouse_items (user_id, fish_id, name, map_id, rarity, weight, price, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'stored')`,
      )
      .run(userId, fish.id, fish.name, map.id, fish.rarity, entry.weight, entry.price);

    db.prepare(
      `INSERT INTO collection (user_id, fish_id, count, max_weight, max_price, first_caught_at)
       VALUES (?, ?, 1, ?, ?, datetime('now'))
       ON CONFLICT(user_id, fish_id) DO UPDATE SET
         count = count + 1,
         max_weight = MAX(max_weight, excluded.max_weight),
         max_price = MAX(max_price, excluded.max_price)`,
    ).run(userId, fish.id, entry.weight, entry.price);

    db.prepare(
      `INSERT INTO catch_logs (user_id, fish_id, weight, price, map_id, source)
       VALUES (?, ?, ?, ?, ?, 'normal')`,
    ).run(userId, fish.id, entry.weight, entry.price, map.id);

    let mapReward = null;
    const save = updateSave(userId, (draft) => {
      draft.stats.totalCaught += 1;
      mapReward = grantMapRewardIfComplete(userId, map, draft);
      return draft;
    });

    db.exec('COMMIT');

    const placeholders = map.fish.map(() => '?').join(',');
    const collected = db
      .prepare(
        `SELECT COUNT(*) AS c FROM collection WHERE user_id = ? AND fish_id IN (${placeholders})`,
      )
      .get(userId, ...map.fish.map((item) => item.id)).c;

    ok(res, {
      itemId: Number(info.lastInsertRowid),
      coins: save.coins,
      mapReward,
      fish: {
        id: fish.id,
        name: fish.name,
        mapId: map.id,
        mapName: map.name,
        rarity: fish.rarity,
        weight: entry.weight,
        price: entry.price,
        newSpecies,
        newRecord,
      },
      collection: {
        mapId: map.id,
        mapName: map.name,
        collected,
        total: map.fish.length,
      },
    });
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});

export default router;
