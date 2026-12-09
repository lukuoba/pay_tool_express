import { Router } from 'express';
import MerchantAuthController from '@/controllers/admin/MerchantAuthController';
import { merchantAdminAuth } from '@/middlewares/auth';

const router = Router();

/**
 * 门店管理员白名单路由
 */
router.post('/auth/login', MerchantAuthController.login);

/**
 * 门店管理员需登录路由
 */
router.post('/auth/logout', merchantAdminAuth, MerchantAuthController.logout);

export default router;
