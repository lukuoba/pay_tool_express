import { Router } from 'express';
import CarouselAppController from '@/controllers/app/CarouselAppController';
import WxAuthController from '@/controllers/app/WxAuthController';
import RegionAppController from '@/controllers/app/RegionAppController';

const router = Router();

// 轮播图列表
router.get('/carousel', CarouselAppController.getCarouselList);
// 微信登录
router.post('/wxLogin', WxAuthController.wxLogin);
// 省市区三级树 (白名单)
router.get('/region/tree', RegionAppController.getRegionTree);

export default router;
