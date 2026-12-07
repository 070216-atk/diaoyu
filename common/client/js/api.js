import { API_BASE } from './config.js';

const TOKEN_KEY = 'cf_token';

/** 登录凭证统一存取，两个成员的页面共用 */
export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || localStorage.getItem('token') || '';
  } catch {
    return '';
  }
}

export function setToken(token) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // 忽略隐私模式下的存储异常
  }
}

export function clearToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem('token');
  } catch {
    // 忽略
  }
}

/**
 * 统一请求封装。服务端响应格式固定为 { code, message, data }。
 * code === 0 时返回 data，否则抛出带 message 的错误。
 * 未显式传 token 时自动使用本地保存的登录凭证。
 */
export async function request(path, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const authToken = token || getToken();
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  let json;
  try {
    json = await res.json();
  } catch {
    throw new Error('响应解析失败');
  }

  if (json.code !== 0) throw new Error(json.message || '请求失败');
  return json.data;
}

export const api = {
  register: (username, password) =>
    request('/auth/register', { method: 'POST', body: { username, password } }),
  login: (username, password) =>
    request('/auth/login', { method: 'POST', body: { username, password } }),
  me: (token) => request('/auth/me', { token }),
};
