import { toast, openModal } from '/common/js/ui.js';
import { meApi } from './api.js';

const RARITY_NAME = { common: '普通', rare: '稀有', legendary: '传说' };

function formatTime(value) {
  if (!value) return '';
  const date = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function mountWarehouse(ctx) {
  const listEl = document.getElementById('wh-list');
  const summaryEl = document.getElementById('wh-summary');
  const mapSelect = document.getElementById('wh-map');
  const raritySelect = document.getElementById('wh-rarity');
  const sortSelect = document.getElementById('wh-sort');
  const keepLegendary = document.getElementById('wh-keep-legendary');
  const sellAllBtn = document.getElementById('sell-all');

  let items = [];
  let filtersReady = false;

  function ensureFilters() {
    if (filtersReady) return;
    const maps = ctx.state?.maps || [];
    mapSelect.innerHTML =
      '<option value="">全部地图</option>' +
      maps.map((map) => `<option value="${map.id}">${map.name}</option>`).join('');
    raritySelect.innerHTML =
      '<option value="">全部稀有度</option>' +
      '<option value="common">普通</option>' +
      '<option value="rare">稀有</option>' +
      '<option value="legendary">传说</option>';
    sortSelect.innerHTML =
      '<option value="time">按时间</option>' +
      '<option value="weight">按重量</option>' +
      '<option value="price">按售价</option>';
    filtersReady = true;
  }

  async function load() {
    ensureFilters();
    try {
      const data = await meApi.warehouse();
      items = data.items;
      summaryEl.textContent = `${data.summary.count} 条 · 总价值 ${data.summary.totalValue} 金币`;
      render();
    } catch (err) {
      toast(err.message || '仓库加载失败');
    }
  }

  function filtered() {
    let list = items.slice();
    if (mapSelect.value) list = list.filter((item) => item.mapId === mapSelect.value);
    if (raritySelect.value) list = list.filter((item) => item.rarity === raritySelect.value);

    const sorters = {
      time: (a, b) => (a.caughtAt < b.caughtAt ? 1 : -1),
      weight: (a, b) => b.weight - a.weight,
      price: (a, b) => b.price - a.price,
    };
    return list.sort(sorters[sortSelect.value] || sorters.time);
  }

  function render() {
    const list = filtered();
    if (!list.length) {
      listEl.innerHTML = '<p class="muted">仓库里还没有符合条件的鱼，去钓几条吧。</p>';
      return;
    }

    const groups = new Map();
    for (const item of list) {
      if (!groups.has(item.fishId)) {
        groups.set(item.fishId, {
          fishId: item.fishId,
          name: item.name,
          rarity: item.rarity,
          items: [],
        });
      }
      groups.get(item.fishId).items.push(item);
    }

    listEl.innerHTML = [...groups.values()]
      .map((group) => {
        const total = group.items.reduce((sum, item) => sum + item.price, 0);
        const rows = group.items
          .map(
            (item) => `<li class="fish-item">
              <span>${item.weight} g</span>
              <span>${item.price} 金币</span>
              <span class="muted">${formatTime(item.caughtAt)}</span>
              <button class="btn small ghost" data-sell-id="${item.id}">卖出</button>
            </li>`,
          )
          .join('');

        return `<div class="fish-group">
          <div class="fish-head">
            <div class="fish-title">
              <strong>${group.name}</strong>
              <span class="badge ${group.rarity}">${RARITY_NAME[group.rarity] || group.rarity}</span>
            </div>
            <div class="muted">${group.items.length} 条 · 合计 ${total} 金币</div>
            <div class="row">
              <button class="btn small" data-sell-group="${group.fishId}">整组卖出</button>
              <button class="btn small ghost" data-toggle-group>展开</button>
            </div>
          </div>
          <ul class="fish-items" hidden>${rows}</ul>
        </div>`;
      })
      .join('');
  }

  async function sell(payload) {
    try {
      const result = await meApi.sell(payload);
      toast(`卖出 ${result.count} 条，获得 ${result.earned} 金币`);
      await load();
      await ctx.refresh();
    } catch (err) {
      toast(err.message || '卖出失败');
    }
  }

  listEl.addEventListener('click', (event) => {
    const toggle = event.target.closest('[data-toggle-group]');
    if (toggle) {
      const groupEl = toggle.closest('.fish-group');
      const listNode = groupEl.querySelector('.fish-items');
      listNode.hidden = !listNode.hidden;
      toggle.textContent = listNode.hidden ? '展开' : '收起';
      return;
    }

    const single = event.target.closest('[data-sell-id]');
    if (single) {
      sell({ ids: [Number(single.dataset.sellId)] });
      return;
    }

    const group = event.target.closest('[data-sell-group]');
    if (group) {
      const fishId = group.dataset.sellGroup;
      const ids = items.filter((item) => item.fishId === fishId).map((item) => item.id);
      if (ids.length) sell({ ids });
    }
  });

  [mapSelect, raritySelect, sortSelect].forEach((select) => {
    select.addEventListener('change', render);
  });

  sellAllBtn.addEventListener('click', () => {
    if (!items.length) {
      toast('仓库是空的');
      return;
    }
    openModal({
      title: '一键全卖',
      message: keepLegendary.checked
        ? '将卖出仓库中全部普通与稀有鱼，保留传说鱼。'
        : '将卖出仓库中的全部鱼。',
      actions: [
        { label: '取消' },
        {
          label: '确认卖出',
          onClick: () => sell({ all: true, keepLegendary: keepLegendary.checked }),
        },
      ],
    });
  });

  return { load, setState: ensureFilters };
}
