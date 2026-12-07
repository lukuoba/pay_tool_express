import { Router } from 'express';
import RechargeActivityController from '@/controllers/merchant/RechargeActivityController';
import { adminAuth } from '@/middlewares/auth';

const router = Router();

/**
 * 门店侧充值送活动配置
 * 角色白名单与数据权限在 Service 层校验 (门店管理员不可操作)
 */
router.post('/recharge-activity', adminAuth, RechargeActivityController.create);
router.put('/recharge-activity/:activityId', adminAuth, RechargeActivityController.update);
router.post('/recharge-activity/:activityId/toggle-status', adminAuth, RechargeActivityController.toggleStatus);
router.delete('/recharge-activity/:activityId', adminAuth, RechargeActivityController.remove);
router.get('/recharge-activity/list', adminAuth, RechargeActivityController.list);
router.get('/recharge-activity/:activityId', adminAuth, RechargeActivityController.detail);

export default router;
