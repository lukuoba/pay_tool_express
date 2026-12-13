import { Response } from 'express';
import MemberBalanceService from '@/services/MemberBalanceService';
import response from '@/utils/response';
import { AuthRequest } from '@/middlewares/auth';

class MemberBalanceController {
  /** 现金充值录单 POST /merchant/recharge-record */
  recharge = async (req: AuthRequest, res: Response) => {
    const data = await MemberBalanceService.recharge(req.user!, req.body);
    return response.success(res, data, '充值成功');
  };

  /** 余额消费扣款 POST /merchant/balance/consume */
  consume = async (req: AuthRequest, res: Response) => {
    const data = await MemberBalanceService.consume(req.user!, req.body);
    return response.success(res, data, '消费成功');
  };
}

export default new MemberBalanceController();
