import { Request, Response } from 'express';
import { AppUser } from '@/models';
import WxService from '@/services/WxService';
import AppUserService from '@/services/AppUserService';
import response from '@/utils/response';
import { catchAsync } from '@/utils/catchAsync';

/**
 * 微信小程序用户认证控制器
 */
class WxAuthController {
  /**
   * 微信登录 (已迁移到 app_user 体系)
   * POST /app/wxLogin
   * Body: { code }
   */
  wxLogin = catchAsync(async (req: Request, res: Response) => {
    const { code } = req.body;

    if (!code) {
      return response.badRequest(res, 'code不能为空');
    }

    const session = await WxService.code2session(code);
    const { token, user } = await AppUserService.wxLogin({
      openid: session.openid,
      unionid: session.unionid,
    });

    return response.success(
      res,
      {
        token,
        user: {
          id: user.id,
          userNo: user.userNo,
          nickname: user.nickname,
          avatar: user.avatar,
          phone: user.phone,
          isGuest: user.isGuest,
          memberLevel: user.memberLevel,
        },
      },
      '登录成功'
    );
  });

  /**
   * 获取当前用户信息 (已迁移到 app_user 体系)
   * GET /app/userInfo
   */
  getUserInfo = catchAsync(async (req: Request, res: Response) => {
    const userId = (req as any).user.principalId;

    const user = await AppUser.findByPk(userId);

    if (!user) {
      return response.notFound(res, '用户不存在');
    }

    return response.success(
      res,
      {
        id: user.id,
        userNo: user.userNo,
        phone: user.phone,
        nickname: user.nickname,
        avatar: user.avatar,
        gender: user.gender,
        birthday: user.birthday,
        isGuest: user.isGuest,
        memberLevel: user.memberLevel,
        hasRecharged: user.hasRecharged,
        status: user.status,
      },
      '获取用户信息成功'
    );
  });
}

export default new WxAuthController();
