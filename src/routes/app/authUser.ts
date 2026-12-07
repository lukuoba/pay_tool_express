import { Router } from 'express';
import { userAuth } from '@/middlewares/auth';
import WxAuthController from '@/controllers/app/WxAuthController';

const router = Router();

// 用户信息
router.get('/userInfo', userAuth, WxAuthController.getUserInfo);

export default router;
