/**
 * 公共 UI 组件：金币栏、场景切换、弹窗、轻提示
 * 两个成员的页面都可以直接复用
 */

let coins = 0;

export function getCoins() {
  return coins;
}

export function setCoins(value) {
  coins = Math.max(0, Math.floor(value));
  const el = document.getElementById('coin-value');
  if (el) el.textContent = String(coins);
}

export function addCoins(delta) {
  setCoins(coins + delta);
}

/**
 * 场景切换：带 data-scene 的区域与带 data-scene-tab 的按钮
 */
export function showScene(id) {
  document.querySelectorAll('[data-scene]').forEach((section) => {
    section.hidden = section.dataset.scene !== id;
  });
  document.querySelectorAll('[data-scene-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.sceneTab === id);
  });
}

export function openModal({ title, message, image, actions = [] }) {
  const mask = document.getElementById('modal');
  if (!mask) return;

  mask.querySelector('[data-modal-title]').textContent = title;
  mask.querySelector('[data-modal-body]').textContent = message;

  const imageEl = mask.querySelector('[data-modal-image]');
  if (imageEl) {
    if (image) {
      imageEl.src = image;
      imageEl.hidden = false;
    } else {
      imageEl.hidden = true;
      imageEl.removeAttribute('src');
    }
  }

  const actionsEl = mask.querySelector('[data-modal-actions]');
  actionsEl.innerHTML = '';
  actions.forEach((action) => {
    const btn = document.createElement('button');
    btn.className = 'btn';
    btn.textContent = action.label;
    btn.addEventListener('click', () => {
      closeModal();
      if (action.onClick) action.onClick();
    });
    actionsEl.appendChild(btn);
  });

  mask.hidden = false;
}

export function closeModal() {
  const mask = document.getElementById('modal');
  if (mask) mask.hidden = true;
}

let toastTimer = null;

export function toast(message) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.classList.add('show');

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
}
