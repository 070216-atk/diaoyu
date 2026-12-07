import { showScene, setCoins, toast } from '/common/js/ui.js';
import { api, getToken, setToken, clearToken } from '/common/js/api.js';
import { meApi } from './api.js';
import { mountFishing } from './fishing.js';
import { mountMaps } from './maps.js';
import { mountWarehouse } from './warehouse.js';
import { mountCollection } from './collection.js';

let fishing;
let maps;
let warehouse;
let collection;

const ctx = {
  state: null,

  async refresh() {
    try {
      ctx.state = await meApi.state();
      setCoins(ctx.state.coins);
      if (maps) maps.setState(ctx.state);
      if (fishing) fishing.setState(ctx.state);
    } catch (err) {
      toast(err.message || '状态刷新失败');
    }
  },

  onGoFishing() {
    showScene('fishing');
  },
};

async function ensureAuth() {
  if (getToken()) {
    try {
      await api.me(getToken());
      return;
    } catch {
      clearToken();
    }
  }

  try {
    const data = await meApi.devLogin();
    setToken(data.token);
    toast('开发模式：已自动登录');
  } catch {
    throw new Error('请先在账号模块登录');
  }
}

async function boot() {
  try {
    await ensureAuth();
  } catch (err) {
    toast(err.message);
    return;
  }

  fishing = mountFishing(ctx);
  maps = mountMaps(ctx);
  warehouse = mountWarehouse(ctx);
  collection = mountCollection(ctx);

  document.querySelectorAll('[data-scene-tab]').forEach((button) => {
    button.addEventListener('click', () => {
      const scene = button.dataset.sceneTab;
      showScene(scene);
      if (scene === 'warehouse') warehouse.load();
      if (scene === 'collection') collection.load();
    });
  });

  await ctx.refresh();
  await warehouse.load();
  showScene('fishing');
}

boot();
