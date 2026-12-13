import { Router } from 'express';
import MerchantStoreStatsController from '@/controllers/merchant/MerchantStoreStatsController';
import { merchantAdminAuth } from '@/middlewares/auth';

const router = Router();

/**
 * 数据管理 - 会员统计: 会员总数 + 时间窗口内新增会员数
 * 权限: 门店老板 / 门店员工 (均仅本门店) / 超管 / 代理商 (归属门店)
 * GET /merchant/store/stats                    门店账号不传 storeId → 回退本门店; 平台账号不传 → 全部门店
 * GET /merchant/store/stats?storeId=23&range=last7   指定门店 + 时间范围
 */
router.get('/store/stats', merchantAdminAuth, MerchantStoreStatsController.storeStats);

/** 门店资金统计: 仅门店老板/门店员工, 门店固定取Token */
router.get('/store/finance-stats', merchantAdminAuth, MerchantStoreStatsController.financeStats);

export default router;
