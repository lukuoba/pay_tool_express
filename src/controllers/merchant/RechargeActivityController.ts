import { Response } from 'express';
import RechargeActivityService from '@/services/RechargeActivityService';
import response from '@/utils/response';
import { AuthRequest } from '@/middlewares/auth';
import { BizError } from '@/utils/error';

class RechargeActivityController {
  /** 创建并发布活动 POST /merchant/recharge-activity */
  create = async (req: AuthRequest, res: Response) => {
    const data = await RechargeActivityService.create(req.user!, req.body);
    return response.success(res, data, '发布成功');
  };

  /** 编辑活动 PUT /merchant/recharge-activity/:activityId */
  update = async (req: AuthRequest, res: Response) => {
    const activityId = Number(req.params.activityId);
    if (!activityId) throw new BizError(10002, '参数错误');
    await RechargeActivityService.update(req.user!, activityId, req.body);
    return response.success(res, null, '修改成功');
  };

  /** 启用/停用 POST /merchant/recharge-activity/:activityId/toggle-status */
  toggleStatus = async (req: AuthRequest, res: Response) => {
    const activityId = Number(req.params.activityId);
    if (!activityId) throw new BizError(10002, '参数错误');
    await RechargeActivityService.toggleStatus(req.user!, activityId, Number(req.body?.status));
    return response.success(res, null, '操作成功');
  };

  /** 软删除 DELETE /merchant/recharge-activity/:activityId */
  remove = async (req: AuthRequest, res: Response) => {
    const activityId = Number(req.params.activityId);
    if (!activityId) throw new BizError(10002, '参数错误');
    await RechargeActivityService.remove(req.user!, activityId);
    return response.success(res, null, '删除成功');
  };

  /** 活动列表 GET /merchant/recharge-activity/list */
  list = async (req: AuthRequest, res: Response) => {
    const data = await RechargeActivityService.list(req.user!, req.query as any);
    return response.success(res, data);
  };

  /** 活动详情 GET /merchant/recharge-activity/:activityId */
  detail = async (req: AuthRequest, res: Response) => {
    const activityId = Number(req.params.activityId);
    if (!activityId) throw new BizError(10002, '参数错误');
    const data = await RechargeActivityService.detail(req.user!, activityId);
    return response.success(res, data);
  };
}

export default new RechargeActivityController();
