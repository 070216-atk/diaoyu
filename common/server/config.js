import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// 当前文件位于 common/server/config.js，项目根目录在上两级
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');

// Node 20.12+ 内置 .env 读取，无需额外依赖
try {
  process.loadEnvFile(path.join(root, '.env'));
} catch {
  // 没有 .env 时使用默认值
}

const ENV_PRESETS = {
  dev: { port: 3000, debug: true, log: true },
  test: { port: 3001, debug: false, log: true },
  prod: { port: Number(process.env.PORT) || 8080, debug: false, log: false },
};

const env = process.env.ENV && ENV_PRESETS[process.env.ENV] ? process.env.ENV : 'dev';

export const config = {
  env,
  isDev: env === 'dev',
  root,
  commonDir: path.join(root, 'common'),
  meDir: path.join(root, 'me'),
  classmateDir: path.join(root, 'classmate'),
  gameDataPath: path.join(root, 'common', 'data', 'game-data.json'),
  dbPath: path.join(root, 'data', 'app.db'),
  tokenSecret: process.env.TOKEN_SECRET || 'chicken-fishing-dev-secret',
  tokenDays: 7,
  ...ENV_PRESETS[env],
};
