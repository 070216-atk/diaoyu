import express from 'express';
import { db } from '../../common/server/db.js';
import { gameData } from '../../common/server/game-data.js';
import { updateSave } from '../../common/server/save.js';
import { requireAuth } from '../../common/server/middleware/auth.js';
import { ok } from '../../common/server/utils/response.js';
import { legendaryMaxPrice } from './logic.js';

const router = express.Router();

/**
 * 集齐某张地图全部鱼种时发放奖励（该地图传说鱼理论最高售价 × 2）。
 * 直接修改传入的 save，奖励金币在调用方落库。
 */
export function grantMapRewardIfComplete(userId, map, save) {
  if (save.collectionRewards.includes(map.id)) return null;

  const fishIds = map.fish.map((fish) => fish.id);
  const placeholders = fishIds.map(() => '?').join(',');
  const rows = db
    .prepare(`SELECT fish_id FROM collection WHERE user_id = ? AND fish_id IN (${placeholders})`)
    .all(userId, ...fishIds);
  const collected = new Set(rows.map((row) => row.fish_id));

  if (fishIds.some((id) => !collected.has(id))) return null;

  const coins = legendaryMaxPrice(map) * 2;
  save.collectionRewards.push(map.id);
  save.coins += coins;
  return { mapId: map.id, mapName: map.name, coins };
}

/**
 * 图鉴：按地图分页返回收集情况、最重纪录、最高售价与集齐奖励状态。
 */
router.get('/collection', requireAuth, (req, res) => {
  const userId = req.userId;

  // 顺带补发已集齐但尚未领取的地图奖励
  const save = updateSave(userId, (draft) => {
    for (const map of gameData.maps) grantMapRewardIfComplete(userId, map, draft);
    return draft;
  });

  const rows = db
    .prepare('SELECT fish_id, count, max_weight, max_price FROM collection WHERE user_id = ?')
    .all(userId);
  const byFish = new Map(rows.map((row) => [row.fish_id, row]));

  const maps = gameData.maps.map((map) => {
    const fish = map.fish.map((item) => {
      const row = byFish.get(item.id);
      return {
        id: item.id,
        name: item.name,
        rarity: item.rarity,
        collected: Boolean(row),
        count: row?.count || 0,
        maxWeight: row?.max_weight || 0,
        maxPrice: row?.max_price || 0,
      };
    });

    return {
      id: map.id,
      name: map.name,
      difficulty: map.difficulty,
      fish,
      collected: fish.filter((item) => item.collected).length,
      total: fish.length,
      rewardGranted: save.collectionRewards.includes(map.id),
      rewardCoins: legendaryMaxPrice(map) * 2,
    };
  });

  ok(res, { maps, coins: save.coins });
});

export default router;
