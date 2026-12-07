import { toast } from '/common/js/ui.js';
import { meApi } from './api.js';

const RARITY_NAME = { common: '普通', rare: '稀有', legendary: '传说' };
const FISH_IMAGE_BASE = '/me/assets/fish';
const BLACK_FISH_SVG =
  '<svg class="fish-shadow" viewBox="0 0 120 80" role="img" aria-label="未收录">' +
  '<path fill="currentColor" d="M14 40c12-18 34-26 54-22 12 2 22 9 30 18l16-14v36L98 44c-8 9-18 16-30 18-20 4-42-4-54-22z"/>' +
  '<circle cx="36" cy="34" r="3.2" fill="#f2f4f5"/>' +
  '</svg>';

export function mountCollection(ctx) {
  const listEl = document.getElementById('collection-list');

  async function load() {
    try {
      const data = await meApi.collection();

      listEl.innerHTML = data.maps
        .map((map) => {
          const fishHtml = map.fish
            .map((fish) => {
              if (!fish.collected) {
                return `<div class="col-fish locked">
                  ${BLACK_FISH_SVG}
                  <div class="col-name">???</div>
                  <div class="muted">未收录</div>
                </div>`;
              }

              return `<div class="col-fish">
                <img class="col-fish-img" src="${FISH_IMAGE_BASE}/${fish.id}.jpg" alt="${fish.name}">
                <div class="col-name">${fish.name}</div>
                <span class="badge ${fish.rarity}">${RARITY_NAME[fish.rarity] || fish.rarity}</span>
                <div class="muted">${fish.count} 条<br>最重 ${fish.maxWeight} g<br>最高 ${fish.maxPrice} 金币</div>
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
