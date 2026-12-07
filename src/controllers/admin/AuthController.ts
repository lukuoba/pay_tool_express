import { Request, Response } from 'express';
import SysUserService from '@/services/SysUserService';
import response from '@/utils/response';
import { AuthRequest } from '@/middlewares/auth';

class AuthController {
  /**
   * 平台账号登录 (超管/代理商)
   */
  login = async (req: Request, res: Response) => {
    const { phone, password } = req.body || {};

    if (!phone || !password) {
      return response.badRequest(res, '手机号和密码不能为空');
    }

    const result = await SysUserService.login(phone, password);
    return response.success(res, result, '登录成功');
  };

  /**
   * 登出
   */
  logout = async (req: AuthRequest, res: Response) => {
    const token = (req.headers.authorization || '').replace('Bearer ', '');
    await SysUserService.logout(token);
    return response.success(res, null, '登出成功');
  };

  /**
   * 修改密码
   */
  changePassword = async (req: AuthRequest, res: Response) => {
    const { oldPassword, newPassword } = req.body;

    if (!oldPassword || !newPassword) {
      return response.badRequest(res, '原密码和新密码不能为空');
    }
    if (newPassword.length < 6) {
      return response.badRequest(res, '新密码长度不能少于6位');
    }

    await SysUserService.changePassword(req.user!.principalId, oldPassword, newPassword);
    return response.success(res, null, '密码修改成功');
  };

  /**
   * 超管重置代理商密码
   */
  resetPassword = async (req: AuthRequest, res: Response) => {
    const { userId, newPassword } = req.body;

    if (!userId || !newPassword) {
      return response.badRequest(res, '参数错误');
    }

    await SysUserService.resetPassword(req.user!.principalId, Number(userId), newPassword);
    return response.success(res, null, '密码重置成功');
  };
}

export default new AuthController();
