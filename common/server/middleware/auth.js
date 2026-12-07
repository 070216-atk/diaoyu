import { verifyToken } from '../auth.js';
import { fail, ERR } from '../utils/response.js';

/**
 * 登录校验中间件。所有需要用户身份的接口都挂上它。
 * 校验通过后可通过 req.userId 取当前用户 id。
 */
export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const payload = verifyToken(token);

  if (!payload || !payload.uid) {
    return fail(res, ERR.UNAUTHORIZED, '未登录或登录已过期');
  }

  req.userId = payload.uid;
  next();
}
