import { Response } from 'express';
import TimesCardService from '@/services/TimesCardService';
import response from '@/utils/response';
import { AuthRequest } from '@/middlewares/auth';
import { BizError } from '@/utils/error';

class TimesCardController {
  /** 次卡列表 GET /merchant/times-card/list */
  list = async (req: AuthRequest, res: Response) => {
    const data = await TimesCardService.merchantCardList(req.user!, req.query as any);
    return response.success(res, data);
  };

  /** 商家出示核销码 POST /merchant/times-card/:cardId/verify-code */
  genVerifyCode = async (req: AuthRequest, res: Response) => {
    const cardId = Number(req.params.cardId);
    if (!cardId) throw new BizError(10002, '参数错误');
    const data = await TimesCardService.genMerchantVerifyCode(req.user!, cardId, req.body?.storeId ? Number(req.body.storeId) : undefined);
    return response.success(res, data);
  };

  /** 核销次卡 POST /merchant/times-card/verify */
  verify = async (req: AuthRequest, res: Response) => {
    const { codeNo, storeId, remark } = req.body;
    if (!codeNo) throw new BizError(10002, '核销码不能为空');
    const data = await TimesCardService.verify(req.user!, String(codeNo), storeId ? Number(storeId) : undefined, remark);
    return response.success(res, data, '核销成功');
  };

  /** 线下退款登记 POST /merchant/times-card/:cardId/offline-refund */
  offlineRefund = async (req: AuthRequest, res: Response) => {
    const cardId = Number(req.params.cardId);
    if (!cardId) throw new BizError(10002, '参数错误');
    const { refundAmount, refundMethod, operatorName, remark } = req.body;
    const data = await TimesCardService.offlineRefund(req.user!, cardId, {
      refundAmount: Number(refundAmount),
      refundMethod: Number(refundMethod),
      operatorName,
      remark,
    });
    return response.success(res, data, '登记成功');
  };
}

export default new TimesCardController();
