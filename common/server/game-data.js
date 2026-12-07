import fs from 'node:fs';
import { config } from './config.js';

/**
 * 前后端共用的数值数据只维护一份：common/data/game-data.json
 * 服务端统一从这里读取，并提供常用索引，避免各模块重复解析。
 */
export const gameData = JSON.parse(fs.readFileSync(config.gameDataPath, 'utf8'));

export const mapIndex = new Map(gameData.maps.map((map) => [map.id, map]));
export const rodIndex = new Map(gameData.rods.map((rod) => [rod.id, rod]));
export const chickenIndex = new Map(gameData.chickens.map((chicken) => [chicken.id, chicken]));
export const animalIndex = new Map((gameData.animals || []).map((animal) => [animal.id, animal]));

/** 鱼竿升级顺序，用于判断地图解锁所需鱼竿是否达标 */
export const ROD_ORDER = gameData.rods.map((rod) => rod.id);

/** 全部鱼种索引，附带所属地图信息 */
export const fishIndex = new Map();
for (const map of gameData.maps) {
  for (const fish of map.fish) {
    fishIndex.set(fish.id, { ...fish, mapId: map.id, mapName: map.name });
  }
}
