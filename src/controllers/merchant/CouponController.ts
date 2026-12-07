import { Response } from 'express';
import CouponService from '@/services/CouponService';
import response from '@/utils/response';
import { AuthRequest } from '@/middlewares/auth';
import { BizError } from '@/utils/error';

class CouponController {
  /** 创建优惠券 POST /merchant/coupon */
  create = async (req: AuthRequest, res: Response) => {
    const data = await CouponService.create(req.user!, req.body);
    return response.success(res, data, '创建成功');
  };

  /** 编辑优惠券 PUT /merchant/coupon/:couponId */
  update = async (req: AuthRequest, res: Response) => {
    const couponId = Number(req.params.couponId);
    if (!couponId) throw new BizError(10002, '参数错误');
    await CouponService.update(req.user!, couponId, req.body);
    return response.success(res, null, '修改成功');
  };

  /** 启用/停用 POST /merchant/coupon/:couponId/toggle-status */
  toggleStatus = async (req: AuthRequest, res: Response) => {
    const couponId = Number(req.params.couponId);
    if (!couponId) throw new BizError(10002, '参数错误');
    const { status, reason } = req.body;
    await CouponService.toggleStatus(req.user!, couponId, Number(status), reason);
    return response.success(res, null, '操作成功');
  };

  /** 删除优惠券 DELETE /merchant/coupon/:couponId */
  remove = async (req: AuthRequest, res: Response) => {
    const couponId = Number(req.params.couponId);
    if (!couponId) throw new BizError(10002, '参数错误');
    await CouponService.remove(req.user!, couponId);
    return response.success(res, null, '删除成功');
  };

  /** 券列表 GET /merchant/coupon/list */
  list = async (req: AuthRequest, res: Response) => {
    const data = await CouponService.list(req.user!, req.query as any);
    return response.success(res, data);
  };

  /** 券详情 GET /merchant/coupon/:couponId */
  detail = async (req: AuthRequest, res: Response) => {
    const couponId = Number(req.params.couponId);
    if (!couponId) throw new BizError(10002, '参数错误');
    const data = await CouponService.detail(req.user!, couponId);
    return response.success(res, data);
  };

  /** 后台发放 POST /merchant/coupon/:couponId/grant */
  grant = async (req: AuthRequest, res: Response) => {
    const couponId = Number(req.params.couponId);
    if (!couponId) throw new BizError(10002, '参数错误');
    const data = await CouponService.grant(req.user!, couponId, req.body);
    return response.success(res, data, '发放成功');
  };

  /** 批量作废 POST /merchant/coupon/:couponId/void */
  voidUnused = async (req: AuthRequest, res: Response) => {
    const couponId = Number(req.params.couponId);
    if (!couponId) throw new BizError(10002, '参数错误');
    const data = await CouponService.voidUnused(req.user!, couponId, req.body?.reason);
    return response.success(res, data, '作废成功');
  };

  /** 券统计 GET /merchant/coupon/:couponId/stat */
  stat = async (req: AuthRequest, res: Response) => {
    const couponId = Number(req.params.couponId);
    if (!couponId) throw new BizError(10002, '参数错误');
    const data = await CouponService.stat(req.user!, couponId);
    return response.success(res, data);
  };

  /** 用户券列表 GET /merchant/member-coupon/list */
  memberCouponList = async (req: AuthRequest, res: Response) => {
    const data = await CouponService.memberCouponList(req.user!, req.query as any);
    return response.success(res, data);
  };

  /** 扫码核销 POST /merchant/coupon/verify */
  verify = async (req: AuthRequest, res: Response) => {
    const { codeNo, storeId, productId, orderAmount, remark } = req.body;
    if (!codeNo) throw new BizError(10002, '核销码不能为空');
    const data = await CouponService.verify(req.user!, String(codeNo), {
      storeId: storeId ? Number(storeId) : undefined,
      productId: productId ? Number(productId) : undefined,
      orderAmount: orderAmount !== undefined ? Number(orderAmount) : undefined,
      remark,
    });
    return response.success(res, data, '核销成功');
  };
}

export default new CouponController();
