import { Router } from 'express';
import MerchantTrackController from '@/controllers/merchant/MerchantTrackController';
import { merchantAdminAuth } from '@/middlewares/auth';

const router = Router();

/**
 * 门店行为统计 (仅门店账号, 门店固定取 Token)
 */
router.get('/track/stats', merchantAdminAuth, MerchantTrackController.stats);
router.get('/track/trend', merchantAdminAuth, MerchantTrackController.trend);

export default router;
