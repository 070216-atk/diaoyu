import crypto from 'node:crypto';
import { config } from './config.js';

/**
 * 密码哈希：scrypt + 随机盐
 */
export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password, salt, hash) {
  const calculated = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(hash, 'hex');
  if (calculated.length !== stored.length) return false;
  return crypto.timingSafeEqual(calculated, stored);
}

/**
 * 登录 Token：payload + HMAC 签名，默认 7 天有效
 */
export function signToken(payload, days = config.tokenDays) {
  const body = { ...payload, exp: Date.now() + days * 24 * 60 * 60 * 1000 };
  const data = Buffer.from(JSON.stringify(body)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', config.tokenSecret)
    .update(data)
    .digest('base64url');
  return `${data}.${signature}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;

  const [data, signature] = token.split('.');
  if (!data || !signature) return null;

  const expected = crypto
    .createHmac('sha256', config.tokenSecret)
    .update(data)
    .digest('base64url');

  const actualBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expected);
  if (actualBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(actualBuf, expectedBuf)) return null;

  try {
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}
