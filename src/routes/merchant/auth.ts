import { Router } from 'express';
import MerchantAuthController from '@/controllers/admin/MerchantAuthController';
import MerchantController from '@/controllers/admin/MerchantController';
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
router.put('/store/:storeId', merchantAdminAuth, MerchantController.updateStore);

export default router;
