import { Response } from 'express';
import MerchantService from '@/services/MerchantService';
import MemberCardService from '@/services/MemberCardService';
import response from '@/utils/response';
import { AuthRequest } from '@/middlewares/auth';
import { BizError } from '@/utils/error';

class StoreAppController {
  /** C端: 根据门店ID查询门店信息 + 当前用户余额/优惠券 GET /app/store/:storeId/merchant-info */
  merchantInfo = async (req: AuthRequest, res: Response) => {
    const storeId = Number(req.params.storeId);
    if (!Number.isInteger(storeId) || storeId <= 0) {
      throw new BizError(10002, '门店ID不合法');
    }

    const data = await MerchantService.appStoreMerchantInfo(
      storeId,
      req.user?.principalId,
      req.query as any
    );
    return response.success(res, data);
  };

  /** C端: 根据门店ID查询所属门店的会员卡 GET /app/store/:storeId/member-card */
  memberCard = async (req: AuthRequest, res: Response) => {
    const storeId = Number(req.params.storeId);
    if (!Number.isInteger(storeId) || storeId <= 0) {
      throw new BizError(10002, '门店ID不合法');
    }
    const data = await MemberCardService.detailByStore(storeId);
    return response.success(res, data);
  };
}

export default new StoreAppController();
