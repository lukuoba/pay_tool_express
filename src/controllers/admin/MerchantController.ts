import { Request, Response } from 'express';
import MerchantService from '@/services/MerchantService';
import SmsService from '@/services/SmsService';
import response from '@/utils/response';
import { AuthRequest } from '@/middlewares/auth';
import { BizError } from '@/utils/error';

/** 空字符串归一为 undefined, 避免把 "" 写入数据库 */
const blankToUndef = (v: any) => (typeof v === 'string' ? (v.trim() ? v.trim() : undefined) : v);

/** 提取门店固定电话与三张照片 */
const pickStoreContact = (body: any) => ({
  landline: blankToUndef(body?.landline),
  storePhoto: blankToUndef(body?.storePhoto),
  frontPhoto: blankToUndef(body?.frontPhoto),
  environmentPhoto: blankToUndef(body?.environmentPhoto),
});

/**
 * 编辑场景: 未传字段保持原值, 传 null 或空字符串视为清空
 */
const pickUpdateContact = (body: any) => {
  const out: Record<string, any> = {};
  for (const key of ['landline', 'storePhoto', 'frontPhoto', 'environmentPhoto']) {
    if (body?.[key] !== undefined) {
      out[key] = typeof body[key] === 'string' ? (body[key].trim() || null) : body[key];
    }
  }
  return out;
};

/** 编辑场景: 文本字段 trim, 空串视为清空 */
const pickUpdateText = (v: any) => (typeof v === 'string' ? (v.trim() || null) : v);

class MerchantController {
  /**
   * 开店: 发送手机验证码
   * POST admin/merchant/open-store/sms-code
   */
  sendOpenStoreSmsCode = async (req: AuthRequest, res: Response) => {
    const body = req.body || {};
    const data = await SmsService.sendMerchantRegisterCode(body.phone);
    return response.success(res, data, '验证码已发送');
  };

  /**
   * 代理商/超管开店
   * POST admin/merchant/open-store
   */
  openStore = async (req: AuthRequest, res: Response) => {
    const body = req.body || {};
    const { storeName, phone, password, provinceCode, cityCode, districtCode, address, contactName, contactPhone } = body;
    if (!storeName || !phone || !password || !contactName) {
      return response.badRequest(res, '门店名、手机号、密码、联系人姓名不能为空');
    }
    if (!provinceCode || !cityCode || !districtCode) {
      return response.badRequest(res, '省市区编码不能为空');
    }
    if (password.length < 6 || password.length > 18) {
      return response.badRequest(res, '密码长度需6-18位');
    }

    const user = req.user!;
    const operatorType = user.principalType === 'SUPER_ADMIN' ? 1 : 2;

    const result = await MerchantService.openStore({
      storeName,
      ...pickStoreContact(body),
      phone,
      password,
      provinceCode,
      cityCode,
      districtCode,
      address,
      contactName: blankToUndef(contactName),
      contactPhone: blankToUndef(contactPhone),
      operatorId: user.principalId,
      operatorType,
    });

    return response.success(res, result, '开店成功');
  };

  /**
   * 门店列表
   * GET admin/merchant/list
   */
  getMerchantList = async (req: AuthRequest, res: Response) => {
    const user = req.user!;
    const toNum = (v: any) => (v === undefined || v === '' || v === null ? undefined : Number(v));

    const page = toNum(req.query.page) ?? 1;
    const pageSize = toNum(req.query.pageSize) ?? 20;
    const status = toNum(req.query.status);
    const ownerType = toNum(req.query.ownerType);
    const ownerId = toNum(req.query.ownerId);
    const keyword = typeof req.query.keyword === 'string' ? req.query.keyword.trim() : undefined;

    const data = await MerchantService.getMerchantList({
      principalId: user.principalId,
      principalType: user.principalType,
      storeId: user.storeId,
      page,
      pageSize,
      keyword: keyword || undefined,
      status,
      ownerType,
      ownerId,
    });
    return response.success(res, data);
  };

  /**
   * 编辑门店信息 (合并接口, 仅超级管理员)
   * PUT /admin/store/:storeId
   */
  updateStore = async (req: AuthRequest, res: Response) => {
    const storeId = Number(req.params.storeId);
    if (!Number.isInteger(storeId) || storeId <= 0) {
      return response.badRequest(res, '门店ID不合法');
    }

    const body = req.body || {};
    const data = await MerchantService.updateStoreInfo(
      storeId,
      {
        storeName: body.storeName,
        contactName: body.contactName !== undefined ? pickUpdateText(body.contactName) : undefined,
        contactPhone: body.contactPhone !== undefined ? pickUpdateText(body.contactPhone) : undefined,
        address: body.address !== undefined ? pickUpdateText(body.address) : undefined,
        provinceCode: body.provinceCode,
        cityCode: body.cityCode,
        districtCode: body.districtCode,
        phone: body.phone !== undefined ? pickUpdateText(body.phone) : undefined,
        ...pickUpdateContact(body),
      },
      req.user!
    );

    return response.success(res, data, '门店信息已更新');
  };

  /**
   * 门店缴费/续费 (仅超级管理员)
   * POST /admin/store/:storeId/pay
   */
  payStoreFee = async (req: AuthRequest, res: Response) => {
    const storeId = Number(req.params.storeId);
    if (!Number.isInteger(storeId) || storeId <= 0) {
      return response.badRequest(res, '门店ID不合法');
    }

    const data = await MerchantService.payStoreFee(storeId, req.user!);
    return response.success(res, data, '缴费成功, 门店已转为营业状态');
  };

  /**
   * 修改门店状态 (仅超级管理员, 仅支持禁用/解除禁用)
   * PUT /admin/store/:storeId/status
   */
  updateStoreStatus = async (req: AuthRequest, res: Response) => {
    const storeId = Number(req.params.storeId);
    if (!Number.isInteger(storeId) || storeId <= 0) {
      return response.badRequest(res, '门店ID不合法');
    }

    const status = Number(req.body?.status);
    const data = await MerchantService.updateStoreStatus(storeId, status, req.user!);
    return response.success(res, data, status === 2 ? '门店已禁用' : '门店已解除禁用');
  };
}

export default new MerchantController();
