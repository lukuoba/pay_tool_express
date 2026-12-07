import { Router } from 'express';
import AppUserController from '@/controllers/app/AppUserController';
import { userAuth } from '@/middlewares/auth';

const router = Router();

/**
 * C端白名单
 */
router.post('/auth/wx-login', AppUserController.wxLogin);
router.post('/auth/alipay-login', AppUserController.alipayLogin);
router.get('/captcha', AppUserController.getCaptcha);
router.get('/level/list', AppUserController.getLevelList);

/**
 * C端需登录
 */
router.post('/auth/register', userAuth, AppUserController.register);
router.get('/user/level', userAuth, AppUserController.getMyLevel);

export default router;
