import { Request, Response } from 'express';
import AppUserService from '@/services/AppUserService';
import WxService from '@/services/WxService';
import AlipayService from '@/services/AlipayService';
import CaptchaService from '@/services/CaptchaService';
import AppUser from '@/models/AppUser';
import response from '@/utils/response';
import { AuthRequest } from '@/middlewares/auth';

/**
 * 统一的 C 端用户信息返回结构
 */
const toUserVO = (user: AppUser) => ({
  userNo: user.userNo,
  phone: user.phone,
  isGuest: user.isGuest,
  memberLevel: user.memberLevel,
  nickname: user.nickname,
  avatar: user.avatar,
  gender: user.gender,
  birthday: user.birthday,
});

class AppUserController {
  /**
   * 微信授权登录 (游客)
   * POST app/auth/wx-login
   * body: { code, storeId? }
   */
  wxLogin = async (req: Request, res: Response) => {
    const { code, storeId } = req.body;
    if (!code) {
      return response.badRequest(res, '缺少 code');
    }

    const wx = await WxService.code2session(code);
    const { token, user } = await AppUserService.wxLogin({
      openid: wx.openid,
      unionid: wx.unionid,
    });

    // 首次接触门店时建立绑定 (幂等)
    if (storeId) {
      await AppUserService.bindStore(user.id, Number(storeId), 1);
    }

    return response.success(res, { token, user: toUserVO(user) }, '登录成功');
  };

  /**
   * 支付宝授权登录 (游客)
   * POST app/auth/alipay-login
   * body: { code, storeId? }
   */
  alipayLogin = async (req: Request, res: Response) => {
    const { code, storeId } = req.body;
    if (!code) {
      return response.badRequest(res, '缺少 code');
    }

    const ali = await AlipayService.code2Session(code);
    const { token, user } = await AppUserService.alipayLogin(ali);

    if (storeId) {
      await AppUserService.bindStore(user.id, Number(storeId), 1);
    }

    return response.success(res, { token, user: toUserVO(user) }, '登录成功');
  };

  /**
   * 获取图形验证码 (注册时使用)
   * GET app/captcha
   */
  getCaptcha = async (_req: Request, res: Response) => {
    const data = await CaptchaService.generate();
    return response.success(res, data, '验证码获取成功');
  };

  /**
   * 会员注册(手动输入手机号 + 图形验证码): 游客 -> 会员
   * POST app/auth/register
   * body: { phone, storeId, nickname?, avatar?, gender?, birthday?, captchaId, captchaCode }
   */
  register = async (req: AuthRequest, res: Response) => {
    const { phone, nickname, avatar, gender, birthday, captchaId, captchaCode, storeId } = req.body;
    if (!phone) {
      return response.badRequest(res, '手机号不能为空');
    }
    if (!captchaId || !captchaCode) {
      return response.badRequest(res, '验证码不能为空');
    }
    if (!storeId || !Number.isInteger(Number(storeId)) || Number(storeId) <= 0) {
      return response.badRequest(res, '门店ID不能为空');
    }

    // 选填: 性别 0未知 1男 2女 (兼容字符串)
    let genderNum: number | undefined;
    if (gender !== undefined && gender !== null && gender !== '') {
      genderNum = Number(gender);
      if (![0, 1, 2].includes(genderNum)) {
        return response.badRequest(res, '性别参数错误(0未知 1男 2女)');
      }
    }

    // 选填: 生日 YYYY-MM-DD
    let birthdayStr: string | undefined;
    if (birthday !== undefined && birthday !== null && birthday !== '') {
      birthdayStr = String(birthday);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(birthdayStr) || Number.isNaN(Date.parse(birthdayStr))) {
        return response.badRequest(res, '生日格式错误, 应为YYYY-MM-DD');
      }
    }

    await CaptchaService.verify(captchaId, captchaCode);

    const { token, user } = await AppUserService.register(req.user!.principalId, {
      phone,
      storeId: Number(storeId),
      nickname,
      avatar,
      gender: genderNum,
      birthday: birthdayStr,
    });

    return response.success(res, { token, user: toUserVO(user) }, '注册成功');
  };

  /**
   * 我的等级权益
   * GET app/user/level
   */
  getMyLevel = async (req: AuthRequest, res: Response) => {
    const data = await AppUserService.getLevelInfo(req.user!.principalId);
    return response.success(res, data);
  };

  /**
   * 等级列表
   * GET app/level/list
   */
  getLevelList = async (_req: Request, res: Response) => {
    const data = await AppUserService.getLevelList();
    return response.success(res, data);
  };
}

export default new AppUserController();
