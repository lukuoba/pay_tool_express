import { Response } from 'express';
import TimesCardService from '@/services/TimesCardService';
import response from '@/utils/response';
import { AuthRequest } from '@/middlewares/auth';
import { BizError } from '@/utils/error';

class TimesCardAppController {
  /** 我的次卡列表 GET /app/times-card/list */
  myList = async (req: AuthRequest, res: Response) => {
    const data = await TimesCardService.myList(req.user!, req.query as any);
    return response.success(res, data);
  };

  /** 我的次卡详情 GET /app/times-card/:cardId */
  myDetail = async (req: AuthRequest, res: Response) => {
    const cardId = Number(req.params.cardId);
    if (!cardId) throw new BizError(10002, '参数错误');
    const data = await TimesCardService.myDetail(req.user!, cardId);
    return response.success(res, data);
  };

  /** 次卡使用记录 GET /app/times-card/:cardId/flow */
  myFlows = async (req: AuthRequest, res: Response) => {
    const cardId = Number(req.params.cardId);
    if (!cardId) throw new BizError(10002, '参数错误');
    const data = await TimesCardService.myFlows(req.user!, cardId, req.query as any);
    return response.success(res, data);
  };

  /** 生成核销二维码 POST /app/times-card/:cardId/verify-code */
  genVerifyCode = async (req: AuthRequest, res: Response) => {
    const cardId = Number(req.params.cardId);
    if (!cardId) throw new BizError(10002, '参数错误');
    const data = await TimesCardService.genUserVerifyCode(req.user!, cardId, req.body?.storeId ? Number(req.body.storeId) : undefined);
    return response.success(res, data);
  };
}

export default new TimesCardAppController();
