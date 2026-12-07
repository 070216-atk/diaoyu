import express from 'express';
import devRouter from './dev.js';
import fishingRouter from './fishing.js';
import warehouseRouter from './warehouse.js';
import collectionRouter from './collection.js';
import mapsRouter from './maps.js';

/** 成员 A 模块统一路由：钓鱼、仓库、图鉴、地图 */
const router = express.Router();

router.use(devRouter);
router.use(fishingRouter);
router.use(warehouseRouter);
router.use(collectionRouter);
router.use(mapsRouter);

export default router;
