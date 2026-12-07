import { Router } from 'express';
import StoreAppController from '@/controllers/app/StoreAppController';
import { optionalUserAuth } from '@/middlewares/auth';

const router = Router();

/**
 * C端门店/门店信息 (游客可浏览, 登录后附带本人余额/优惠券)
 */
router.get('/store/:storeId/merchant-info', optionalUserAuth, StoreAppController.merchantInfo);

/**
 * C端根据门店ID查询所属门店的会员卡 (公开)
 */
router.get('/store/:storeId/member-card', StoreAppController.memberCard);

export default router;
