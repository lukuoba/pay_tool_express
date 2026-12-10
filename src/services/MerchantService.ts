import bcrypt from 'bcryptjs';
import { Op } from 'sequelize';
import sequelize from '@/db';
import Store from '@/models/Store';
import MerchantAdmin from '@/models/MerchantAdmin';
import MerchantSalesperson from '@/models/MerchantSalesperson';
import SysUser from '@/models/SysUser';
import Region from '@/models/Region';
import MemberCardService from '@/services/MemberCardService';
import MemberCoupon from '@/models/MemberCoupon';
import {
  COUPON_TYPE_NAME,
  SCOPE_TYPE_NAME,
  USER_COUPON_STATUS_NAME,
} from '@/services/CouponService';
import { genNo, NO_PREFIX } from '@/utils/genNo';
import { CST_OFFSET_MS, makeCstDate } from '@/utils/datetime';
import { BizError } from '@/utils/error';
import { isValidPhone, isValidLandline, isValidImageUrl } from '@/utils/validate';
import {
  STORE_STATUS,
  STORE_STATUS_NAME,
  STORE_STATUS_LIST,
  STORE_EXPIRING_DAYS,
} from '@/constants/storeStatus';

export interface StoreContactFields {
  landline?: string; // 门店固定电话
  storePhoto?: string; // 门店照片URL
  frontPhoto?: string; // 前台照片URL
  environmentPhoto?: string; // 店内环境照片URL
}

export interface OpenStoreParams extends StoreContactFields {
  storeName: string; // 门店名
  phone: string; // 手机号
  password: string; // 密码
  provinceCode: string; // 省份编码 (GB/T 2260)
  cityCode: string; // 城市编码 (GB/T 2260)
  districtCode: string; // 区县编码 (GB/T 2260)
  address?: string; // 详细地址
  contactName: string; // 联系人姓名(必填)
  contactPhone?: string; // 联系人手机号, 不传默认取 phone
  operatorId: number; // 超管/代理商 sys_user.id
  operatorType: number; // 1超管 2代理商
}

export interface OpenStoreResult {
  storeId: number;
  adminId: number;
  expiresAt: Date; // 年费到期时间 (一年后的第二天 00:00:00)
}

/** 操作者上下文 (来自 JWT) */
export interface OperatorContext {
  principalType: string;
  principalId: number;
  storeId: number;
  isOwner: number;
}

export interface UpdateStoreParams extends StoreContactFields {
  storeName?: string;
  contactName?: string | null;
  contactPhone?: string | null;
  provinceCode?: string;
  cityCode?: string;
  districtCode?: string;
  address?: string | null;
  phone?: string; // 门店老板登录手机号, 修改后密码重置为 123456
}

/** 修改登录手机号后重置的默认密码 */
const DEFAULT_OWNER_PASSWORD = '123456';

class MerchantService {
  /**
   * 校验门店扩展信息: 固定电话与三张照片
   */
  private validateStoreContactFields(fields: StoreContactFields) {
    const { landline, storePhoto, frontPhoto, environmentPhoto } = fields;

    if (landline !== undefined && landline !== null && landline !== '') {
      if (!isValidLandline(landline)) {
        throw new BizError(10002, '门店固定电话格式错误');
      }
    }

    const photos: Array<[string, string | undefined, string]> = [
      ['storePhoto', storePhoto, '门店照片'],
      ['frontPhoto', frontPhoto, '前台照片'],
      ['environmentPhoto', environmentPhoto, '店内环境照片'],
    ];
    for (const [, url, label] of photos) {
      if (url !== undefined && url !== null && url !== '') {
        if (!isValidImageUrl(url)) {
          throw new BizError(10002, `${label}地址不合法`);
        }
      }
    }
  }

  /**
   * 校验省市区编码
   * 规则: 省 level=1, 市 level=2 且 parentCode=省编码, 区县 level=3 且 parentCode=市编码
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
   * 年费到期时间 = 开店日(UTC+8) + 1年 + 1天 00:00:00
   * 例: 2026-12-08 开店 → '2027-12-09 00:00:00'
   */
  private calcAnnualExpiry(): Date {
    const cst = new Date(Date.now() + CST_OFFSET_MS);
    return makeCstDate(cst.getUTCFullYear() + 1, cst.getUTCMonth(), cst.getUTCDate() + 1);
  }

  /**
   * 代理商/超管开店 (单店模型: 直接创建门店 + 门店老板 + 代理商归属关系)
   */
  public async openStore(params: OpenStoreParams): Promise<OpenStoreResult> {
    const { storeName, landline, storePhoto, frontPhoto, environmentPhoto, phone, password, provinceCode, cityCode, districtCode, address, contactName, contactPhone, operatorId, operatorType } = params;
    const finalStoreName = storeName.trim();

    // 校验手机号格式
    if (!isValidPhone(phone)) {
      throw new BizError(20001, '手机号格式错误');
    }

    // 校验联系人: 姓名必填 + 长度 + 手机号格式 (不传则默认取门店老板手机号)
    const finalContactName = typeof contactName === 'string' ? contactName.trim() : '';
    if (!finalContactName) {
      throw new BizError(10001, '联系人姓名不能为空');
    }
    if (finalContactName.length > 64) {
      throw new BizError(10002, '联系人姓名长度不能超过64');
    }
    const finalContactPhone = typeof contactPhone === 'string' && contactPhone.trim() ? contactPhone.trim() : phone;
    if (!isValidPhone(finalContactPhone)) {
      throw new BizError(20001, '联系人手机号格式错误');
    }

    // 校验门店固定电话与照片
    this.validateStoreContactFields({ landline, storePhoto, frontPhoto, environmentPhoto });

    // 校验行政区划编码
    await this.validateRegionCodes(provinceCode, cityCode, districtCode);

    // 校验手机号是否已被其他门店管理员占用
    const exists = await MerchantAdmin.findOne({ where: { phone } });
    if (exists) {
      throw new BizError(10006, '该手机号已注册为门店管理员');
    }

    // 校验手机号是否已被平台账号占用
    const sysExists = await SysUser.findOne({ where: { phone } });
    if (sysExists) {
      throw new BizError(10006, '该手机号已注册为平台账号');
    }

    return sequelize.transaction(async (t) => {
      // 1. 创建门店 (唯一经营主体, 吸收原 merchant 归属/联系人/状态字段)
      const store = await Store.create(
        {
          storeNo: genNo(NO_PREFIX.STORE),
          storeName: finalStoreName,
          contactName: finalContactName,
          contactPhone: finalContactPhone,
          ownerType: operatorType,
          ownerId: operatorId,
          landline,
          provinceCode,
          cityCode,
          districtCode,
          address,
          storePhoto,
          frontPhoto,
          environmentPhoto,
          status: STORE_STATUS.PENDING_PAYMENT, // 新建门店默认待缴费, 缴费后转为营业
          expiresAt: this.calcAnnualExpiry(),
          createdBy: operatorId,
        },
        { transaction: t }
      );

      // 2. 创建门店老板 (is_owner=1, store_id=store.id)
      const salt = bcrypt.genSaltSync(10);
      const hash = bcrypt.hashSync(password, salt);
      const admin = await MerchantAdmin.create(
        {
          adminNo: genNo(NO_PREFIX.ADMIN),
          storeId: store.id,
          phone,
          passwordHash: hash,
          realName: finalStoreName,
          isOwner: 1,
          status: 1,
          mustChangePwd: 0,
          createdBy: operatorId,
          createdByType: 1,
        },
        { transaction: t }
      );

      // 3. 代理商归属关系 (仅代理商开店时)
      if (operatorType === 2) {
        await MerchantSalesperson.create(
          {
            storeId: store.id,
            salespersonId: operatorId,
            relationType: 1,
            status: 1,
          },
          { transaction: t }
        );
      }

      // 4. 自动创建会员卡 (名称=门店名, 仅基础字段)
      await MemberCardService.createForMerchant(
        {
          storeId: store.id,
          cardName: finalStoreName,
          createdBy: operatorId,
          createdByType: 1, // 开店操作者为平台侧 (超管/代理商)
        },
        t
      );

      return {
        storeId: store.id,
        adminId: admin.id,
        expiresAt: store.expiresAt,
      };
    });
  }

  /**
   * 门店列表 (平台侧, 按数据权限过滤)
   * 单店模型: 直接查 store, 无门店/门店/门店层级
   */
  public async getMerchantList(params: {
    principalId: number;
    principalType: string;
    storeId: number;
    page: number;
    pageSize: number;
    keyword?: string;
    status?: number;
    ownerType?: number;
    ownerId?: number;
  }) {
    const { principalId, principalType, storeId, keyword, status, ownerType, ownerId } = params;

    const page = Math.max(1, params.page || 1);
    const pageSize = Math.min(100, Math.max(1, params.pageSize || 20));

    if (status !== undefined && !STORE_STATUS_LIST.includes(status)) {
      throw new BizError(10002, '门店状态不合法');
    }
    if (ownerType !== undefined && ![1, 2].includes(ownerType)) {
      throw new BizError(10002, '归属者类型不合法');
    }

    const andConds: any[] = [{ deletedAt: null as any }];

    // 数据权限
    if (principalType === 'SUPER_ADMIN') {
      // 全部门店, 不加条件
    } else if (principalType === 'SALESPERSON') {
      // 代理商: 自身拓展关系 + 直接归属
      const relations = await MerchantSalesperson.findAll({
        where: { salespersonId: principalId, status: 1 },
        attributes: ['storeId'],
        raw: true,
      });
      const owned = await Store.findAll({
        where: { ownerType: 2, ownerId: principalId, deletedAt: null as any },
        attributes: ['id'],
        raw: true,
      });
      const ids = [...new Set([...relations.map((r) => r.storeId), ...owned.map((m) => m.id)])];
      andConds.push({ id: ids.length > 0 ? { [Op.in]: ids } : { [Op.in]: [0] } });
    } else {
      // 门店管理员: 仅本门店
      andConds.push({ id: storeId > 0 ? storeId : 0 });
    }

    if (status !== undefined) {
      andConds.push({ status });
    }
    if (ownerType !== undefined) {
      andConds.push({ ownerType });
    }
    if (ownerId !== undefined) {
      andConds.push({ ownerId });
    }

    // 关键字: 门店名/门店编号/联系电话/门店管理员手机号
    if (keyword) {
      const kw = `%${keyword}%`;
      const adminHits = await MerchantAdmin.findAll({
        where: { phone: { [Op.like]: kw } },
        attributes: ['storeId'],
        raw: true,
      });
      const kwStoreIds = [...new Set(adminHits.map((r) => r.storeId))];
      const orConds: any[] = [
        { storeName: { [Op.like]: kw } },
        { storeNo: { [Op.like]: kw } },
        { contactPhone: { [Op.like]: kw } },
      ];
      if (kwStoreIds.length > 0) {
        orConds.push({ id: { [Op.in]: kwStoreIds } });
      }
      andConds.push({ [Op.or]: orConds });
    }

    const where = { [Op.and]: andConds };

    const { count, rows } = await Store.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });

    // 行政区划编码 → 名称
    const regionCodes = [...new Set(rows.flatMap((s) => [s.provinceCode, s.cityCode, s.districtCode].filter(Boolean) as string[]))];
    const regions = regionCodes.length
      ? await Region.findAll({ where: { code: { [Op.in]: regionCodes } }, attributes: ['code', 'name'], raw: true })
      : [];
    const regionNameMap = new Map<string, string>(regions.map((r) => [r.code, r.name]));

    // 归属代理商姓名
    const salespersonIds = [...new Set(rows.filter((m) => m.ownerType === 2).map((m) => m.ownerId))];
    const salespersons = salespersonIds.length
      ? await SysUser.findAll({ where: { id: { [Op.in]: salespersonIds } }, attributes: ['id', 'realName'], raw: true })
      : [];
    const salespersonNameMap = new Map<number, string>(salespersons.map((u) => [u.id, u.realName]));

    const OWNER_TYPE_NAME: Record<number, string> = { 1: '超管', 2: '代理商' };

    const list = rows.map((m) => ({
      storeId: m.id,
      storeNo: m.storeNo,
      storeName: m.storeName,
      contactName: m.contactName,
      contactPhone: m.contactPhone,
      status: m.status,
      statusName: STORE_STATUS_NAME[m.status] || '',
      provinceCode: m.provinceCode,
      cityCode: m.cityCode,
      districtCode: m.districtCode,
      provinceName: regionNameMap.get(m.provinceCode) || '',
      cityName: regionNameMap.get(m.cityCode) || '',
      districtName: regionNameMap.get(m.districtCode) || '',
      address: m.address,
      storePhoto: m.storePhoto,
      frontPhoto: m.frontPhoto,
      environmentPhoto: m.environmentPhoto,
      expiresAt: m.expiresAt || null,
      ownerType: m.ownerType,
      ownerTypeName: OWNER_TYPE_NAME[m.ownerType] || '',
      salespersonName: m.ownerType === 2 ? salespersonNameMap.get(m.ownerId) || null : null,
      createdAt: m.createdAt,
    }));

    return {
      list,
      total: count,
      page,
      pageSize,
    };
  }

  /**
   * 校验门店老板登录手机号变更
   * - 手机号格式严格校验
   * - 与当前手机号一致时视为未变更, 返回 null (不重置密码)
   * - 与 merchant_admin / sys_user 已有手机号冲突时报 10006
   */
  private async prepareOwnerPhoneChange(storeId: number, phone: string) {
    if (!isValidPhone(phone)) {
      throw new BizError(20001, '手机号格式错误');
    }

    const owner = await MerchantAdmin.findOne({ where: { storeId, isOwner: 1 } });
    if (!owner) {
      throw new BizError(30006, '门店老板账号不存在');
    }

    if (owner.phone === phone) return null;

    const adminDup = await MerchantAdmin.count({ where: { phone, id: { [Op.ne]: owner.id } } });
    if (adminDup > 0) {
      throw new BizError(10006, '该手机号已注册为门店管理员');
    }
    const sysDup = await SysUser.count({ where: { phone } });
    if (sysDup > 0) {
      throw new BizError(10006, '该手机号已注册为平台账号');
    }

    return { owner, phone };
  }

  /**
   * 编辑门店信息 (合并接口, 仅超级管理员)
   * 可编辑: 门店名 / 联系人姓名 / 联系人电话 / 登录手机号 / 省市区 / 地址 / 固定电话 / 三张照片
   */
  public async updateStoreInfo(storeId: number, payload: UpdateStoreParams, operator: OperatorContext) {
    if (!Number.isInteger(storeId) || storeId <= 0) {
      throw new BizError(10002, '门店ID不合法');
    }

    const store = await Store.findOne({ where: { id: storeId, deletedAt: null as any } });
    if (!store) {
      throw new BizError(30005, '门店不存在');
    }

    if (operator.principalType !== 'SUPER_ADMIN') {
      throw new BizError(10003, '仅超级管理员可编辑门店');
    }

    const updates: any = {};
    const { storeName, address, provinceCode, cityCode, districtCode, phone, contactName, contactPhone } = payload;

    if (storeName !== undefined) {
      if (typeof storeName !== 'string' || !storeName.trim()) {
        throw new BizError(10002, '门店名称不能为空');
      }
      const name = storeName.trim();
      if (name.length > 128) {
        throw new BizError(10002, '门店名称长度不能超过128');
      }
      updates.storeName = name;
    }

    if (contactName !== undefined) {
      if (contactName !== null && typeof contactName !== 'string') {
        throw new BizError(10002, '联系人姓名格式错误');
      }
      if (typeof contactName === 'string' && contactName.length > 64) {
        throw new BizError(10002, '联系人姓名长度不能超过64');
      }
      updates.contactName = typeof contactName === 'string' ? (contactName.trim() || null) : null;
    }

    if (contactPhone !== undefined) {
      if (contactPhone === null || contactPhone === '') {
        updates.contactPhone = null;
      } else {
        if (!isValidPhone(contactPhone)) {
          throw new BizError(20001, '联系人手机号格式错误');
        }
        updates.contactPhone = contactPhone;
      }
    }

    if (address !== undefined) {
      if (address !== null && typeof address !== 'string') {
        throw new BizError(10002, '详细地址格式错误');
      }
      if (typeof address === 'string' && address.length > 255) {
        throw new BizError(10002, '详细地址长度不能超过255');
      }
      updates.address = typeof address === 'string' ? (address.trim() || null) : null;
    }

    // 固定电话与照片: 未传不处理, 传空字符串或 null 视为清空
    this.validateStoreContactFields(payload as StoreContactFields);
    const contactKeys = ['landline', 'storePhoto', 'frontPhoto', 'environmentPhoto'] as const;
    for (const key of contactKeys) {
      if (payload[key] !== undefined) {
        const v = payload[key];
        updates[key] = typeof v === 'string' ? (v.trim() || null) : null;
      }
    }

    // 省市区: 要么都不传, 要么三个一起传
    const regionProvided = [provinceCode, cityCode, districtCode].some((v) => v !== undefined);
    if (regionProvided) {
      if (!provinceCode || !cityCode || !districtCode) {
        throw new BizError(10002, '省市区编码需同时传入');
      }
      await this.validateRegionCodes(provinceCode, cityCode, districtCode);
      updates.provinceCode = provinceCode;
      updates.cityCode = cityCode;
      updates.districtCode = districtCode;
    }

    // 登录手机号: 变更后重置密码为 123456 (接口仅超管可调用)
    let phoneChange: Awaited<ReturnType<MerchantService['prepareOwnerPhoneChange']>> = null;
    if (phone !== undefined) {
      if (typeof phone !== 'string') {
        throw new BizError(20001, '手机号格式错误');
      }
      phoneChange = await this.prepareOwnerPhoneChange(storeId, phone.trim());
    }

    if (!Object.keys(updates).length && !phoneChange) {
      throw new BizError(10002, '没有需要更新的内容');
    }

    await sequelize.transaction(async (transaction) => {
      if (Object.keys(updates).length) {
        await store.update(updates, { transaction });
      }
      if (phoneChange) {
        const salt = bcrypt.genSaltSync(10);
        await phoneChange.owner.update(
          {
            phone: phoneChange.phone,
            passwordHash: bcrypt.hashSync(DEFAULT_OWNER_PASSWORD, salt),
            mustChangePwd: 1,
          },
          { transaction }
        );
      }
    });

    const ownerAdmin = await MerchantAdmin.findOne({
      where: { storeId: store.id, isOwner: 1 },
      attributes: ['phone'],
    });

    return {
      storeId: store.id,
      storeNo: store.storeNo,
      storeName: store.storeName,
      phone: ownerAdmin?.phone || null,
      contactName: store.contactName,
      contactPhone: store.contactPhone,
      landline: store.landline,
      provinceCode: store.provinceCode,
      cityCode: store.cityCode,
      districtCode: store.districtCode,
      address: store.address,
      storePhoto: store.storePhoto,
      frontPhoto: store.frontPhoto,
      environmentPhoto: store.environmentPhoto,
      status: store.status,
      expiresAt: store.expiresAt || null,
    };
  }

  /**
   * 门店缴费/续费 (仅超级管理员)
   * ------------------------------------------------------------------
   * - 未过期: 从原到期日顺延一年 (再 +1 天, 与开店口径一致)
   * - 已过期 / 待缴费: 从当前时间起算一年 (+1 天)
   * - 缴费成功后将门店状态置为「营业(1)」
   * - 「禁用(2)」门店不允许缴费, 需先解除禁用
   */
  public async payStoreFee(storeId: number, operator: OperatorContext) {
    if (!Number.isInteger(storeId) || storeId <= 0) {
      throw new BizError(10002, '门店ID不合法');
    }
    if (operator.principalType !== 'SUPER_ADMIN') {
      throw new BizError(10003, '仅超级管理员可操作门店缴费');
    }

    const store = await Store.findOne({ where: { id: storeId, deletedAt: null as any } });
    if (!store) {
      throw new BizError(30005, '门店不存在');
    }
    if (store.status === STORE_STATUS.DISABLED) {
      throw new BizError(10003, '门店已被禁用, 请先解除禁用再缴费');
    }

    const now = new Date();
    const base = store.expiresAt && store.expiresAt.getTime() > now.getTime() ? store.expiresAt : now;
    const cst = new Date(base.getTime() + CST_OFFSET_MS);
    const newExpiry = makeCstDate(cst.getUTCFullYear() + 1, cst.getUTCMonth(), cst.getUTCDate() + 1);

    await store.update({
      expiresAt: newExpiry,
      status: STORE_STATUS.OPEN,
    });

    return {
      storeId: store.id,
      storeName: store.storeName,
      status: store.status,
      statusName: STORE_STATUS_NAME[store.status] || '',
      expiresAt: store.expiresAt,
    };
  }

  /**
   * 修改门店状态 (仅超级管理员)
   * ------------------------------------------------------------------
   * 仅允许手工设置「禁用(2)」与解除禁用:
   * - status=2: 直接置为禁用
   * - status=1: 解除禁用, 按到期时间自动判定为 营业(1) / 即将到期(4) / 暂停使用(5)
   * 待缴费(3)、即将到期(4)、暂停使用(5) 由系统流转, 不允许手工设置
   */
  public async updateStoreStatus(storeId: number, status: number, operator: OperatorContext) {
    if (!Number.isInteger(storeId) || storeId <= 0) {
      throw new BizError(10002, '门店ID不合法');
    }
    if (operator.principalType !== 'SUPER_ADMIN') {
      throw new BizError(10003, '仅超级管理员可修改门店状态');
    }
    if (![STORE_STATUS.OPEN, STORE_STATUS.DISABLED].includes(status as 1 | 2)) {
      throw new BizError(10002, '仅支持设置为 1营业 或 2禁用');
    }

    const store = await Store.findOne({ where: { id: storeId, deletedAt: null as any } });
    if (!store) {
      throw new BizError(30005, '门店不存在');
    }

    if (status === STORE_STATUS.DISABLED) {
      if (store.status === STORE_STATUS.DISABLED) {
        throw new BizError(10002, '门店已是禁用状态');
      }
      await store.update({ status: STORE_STATUS.DISABLED });
    } else {
      if (store.status !== STORE_STATUS.DISABLED) {
        throw new BizError(10002, '门店当前未处于禁用状态');
      }
      // 解除禁用: 按到期时间重新判定
      await store.update({ status: this.resolveStatusByExpiry(store.expiresAt) });
    }

    return {
      storeId: store.id,
      storeName: store.storeName,
      status: store.status,
      statusName: STORE_STATUS_NAME[store.status] || '',
      expiresAt: store.expiresAt || null,
    };
  }

  /**
   * 根据到期时间推算应处状态 (不含禁用/待缴费)
   * - 已过期 → 5 暂停使用
   * - 30 天内到期 → 4 即将到期
   * - 其余 → 1 营业
   */
  public resolveStatusByExpiry(expiresAt?: Date | null): number {
    if (!expiresAt) return STORE_STATUS.OPEN;
    const now = Date.now();
    const expiry = new Date(expiresAt).getTime();
    if (expiry <= now) return STORE_STATUS.SUSPENDED;
    if (expiry - now <= STORE_EXPIRING_DAYS * 24 * 3600 * 1000) return STORE_STATUS.EXPIRING;
    return STORE_STATUS.OPEN;
  }

  /**
   * C端: 根据门店ID查询门店信息 + 当前用户在本门店的余额/优惠券
   * 余额域表未落地, 余额相关字段暂返回 0
   */
  public async appStoreMerchantInfo(
    storeId: number,
    userId?: number,
    query: { status?: number; page?: number; pageSize?: number } = {}
  ) {
    if (!Number.isInteger(storeId) || storeId <= 0) {
      throw new BizError(10002, '门店ID不合法');
    }

    const store = await Store.findOne({
      where: { id: storeId, deletedAt: { [Op.is]: null } } as any,
    });
    if (!store) throw new BizError(30005, '门店不存在');

    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 10));

    let couponTotal = 0;
    let unusedCouponCount = 0;
    let couponList: any[] = [];

    if (userId) {
      // 惰性过期: 本人在本门店未使用且已过期的券置为已过期
      await MemberCoupon.update(
        { status: 3, version: sequelize.literal('version + 1') } as any,
        { where: { userId, storeId: store.id, status: 1, validEndAt: { [Op.lt]: new Date() } } }
      );

      const where: Record<string, any> = { userId, storeId: store.id };
      if (query.status) where.status = Number(query.status);

      const { rows, count } = await MemberCoupon.findAndCountAll({
        where,
        order: [['id', 'DESC']],
        limit: pageSize,
        offset: (page - 1) * pageSize,
      });
      couponTotal = count;
      unusedCouponCount = await MemberCoupon.count({
        where: { userId, storeId: store.id, status: 1 },
      });

      const now = Date.now();
      couponList = rows.map((mc) => ({
        userCouponId: mc.id,
        userCouponNo: mc.userCouponNo,
        couponId: mc.couponId,
        couponName: mc.couponName,
        couponType: mc.couponType,
        couponTypeName: COUPON_TYPE_NAME[mc.couponType] || '',
        faceValue: mc.faceValue,
        discountRate: mc.discountRate,
        maxDiscount: mc.maxDiscount,
        thresholdAmount: mc.thresholdAmount,
        scopeType: mc.scopeType,
        scopeTypeName: SCOPE_TYPE_NAME[mc.scopeType] || '',
        validStartAt: mc.validStartAt,
        validEndAt: mc.validEndAt,
        validDesc:
          mc.status === 1
            ? `剩余 ${Math.max(0, Math.ceil((mc.validEndAt.getTime() - now) / 86400_000))} 天`
            : USER_COUPON_STATUS_NAME[mc.status] || '',
        status: mc.status,
        statusName: USER_COUPON_STATUS_NAME[mc.status] || '',
        receivedAt: mc.receivedAt,
        usable: mc.status === 1 && mc.validStartAt.getTime() <= now && mc.validEndAt.getTime() > now,
      }));
    }

    return {
      store: {
        storeId: store.id,
        storeNo: store.storeNo,
        storeName: store.storeName,
        landline: store.landline || '',
        provinceCode: store.provinceCode,
        cityCode: store.cityCode,
        districtCode: store.districtCode,
        address: store.address || '',
        storePhoto: store.storePhoto || '',
        frontPhoto: store.frontPhoto || '',
        environmentPhoto: store.environmentPhoto || '',
        status: store.status,
      },
      balance: {
        // 余额域表未落地, 暂返回 0
        totalBalance: 0,
        frozenAmount: 0,
        availableBalance: 0,
      },
      coupon: {
        total: couponTotal,
        unusedCount: unusedCouponCount,
        page,
        pageSize,
        list: couponList,
      },
    };
  }
}

export default new MerchantService();
