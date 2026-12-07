import { Response } from 'express';
import response from '@/utils/response';
import { AuthRequest } from '@/middlewares/auth';
import { BizError } from '@/utils/error';
import MemberService from '@/services/MemberService';

class MerchantMemberController {
  /** 会员列表 GET /merchant/member/list */
  list = async (req: AuthRequest, res: Response) => {
    const data = await MemberService.list(req.user!, req.query as any);
    return response.success(res, data);
  };

  /** 会员详情 GET /merchant/member/:memberId */
  detail = async (req: AuthRequest, res: Response) => {
    const memberId = Number(req.params.memberId);
    if (!memberId) throw new BizError(10002, '参数错误');
    const data = await MemberService.detail(req.user!, memberId);
    return response.success(res, data);
  };
}

export default new MerchantMemberController();
