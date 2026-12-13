import { Router } from 'express';
import whiteAuthRouter from '@/routes/admin/whiteAuth';
import authRouter from '@/routes/admin/auth';
import merchantRouter from '@/routes/merchant/auth';
import whiteUserRouter from '@/routes/app/whiteUser';
import authUserRouter from '@/routes/app/authUser';
import appUserRouter from '@/routes/app/user';
import merchantProductRouter from '@/routes/merchant/product';
import merchantTimesCardRouter from '@/routes/merchant/timesCard';
import appProductRouter from '@/routes/app/product';
import appTimesCardRouter from '@/routes/app/timesCard';
import merchantCouponRouter from '@/routes/merchant/coupon';
import merchantRechargeActivityRouter from '@/routes/merchant/rechargeActivity';
import merchantMemberRouter from '@/routes/merchant/member';
import merchantStoreStatsRouter from '@/routes/merchant/storeStats';
import merchantMemberCardRouter from '@/routes/merchant/memberCard';
import commonRouter from '@/routes/common';
import appCouponRouter from '@/routes/app/coupon';
import appRechargeActivityRouter from '@/routes/app/rechargeActivity';
import appStoreRouter from '@/routes/app/store';
import appTrackRouter from '@/routes/app/track';
import merchantTrackRouter from '@/routes/merchant/track';
import adminTrackRouter from '@/routes/admin/track';

const router = Router();

/**
 *  平台后台相关
 */
router.use('/admin', whiteAuthRouter);
router.use('/admin', authRouter);
router.use('/admin', adminTrackRouter);

/**
 *  门店后台相关
 */
router.use('/merchant', merchantRouter);
router.use('/merchant', merchantProductRouter);
router.use('/merchant', merchantTimesCardRouter);
router.use('/merchant', merchantCouponRouter);
router.use('/merchant', merchantRechargeActivityRouter);
router.use('/merchant', merchantMemberRouter);
router.use('/merchant', merchantStoreStatsRouter);
router.use('/merchant', merchantMemberCardRouter);
router.use('/merchant', merchantTrackRouter);

/**
 *  平台与门店共用
 */
router.use('/common', commonRouter);

/**
 *  C端相关
 */
router.use('/app', whiteUserRouter);
router.use('/app', authUserRouter);
router.use('/app', appUserRouter);
router.use('/app', appProductRouter);
router.use('/app', appTimesCardRouter);
router.use('/app', appCouponRouter);
router.use('/app', appRechargeActivityRouter);
router.use('/app', appStoreRouter);
router.use('/app', appTrackRouter);

export default router;
