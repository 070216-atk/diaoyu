import express from 'express';
import { db } from '../../common/server/db.js';
import { getSave, saveSave } from '../../common/server/save.js';
import { requireAuth } from '../../common/server/middleware/auth.js';
import { ok, fail, ERR } from '../../common/server/utils/response.js';

const router = express.Router();

function toItem(row) {
  return {
    id: row.id,
    fishId: row.fish_id,
    name: row.name,
    mapId: row.map_id,
    rarity: row.rarity,
    weight: row.weight,
    price: row.price,
    caughtAt: row.caught_at,
  };
}

/**
 * 仓库列表：每条鱼单独成行，前端按鱼种分组展示。
 */
router.get('/warehouse', requireAuth, (req, res) => {
  const userId = req.userId;
  const rows = db
    .prepare(
      `SELECT id, fish_id, name, map_id, rarity, weight, price, caught_at
       FROM warehouse_items
       WHERE user_id = ? AND status = 'stored'
       ORDER BY caught_at DESC, id DESC`,
    )
    .all(userId);

  const items = rows.map(toItem);
  const save = getSave(userId);

  ok(res, {
    items,
    coins: save.coins,
    summary: {
      count: items.length,
      totalValue: items.reduce((sum, item) => sum + item.price, 0),
    },
  });
});

/**
 * 卖鱼：
 * - { ids: [1,2,3] } 卖出指定鱼
 * - { all: true, keepLegendary: true } 一键全卖，可保留传说鱼
 */
router.post('/warehouse/sell', requireAuth, (req, res) => {
  const userId = req.userId;
  const body = req.body || {};
  let rows;

  if (body.all) {
    let sql = "SELECT id, price FROM warehouse_items WHERE user_id = ? AND status = 'stored'";
    if (body.keepLegendary) sql += " AND rarity <> 'legendary'";
    rows = db.prepare(sql).all(userId);
  } else {
    const ids = Array.isArray(body.ids)
      ? body.ids.map(Number).filter((id) => Number.isInteger(id) && id > 0)
      : [];
    if (!ids.length) return fail(res, ERR.BAD_REQUEST, '请选择要卖出的鱼');
    if (ids.length > 500) return fail(res, ERR.BAD_REQUEST, '一次最多卖出 500 条');

    const placeholders = ids.map(() => '?').join(',');
    rows = db
      .prepare(
        `SELECT id, price FROM warehouse_items
         WHERE user_id = ? AND status = 'stored' AND id IN (${placeholders})`,
      )
      .all(userId, ...ids);
  }

  if (!rows.length) return fail(res, ERR.NOT_FOUND, '没有可卖出的鱼');

  const earned = rows.reduce((sum, row) => sum + row.price, 0);

  db.exec('BEGIN');
  try {
    const update = db.prepare(
      "UPDATE warehouse_items SET status = 'sold' WHERE user_id = ? AND id = ?",
    );
    for (const row of rows) update.run(userId, row.id);

    const save = getSave(userId);
    save.coins += earned;
    save.stats.totalEarned += earned;
    saveSave(userId, save);

    db.exec('COMMIT');

    ok(res, {
      earned,
      count: rows.length,
      coins: save.coins,
    });
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
});

export default router;
