import {
  gameData,
  rodIndex,
  chickenIndex,
  ROD_ORDER,
} from '../../common/server/game-data.js';

const MAX_LEVEL = 5;

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function round3(value) {
  return Math.round(value * 1000) / 1000;
}

/**
 * 计算当前装备（鱼竿 + 小鸡）带来的实际属性。
 * - 鱼竿每升 1 级：绿区 +2%，收线速度 +3%
 * - 小鸡每升 1 级：速度 / 幸运 / 体力各 +2%
 */
export function getEquipment(save) {
  const rod = rodIndex.get(save.rod?.id) || gameData.rods[0];
  const chicken = chickenIndex.get(save.chicken?.id) || gameData.chickens[0];
  const rodLevel = clampInt(save.rod?.level, 1, MAX_LEVEL, 1);
  const chickenLevel = clampInt(save.chicken?.level, 1, MAX_LEVEL, 1);
  const chickenBonus = 0.02 * (chickenLevel - 1);

  const speed = chicken.speed * (1 + chickenBonus);
  const luck = chicken.luck * (1 + chickenBonus);
  const stamina = chicken.stamina * (1 + chickenBonus);

  const greenWidth = rod.greenWidth + 0.02 * (rodLevel - 1);
  const reelSpeed = rod.reelSpeed * (1 + 0.03 * (rodLevel - 1)) * speed;

  // 张力条 0~100，绿区以 50 为中心，体力放大绿区宽度
  // 红区固定从 85 开始，绿区必须在红区之前封顶，保证黄区始终存在
  const half = (greenWidth * 100 * stamina) / 2;
  let greenMin = Math.max(0, 50 - half);
  let greenMax = Math.min(100, 50 + half);
  const GREEN_CAP = 84;
  if (greenMax > GREEN_CAP) {
    greenMax = GREEN_CAP;
    greenMin = 100 - GREEN_CAP;
  }

  return {
    rod: {
      id: rod.id,
      name: rod.name,
      level: rodLevel,
      greenWidth: round3(greenWidth),
      effectiveGreenWidth: round3((greenMax - greenMin) / 100),
    },
    chicken: {
      id: chicken.id,
      name: chicken.name,
      type: chicken.type,
      level: chickenLevel,
    },
    stats: {
      speed: round3(speed),
      luck: round3(luck),
      stamina: round3(stamina),
    },
    tension: {
      greenMin: round3(greenMin),
      greenMax: round3(greenMax),
    },
    reelSpeed: round3(reelSpeed),
  };
}

/**
 * 每张地图的机制修正：
 * - 青石湖泊：雨天，稀有率 +50%
 * - 咸风海湾：60 秒涨落潮，涨潮时大鱼更多
 * - 幽蓝深海：黑暗，反应窗口再缩 30%
 * - 星落秘境：夜间稀有率翻倍（18:00 ~ 06:00）
 */
export function getMapModifiers(mapId, now = new Date()) {
  const mods = { rareBonus: 1, windowFactor: 1, weightBias: 0 };

  if (mapId === 'lake') mods.rareBonus = 1.5;
  if (mapId === 'deep') mods.windowFactor = 0.7;
  if (mapId === 'realm') {
    const hour = now.getHours();
    mods.rareBonus = hour >= 18 || hour < 6 ? 2 : 1;
  }
  if (mapId === 'bay') {
    mods.weightBias = (Math.sin((now.getTime() / 60000) * Math.PI * 2) + 1) / 2;
  }

  return mods;
}

/**
 * 稀有度抽取：幸运提升稀有与传说概率，再由地图机制加成。
 */
export function rollFish(map, luck = 1, rareBonus = 1) {
  const base = gameData.constants.rarityChance;
  let legendary = base.legendary * luck * rareBonus;
  let rare = base.rare * luck * rareBonus;

  // 防止稀有度过高挤占全部概率
  if (legendary + rare > 0.85) {
    const scale = 0.85 / (legendary + rare);
    legendary *= scale;
    rare *= scale;
  }

  const roll = Math.random();
  let rarity = 'common';
  if (roll < legendary) rarity = 'legendary';
  else if (roll < legendary + rare) rarity = 'rare';

  let pool = map.fish.filter((fish) => fish.rarity === rarity);
  if (!pool.length) {
    rarity = 'common';
    pool = map.fish.filter((fish) => fish.rarity === 'common');
  }

  const fish = pool[Math.floor(Math.random() * pool.length)];
  return { fish, rarity };
}

/**
 * 重量生成：三次均匀随机取平均，权重偏向区间中段，巨物概率低。
 * weightBias 为 0~1，涨潮时整体向上偏移。
 */
export function rollWeight(fish, weightBias = 0) {
  let ratio = (Math.random() + Math.random() + Math.random()) / 3;
  ratio = Math.min(1, ratio + 0.2 * weightBias);
  const weight = Math.round(fish.minWeight + (fish.maxWeight - fish.minWeight) * ratio);
  return Math.max(1, weight);
}

/** 售价 = 基础保底价 + 重量 × 每克单价，向下取整 */
export function calcPrice(fish, weight) {
  return Math.floor(fish.basePrice + weight * fish.pricePerGram);
}

/** 该地图传说鱼的理论最高售价 */
export function legendaryMaxPrice(map) {
  const legendary = map.fish.find((fish) => fish.rarity === 'legendary');
  if (!legendary) return 0;
  return calcPrice(legendary, legendary.maxWeight);
}

/**
 * 地图总览数据：解锁状态、当前地图、解锁条件与是否可解锁。
 */
export function buildMapList(save, equipment) {
  const playerRodIndex = ROD_ORDER.indexOf(equipment.rod.id);

  return gameData.maps.map((map) => {
    const unlocked = save.unlockedMaps.includes(map.id);
    const requiredRodIndex = map.unlock.rod ? ROD_ORDER.indexOf(map.unlock.rod) : -1;
    const rodOk = requiredRodIndex < 0 || playerRodIndex >= requiredRodIndex;
    const coinsOk = save.coins >= map.unlock.coins;
    const rodName = map.unlock.rod ? rodIndex.get(map.unlock.rod)?.name || map.unlock.rod : '';

    let reason = '';
    if (!unlocked) {
      if (!rodOk) reason = `需要${rodName}`;
      else if (!coinsOk) reason = `金币不足（还差 ${map.unlock.coins - save.coins}）`;
    }

    return {
      id: map.id,
      name: map.name,
      difficulty: map.difficulty,
      reactionWindowMs: map.reactionWindowMs,
      mechanism: map.mechanism,
      unlocked,
      current: save.currentMap === map.id,
      unlock: {
        coins: map.unlock.coins,
        rod: map.unlock.rod,
        rodName,
      },
      canUnlock: !unlocked && rodOk && coinsOk,
      reason,
    };
  });
}
