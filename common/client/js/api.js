import { API_BASE } from './config.js';

/**
 * 统一请求封装。服务端响应格式固定为 { code, message, data }。
 * code === 0 时返回 data，否则抛出带 message 的错误。
 */
export async function request(path, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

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
