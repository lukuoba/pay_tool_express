import { Response } from 'express';
import RechargeActivityService from '@/services/RechargeActivityService';
import response from '@/utils/response';
import { AuthRequest } from '@/middlewares/auth';
import { BizError } from '@/utils/error';

class RechargeActivityAppController {
  /** 门店充值送活动列表 GET /app/store/:storeId/recharge-activity/list (游客可浏览) */
  storeActivityList = async (req: AuthRequest, res: Response) => {
    const storeId = Number(req.params.storeId);
    if (!storeId) throw new BizError(10002, '参数错误');
    const data = await RechargeActivityService.storeActivityList(storeId);
    return response.success(res, data);
  };
}

export default new RechargeActivityAppController();
