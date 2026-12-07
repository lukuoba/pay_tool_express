import { Router } from 'express';
import CouponAppController from '@/controllers/app/CouponAppController';
import { userAuth } from '@/middlewares/auth';
import idempotency from '@/middlewares/idempotency';

const router = Router();

/**
 * C端优惠券
 */
// 门店可领券列表: 游客可浏览
router.get('/store/:storeId/coupon/list', CouponAppController.storeCouponList);

// 以下需登录 (强制本人, user_id=token.principalId)
router.post('/coupon/:couponId/receive', userAuth, idempotency, CouponAppController.receive);
router.get('/coupon/list', userAuth, CouponAppController.myList);
router.get('/coupon/:userCouponId', userAuth, CouponAppController.myDetail);
router.post('/coupon/:userCouponId/verify-code', userAuth, CouponAppController.genVerifyCode);

export default router;
