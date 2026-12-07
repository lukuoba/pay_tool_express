import { Router } from 'express';
import TimesCardController from '@/controllers/merchant/TimesCardController';
import { adminAuth, merchantAdminAuth } from '@/middlewares/auth';
import idempotency from '@/middlewares/idempotency';

const router = Router();

/**
 * 门店侧次卡
 */
// 次卡列表: 平台账号与门店管理员均可查看 (数据权限在 Service 层)
router.get('/times-card/list', adminAuth, TimesCardController.list);

// 以下仅门店管理员 (STORE_OWNER / SUB_ADMIN / 门店管理员)
router.post('/times-card/verify', merchantAdminAuth, idempotency, TimesCardController.verify);
router.post('/times-card/:cardId/verify-code', merchantAdminAuth, TimesCardController.genVerifyCode);
router.post('/times-card/:cardId/offline-refund', merchantAdminAuth, TimesCardController.offlineRefund);

export default router;
