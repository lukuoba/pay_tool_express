import { Response } from 'express';
import jwt from 'jsonwebtoken';
import CouponService from '@/services/CouponService';
import response from '@/utils/response';
import { AuthRequest, JwtPayload } from '@/middlewares/auth';
import { BizError } from '@/utils/error';

const JWT_SECRET = process.env.JWT_SECRET || 'shop_tool_express_secret';

class CouponAppController {
  /** 门店可领券列表 GET /app/store/:storeId/coupon/list (游客可浏览) */
  storeCouponList = async (req: AuthRequest, res: Response) => {
    const storeId = Number(req.params.storeId);
    if (!storeId) throw new BizError(10002, '参数错误');

    // 可选登录: 解析 token 计算 canReceive, 失败按游客处理
    let userId: number | undefined;
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      try {
        const decoded = jwt.verify(authHeader.split(' ')[1], JWT_SECRET) as JwtPayload;
        if (decoded.principalType === 'APP_USER') userId = decoded.principalId;
      } catch { /* 游客浏览 */ }
    }

    const data = await CouponService.storeCouponList(storeId, req.query as any, userId);
    return response.success(res, data);
  };

  /** 领取优惠券 POST /app/coupon/:couponId/receive */
  receive = async (req: AuthRequest, res: Response) => {
    const couponId = Number(req.params.couponId);
    if (!couponId) throw new BizError(10002, '参数错误');
    const storeId = Number(req.body?.storeId);
    const data = await CouponService.receive(req.user!, couponId, storeId);
    return response.success(res, data, '领取成功');
  };

  /** 我的券列表 GET /app/coupon/list */
  myList = async (req: AuthRequest, res: Response) => {
    const data = await CouponService.myList(req.user!, req.query as any);
    return response.success(res, data);
  };

  /** 我的券详情 GET /app/coupon/:userCouponId */
  myDetail = async (req: AuthRequest, res: Response) => {
    const userCouponId = Number(req.params.userCouponId);
    if (!userCouponId) throw new BizError(10002, '参数错误');
    const data = await CouponService.myDetail(req.user!, userCouponId);
    return response.success(res, data);
  };

  /** 生成核销二维码 POST /app/coupon/:userCouponId/verify-code */
  genVerifyCode = async (req: AuthRequest, res: Response) => {
    const userCouponId = Number(req.params.userCouponId);
    if (!userCouponId) throw new BizError(10002, '参数错误');
    const storeId = req.body?.storeId ? Number(req.body.storeId) : undefined;
    const data = await CouponService.genVerifyCode(req.user!, userCouponId, storeId);
    return response.success(res, data);
  };
}

export default new CouponAppController();
