import express from 'express';
import { db } from '../../common/server/db.js';
import { config } from '../../common/server/config.js';
import { gameData } from '../../common/server/game-data.js';
import { hashPassword, signToken } from '../../common/server/auth.js';
import { updateSave } from '../../common/server/save.js';
import { requireAuth } from '../../common/server/middleware/auth.js';
import { ok, fail, ERR } from '../../common/server/utils/response.js';

const router = express.Router();

/**
 * 开发环境临时登录。
 * 账号模块由成员 B 负责，这里仅用于成员 A 独立联调，
 * 非 dev 环境一律返回 404。账号模块上线后应删除本文件。
 */
router.post('/dev/login', (req, res) => {
  if (!config.isDev) return fail(res, ERR.NOT_FOUND, '接口不存在');

  const username = 'dev_player';
  let user = db.prepare('SELECT id, username FROM users WHERE username = ?').get(username);

  if (!user) {
    const { hash, salt } = hashPassword('dev123456');
    const info = db
      .prepare('INSERT INTO users (username, password_hash, salt) VALUES (?, ?, ?)')
      .run(username, hash, salt);
    user = { id: Number(info.lastInsertRowid), username };
  }

  ok(res, {
    token: signToken({ uid: user.id }),
    user: { id: user.id, username: user.username },
  });
});

/** 开发环境发放测试金币，便于联调仓库卖鱼与地图解锁 */
router.post('/dev/coins', requireAuth, (req, res) => {
  if (!config.isDev) return fail(res, ERR.NOT_FOUND, '接口不存在');

  const amount = Math.min(100000, Math.max(1, Math.round(Number(req.body?.amount) || 1000)));
  const save = updateSave(req.userId, (draft) => {
    draft.coins += amount;
    return draft;
  });

  ok(res, { amount, coins: save.coins });
});

/** 开发环境直接换上顶级鱼竿与小鸡，便于验证地图难度与解锁条件 */
router.post('/dev/max-equipment', requireAuth, (req, res) => {
  if (!config.isDev) return fail(res, ERR.NOT_FOUND, '接口不存在');

  const rod = gameData.rods[gameData.rods.length - 1];
  const chicken = gameData.chickens[gameData.chickens.length - 1];

  const save = updateSave(req.userId, (draft) => {
    draft.rod = { id: rod.id, level: 5 };
    draft.chicken = { id: chicken.id, level: 5 };
    return draft;
  });

  ok(res, { rod: save.rod, chicken: save.chicken });
});

export default router;
