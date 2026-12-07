import express from 'express';
import { mapIndex } from '../../common/server/game-data.js';
import { getSave, saveSave } from '../../common/server/save.js';
import { requireAuth } from '../../common/server/middleware/auth.js';
import { ok, fail, ERR } from '../../common/server/utils/response.js';
import { getEquipment, buildMapList } from './logic.js';

const router = express.Router();

/** 地图总览：5 张地图的解锁状态与前往条件 */
router.get('/maps', requireAuth, (req, res) => {
  const save = getSave(req.userId);
  const equipment = getEquipment(save);

  ok(res, {
    coins: save.coins,
    currentMap: save.currentMap,
    rod: equipment.rod,
    maps: buildMapList(save, equipment),
  });
});

/** 前往已解锁地图 */
router.post('/map/select', requireAuth, (req, res) => {
  const save = getSave(req.userId);
  const mapId = req.body?.mapId;

  if (!mapIndex.has(mapId)) return fail(res, ERR.BAD_REQUEST, '地图不存在');
  if (!save.unlockedMaps.includes(mapId)) {
    return fail(res, ERR.FORBIDDEN, '该地图尚未解锁');
  }

  save.currentMap = mapId;
  saveSave(req.userId, save);

  ok(res, { currentMap: save.currentMap });
});

/**
 * 解锁地图：金币是持有门槛，鱼竿需要达到要求。
 * 解锁不消耗金币，金币主要用于商店升级。
 */
router.post('/map/unlock', requireAuth, (req, res) => {
  const userId = req.userId;
  const save = getSave(userId);
  const mapId = req.body?.mapId;

  if (!mapIndex.has(mapId)) return fail(res, ERR.BAD_REQUEST, '地图不存在');
  if (save.unlockedMaps.includes(mapId)) {
    return fail(res, ERR.CONFLICT, '该地图已经解锁');
  }

  const equipment = getEquipment(save);
  const target = buildMapList(save, equipment).find((map) => map.id === mapId);

  if (!target.canUnlock) {
    return fail(res, ERR.FORBIDDEN, target.reason || '尚未满足解锁条件');
  }

  save.unlockedMaps.push(mapId);
  save.currentMap = mapId;
  saveSave(userId, save);

  ok(res, {
    currentMap: save.currentMap,
    unlockedMaps: save.unlockedMaps,
    coins: save.coins,
    maps: buildMapList(save, equipment),
  });
});

export default router;
