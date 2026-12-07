import { toast } from '/common/js/ui.js';
import { meApi } from './api.js';

const NODES = {
  river: { x: 158, y: 318 },
  lake: { x: 342, y: 196 },
  bay: { x: 524, y: 318 },
  deep: { x: 698, y: 194 },
  realm: { x: 842, y: 314 },
};
const NODE_RADIUS = 42;
const WALK_SPEED = 280;
const CONFIRM_BTN = { x: 480 - 160, y: 480 - 86, w: 320, h: 60 };
const MAP_IMAGE_BASE = '/me/assets/maps';

const FONT = '"PingFang SC", system-ui, sans-serif';

// 预加载五张地图插画，作为纸地图上的风景徽章
const mapImages = {};
for (const id of Object.keys(NODES)) {
  const image = new Image();
  image.src = `${MAP_IMAGE_BASE}/${id}.jpg`;
  mapImages[id] = image;
}

/** 小鸡站在钓点徽章右侧，避免遮挡插画与地名 */
function standPoint(id) {
  const node = NODES[id];
  return { x: node.x + NODE_RADIUS + 26, y: node.y + NODE_RADIUS * 0.55 };
}

export function mountMaps(ctx) {
  const seal = document.getElementById('scroll-seal');
  const viewport = document.getElementById('scroll-viewport');
  const canvas = document.getElementById('scroll-map');
  const g = canvas.getContext('2d');

  let maps = [];
  let opened = false;
  let currentId = '';
  let ready = false;

  const player = { x: 158, y: 364 };
  const target = { x: 158, y: 364 };
  let facing = 1;
  let moving = false;
  let walkTime = 0;
  let pendingNodeId = null;
  let selectedId = null;
  let busy = false;
  let lastFrame = 0;

  function mapById(id) {
    return maps.find((item) => item.id === id);
  }

  function placePlayerAt(mapId) {
    const node = NODES[mapId];
    if (!node) return;
    const stand = standPoint(mapId);
    player.x = stand.x;
    player.y = stand.y;
    target.x = player.x;
    target.y = player.y;
    moving = false;
  }

  function setState(state) {
    maps = state.maps || [];
    const current = maps.find((item) => item.current);
    if (current && (!ready || current.id !== currentId)) {
      currentId = current.id;
      placePlayerAt(current.id);
    }
    ready = true;
    draw();
  }

  function walkTo(x, y) {
    target.x = Math.max(40, Math.min(canvas.width - 40, x));
    target.y = Math.max(70, Math.min(canvas.height - 34, y));
    moving = true;
  }

  function hitNode(x, y) {
    let best = null;
    let bestDistance = NODE_RADIUS + 14;
    for (const [id, node] of Object.entries(NODES)) {
      const distance = Math.hypot(x - node.x, y - node.y);
      if (distance < bestDistance) {
        best = id;
        bestDistance = distance;
      }
    }
    return best;
  }

  function pointInConfirm(x, y) {
    return (
      x >= CONFIRM_BTN.x &&
      x <= CONFIRM_BTN.x + CONFIRM_BTN.w &&
      y >= CONFIRM_BTN.y &&
      y <= CONFIRM_BTN.y + CONFIRM_BTN.h
    );
  }

  async function handleConfirm(id) {
    if (busy) return;
    const map = mapById(id);
    if (!map) return;

    if (map.current) {
      toast('已经在这里啦');
      return;
    }

    if (!map.unlocked) {
      if (!map.canUnlock) {
        toast(map.reason || '这张地图还没解锁');
        return;
      }
      busy = true;
      try {
        await meApi.unlockMap(id);
        await ctx.refresh();
        toast(`已解锁${map.name}`);
      } catch (err) {
        toast(err.message || '解锁失败');
      } finally {
        busy = false;
        draw();
      }
      return;
    }

    busy = true;
    draw();
    try {
      await meApi.selectMap(id);
      await ctx.refresh();
      toast(`已前往${map.name}`);
      ctx.onGoFishing();
    } catch (err) {
      toast(err.message || '前往失败');
    } finally {
      busy = false;
      draw();
    }
  }

  seal.addEventListener('click', () => {
    if (opened) return;
    opened = true;
    seal.hidden = true;
    viewport.hidden = false;
    draw();
  });

  canvas.addEventListener('click', (event) => {
    if (!opened) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;

    if (selectedId && pointInConfirm(x, y)) {
      handleConfirm(selectedId);
      return;
    }

    const hit = hitNode(x, y);
    if (hit) {
      pendingNodeId = hit;
      selectedId = null;
      const stand = standPoint(hit);
      walkTo(stand.x, stand.y);
    } else {
      pendingNodeId = null;
      selectedId = null;
      walkTo(x, y);
    }
    draw();
  });

  function step(dt) {
    if (!opened || viewport.offsetParent === null) return;

    if (moving) {
      const dx = target.x - player.x;
      const dy = target.y - player.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 3) {
        player.x = target.x;
        player.y = target.y;
        moving = false;
      } else {
        const stepLength = Math.min(distance, WALK_SPEED * dt);
        player.x += (dx / distance) * stepLength;
        player.y += (dy / distance) * stepLength;
        if (Math.abs(dx) > 0.5) facing = dx > 0 ? 1 : -1;
        walkTime += dt;
      }
    } else if (pendingNodeId) {
      const stand = standPoint(pendingNodeId);
      if (Math.hypot(player.x - stand.x, player.y - stand.y) < 8) {
        selectedId = pendingNodeId;
        pendingNodeId = null;
      }
    }
  }

  function drawPaper() {
    const W = canvas.width;
    const H = canvas.height;
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#f9efd8');
    grad.addColorStop(0.55, '#f3e5c6');
    grad.addColorStop(1, '#f8eed7');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);

    // 纸张纤维
    g.fillStyle = 'rgba(150, 115, 60, 0.08)';
    for (let i = 0; i < 110; i += 1) {
      const x = (i * 137) % W;
      const y = (i * 89) % H;
      g.fillRect(x, y, 2, 1);
    }

    g.strokeStyle = 'rgba(150, 115, 60, 0.4)';
    g.lineWidth = 2;
    g.strokeRect(14, 14, W - 28, H - 28);
    g.setLineDash([2, 6]);
    g.strokeStyle = 'rgba(150, 115, 60, 0.24)';
    g.strokeRect(24, 24, W - 48, H - 48);
    g.setLineDash([]);
  }

  function drawTerrain() {
    const W = canvas.width;

    // 河流
    g.beginPath();
    g.moveTo(-20, 128);
    g.bezierCurveTo(220, 52, 470, 236, 990, 178);
    g.lineWidth = 24;
    g.strokeStyle = 'rgba(128, 186, 218, 0.35)';
    g.stroke();
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(100, 155, 190, 0.35)';
    g.stroke();

    // 山脉
    const mountains = [
      [430, 120, 46],
      [486, 128, 34],
      [770, 118, 52],
      [826, 128, 38],
      [86, 158, 36],
    ];
    g.fillStyle = 'rgba(150, 178, 138, 0.4)';
    for (const [x, y, size] of mountains) {
      g.beginPath();
      g.moveTo(x - size, y + size * 0.7);
      g.lineTo(x, y - size * 0.5);
      g.lineTo(x + size, y + size * 0.7);
      g.closePath();
      g.fill();
    }

    // 树丛
    g.fillStyle = 'rgba(122, 168, 108, 0.45)';
    const trees = [
      [230, 96, 8],
      [248, 104, 6],
      [300, 86, 7],
      [590, 108, 8],
      [612, 116, 6],
      [902, 112, 7],
      [918, 120, 5],
      [120, 420, 7],
      [790, 420, 8],
      [810, 428, 6],
    ];
    for (const [x, y, r] of trees) {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }

    // 装饰云
    g.fillStyle = 'rgba(255, 255, 255, 0.45)';
    for (const [x, y, s] of [
      [150, 62, 22],
      [372, 52, 18],
      [640, 64, 24],
      [880, 56, 16],
    ]) {
      g.beginPath();
      g.ellipse(x, y, s, s * 0.45, 0, 0, Math.PI * 2);
      g.fill();
    }

    // 纸张装饰线
    g.strokeStyle = 'rgba(150, 115, 60, 0.18)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(W / 2, 32);
    g.lineTo(W / 2, 54);
    g.stroke();
  }

  function drawPaths() {
    const order = ['river', 'lake', 'bay', 'deep', 'realm'];
    g.save();
    g.setLineDash([8, 8]);
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(146, 112, 62, 0.55)';
    g.beginPath();
    order.forEach((id, index) => {
      const node = NODES[id];
      if (index === 0) g.moveTo(node.x, node.y);
      else g.lineTo(node.x, node.y);
    });
    g.stroke();
    g.restore();
  }

  function drawLock(x, y) {
    g.save();
    g.translate(x, y);
    g.scale(1.3, 1.3);
    g.fillStyle = '#8d8068';
    g.beginPath();
    g.arc(0, -3, 5, Math.PI, 0);
    g.lineWidth = 3;
    g.strokeStyle = '#8d8068';
    g.stroke();
    g.fillRect(-7, -3, 14, 12);
    g.restore();
  }

  function drawNodes() {
    for (const [id, node] of Object.entries(NODES)) {
      const map = mapById(id);
      const unlocked = Boolean(map && map.unlocked);
      const current = Boolean(map && map.current);
      const selected = selectedId === id;
      const image = mapImages[id];

      if (current || selected) {
        g.beginPath();
        g.arc(node.x, node.y, NODE_RADIUS + 10, 0, Math.PI * 2);
        g.fillStyle = selected ? 'rgba(232, 163, 58, 0.22)' : 'rgba(64, 160, 110, 0.18)';
        g.fill();
        g.strokeStyle = selected ? '#d99a2b' : '#3f9e70';
        g.lineWidth = 2;
        g.stroke();
      }

      // 圆形插画徽章：按地图原画裁切
      g.save();
      g.beginPath();
      g.arc(node.x, node.y, NODE_RADIUS, 0, Math.PI * 2);
      g.clip();
      if (image && image.complete && image.naturalWidth) {
        const scale = Math.max(
          (NODE_RADIUS * 2) / image.naturalWidth,
          (NODE_RADIUS * 2) / image.naturalHeight,
        );
        const w = image.naturalWidth * scale;
        const h = image.naturalHeight * scale;
        g.drawImage(image, node.x - w / 2, node.y - h / 2, w, h);
      } else {
        g.fillStyle = '#efe5cf';
        g.fillRect(node.x - NODE_RADIUS, node.y - NODE_RADIUS, NODE_RADIUS * 2, NODE_RADIUS * 2);
      }
      if (!unlocked) {
        g.fillStyle = 'rgba(92, 82, 62, 0.55)';
        g.fillRect(node.x - NODE_RADIUS, node.y - NODE_RADIUS, NODE_RADIUS * 2, NODE_RADIUS * 2);
      }
      g.restore();

      g.beginPath();
      g.arc(node.x, node.y, NODE_RADIUS, 0, Math.PI * 2);
      g.lineWidth = 3;
      g.strokeStyle = unlocked ? '#a9854f' : '#a89b82';
      g.stroke();

      if (!unlocked) drawLock(node.x + NODE_RADIUS * 0.6, node.y - NODE_RADIUS * 0.6);

      g.fillStyle = unlocked ? '#5f4526' : '#8d8068';
      g.font = `600 20px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'bottom';
      g.fillText(map ? map.name : id, node.x, node.y - NODE_RADIUS - 12);

      if (current) {
        g.fillStyle = '#3f9e70';
        g.font = `600 14px ${FONT}`;
        g.textAlign = 'center';
        g.textBaseline = 'top';
        g.fillText('当前', node.x, node.y + NODE_RADIUS + 8);
      }
    }
  }

  function drawPlayer() {
    const bob = moving ? Math.sin(walkTime * 12) * 2.2 : Math.sin(performance.now() / 420) * 1.2;

    g.save();
    g.translate(player.x, player.y);

    // 影子
    g.fillStyle = 'rgba(90, 66, 30, 0.16)';
    g.beginPath();
    g.ellipse(0, 16, 15, 5, 0, 0, Math.PI * 2);
    g.fill();

    g.translate(0, bob);
    if (facing < 0) g.scale(-1, 1);
    g.scale(1.45, 1.45);

    // 脚
    g.strokeStyle = '#e08b2d';
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(-5, 8);
    g.lineTo(-5, 14);
    g.moveTo(5, 8);
    g.lineTo(5, 14);
    g.stroke();

    // 身体
    g.fillStyle = '#ffd84d';
    g.beginPath();
    g.ellipse(0, 0, 15, 12.5, 0, 0, Math.PI * 2);
    g.fill();

    // 翅膀
    g.fillStyle = '#f3c93a';
    g.beginPath();
    g.ellipse(-3, 2, 6, 8, -0.2, 0, Math.PI * 2);
    g.fill();

    // 头
    g.fillStyle = '#ffd84d';
    g.beginPath();
    g.arc(7, -13, 9.5, 0, Math.PI * 2);
    g.fill();

    // 鸡冠
    g.fillStyle = '#e8463a';
    g.beginPath();
    g.arc(3, -22, 3.2, 0, Math.PI * 2);
    g.arc(8, -24, 3.6, 0, Math.PI * 2);
    g.arc(13, -22, 3.2, 0, Math.PI * 2);
    g.fill();

    // 喙
    g.fillStyle = '#f59e0b';
    g.beginPath();
    g.moveTo(16, -13);
    g.lineTo(23, -10.5);
    g.lineTo(16, -8);
    g.closePath();
    g.fill();

    // 眼睛
    g.fillStyle = '#1e1b16';
    g.beginPath();
    g.arc(11, -15, 1.7, 0, Math.PI * 2);
    g.fill();

    g.restore();
  }

  function drawFooter() {
    if (!selectedId) {
      g.fillStyle = 'rgba(109, 83, 48, 0.75)';
      g.font = `500 19px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('点击地图上的钓点，让小鸡走过去', canvas.width / 2, 480 - 40);
      return;
    }

    const map = mapById(selectedId);
    if (!map) return;

    let label;
    let enabled;
    let fill = '#3f9e70';
    let stroke = '#2f7d58';
    if (busy) {
      label = '正在前往…';
      enabled = false;
      fill = '#8fae9d';
      stroke = '#7c9a89';
    } else if (map.current) {
      label = '当前所在地图';
      enabled = false;
      fill = '#b8b2a2';
      stroke = '#a39d8c';
    } else if (map.unlocked) {
      label = `确认进入 · ${map.name}`;
      enabled = true;
    } else if (map.canUnlock) {
      label = `解锁 · ${map.unlock.coins} 金币`;
      enabled = true;
      fill = '#d99a2b';
      stroke = '#b57d1c';
    } else {
      label = map.reason || '尚未解锁';
      enabled = false;
      fill = '#b8b2a2';
      stroke = '#a39d8c';
    }

    const { x, y, w, h } = CONFIRM_BTN;
    g.save();
    g.beginPath();
    if (g.roundRect) g.roundRect(x, y, w, h, h / 2);
    else g.rect(x, y, w, h);
    g.fillStyle = fill;
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = stroke;
    g.stroke();
    g.fillStyle = enabled ? '#ffffff' : '#f5f2e9';
    g.font = `600 22px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, x + w / 2, y + h / 2);
    g.restore();
  }

  function draw() {
    if (!opened) return;
    g.clearRect(0, 0, canvas.width, canvas.height);
    drawPaper();
    drawTerrain();
    drawPaths();
    drawNodes();
    drawPlayer();
    drawFooter();
  }

  function loop(timestamp) {
    requestAnimationFrame(loop);
    if (!lastFrame) lastFrame = timestamp;
    const dt = Math.min((timestamp - lastFrame) / 1000, 0.05);
    lastFrame = timestamp;

    const visible = opened && viewport.offsetParent !== null;
    if (!visible) return;

    step(dt);
    draw();
  }

  requestAnimationFrame(loop);

  return { setState };
}
