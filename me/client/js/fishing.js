import { TensionBar } from '/common/js/components/tension-bar.js';
import { toast, openModal } from '/common/js/ui.js';
import { meApi } from './api.js';

const PHASE = {
  IDLE: 'idle',
  WAITING: 'waiting',
  BITE: 'bite',
  FIGHTING: 'fighting',
  RESULT: 'result',
};

const RARITY_NAME = { common: '普通', rare: '稀有', legendary: '传说' };

export function mountFishing(ctx) {
  const canvas = document.getElementById('pond');
  const g = canvas.getContext('2d');
  const tensionCanvas = document.getElementById('tension-canvas');
  const tg = tensionCanvas.getContext('2d');
  const actionBtn = document.getElementById('action-btn');
  const phaseText = document.getElementById('phase-text');
  const hint = document.getElementById('hint');
  const mapNameEl = document.getElementById('map-name');
  const equipText = document.getElementById('equip-text');
  const devBtn = document.getElementById('dev-coins');
  const devEquipBtn = document.getElementById('dev-equip');
  const fishingScene = document.querySelector('[data-scene="fishing"]');

  const W = canvas.width;
  const H = canvas.height;
  const WATER_Y = 175;
  const CHICKEN = { x: 150, y: 285 };
  const ROD_TIP = { x: 258, y: 130 };

  // 地图背景按 id 预加载，切换地图时自动换图；加载失败则回退到程序化场景
  const mapBackgrounds = new Map();
  for (const id of ['river', 'lake', 'bay', 'deep', 'realm']) {
    const image = new Image();
    image.src = `/me/assets/maps/${id}.jpg`;
    mapBackgrounds.set(id, image);
  }

  let phase = PHASE.IDLE;
  let holding = false;
  let castData = null;
  let bar = null;
  let biteTimer = 0;
  let missTimer = 0;
  let struggleTimer = 0;
  let last = 0;
  let time = 0;
  let currentMapId = '';

  function schedule(fn, delay) {
    return setTimeout(fn, delay);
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

    actionBtn.disabled = false;
    actionBtn.textContent = '抛竿';
    const name = ctx.state?.currentMap?.name || '当前地图';
    phaseText.textContent = `${name} · 点击抛竿开始`;
    hint.textContent = '按住按钮或空格收线，张力进入红区会断线';
    tg.clearRect(0, 0, tensionCanvas.width, tensionCanvas.height);
  }

  async function cast() {
    if (phase !== PHASE.IDLE) return;
    const state = ctx.state;
    if (!state) return;

    phase = PHASE.WAITING;
    actionBtn.disabled = true;
    actionBtn.textContent = '抛竿中…';
    phaseText.textContent = `${state.currentMap.name} · 等待咬钩`;
    hint.textContent = '盯住浮标，出现“！”立即提竿';

    try {
      castData = await meApi.cast(state.currentMap.id);
    } catch (err) {
      toast(err.message || '抛竿失败');
      reset();
      return;
    }

    phaseText.textContent = `${castData.mapName} · 等待咬钩`;
    biteTimer = schedule(() => {
      if (phase === PHASE.WAITING) onBite();
    }, castData.waitMs);
  }

  function onBite() {
    phase = PHASE.BITE;
    actionBtn.disabled = false;
    actionBtn.textContent = '提竿！';
    phaseText.textContent = '咬钩了！快提竿';
    hint.textContent = `在 ${(castData.reactionWindowMs / 1000).toFixed(1)} 秒内点击提竿`;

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
    actionBtn.disabled = false;
    actionBtn.textContent = '按住收线';
    phaseText.textContent = '角力中…';
    hint.textContent = '按住按钮/空格收线，张力进红区 1.5 秒会断线';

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
    actionBtn.disabled = true;
    actionBtn.textContent = '收竿…';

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
    actionBtn.disabled = true;
    actionBtn.textContent = '收竿…';
    if (bar) bar.draw(tg, tensionCanvas.width, tensionCanvas.height);
    toast(message);
    setTimeout(reset, 800);
  }

  function getBobber() {
    let x = 500;
    let y = WATER_Y + 26;
    if (phase === PHASE.BITE) {
      y += 8 + Math.abs(Math.sin(time * 18)) * 6;
    } else if (phase === PHASE.FIGHTING) {
      x += Math.sin(time * 22) * 9;
      y += 6 + Math.cos(time * 16) * 5;
    } else {
      y += Math.sin(time * 2) * 3;
    }
    return { x, y };
  }

  function drawChicken(x, y) {
    g.save();
    g.translate(x, y);

    g.strokeStyle = '#e08b2d';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(-8, 22);
    g.lineTo(-8, 38);
    g.moveTo(10, 22);
    g.lineTo(10, 38);
    g.stroke();

    g.fillStyle = '#ffd84d';
    g.beginPath();
    g.ellipse(0, 0, 30, 26, 0, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = '#f3c93a';
    g.beginPath();
    g.ellipse(-8, 2, 13, 9, -0.3, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = '#ffd84d';
    g.beginPath();
    g.arc(18, -24, 17, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = '#e8463a';
    g.beginPath();
    g.arc(11, -40, 5, 0, Math.PI * 2);
    g.arc(19, -44, 5, 0, Math.PI * 2);
    g.arc(27, -40, 5, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = '#f59e0b';
    g.beginPath();
    g.moveTo(33, -26);
    g.lineTo(45, -21);
    g.lineTo(33, -16);
    g.closePath();
    g.fill();

    g.fillStyle = '#171717';
    g.beginPath();
    g.arc(24, -28, 2.4, 0, Math.PI * 2);
    g.fill();

    g.restore();
  }

  function drawCoverImage(image) {
    const scale = Math.max(W / image.naturalWidth, H / image.naturalHeight);
    const drawWidth = image.naturalWidth * scale;
    const drawHeight = image.naturalHeight * scale;
    g.drawImage(image, (W - drawWidth) / 2, (H - drawHeight) / 2, drawWidth, drawHeight);
  }

  function drawPond() {
    const mapId = ctx.state?.currentMap?.id || 'river';
    const background = mapBackgrounds.get(mapId);
    const hasBackground = Boolean(background && background.complete && background.naturalWidth > 0);

    if (hasBackground) {
      drawCoverImage(background);
    } else {
      drawFallbackScenery();
    }

    // 小鸡脚下阴影，保证叠在图片背景上也有落地感
    g.fillStyle = 'rgba(0, 0, 0, 0.12)';
    g.beginPath();
    g.ellipse(CHICKEN.x, CHICKEN.y + 40, 40, 10, 0, 0, Math.PI * 2);
    g.fill();

    drawChicken(CHICKEN.x, CHICKEN.y);

    g.strokeStyle = '#8b5a2b';
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(CHICKEN.x + 18, CHICKEN.y - 12);
    g.lineTo(ROD_TIP.x, ROD_TIP.y);
    g.stroke();

    const bobber = getBobber();

    g.strokeStyle = 'rgba(30, 58, 74, 0.55)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(ROD_TIP.x, ROD_TIP.y);
    g.quadraticCurveTo(W * 0.46, WATER_Y - 30, bobber.x, bobber.y);
    g.stroke();

    g.fillStyle = '#e8463a';
    g.beginPath();
    g.arc(bobber.x, bobber.y, 8, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(bobber.x, bobber.y - 5, 5, Math.PI, Math.PI * 2);
    g.fill();

    if (phase === PHASE.WAITING || phase === PHASE.BITE || phase === PHASE.FIGHTING) {
      g.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(bobber.x, bobber.y + 8, 18 + Math.sin(time * 3) * 4, 5, 0, 0, Math.PI * 2);
      g.stroke();
    }

    if (phase === PHASE.BITE) {
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(bobber.x, bobber.y - 62, 24, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#e8463a';
      g.font = 'bold 32px "PingFang SC", system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('!', bobber.x, bobber.y - 63);
    }

    if (phase === PHASE.WAITING) {
      const dots = '.'.repeat((1 + Math.floor(time * 2) % 3));
      g.fillStyle = 'rgba(255, 255, 255, 0.9)';
      g.font = '18px "PingFang SC", system-ui, sans-serif';
      g.textAlign = 'left';
      g.textBaseline = 'top';
      g.fillText(`等待咬钩${dots}`, 24, WATER_Y + 20);
    }
  }

  /** 图片背景未加载完成时的程序化兜底场景 */
  function drawFallbackScenery() {
    let grad = g.createLinearGradient(0, 0, 0, WATER_Y);
    grad.addColorStop(0, '#cfe9ff');
    grad.addColorStop(1, '#f2fbff');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, WATER_Y);

    g.fillStyle = 'rgba(255, 224, 130, 0.9)';
    g.beginPath();
    g.arc(640, 70, 28, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = '#cfe3cf';
    g.beginPath();
    g.moveTo(0, WATER_Y);
    g.lineTo(120, 78);
    g.lineTo(240, WATER_Y);
    g.closePath();
    g.fill();
    g.fillStyle = '#bcd8c0';
    g.beginPath();
    g.moveTo(180, WATER_Y);
    g.lineTo(320, 96);
    g.lineTo(460, WATER_Y);
    g.closePath();
    g.fill();

    grad = g.createLinearGradient(0, WATER_Y, 0, H);
    grad.addColorStop(0, '#7cc6e8');
    grad.addColorStop(1, '#2f7fb5');
    g.fillStyle = grad;
    g.fillRect(0, WATER_Y, W, H - WATER_Y);

    g.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    g.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      g.beginPath();
      for (let x = 0; x <= W; x += 12) {
        const y = WATER_Y + 34 + i * 42 + Math.sin(x * 0.02 + time * 1.2 + i) * 4;
        if (x === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    }

    g.fillStyle = '#8bbf6a';
    g.beginPath();
    g.ellipse(120, H + 10, 260, 118, 0, 0, Math.PI * 2);
    g.fill();
  }

  function loop(timestamp) {
    if (!last) last = timestamp;
    const dt = Math.min((timestamp - last) / 1000, 0.05);
    last = timestamp;
    time = timestamp / 1000;

    if (phase === PHASE.FIGHTING && bar) {
      const status = bar.update(dt, holding);
      bar.draw(tg, tensionCanvas.width, tensionCanvas.height);
      if (status === 'caught') finishCatch();
      else if (status === 'snapped') finishMiss('断线了，鱼跑了');
    }

    drawPond();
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
      currentMapId = state.currentMap.id;
      mapNameEl.textContent = state.currentMap.name;
      if (phase === PHASE.IDLE) {
        phaseText.textContent = `${state.currentMap.name} · 点击抛竿开始`;
      } else {
        reset();
      }
    }
  }

  actionBtn.addEventListener('pointerdown', (event) => {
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

  actionBtn.addEventListener('pointerleave', () => {
    holding = false;
  });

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
    if (event.code !== 'Space') return;
    if (fishingScene.hidden) return;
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

  reset();
  requestAnimationFrame(loop);

  return { setState, reset };
}
