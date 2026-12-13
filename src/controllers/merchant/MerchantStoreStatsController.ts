import { Response } from 'express';
import StoreStatsService, { MemberStatsRange } from '@/services/StoreStatsService';
import response from '@/utils/response';
import { AuthRequest } from '@/middlewares/auth';
import { BizError } from '@/utils/error';

class MerchantStoreStatsController {
  /**
   * 数据管理 - 会员统计: 会员总数 (截止快照时刻) + 指定时间窗口内新增
   * 权限: 门店老板(STORE_OWNER) / 门店员工(STORE_STAFF) 均可查询, 但仅限本门店;
   *       超管可查任意门店/全部门店, 代理商仅限归属门店
   * GET /merchant/store/stats?range=yesterday&storeId=              门店账号回退本门店, 平台账号全部门店
   * GET /merchant/store/stats?storeId=23&range=last7               指定门店, 近7日新增
   * range 可选值: today / yesterday / last7 / last30, 默认 yesterday
   */
  storeStats = async (req: AuthRequest, res: Response) => {
    const storeIdQuery = req.query.storeId;
    const storeId = storeIdQuery === undefined || storeIdQuery === ''
      ? undefined
      : Number(storeIdQuery);
    if (storeId !== undefined && (!Number.isInteger(storeId) || storeId < 0)) {
      throw new BizError(10002, 'storeId 不合法');
    }

    const rangeRaw = String((req.query.range as string) || 'yesterday').toLowerCase();
    const validRanges: MemberStatsRange[] = ['today', 'yesterday', 'last7', 'last30'];
    if (!validRanges.includes(rangeRaw as MemberStatsRange)) {
      throw new BizError(10002, 'range 不合法, 可选值: today / yesterday / last7 / last30');
    }
    const range = rangeRaw as MemberStatsRange;

    const data = await StoreStatsService.memberStats(req.user!, storeId, range);
    return response.success(res, data);
  };
  /** 门店资金统计 GET /merchant/store/finance-stats */
  financeStats = async (req: AuthRequest, res: Response) => {
    const data = await StoreStatsService.financeStats(req.user!);
    return response.success(res, data);
  };
}

export default new MerchantStoreStatsController();
