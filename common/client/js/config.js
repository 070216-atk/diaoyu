export const API_BASE = '/api';
export const GAME_DATA_URL = '/data/game-data.json';

/**
 * 读取前后端共用的数值数据
 */
export async function loadGameData() {
  const res = await fetch(GAME_DATA_URL);
  if (!res.ok) throw new Error('数值数据加载失败');
  return res.json();
}
