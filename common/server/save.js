import { db } from './db.js';

/**
 * 存档读写（公共）
 * saves.data_json 保存金币、装备、地图、借用状态、统计等核心存档。
 * 两个成员的模块都通过这里读写同一份存档。
 */
export function defaultSave() {
  return {
    version: 2,
    coins: 0,
    rod: { id: 'wood', level: 1 },
    chicken: { id: 'white', level: 1 },
    unlockedMaps: ['river'],
    currentMap: 'river',
    collectionRewards: [],
    buffs: { borrowedAnimal: null, borrowedLeft: 0, luckyBoost: 0 },
    daily: { date: null, visitorIds: [], claimed: [] },
    stats: { totalCaught: 0, totalEarned: 0 },
  };
}

function mergeSave(base, incoming) {
  if (!incoming || typeof incoming !== 'object') return base;
  return {
    ...base,
    ...incoming,
    rod: { ...base.rod, ...(incoming.rod || {}) },
    chicken: { ...base.chicken, ...(incoming.chicken || {}) },
    buffs: { ...base.buffs, ...(incoming.buffs || {}) },
    daily: { ...base.daily, ...(incoming.daily || {}) },
    stats: { ...base.stats, ...(incoming.stats || {}) },
  };
}

export function saveSave(userId, data) {
  db.prepare(
    `INSERT INTO saves (user_id, data_json, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(user_id) DO UPDATE SET
       data_json = excluded.data_json,
       updated_at = datetime('now')`,
  ).run(userId, JSON.stringify(data));
  return data;
}

/**
 * 读取存档；不存在时写入一份默认存档，保证后续模块拿到的字段完整。
 */
export function getSave(userId) {
  const row = db.prepare('SELECT data_json FROM saves WHERE user_id = ?').get(userId);
  if (!row) {
    return saveSave(userId, defaultSave());
  }

  try {
    return mergeSave(defaultSave(), JSON.parse(row.data_json));
  } catch {
    return saveSave(userId, defaultSave());
  }
}

/**
 * 修改存档并立即落库。
 * mutate 直接修改传入的 save 对象即可，返回值可忽略。
 */
export function updateSave(userId, mutate) {
  const save = getSave(userId);
  const result = mutate(save);
  return saveSave(userId, result && typeof result === 'object' ? result : save);
}
