import { Router } from 'express';
import CouponController from '@/controllers/merchant/CouponController';
import { merchantAdminAuth } from '@/middlewares/auth';
import idempotency from '@/middlewares/idempotency';

const router = Router();

/**
 * 门店侧优惠券管理
 * 仅门店老板 / 门店员工可调用
 * 平台超级管理员 / 代理商均返回 403, 后续平台管理需求单独提供接口
 */
router.post('/coupon', merchantAdminAuth, CouponController.create);
router.put('/coupon/:couponId', merchantAdminAuth, CouponController.update);
router.post('/coupon/:couponId/toggle-status', merchantAdminAuth, CouponController.toggleStatus);
router.delete('/coupon/:couponId', merchantAdminAuth, CouponController.remove);
router.get('/coupon/list', merchantAdminAuth, CouponController.list);
router.get('/coupon/:couponId/stat', merchantAdminAuth, CouponController.stat);
router.post('/coupon/:couponId/grant', merchantAdminAuth, CouponController.grant);
router.post('/coupon/:couponId/void', merchantAdminAuth, CouponController.voidUnused);
router.get('/coupon/:couponId', merchantAdminAuth, CouponController.detail);

// 用户券列表
router.get('/member-coupon/list', merchantAdminAuth, CouponController.memberCouponList);

// 扫码核销
router.post('/coupon/verify', merchantAdminAuth, idempotency, CouponController.verify);

export default router;
