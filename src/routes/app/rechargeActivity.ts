import { Router } from 'express';
import RechargeActivityAppController from '@/controllers/app/RechargeActivityAppController';

const router = Router();

/**
 * C端充值送活动
 */
// 门店充值送活动列表: 游客可浏览
router.get('/store/:storeId/recharge-activity/list', RechargeActivityAppController.storeActivityList);

export default router;
