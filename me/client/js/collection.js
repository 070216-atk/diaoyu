import { toast } from '/common/js/ui.js';
import { meApi } from './api.js';

const RARITY_NAME = { common: '普通', rare: '稀有', legendary: '传说' };

export function mountCollection(ctx) {
  const listEl = document.getElementById('collection-list');

  async function load() {
    try {
      const data = await meApi.collection();

      listEl.innerHTML = data.maps
        .map((map) => {
          const fishHtml = map.fish
            .map((fish) => {
              const details = fish.collected
                ? `<div class="muted">${fish.count} 条<br>最重 ${fish.maxWeight} g<br>最高 ${fish.maxPrice} 金币</div>`
                : '<div class="muted">未收录</div>';
              return `<div class="col-fish ${fish.collected ? '' : 'locked'}">
                <div class="col-name">${fish.name}</div>
                <span class="badge ${fish.rarity}">${RARITY_NAME[fish.rarity] || fish.rarity}</span>
                ${details}
              </div>`;
            })
            .join('');

          return `<section class="col-map">
            <div class="col-head">
              <h3>${map.name}</h3>
              <span class="muted">${map.collected}/${map.total}</span>
              ${map.rewardGranted ? '<span class="badge done">已领取集齐奖励</span>' : ''}
            </div>
            <div class="col-grid">${fishHtml}</div>
          </section>`;
        })
        .join('');

      await ctx.refresh();
    } catch (err) {
      toast(err.message || '图鉴加载失败');
    }
  }

  return { load };
}
