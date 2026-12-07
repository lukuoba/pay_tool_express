import { Router } from 'express';
import AuthController from '@/controllers/admin/AuthController';
import CaptchaController from '@/controllers/admin/CaptchaController';

const router = Router();

// 登录
router.post('/login', AuthController.login);
// 获取验证码
router.get('/captcha', CaptchaController.getCaptcha);

export default router;
