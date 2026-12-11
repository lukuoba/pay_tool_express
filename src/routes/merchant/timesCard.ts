import { Router } from 'express';
import TimesCardController from '@/controllers/merchant/TimesCardController';
import { merchantAdminAuth } from '@/middlewares/auth';
import idempotency from '@/middlewares/idempotency';

const router = Router();

/**
 * 门店侧次卡
 */
// 全部次卡接口仅门店老板/门店员工可调用, 平台超管与代理商返回 403
router.get('/times-card/list', merchantAdminAuth, TimesCardController.list);

// 核销、商家凭证与线下退款登记
router.post('/times-card/verify', merchantAdminAuth, idempotency, TimesCardController.verify);
router.post('/times-card/:cardId/verify-code', merchantAdminAuth, TimesCardController.genVerifyCode);
router.post('/times-card/:cardId/offline-refund', merchantAdminAuth, TimesCardController.offlineRefund);

export default router;
