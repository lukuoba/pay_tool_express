import { Request, Response } from 'express';
import MerchantAuthService from '@/services/MerchantAuthService';
import response from '@/utils/response';
import { AuthRequest } from '@/middlewares/auth';

class MerchantAuthController {
  /**
   * 门店管理员登录
   * POST merchant/auth/login
   */
  login = async (req: Request, res: Response) => {
    const { phone, password } = req.body || {};
    if (!phone || !password) {
      return response.badRequest(res, '手机号和密码不能为空');
    }
    const result = await MerchantAuthService.login(phone, password);
    return response.success(res, result, '登录成功');
  };

  /**
   * 门店管理员登出
   * POST merchant/auth/logout
   */
  logout = async (req: AuthRequest, res: Response) => {
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    await MerchantAuthService.logout(token);
    return response.success(res, null, '登出成功');
  };
}

export default new MerchantAuthController();
