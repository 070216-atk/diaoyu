import path from 'node:path';
import express from 'express';
import { config } from './common/server/config.js';
import { initDb } from './common/server/db.js';
import { ok, fail, ERR } from './common/server/utils/response.js';

initDb();

const app = express();
app.use(express.json({ limit: '1mb' }));

// ===== 静态资源：按归属分三个目录 =====
app.use('/common', express.static(path.join(config.commonDir, 'client')));
app.use('/me', express.static(path.join(config.meDir, 'client')));
app.use('/classmate', express.static(path.join(config.classmateDir, 'client')));

// 前后端共用的数值数据
app.use('/data', express.static(path.join(config.commonDir, 'data')));

// 第三方前端依赖：Three.js 通过 importmap 以 /vendor/three/three.module.js 引入
app.use('/vendor/three', express.static(path.join(config.root, 'node_modules', 'three', 'build')));

app.get('/', (req, res) => res.redirect('/common/index.html'));

// 健康检查
app.get('/api/health', (req, res) => {
  ok(res, { env: config.env, time: new Date().toISOString() });
});

// ===== 业务路由挂载点 =====
// 成员 A（你）：钓鱼、仓库、图鉴、地图
import meRouter from './me/server/index.js';
app.use('/api', meRouter);
//
// 成员 B（同学）：账号、商店、每日访客
// import classmateRouter from './classmate/server/index.js';
// app.use('/api', classmateRouter);

// 未匹配到的接口
app.use('/api', (req, res) => {
  fail(res, ERR.NOT_FOUND, '接口不存在');
});

// 统一错误处理
app.use((err, req, res, next) => {
  if (config.log) console.error('[server error]', err);
  fail(res, ERR.SERVER, '服务器内部错误');
});

app.listen(config.port, () => {
  console.log(`[${config.env}] 小鸡钓鱼已启动：http://localhost:${config.port}`);
});
