import { TensionBar } from '/common/js/components/tension-bar.js';
import { toast, openModal } from '/common/js/ui.js';
import { meApi } from './api.js';
import { createPond3D } from './pond3d.js';

const PHASE = {
  IDLE: 'idle',
  WAITING: 'waiting',
  BITE: 'bite',
  FIGHTING: 'fighting',
  RESULT: 'result',
};

const RARITY_NAME = { common: '普通', rare: '稀有', legendary: '传说' };

export function mountFishing(ctx) {
  const canvas = document.getElementById('world');
  const tensionCanvas = document.getElementById('tension-canvas');
  const tg = tensionCanvas.getContext('2d');
  const actionBtn = document.getElementById('action-btn');
  const leaveBtn = document.getElementById('leave-btn');
  const enterTip = document.getElementById('enter-tip');
  const phaseText = document.getElementById('phase-text');
  const hint = document.getElementById('hint');
  const mapNameEl = document.getElementById('map-name');
  const equipText = document.getElementById('equip-text');
  const devBtn = document.getElementById('dev-coins');
  const devEquipBtn = document.getElementById('dev-equip');
  const fishingScene = document.querySelector('[data-scene="fishing"]');

  const world = createPond3D(canvas, {
    mapId: ctx.state?.currentMap?.id || 'river',
    onNearWater: () => syncUI(),
    onModeChange: () => syncUI(),
  });

  let phase = PHASE.IDLE;
  let holding = false;
  let castData = null;
  let bar = null;
  let biteTimer = 0;
  let missTimer = 0;
  let struggleTimer = 0;
  let currentMapId = '';

  function schedule(fn, delay) {
    return setTimeout(fn, delay);
  }

  /** 根据「步行 / 钓鱼」模式与当前阶段刷新界面文案 */
  function syncUI() {
    const walking = world.getMode() === 'walk';
    const near = world.isNearWater();
    leaveBtn.hidden = walking;

    if (walking) {
      actionBtn.disabled = !near;
      actionBtn.textContent = near ? '开始钓鱼' : '走向水边';
      enterTip.hidden = !near;
      phaseText.textContent = near
        ? '按 E 开始钓鱼'
        : 'WASD 走到水边';
      hint.textContent = 'WASD 移动，拖动鼠标转视角，靠近水边按 E 开始钓鱼';
      return;
    }

    enterTip.hidden = true;
    if (phase === PHASE.IDLE) {
      actionBtn.disabled = false;
      actionBtn.textContent = '抛竿';
      phaseText.textContent = '点击抛竿开始';
      hint.textContent = '按住按钮或空格收线，张力进入红区会断线';
    } else if (phase === PHASE.WAITING) {
      actionBtn.disabled = true;
      actionBtn.textContent = '抛竿中…';
      phaseText.textContent = '等待咬钩';
      hint.textContent = '盯住浮标，出现“！”立即提竿';
    } else if (phase === PHASE.BITE) {
      actionBtn.disabled = false;
      actionBtn.textContent = '提竿！';
      phaseText.textContent = '咬钩了！快提竿';
      if (castData) {
        hint.textContent = `在 ${(castData.reactionWindowMs / 1000).toFixed(1)} 秒内点击提竿`;
      }
    } else if (phase === PHASE.FIGHTING) {
      actionBtn.disabled = false;
      actionBtn.textContent = '按住收线';
      phaseText.textContent = '角力中…';
      hint.textContent = '按住按钮/空格收线，张力进红区 1.5 秒会断线';
    } else if (phase === PHASE.RESULT) {
      actionBtn.disabled = true;
      actionBtn.textContent = '收竿…';
    }
  }

  function reset() {
    clearTimeout(biteTimer);
    clearTimeout(missTimer);
    clearTimeout(struggleTimer);
    biteTimer = 0;
    missTimer = 0;
    struggleTimer = 0;

    phase = PHASE.IDLE;
    holding = false;
    bar = null;
    castData = null;

    world.setPhase('idle');
    tg.clearRect(0, 0, tensionCanvas.width, tensionCanvas.height);
    syncUI();
  }

  function startFishing() {
    if (phase !== PHASE.IDLE) return;
    if (world.getMode() === 'fishing') return;
    if (!world.isNearWater()) {
      toast('先走到水边再开始钓鱼');
      return;
    }
    world.enterFishing();
    syncUI();
  }

  function leaveFishing() {
    if (phase !== PHASE.IDLE) {
      toast('正在钓鱼，先完成这一竿');
      return;
    }
    world.exitFishing();
    syncUI();
  }

  async function cast() {
    if (phase !== PHASE.IDLE) return;
    if (world.getMode() !== 'fishing') {
      startFishing();
      return;
    }
    const state = ctx.state;
    if (!state) return;

    phase = PHASE.WAITING;
    syncUI();

    try {
      castData = await meApi.cast(state.currentMap.id);
    } catch (err) {
      toast(err.message || '抛竿失败');
      reset();
      return;
    }

    world.setPhase('waiting');
    phaseText.textContent = '等待咬钩';
    biteTimer = schedule(() => {
      if (phase === PHASE.WAITING) onBite();
    }, castData.waitMs);
  }

  function onBite() {
    phase = PHASE.BITE;
    world.setPhase('bite');
    syncUI();

    missTimer = schedule(() => {
      if (phase === PHASE.BITE) {
        toast('鱼跑掉了');
        reset();
      }
    }, castData.reactionWindowMs);
  }

  function startFight() {
    if (phase !== PHASE.BITE || !castData) return;
    clearTimeout(missTimer);
    missTimer = 0;

    phase = PHASE.FIGHTING;
    holding = false;
    world.setPhase('fighting');
    syncUI();

    bar = new TensionBar({
      ...castData.tension,
      baseReelSpeed: castData.reelSpeed,
      reelSpeed: castData.reelSpeed,
    });
    bar.start();
    scheduleStruggle();
  }

  function scheduleStruggle() {
    if (phase !== PHASE.FIGHTING) return;
    const difficulty = castData?.difficulty || 1;
    const delay = (1500 + Math.random() * 1500) / Math.max(0.6, difficulty);

    struggleTimer = schedule(() => {
      if (phase !== PHASE.FIGHTING || !bar) return;
      const legendaryBoost = castData.legendary ? 1.5 : 1;
      const amount = (15 + Math.random() * 15) * difficulty * legendaryBoost;
      bar.disturb(amount);
      scheduleStruggle();
    }, delay);
  }

  async function finishCatch() {
    phase = PHASE.RESULT;
    holding = false;
    const ticket = castData?.ticket;
    syncUI();

    try {
      const result = await meApi.catchFish(ticket);
      const fish = result.fish;
      const lines = [
        `${fish.name} · ${RARITY_NAME[fish.rarity] || fish.rarity}`,
        `重量 ${fish.weight} g`,
        `售价 ${fish.price} 金币`,
      ];
      if (fish.newSpecies) lines.push('首次收录图鉴！');
      else if (fish.newRecord) lines.push('刷新最重纪录！');
      if (result.mapReward) {
        lines.push(`集齐${result.mapReward.mapName}图鉴，奖励 ${result.mapReward.coins} 金币！`);
      }

      openModal({
        title: fish.rarity === 'legendary' ? '传说鱼上钩！' : '上鱼成功',
        message: lines.join('\n'),
        image: `/me/assets/fish/${fish.id}.jpg`,
        actions: [{ label: '收下', onClick: () => reset() }],
      });

      await ctx.refresh();
    } catch (err) {
      toast(err.message || '结算失败');
      reset();
    }
  }

  function finishMiss(message) {
    phase = PHASE.RESULT;
    holding = false;
    if (bar) bar.draw(tg, tensionCanvas.width, tensionCanvas.height);
    syncUI();
    toast(message);
    setTimeout(reset, 800);
  }

  let lastFrame = 0;

  function loop(timestamp) {
    if (!lastFrame) lastFrame = timestamp;
    const dt = Math.min((timestamp - lastFrame) / 1000, 0.05);
    lastFrame = timestamp;

    if (phase === PHASE.FIGHTING && bar) {
      const status = bar.update(dt, holding);
      bar.draw(tg, tensionCanvas.width, tensionCanvas.height);
      if (status === 'caught') finishCatch();
      else if (status === 'snapped') finishMiss('断线了，鱼跑了');
    }
    requestAnimationFrame(loop);
  }

  function setState(state) {
    devBtn.hidden = !state.dev;
    devEquipBtn.hidden = !state.dev;
    const greenPercent = Math.round(
      (state.rod.effectiveGreenWidth ?? state.rod.greenWidth) * 100,
    );
    equipText.textContent =
      `${state.rod.name} Lv.${state.rod.level} · ${state.chicken.name} Lv.${state.chicken.level}` +
      ` · 绿区 ${greenPercent}%`;

    if (currentMapId !== state.currentMap.id) {
      if (currentMapId) {
        world.exitFishing();
        reset();
      }
      currentMapId = state.currentMap.id;
      mapNameEl.textContent = state.currentMap.name;
      world.setMap(state.currentMap.id);
      syncUI();
    }
  }

  actionBtn.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    if (world.getMode() === 'walk') {
      startFishing();
    } else if (phase === PHASE.BITE) {
      startFight();
    } else if (phase === PHASE.FIGHTING) {
      holding = true;
    } else if (phase === PHASE.IDLE) {
      cast();
    }
  });

  actionBtn.addEventListener('pointerleave', () => {
    holding = false;
  });

  leaveBtn.addEventListener('click', leaveFishing);

  canvas.addEventListener('pointerdown', () => {
    if (phase === PHASE.BITE) startFight();
  });

  window.addEventListener('pointerup', () => {
    holding = false;
  });

  window.addEventListener('blur', () => {
    holding = false;
  });

  window.addEventListener('keydown', (event) => {
    if (fishingScene.hidden) return;
    const walking = world.getMode() === 'walk';

    if (event.code === 'KeyE') {
      if (walking && phase === PHASE.IDLE && world.isNearWater()) {
        event.preventDefault();
        startFishing();
      }
      return;
    }

    if (event.code === 'Escape') {
      if (!walking && phase === PHASE.IDLE) leaveFishing();
      return;
    }

    if (event.code !== 'Space' || walking) return;
    if (phase === PHASE.BITE) {
      event.preventDefault();
      startFight();
    } else if (phase === PHASE.FIGHTING) {
      event.preventDefault();
      holding = true;
    } else if (phase === PHASE.IDLE) {
      event.preventDefault();
      cast();
    }
  });

  window.addEventListener('keyup', (event) => {
    if (event.code === 'Space') holding = false;
  });

  devBtn.addEventListener('click', async () => {
    try {
      await meApi.devCoins(1000);
      toast('测试金币 +1000');
      await ctx.refresh();
    } catch (err) {
      toast(err.message || '发放失败');
    }
  });

  devEquipBtn.addEventListener('click', async () => {
    try {
      await meApi.devMaxEquipment();
      toast('已换上满级装备');
      await ctx.refresh();
    } catch (err) {
      toast(err.message || '设置失败');
    }
  });

  syncUI();
  requestAnimationFrame(loop);

  return { setState, reset };
}
