import { Router } from 'express';
import CarouselAppController from '@/controllers/app/CarouselAppController';
import WxAuthController from '@/controllers/app/WxAuthController';

const router = Router();

// 轮播图列表
router.get('/carousel', CarouselAppController.getCarouselList);
// 微信登录
router.post('/wxLogin', WxAuthController.wxLogin);

export default router;
