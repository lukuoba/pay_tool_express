import { Router } from 'express';
import { userAuth } from '@/middlewares/auth';
import WxAuthController from '@/controllers/app/WxAuthController';
import RegionAppController from '@/controllers/app/RegionAppController';

const router = Router();

// 用户信息
router.get('/userInfo', userAuth, WxAuthController.getUserInfo);

// 省市区三级树 (需 C 端登录 Token)
router.get('/region/tree', userAuth, RegionAppController.getRegionTree);

export default router;
