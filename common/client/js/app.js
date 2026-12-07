import { loadGameData } from './config.js';
import { showScene, setCoins, addCoins, openModal, toast } from './ui.js';
import { TensionBar } from './components/tension-bar.js';

// 场景切换
document.querySelectorAll('[data-scene-tab]').forEach((btn) => {
  btn.addEventListener('click', () => showScene(btn.dataset.sceneTab));
});

// 数值数据统计
loadGameData()
  .then((data) => {
    const fishCount = data.maps.reduce((sum, map) => sum + map.fish.length, 0);
    const values = [
      data.maps.length,
      fishCount,
      data.rods.length,
      data.chickens.length,
      data.animals.length,
    ];
    document.querySelectorAll('#stats .stat-value').forEach((el, index) => {
      el.textContent = String(values[index] ?? 0);
    });
  })
  .catch(() => toast('数值数据加载失败'));

// 通用组件演示
setCoins(0);
document.getElementById('demo-add-coin').addEventListener('click', () => {
  addCoins(10);
  toast('金币 +10');
});

document.getElementById('demo-open-modal').addEventListener('click', () => {
  openModal({
    title: '公共弹窗',
    message: '两个成员的页面都可以直接复用这个弹窗组件。',
    actions: [{ label: '知道了' }],
  });
});

// 拉力条演示
const canvas = document.getElementById('tension-canvas');
const ctx = canvas.getContext('2d');
const model = new TensionBar();

const dpr = window.devicePixelRatio || 1;
canvas.width = canvas.clientWidth * dpr;
canvas.height = 72 * dpr;
ctx.scale(dpr, dpr);

let holding = false;
let lastTime = 0;

function frame(time) {
  const dt = lastTime ? (time - lastTime) / 1000 : 0;
  lastTime = time;

  const status = model.update(dt, holding);
  if (status === 'caught' || status === 'snapped') {
    toast(status === 'caught' ? '上鱼了' : '断线了');
    model.start();
  }

  model.draw(ctx, canvas.clientWidth, 72);
  requestAnimationFrame(frame);
}

model.start();
requestAnimationFrame(frame);

const holdBtn = document.getElementById('hold-btn');

holdBtn.addEventListener('pointerdown', () => {
  holding = true;
});
window.addEventListener('pointerup', () => {
  holding = false;
});
holdBtn.addEventListener('pointerleave', () => {
  holding = false;
});

window.addEventListener('keydown', (event) => {
  if (event.code === 'Space') {
    event.preventDefault();
    holding = true;
  }
});
window.addEventListener('keyup', (event) => {
  if (event.code === 'Space') holding = false;
});

document.getElementById('reset-btn').addEventListener('click', () => {
  model.start();
  toast('已重置');
});
