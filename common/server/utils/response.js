/**
 * 统一响应格式：{ code, message, data }
 * code = 0 表示成功，非 0 表示失败
 * 所有成员模块的接口都必须使用这里的方法返回
 */

export const ERR = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  TOO_MANY: 429,
  SERVER: 500,
  NOT_IMPLEMENTED: 501,
};

export function ok(res, data = null, message = 'ok') {
  return res.json({ code: 0, message, data });
}

export function fail(res, code = ERR.BAD_REQUEST, message = '请求失败', data = null) {
  return res.status(code).json({ code, message, data });
}
