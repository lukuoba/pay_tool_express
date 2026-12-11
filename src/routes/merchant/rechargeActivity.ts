import { Router } from 'express';
import RechargeActivityController from '@/controllers/merchant/RechargeActivityController';
import { merchantAdminAuth } from '@/middlewares/auth';

const router = Router();

/**
 * 门店侧充值送活动配置
 * 仅门店管理员(门店老板/门店员工)可调用, 平台超管与代理商均返回 403
 */
router.post('/recharge-activity', merchantAdminAuth, RechargeActivityController.create);
router.put('/recharge-activity/:activityId', merchantAdminAuth, RechargeActivityController.update);
router.post('/recharge-activity/:activityId/toggle-status', merchantAdminAuth, RechargeActivityController.toggleStatus);
router.delete('/recharge-activity/:activityId', merchantAdminAuth, RechargeActivityController.remove);
router.get('/recharge-activity/list', merchantAdminAuth, RechargeActivityController.list);
router.get('/recharge-activity/:activityId', merchantAdminAuth, RechargeActivityController.detail);

export default router;
