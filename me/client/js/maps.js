import { toast, openModal } from '/common/js/ui.js';
import { meApi } from './api.js';

export function mountMaps(ctx) {
  const grid = document.getElementById('map-grid');
  let maps = [];

  function setState(state) {
    maps = state.maps;

    grid.innerHTML = state.maps
      .map((map) => {
        const classes = ['map-card'];
        if (map.current) classes.push('current');
        if (!map.unlocked) classes.push('locked');

        const unlockText =
          map.unlock.coins > 0
            ? `金币 ${map.unlock.coins}${map.unlock.rodName ? ` + ${map.unlock.rodName}` : ''}`
            : '初始地图';

        let actionHtml;
        if (map.current) {
          actionHtml = '<button class="btn" disabled>当前地图</button>';
        } else if (map.unlocked) {
          actionHtml = `<button class="btn primary" data-map-action="go" data-map-id="${map.id}">前往</button>`;
        } else if (map.canUnlock) {
          actionHtml = `<button class="btn primary" data-map-action="unlock" data-map-id="${map.id}">解锁</button>`;
        } else {
          actionHtml = `<button class="btn" disabled>${map.reason || '未解锁'}</button>`;
        }

        return `<article class="${classes.join(' ')}">
          <div class="map-card-head">
            <strong>${map.name}</strong>
            <span class="badge">难度 ${map.difficulty}</span>
          </div>
          <div class="map-meta">
            <span>反应窗口 ${map.reactionWindowMs} ms</span>
            <span>${map.unlocked ? '已解锁' : '未解锁'}</span>
          </div>
          <p class="map-mechanism">${map.mechanism}</p>
          <div class="map-meta"><span>解锁：${unlockText}</span></div>
          <div class="row">${actionHtml}</div>
        </article>`;
      })
      .join('');
  }

  grid.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-map-action]');
    if (!button) return;

    const mapId = button.dataset.mapId;
    const map = maps.find((item) => item.id === mapId);
    if (!map) return;

    if (button.dataset.mapAction === 'go') {
      try {
        await meApi.selectMap(mapId);
        await ctx.refresh();
        toast(`已前往${map.name}`);
        ctx.onGoFishing();
      } catch (err) {
        toast(err.message || '前往失败');
      }
      return;
    }

    if (button.dataset.mapAction === 'unlock') {
      openModal({
        title: `解锁${map.name}`,
        message:
          `需要金币 ${map.unlock.coins}` +
          (map.unlock.rodName ? `，且拥有${map.unlock.rodName}` : '') +
          '。\n解锁后可直接前往，不消耗金币。',
        actions: [
          { label: '取消' },
          {
            label: '解锁',
            onClick: async () => {
              try {
                await meApi.unlockMap(mapId);
                await ctx.refresh();
                toast(`已解锁${map.name}`);
              } catch (err) {
                toast(err.message || '解锁失败');
              }
            },
          },
        ],
      });
    }
  });

  return { setState };
}
