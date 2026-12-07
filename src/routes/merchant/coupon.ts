import { Router } from 'express';
import CouponController from '@/controllers/merchant/CouponController';
import { adminAuth, merchantAdminAuth } from '@/middlewares/auth';
import idempotency from '@/middlewares/idempotency';

const router = Router();

/**
 * 门店侧优惠券管理
 * 角色白名单: STORE_OWNER / STORE_STAFF / STORE_OWNER / STORE_STAFF / SUPER_ADMIN
 * (adminAuth 涵盖以上角色与代理商; 细粒度角色与数据权限在 Service 层)
 */
router.post('/coupon', adminAuth, CouponController.create);
router.put('/coupon/:couponId', adminAuth, CouponController.update);
router.post('/coupon/:couponId/toggle-status', adminAuth, CouponController.toggleStatus);
router.delete('/coupon/:couponId', adminAuth, CouponController.remove);
router.get('/coupon/list', adminAuth, CouponController.list);
router.get('/coupon/:couponId/stat', adminAuth, CouponController.stat);
router.post('/coupon/:couponId/grant', adminAuth, CouponController.grant);
router.post('/coupon/:couponId/void', adminAuth, CouponController.voidUnused);
router.get('/coupon/:couponId', adminAuth, CouponController.detail);

// 用户券列表
router.get('/member-coupon/list', adminAuth, CouponController.memberCouponList);

// 扫码核销: 仅门店管理员 (STORE_OWNER / SUB_ADMIN / 门店管理员)
router.post('/coupon/verify', merchantAdminAuth, idempotency, CouponController.verify);

export default router;
