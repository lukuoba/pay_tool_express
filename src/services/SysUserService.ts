import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Op } from 'sequelize';
import sequelize from '@/db';
import SysUser from '@/models/SysUser';
import Store from '@/models/Store';
import MerchantAdmin from '@/models/MerchantAdmin';
import MerchantSalesperson from '@/models/MerchantSalesperson';
import Region from '@/models/Region';
import { BizError } from '@/utils/error';
import { setKey } from '@/utils/redis';
import { bindPlatformSession, isPlatformPrincipal, releasePlatformSession } from '@/utils/tokenSession';
import { isValidPhone } from '@/utils/validate';

const JWT_SECRET = process.env.JWT_SECRET || 'shop_tool_express_secret';
const JWT_EXPIRES_IN: string = process.env.JWT_EXPIRES_IN || '7d';

const USER_TYPE_NAME: Record<number, string> = { 1: 'SUPER_ADMIN', 2: 'AGENT' };
const STATUS_NAME: Record<number, string> = { 1: '正常', 2: '禁用' };

export interface LoginResult {
  token: string;
  user: {
    id: number;
    userNo: string;
    phone: string;
    realName: string;
    userType: number;
    mustChangePwd: number;
  };
}

class SysUserService {
  /**
   * 平台账号登录 (超管/代理商)
   */
  public async login(phone: string, password: string): Promise<LoginResult> {
    if (!isValidPhone(phone)) {
      throw new BizError(20001, '手机号格式错误');
    }
    const user = await SysUser.findOne({ where: { phone } });
    if (!user) {
      throw new BizError(10004, '账号或密码错误');
    }
    if (user.status !== 1) {
      throw new BizError(10003, '账号已被禁用');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new BizError(10004, '账号或密码错误');
    }

    const principalType = user.userType === 1 ? 'SUPER_ADMIN' : 'SALESPERSON';
    const token = jwt.sign(
      {
        principalType,
        principalId: user.id,
        storeId: 0,
        isOwner: 0,
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN as any }
    );

    // 单点登录: 覆写该账号活跃 Token, 同账号旧 Token 立即被挤出
    await bindPlatformSession(user.id, token);

    // 更新最后登录时间
    await SysUser.update({ lastLoginAt: new Date() }, { where: { id: user.id } });

    return {
      token,
      user: {
        id: user.id,
        userNo: user.userNo,
        phone: user.phone,
        realName: user.realName || '',
        userType: user.userType,
        mustChangePwd: user.mustChangePwd,
      },
    };
  }

  /**
   * 登出 (Token 加入黑名单)
   */
  public async logout(token: string): Promise<void> {
    const decoded = jwt.decode(token) as { exp: number; principalId?: number; principalType?: string };
    if (decoded?.exp) {
      const ttl = decoded.exp - Math.floor(Date.now() / 1000);
      if (ttl > 0) {
        await setKey(`token:blacklist:${token}`, '1', ttl);
      }
    }
    // 平台账号: 清除会话绑定 (仅当该 Token 仍是当前活跃 Token)
    if (decoded?.principalId && isPlatformPrincipal(decoded.principalType || '')) {
      await releasePlatformSession(decoded.principalId, token);
    }
  }

  /**
   * 修改密码
   */
  public async changePassword(userId: number, oldPassword: string, newPassword: string): Promise<void> {
    const user = await SysUser.findByPk(userId);
    if (!user) {
      throw new BizError(10004, '用户不存在');
    }

    const valid = await bcrypt.compare(oldPassword, user.passwordHash);
    if (!valid) {
      throw new BizError(10005, '原密码错误');
    }

    const salt = bcrypt.genSaltSync(10);
    const hash = bcrypt.hashSync(newPassword, salt);

    await SysUser.update(
      { passwordHash: hash, mustChangePwd: 0 },
      { where: { id: userId } }
    );
  }

  /**
   * 超管重置代理商密码
   */
  public async resetPassword(adminUserId: number, targetUserId: number, newPassword: string): Promise<void> {
    const admin = await SysUser.findByPk(adminUserId);
    if (!admin || admin.userType !== 1) {
      throw new BizError(403, '仅超级管理员可重置密码', 403);
    }
    const target = await SysUser.findByPk(targetUserId);
    if (!target || target.userType !== 2) {
      throw new BizError(10004, '代理商不存在');
    }

    const salt = bcrypt.genSaltSync(10);
    const hash = bcrypt.hashSync(newPassword, salt);
    await SysUser.update(
      { passwordHash: hash, mustChangePwd: 1 },
      { where: { id: targetUserId } }
    );
  }

  /**
   * 手机号脱敏
   */
  private maskPhone(phone: string): string {
    return phone ? phone.replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2') : '';
  }

  /**
   * 校验密码格式: 6-18 位
   */
  private validatePassword(password: string) {
    if (typeof password !== 'string' || password.length < 6 || password.length > 18) {
      throw new BizError(20008, '密码长度需6-18位');
    }
  }

  /**
   * 校验平台账号手机号唯一 (同时排除商户管理员占用)
   */
  private async assertPhoneAvailable(phone: string, excludeUserId?: number) {
    const sysWhere: any = { phone };
    if (excludeUserId) {
      sysWhere.id = { [Op.ne]: excludeUserId };
    }
    const sysExists = await SysUser.findOne({ where: sysWhere });
    if (sysExists) {
      throw new BizError(20002, '手机号已被注册');
    }
    const adminExists = await MerchantAdmin.findOne({ where: { phone } });
    if (adminExists) {
      throw new BizError(20002, '手机号已被商户管理员占用');
    }
  }

  /**
   * 批量统计代理商名下门店数 (直属 + 拓展关系)
   */
  private async buildStoreCountMap(salespersonIds: number[]) {
    const map = new Map<number, Set<number>>();
    if (salespersonIds.length === 0) return map;

    const relations = await MerchantSalesperson.findAll({
      where: { salespersonId: { [Op.in]: salespersonIds }, status: 1 },
      attributes: ['salespersonId', 'storeId'],
      raw: true,
    });
    for (const r of relations) {
      const set = map.get(r.salespersonId) || new Set<number>();
      set.add(r.storeId);
      map.set(r.salespersonId, set);
    }

    const owned = await Store.findAll({
      where: { ownerType: 2, ownerId: { [Op.in]: salespersonIds } },
      attributes: ['id', 'ownerId'],
      raw: true,
    });
    for (const m of owned) {
      const set = map.get(m.ownerId) || new Set<number>();
      set.add(m.id);
      map.set(m.ownerId, set);
    }
    return map;
  }

  /**
   * 平台账号列表 (超管)
   */
  public async getUserList(query: {
    page: number;
    pageSize: number;
    keyword?: string;
    userType?: number;
    status?: number;
  }) {
    const page = Math.max(1, query.page || 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize || 20));

    if (query.userType !== undefined && ![1, 2].includes(query.userType)) {
      throw new BizError(10002, '账号类型不合法');
    }
    if (query.status !== undefined && ![1, 2].includes(query.status)) {
      throw new BizError(10002, '账号状态不合法');
    }

    const andConds: any[] = [];
    if (query.userType !== undefined) {
      andConds.push({ userType: query.userType });
    }
    if (query.status !== undefined) {
      andConds.push({ status: query.status });
    }
    if (query.keyword) {
      const kw = `%${query.keyword}%`;
      andConds.push({
        [Op.or]: [
          { phone: { [Op.like]: kw } },
          { realName: { [Op.like]: kw } },
          { userNo: { [Op.like]: kw } },
        ],
      });
    }

    const where = andConds.length > 0 ? { [Op.and]: andConds } : {};

    const { count, rows } = await SysUser.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });

    const salespersonIds = rows.filter((u) => u.userType === 2).map((u) => u.id);
    const storeCountMap = await this.buildStoreCountMap(salespersonIds);

    const list = rows.map((u) => ({
      id: u.id,
      userNo: u.userNo,
      realName: u.realName,
      phone: this.maskPhone(u.phone),
      userType: u.userType,
      userTypeName: USER_TYPE_NAME[u.userType] || '',
      status: u.status,
      statusName: STATUS_NAME[u.status] || '',
      mustChangePwd: u.mustChangePwd,
      provinceCode: u.provinceCode || '',
      cityCode: u.cityCode || '',
      districtCode: u.districtCode || '',
      storeCount: u.userType === 2 ? storeCountMap.get(u.id)?.size || 0 : 0,
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
    }));

    return { list, total: count, page, pageSize };
  }

  /**
   * 平台账号详情 (超管)
   */
  public async getUserDetail(userId: number) {
    const user = await SysUser.findByPk(userId);
    if (!user) {
      throw new BizError(10004, '账号不存在');
    }

    const storeCountMap = await this.buildStoreCountMap(user.userType === 2 ? [user.id] : []);
    const storeIdSet = storeCountMap.get(user.id) || new Set<number>();
    const storeIds = [...storeIdSet];

    const stores = storeIds.length
      ? await Store.findAll({
          where: { id: { [Op.in]: storeIds } },
          attributes: ['id', 'storeName', 'status'],
          raw: true,
        })
      : [];

    return {
      id: user.id,
      userNo: user.userNo,
      realName: user.realName,
      phone: this.maskPhone(user.phone),
      userType: user.userType,
      userTypeName: USER_TYPE_NAME[user.userType] || '',
      status: user.status,
      statusName: STATUS_NAME[user.status] || '',
      mustChangePwd: user.mustChangePwd,
      provinceCode: user.provinceCode || '',
      cityCode: user.cityCode || '',
      districtCode: user.districtCode || '',
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      storeCount: storeIds.length,
      ownedStores: stores.map((m) => ({
        storeId: m.id,
        storeName: m.storeName,
        status: m.status,
      })),
    };
  }

  /**
   * 新增平台账号 (超管创建代理商/管理员)
   * 管理员与代理商均需绑定省市区 (不含详细地址)
   * password 不传时默认取手机号, 并在响应中返回 defaultPassword
   */
  public async createUser(params: {
    phone: string;
    password?: string;
    realName?: string;
    userType: number;
    provinceCode: string;
    cityCode: string;
    districtCode: string;
    status?: number;
    operatorId: number;
  }) {
    const { phone, password, realName, userType, provinceCode, cityCode, districtCode, status, operatorId } =
      params;

    if (!isValidPhone(phone)) {
      throw new BizError(20001, '手机号格式错误');
    }
    // 未指定初始密码时默认取手机号, 首次登录强制改密
    const useDefaultPassword = password === undefined || password === null || password === '';
    const initialPassword = useDefaultPassword ? phone : password;
    if (!useDefaultPassword) {
      this.validatePassword(initialPassword);
    }
    if (![1, 2].includes(userType)) {
      throw new BizError(10002, '账号类型不合法');
    }
    if (status !== undefined && ![1, 2].includes(status)) {
      throw new BizError(10002, '账号状态不合法');
    }
    if (realName !== undefined && (typeof realName !== 'string' || realName.length > 64)) {
      throw new BizError(10002, '姓名不能超过64个字符');
    }
    if (
      typeof provinceCode !== 'string' ||
      typeof cityCode !== 'string' ||
      typeof districtCode !== 'string'
    ) {
      throw new BizError(10002, '省市区编码需同时传入');
    }

    await this.assertPhoneAvailable(phone);
    await this.validateRegionCodes(provinceCode, cityCode, districtCode);

    const hash = bcrypt.hashSync(initialPassword, bcrypt.genSaltSync(10));
    const finalStatus = status ?? 1;

    const user = await sequelize.transaction(async (t) => {
      const created = await SysUser.create(
        {
          userNo: `T${Date.now()}`,
          phone,
          passwordHash: hash,
          realName,
          userType,
          status: finalStatus,
          mustChangePwd: 1,
          provinceCode,
          cityCode,
          districtCode,
          createdBy: operatorId,
        },
        { transaction: t }
      );
      const userNo = `U${String(created.id).padStart(4, '0')}`;
      await created.update({ userNo }, { transaction: t });
      return created;
    });

    const result: Record<string, any> = {
      id: user.id,
      userNo: user.userNo,
      realName: user.realName || '',
      phone: this.maskPhone(user.phone),
      userType: user.userType,
      userTypeName: USER_TYPE_NAME[user.userType] || '',
      status: user.status,
      mustChangePwd: user.mustChangePwd,
      provinceCode: user.provinceCode || '',
      cityCode: user.cityCode || '',
      districtCode: user.districtCode || '',
    };
    // 仅在未指定密码时回显初始密码(=手机号), 供前端提示一次
    if (useDefaultPassword) {
      result.defaultPassword = phone;
    }
    return result;
  }

  /**
   * 校验省市区编码层级 (省 level=1 / 市 parent=省 / 区县 parent=市)
   */
  private async validateRegionCodes(provinceCode: string, cityCode: string, districtCode: string) {
    const regions = await Region.findAll({
      where: { code: [provinceCode, cityCode, districtCode] },
      attributes: ['code', 'level', 'parentCode'],
    });
    const regionMap = new Map(regions.map((r) => [r.code, r]));

    const province = regionMap.get(provinceCode);
    if (!province || province.level !== 1) {
      throw new BizError(10002, '省份编码无效');
    }
    const city = regionMap.get(cityCode);
    if (!city || city.level !== 2 || city.parentCode !== provinceCode) {
      throw new BizError(10002, '城市编码无效或与省份不匹配');
    }
    const district = regionMap.get(districtCode);
    if (!district || district.level !== 3 || district.parentCode !== cityCode) {
      throw new BizError(10002, '区县编码无效或与城市不匹配');
    }
  }

  /**
   * 修改平台账号基本信息 (超管)
   */
  public async updateUser(
    userId: number,
    params: {
      realName?: string;
      phone?: string;
      provinceCode?: string;
      cityCode?: string;
      districtCode?: string;
    }
  ) {
    const user = await SysUser.findByPk(userId);
    if (!user) {
      throw new BizError(10004, '账号不存在');
    }

    const updates: any = {};
    if (params.realName !== undefined) {
      if (typeof params.realName !== 'string' || params.realName.length > 64) {
        throw new BizError(10002, '姓名不能超过64个字符');
      }
      updates.realName = params.realName;
    }
    if (params.phone !== undefined) {
      if (!isValidPhone(params.phone)) {
        throw new BizError(20001, '手机号格式错误');
      }
      await this.assertPhoneAvailable(params.phone, userId);
      updates.phone = params.phone;
    }
    const regionProvided =
      params.provinceCode !== undefined ||
      params.cityCode !== undefined ||
      params.districtCode !== undefined;
    if (regionProvided) {
      if (
        typeof params.provinceCode !== 'string' ||
        typeof params.cityCode !== 'string' ||
        typeof params.districtCode !== 'string'
      ) {
        throw new BizError(10002, '省市区编码需同时传入');
      }
      await this.validateRegionCodes(params.provinceCode, params.cityCode, params.districtCode);
      updates.provinceCode = params.provinceCode;
      updates.cityCode = params.cityCode;
      updates.districtCode = params.districtCode;
    }

    if (Object.keys(updates).length === 0) {
      throw new BizError(10002, '没有需要修改的内容');
    }

    await user.update(updates);

    return {
      id: user.id,
      userNo: user.userNo,
      realName: user.realName,
      phone: this.maskPhone(user.phone),
      userType: user.userType,
      userTypeName: USER_TYPE_NAME[user.userType] || '',
      status: user.status,
      provinceCode: user.provinceCode || '',
      cityCode: user.cityCode || '',
      districtCode: user.districtCode || '',
    };
  }

  /**
   * 启用/禁用平台账号 (超管)
   * 禁用代理商时: 名下商户归属转给操作人, 拓展关系置失效
   */
  public async toggleUserStatus(userId: number, status: number, operatorId: number) {
    if (![1, 2].includes(status)) {
      throw new BizError(10002, '账号状态不合法');
    }
    const user = await SysUser.findByPk(userId);
    if (!user) {
      throw new BizError(10004, '账号不存在');
    }
    if (user.status === status) {
      throw new BizError(10002, status === 1 ? '账号已是启用状态' : '账号已是禁用状态');
    }

    if (status === 2) {
      if (user.id === operatorId) {
        throw new BizError(10002, '不能禁用当前登录账号');
      }
      if (user.userType === 1) {
        const activeSuperCount = await SysUser.count({ where: { userType: 1, status: 1 } });
        if (activeSuperCount <= 1) {
          throw new BizError(10002, '至少保留一个启用状态的超级管理员');
        }
      }
    }

    await sequelize.transaction(async (t) => {
      await SysUser.update({ status }, { where: { id: userId }, transaction: t });

      if (status === 2 && user.userType === 2) {
        // 代理商离职: 门店归属转给操作超管
        await Store.update(
          { ownerType: 1, ownerId: operatorId },
          { where: { ownerType: 2, ownerId: userId }, transaction: t }
        );
        await MerchantSalesperson.update(
          { status: 0 },
          { where: { salespersonId: userId, status: 1 }, transaction: t }
        );
      }
    });

    return { id: user.id, status };
  }

  /**
   * 重置平台账号密码 (超管)
   */
  public async resetUserPassword(userId: number, newPassword: string, operatorId: number) {
    this.validatePassword(newPassword);

    const user = await SysUser.findByPk(userId);
    if (!user) {
      throw new BizError(10004, '账号不存在');
    }
    if (user.id === operatorId) {
      throw new BizError(10002, '请使用修改密码接口修改当前账号密码');
    }

    const hash = bcrypt.hashSync(newPassword, bcrypt.genSaltSync(10));
    await SysUser.update({ passwordHash: hash, mustChangePwd: 1 }, { where: { id: userId } });

    return { id: user.id };
  }
}

export default new SysUserService();
