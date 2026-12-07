import { Response } from 'express';
import SysUserService from '@/services/SysUserService';
import response from '@/utils/response';
import { AuthRequest } from '@/middlewares/auth';

/** 数值枚举兼容前端字符串传参 */
const toNum = (v: any) => (v === undefined || v === '' || v === null ? undefined : Number(v));

/** 路径参数 userId 解析 */
const parseUserId = (v: any) => {
  const id = Number(v);
  return Number.isInteger(id) && id > 0 ? id : 0;
};

class SysUserController {
  /**
   * 平台账号列表 (超管)
   * GET admin/users
   */
  getUserList = async (req: AuthRequest, res: Response) => {
    const page = toNum(req.query.page) ?? 1;
    const pageSize = toNum(req.query.pageSize) ?? 20;
    const userType = toNum(req.query.userType);
    const status = toNum(req.query.status);
    const keyword = typeof req.query.keyword === 'string' ? req.query.keyword.trim() : undefined;

    const data = await SysUserService.getUserList({
      page,
      pageSize,
      keyword: keyword || undefined,
      userType,
      status,
    });

    return response.success(res, data);
  };

  /**
   * 平台账号详情 (超管)
   * GET admin/users/:userId
   */
  getUserDetail = async (req: AuthRequest, res: Response) => {
    const userId = parseUserId(req.params.userId);
    if (!userId) {
      return response.badRequest(res, '账号ID不合法');
    }

    const data = await SysUserService.getUserDetail(userId);
    return response.success(res, data);
  };

  /**
   * 新增平台账号 (超管)
   * POST admin/users
   * userType: 1=管理员(超级管理员) 2=代理商
   * 管理员与代理商均需绑定省市区 (不含详细地址)
   * password 不传时默认取手机号, 响应返回 defaultPassword
   */
  createUser = async (req: AuthRequest, res: Response) => {
    const { phone, password, realName, userType, status, provinceCode, cityCode, districtCode } =
      req.body || {};

    if (!phone) {
      return response.badRequest(res, '手机号不能为空');
    }
    if (!provinceCode || !cityCode || !districtCode) {
      return response.badRequest(res, '省市区编码不能为空');
    }

    const data = await SysUserService.createUser({
      phone,
      password,
      realName,
      userType: Number(userType),
      status: status === undefined ? undefined : Number(status),
      provinceCode,
      cityCode,
      districtCode,
      operatorId: req.user!.principalId,
    });

    return response.success(res, data, '账号创建成功');
  };

  /**
   * 修改平台账号基本信息 (超管)
   * PUT admin/users/:userId
   */
  updateUser = async (req: AuthRequest, res: Response) => {
    const userId = parseUserId(req.params.userId);
    if (!userId) {
      return response.badRequest(res, '账号ID不合法');
    }

    const { realName, phone, provinceCode, cityCode, districtCode } = req.body || {};
    if (
      realName === undefined &&
      phone === undefined &&
      provinceCode === undefined &&
      cityCode === undefined &&
      districtCode === undefined
    ) {
      return response.badRequest(res, '请至少传入一项需要修改的内容');
    }

    const data = await SysUserService.updateUser(userId, {
      realName,
      phone,
      provinceCode,
      cityCode,
      districtCode,
    });
    return response.success(res, data, '账号信息已更新');
  };

  /**
   * 启用/禁用平台账号 (超管)
   * POST admin/users/:userId/toggle-status
   */
  toggleUserStatus = async (req: AuthRequest, res: Response) => {
    const userId = parseUserId(req.params.userId);
    if (!userId) {
      return response.badRequest(res, '账号ID不合法');
    }

    const status = toNum(req.body?.status);
    if (status === undefined) {
      return response.badRequest(res, '账号状态不能为空');
    }

    const data = await SysUserService.toggleUserStatus(userId, status, req.user!.principalId);
    return response.success(res, data, status === 1 ? '账号已启用' : '账号已禁用');
  };

  /**
   * 重置平台账号密码 (超管)
   * POST admin/users/:userId/reset-password
   */
  resetUserPassword = async (req: AuthRequest, res: Response) => {
    const userId = parseUserId(req.params.userId);
    if (!userId) {
      return response.badRequest(res, '账号ID不合法');
    }

    const { newPassword } = req.body || {};
    if (!newPassword) {
      return response.badRequest(res, '新密码不能为空');
    }

    const data = await SysUserService.resetUserPassword(userId, newPassword, req.user!.principalId);
    return response.success(res, data, '密码重置成功');
  };
}

export default new SysUserController();
