import { Response } from 'express';
import TrackEventService from '@/services/TrackEventService';
import response from '@/utils/response';
import { AuthRequest } from '@/middlewares/auth';

class TrackAppController {
  /**
   * C端批量上报埋点
   * POST /app/track/events (可选登录, 游客需带 anonymousId)
   */
  report = async (req: AuthRequest, res: Response) => {
    const { events, anonymousId } = req.body || {};
    const userId = req.user?.principalType === 'APP_USER' ? req.user.principalId : 0;
    const data = await TrackEventService.report({ userId, anonymousId, events });
    return response.success(res, data, data.accepted > 0 ? '上报成功' : '已忽略');
  };
}

export default new TrackAppController();
