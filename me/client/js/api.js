import { request } from '/common/js/api.js';

/**
 * 成员 A 模块的接口封装。
 * 登录凭证由 common/js/api.js 自动附带。
 */
export const meApi = {
  state: () => request('/fishing/state'),
  cast: (mapId) => request('/fishing/cast', { method: 'POST', body: { mapId } }),
  catchFish: (ticket) => request('/fishing/catch', { method: 'POST', body: { ticket } }),

  warehouse: () => request('/warehouse'),
  sell: (payload) => request('/warehouse/sell', { method: 'POST', body: payload }),

  collection: () => request('/collection'),

  maps: () => request('/maps'),
  selectMap: (mapId) => request('/map/select', { method: 'POST', body: { mapId } }),
  unlockMap: (mapId) => request('/map/unlock', { method: 'POST', body: { mapId } }),

  devLogin: () => request('/dev/login', { method: 'POST' }),
  devCoins: (amount) => request('/dev/coins', { method: 'POST', body: { amount } }),
  devMaxEquipment: () => request('/dev/max-equipment', { method: 'POST' }),
};
