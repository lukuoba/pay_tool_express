import { Response } from 'express';
import TrackEventService from '@/services/TrackEventService';
import response from '@/utils/response';
import { AuthRequest } from '@/middlewares/auth';

class MerchantTrackController {
  /**
   * 门店行为统计
   * GET /merchant/track/stats?startDate=&endDate=&eventType=
   * 权限: 门店老板 / 门店员工, 门店固定取 Token
   */
  stats = async (req: AuthRequest, res: Response) => {
    const data = await TrackEventService.stats(req.user!.storeId, req.query as any);
    return response.success(res, data);
  };

  /**
   * 门店行为按日趋势
   * GET /merchant/track/trend?startDate=&endDate=&eventType=
   */
  trend = async (req: AuthRequest, res: Response) => {
    const data = await TrackEventService.trend(req.user!.storeId, req.query as any);
    return response.success(res, data);
  };
}

export default new MerchantTrackController();
