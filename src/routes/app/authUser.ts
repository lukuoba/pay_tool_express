import { Router } from 'express';
import { authenticate, userAuth } from '@/middlewares/auth';
import WxAuthController from '@/controllers/app/WxAuthController';
import RegionAppController from '@/controllers/app/RegionAppController';

const router = Router();

// 用户信息
router.get('/userInfo', userAuth, WxAuthController.getUserInfo);

// 省市区三级树 (任意角色有效 Token: 平台/门店/C端均可)
router.get('/region/tree', authenticate, RegionAppController.getRegionTree);

export default router;
