import { Response } from 'express';
import MemberCardService from '@/services/MemberCardService';
import response from '@/utils/response';
import { AuthRequest } from '@/middlewares/auth';

class MemberCardController {
  /** 查询会员卡 GET /merchant/member-card */
  detail = async (req: AuthRequest, res: Response) => {
    const data = await MemberCardService.detail(req.user!, (req.query || {}) as any);
    return response.success(res, data);
  };

  /** 创建会员卡 POST /merchant/member-card */
  create = async (req: AuthRequest, res: Response) => {
    const data = await MemberCardService.create(req.user!, req.body || {});
    return response.success(res, data, '创建成功');
  };

  /** 编辑会员卡 PUT /merchant/member-card */
  update = async (req: AuthRequest, res: Response) => {
    const data = await MemberCardService.update(req.user!, req.body || {});
    return response.success(res, data, '修改成功');
  };
}

export default new MemberCardController();
