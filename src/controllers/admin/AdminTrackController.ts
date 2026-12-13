import { Response } from 'express';
import TrackEventService from '@/services/TrackEventService';
import response from '@/utils/response';
import { AuthRequest } from '@/middlewares/auth';

class AdminTrackController {
  /**
   * 平台行为总览
   * GET /admin/track/overview?startDate=&endDate=&storeId=&eventType=
   * 权限: 超级管理员 / 代理商
   */
  overview = async (req: AuthRequest, res: Response) => {
    const data = await TrackEventService.overview(req.query as any);
    return response.success(res, data);
  };
}

export default new AdminTrackController();
