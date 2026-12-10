import { Op, Transaction } from 'sequelize';
import crypto from 'crypto';
import sequelize from '@/db';
import Coupon from '@/models/Coupon';
import CouponProduct from '@/models/CouponProduct';
import MemberCoupon from '@/models/MemberCoupon';
import CouponUseRecord from '@/models/CouponUseRecord';
import VerifyCode from '@/models/VerifyCode';
import Product from '@/models/Product';
import Store from '@/models/Store';
import AppUser from '@/models/AppUser';
import MerchantSalesperson from '@/models/MerchantSalesperson';
import MemberCardService from '@/services/MemberCardService';
import { genNo, NO_PREFIX } from '@/utils/genNo';
import { parseDateTime, parseRequiredDateTime } from '@/utils/datetime';
import { BizError } from '@/utils/error';
import { isValidPhone } from '@/utils/validate';
import { JwtPayload } from '@/middlewares/auth';
import { STORE_ACTIVE_STATUSES, isStoreActive, STORE_STATUS_BLOCK_MESSAGE } from '@/constants/storeStatus';

const VERIFY_CODE_TTL_SECONDS = 120;
const QR_BASE_URL = process.env.VERIFY_QR_BASE_URL || 'https://app.example.com/coupon/verify?code=';

export const COUPON_TYPE_NAME: Record<number, string> = { 1: '满减券', 2: '折扣券', 3: '兑换券' };
export const SCOPE_TYPE_NAME: Record<number, string> = { 2: '仅本门店', 3: '指定门店' };
const TEMPLATE_STATUS_NAME: Record<number, string> = { 1: '启用', 2: '停用', 3: '已删除' };
export const USER_COUPON_STATUS_NAME: Record<number, string> = { 1: '未使用', 2: '已使用', 3: '已过期', 4: '已作废' };

export interface CouponBody {
  couponName?: string;
  couponType?: number;
  faceValue?: number;
  discountRate?: number;
  maxDiscount?: number;
  thresholdAmount?: number;
  scopeType?: number;
  scopeStoreId?: number;
  applyScope?: number;
  productIds?: number[];
  issueType?: number;
  totalCount?: number;
  perUserLimit?: number;
  validType?: number;
  validStartAt?: string | Date;
  validEndAt?: string | Date;
  validDays?: number;
  startAt?: string | Date;
  endAt?: string | Date | null;
  description?: string;
  storeId?: number; // 平台账号创建时必传
}

class CouponService {
  /**
   * 创建优惠券
   * 事务: 校验 → INSERT coupon → INSERT coupon_product(applyScope=2)
   */
  public async create(user: JwtPayload, body: CouponBody) {
    this.assertManageRole(user);

    if (!body.couponName || !body.couponName.trim()) throw new BizError(10002, '券名称不能为空');
    if (body.couponName.length > 128) throw new BizError(10002, '券名称不能超过128字');

    const couponType = Number(body.couponType);
    if (![1, 2, 3].includes(couponType)) throw new BizError(10002, '券类型不合法');

    const faceValue = Number(body.faceValue) || 0;
    const discountRate = Number(body.discountRate) || 10000;
    const maxDiscount = Number(body.maxDiscount) || 0;
    const thresholdAmount = Number(body.thresholdAmount) || 0;
    const applyScope = body.applyScope ?? 1;

    // 类型必填校验
    if (couponType === 1 && faceValue <= 0) throw new BizError(10002, '满减券面额必须大于0');
    if (couponType === 2 && (discountRate <= 0 || discountRate >= 10000)) {
      throw new BizError(10002, '折扣券折扣率必须在1-9999之间');
    }
    if (couponType === 3 && faceValue <= 0) throw new BizError(10002, '兑换券面额必须大于0');
    if (couponType === 3 && applyScope !== 2) throw new BizError(10002, '兑换券必须指定适用项目');
    if (thresholdAmount < 0 || maxDiscount < 0) throw new BizError(10002, '金额参数不合法');
    if (![1, 2].includes(applyScope)) throw new BizError(10002, '适用项目范围不合法');

    const storeId = await this.resolveStoreId(user, body.storeId);
    await MemberCardService.assertExists(storeId, '优惠券活动');

    // 适用范围: 门店管理员强制仅本店, 忽略客户端传参
    let scopeType = body.scopeType ?? 2;
    if (scopeType === 1) scopeType = 2; // 兼容旧前端入参
    let scopeStoreId = body.scopeStoreId ?? 0;
    if (user.principalType === 'MERCHANT_ADMIN' && user.storeId > 0) {
      scopeType = 2;
      scopeStoreId = 0;
    }
    if (![2, 3].includes(scopeType)) throw new BizError(10002, '适用范围不合法');
    if (scopeType === 3) {
      if (!scopeStoreId) throw new BizError(10002, '请指定适用门店');
      const store = await Store.findOne({ where: { id: scopeStoreId, status: { [Op.in]: STORE_ACTIVE_STATUSES } } });
      if (!store) throw new BizError(30005, '门店不存在');
      if (store.id !== storeId) throw new BizError(10003, '适用门店必须为当前门店');
    } else {
      scopeStoreId = 0;
    }

    // 指定项目校验: 属于本商户且未删除
    const productIds = [...new Set((body.productIds || []).map(Number).filter(Boolean))];
    if (applyScope === 2) {
      if (productIds.length < 1) throw new BizError(10002, '指定项目券必须选择项目');
      const cnt = await Product.count({
        where: { id: { [Op.in]: productIds }, storeId, status: { [Op.ne]: 3 } },
      });
      if (cnt !== productIds.length) throw new BizError(70001, '指定项目不存在或不属于本商户');
    }

    // 有效期校验
    const validType = Number(body.validType);
    if (![1, 2].includes(validType)) throw new BizError(10002, '有效期类型不合法');
    let validStartAt: Date | null = null;
    let validEndAt: Date | null = null;
    let validDays: number | null = null;
    if (validType === 1) {
      if (!body.validStartAt || !body.validEndAt) throw new BizError(10002, '固定有效期必须填写起止时间');
      validStartAt = parseRequiredDateTime(body.validStartAt, '有效期开始时间');
      validEndAt = parseRequiredDateTime(body.validEndAt, '有效期结束时间');
      if (validStartAt >= validEndAt) {
        throw new BizError(10002, '有效期起止时间不合法');
      }
    } else {
      validDays = Number(body.validDays);
      if (!validDays || validDays <= 0) throw new BizError(10002, '领取后有效天数必须大于0');
    }

    const issueType = body.issueType ?? 1;
    if (![1, 2].includes(issueType)) throw new BizError(10002, '发放方式不合法');
    const totalCount = body.totalCount ?? -1;
    if (totalCount < -1 || totalCount === 0) throw new BizError(10002, '发行总量不合法');
    const perUserLimit = body.perUserLimit ?? 1;
    if (perUserLimit < 0) throw new BizError(10002, '每人限领不合法');

    return sequelize.transaction(async (t) => {
      const coupon = await Coupon.create(
        {
          couponNo: genNo(NO_PREFIX.COUPON),
          storeId,
          scopeType,
          scopeStoreId,
          couponName: body.couponName!.trim(),
          couponType,
          faceValue,
          discountRate: couponType === 2 ? discountRate : 10000,
          maxDiscount: couponType === 2 ? maxDiscount : 0,
          thresholdAmount,
          applyScope,
          issueType,
          totalCount,
          perUserLimit,
          validType,
          validStartAt,
          validEndAt,
          validDays,
          startAt: body.startAt ? new Date(body.startAt) : new Date(),
          endAt: parseDateTime(body.endAt),
          status: 1,
          description: body.description,
          createdBy: user.principalId,
          createdByType: user.principalType === 'MERCHANT_ADMIN' ? 2 : 1,
        },
        { transaction: t }
      );

      if (applyScope === 2) {
        await CouponProduct.bulkCreate(
          productIds.map((pid) => ({ couponId: coupon.id, productId: pid })),
          { transaction: t }
        );
      }

      return {
        couponId: coupon.id,
        couponNo: coupon.couponNo,
        couponName: coupon.couponName,
        couponType: coupon.couponType,
        faceValue: coupon.faceValue,
        thresholdAmount: coupon.thresholdAmount,
        scopeType: coupon.scopeType,
        scopeStoreId: coupon.scopeStoreId,
        validType: coupon.validType,
        validStartAt: coupon.validStartAt,
        validEndAt: coupon.validEndAt,
        validDays: coupon.validDays,
        status: coupon.status,
        createdAt: coupon.createdAt,
      };
    });
  }

  /**
   * 编辑优惠券
   * 可改: 名称/描述/结束时间/发行总量(只能调大)/每人限领
   * 不可改: 券类型/面额/折扣率/门槛/适用范围(已领券已快照)
   */
  public async update(user: JwtPayload, couponId: number, body: CouponBody) {
    this.assertManageRole(user);
    const coupon = await this.getAndCheckPermission(user, couponId);

    const patch: Record<string, any> = {};
    if (body.couponName !== undefined) {
      if (!body.couponName.trim()) throw new BizError(10002, '券名称不能为空');
      if (body.couponName.length > 128) throw new BizError(10002, '券名称不能超过128字');
      patch.couponName = body.couponName.trim();
    }
    if (body.description !== undefined) patch.description = body.description;
    if (body.endAt !== undefined) patch.endAt = parseDateTime(body.endAt);
    if (body.totalCount !== undefined) {
      const totalCount = Number(body.totalCount);
      if (totalCount < -1 || totalCount === 0) throw new BizError(10002, '发行总量不合法');
      if (coupon.totalCount !== -1 && totalCount !== -1 && totalCount < coupon.totalCount) {
        throw new BizError(10002, '发行总量只能调大');
      }
      patch.totalCount = totalCount;
    }
    if (body.perUserLimit !== undefined) {
      const perUserLimit = Number(body.perUserLimit);
      if (perUserLimit < 0) throw new BizError(10002, '每人限领不合法');
      patch.perUserLimit = perUserLimit;
    }

    if (Object.keys(patch).length > 0) {
      await coupon.update({ ...patch, version: sequelize.literal('version + 1') } as any);
    }
  }

  /**
   * 启用/停用 (停用后不可新领取, 已领取的券仍可用)
   */
  public async toggleStatus(user: JwtPayload, couponId: number, status: number, _reason?: string) {
    this.assertManageRole(user);
    if (![1, 2].includes(status)) throw new BizError(10002, '状态不合法');
    const coupon = await this.getAndCheckPermission(user, couponId);

    const [affected] = await Coupon.update(
      { status },
      { where: { id: coupon.id, status: { [Op.in]: [1, 2] } } }
    );
    if (affected === 0) throw new BizError(70004, '优惠券状态已变化, 请刷新');
  }

  /**
   * 删除优惠券 (软删除) - 仅 MERCHANT_OWNER / SUPER_ADMIN
   * 已领出的券不受影响
   */
  public async remove(user: JwtPayload, couponId: number) {
    const isOwner = user.principalType === 'MERCHANT_ADMIN' && user.isOwner === 1 && user.storeId === 0;
    if (user.principalType !== 'SUPER_ADMIN' && !isOwner) {
      throw new BizError(10003, '仅商户总管理员可删除优惠券');
    }
    const coupon = await this.getAndCheckPermission(user, couponId);
    if (coupon.status === 3) return;
    await coupon.update({ status: 3 });
  }

  /**
   * 券列表 (商户侧, 自动注入数据权限)
   */
  public async list(user: JwtPayload, query: {
    page?: number; pageSize?: number; status?: number; couponType?: number; scopeType?: number; keyword?: string; storeId?: number;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));

    const where: Record<string, any> = { status: { [Op.ne]: 3 } };
    if (query.status) where.status = query.status;
    if (query.couponType) where.couponType = query.couponType;
    if (query.scopeType) where.scopeType = query.scopeType;
    if (query.keyword) where.couponName = { [Op.like]: `%${query.keyword}%` };

    Object.assign(where, await this.scopeWhere(user));

    // 门店筛选: 仅返回在该门店可用的券 (仅本门店 2 / 指定该门店 3)
    const storeId = Number(query.storeId);
    if (Number.isInteger(storeId) && storeId > 0) {
      const store = await Store.findOne({
        where: { id: storeId, deletedAt: { [Op.is]: null } } as any,
        attributes: ['id'],
      });
      if (!store) throw new BizError(30005, '门店不存在');
      if (user.principalType === 'MERCHANT_ADMIN') {
        if (user.storeId > 0 && user.storeId !== storeId) throw new BizError(10003, '无权查看该门店的优惠券');
      }

      const scopeConds: any[] = [
        { scopeType: 2 },
        { [Op.and]: [{ scopeType: 3 }, { scopeStoreId: storeId }] },
      ];
      Object.assign(where, { [Op.and]: [{ [Op.or]: scopeConds }] });
    }

    const { rows, count } = await Coupon.findAndCountAll({
      where,
      order: [['sort', 'DESC'], ['id', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });

    return {
      total: count,
      page,
      pageSize,
      list: rows.map((c) => ({
        couponId: c.id,
        couponNo: c.couponNo,
        couponName: c.couponName,
        couponType: c.couponType,
        couponTypeName: COUPON_TYPE_NAME[c.couponType],
        faceValue: c.faceValue,
        faceValueDesc: this.faceValueDesc(c),
        thresholdAmount: c.thresholdAmount,
        thresholdDesc: c.thresholdAmount > 0 ? `满${(c.thresholdAmount / 100).toFixed(2)}元可用` : '无门槛',
        scopeType: c.scopeType,
        scopeTypeName: SCOPE_TYPE_NAME[c.scopeType],
        totalCount: c.totalCount,
        receivedCount: c.receivedCount,
        usedCount: c.usedCount,
        perUserLimit: c.perUserLimit,
        validType: c.validType,
        validStartAt: c.validStartAt,
        validEndAt: c.validEndAt,
        validDays: c.validDays,
        startAt: c.startAt,
        endAt: c.endAt,
        status: c.status,
        statusName: TEMPLATE_STATUS_NAME[c.status],
        createdAt: c.createdAt,
      })),
    };
  }

  /**
   * 券详情 (含适用项目)
   */
  public async detail(user: JwtPayload, couponId: number) {
    const coupon = await this.getAndCheckPermission(user, couponId);
    const productIds = await this.getCouponProductIds(coupon.id);
    return {
      couponId: coupon.id,
      couponNo: coupon.couponNo,
      storeId: coupon.storeId,
      couponName: coupon.couponName,
      couponType: coupon.couponType,
      couponTypeName: COUPON_TYPE_NAME[coupon.couponType],
      faceValue: coupon.faceValue,
      discountRate: coupon.discountRate,
      maxDiscount: coupon.maxDiscount,
      thresholdAmount: coupon.thresholdAmount,
      scopeType: coupon.scopeType,
      scopeTypeName: SCOPE_TYPE_NAME[coupon.scopeType],
      scopeStoreId: coupon.scopeStoreId,
      applyScope: coupon.applyScope,
      productIds,
      issueType: coupon.issueType,
      totalCount: coupon.totalCount,
      receivedCount: coupon.receivedCount,
      usedCount: coupon.usedCount,
      perUserLimit: coupon.perUserLimit,
      validType: coupon.validType,
      validStartAt: coupon.validStartAt,
      validEndAt: coupon.validEndAt,
      validDays: coupon.validDays,
      startAt: coupon.startAt,
      endAt: coupon.endAt,
      status: coupon.status,
      statusName: TEMPLATE_STATUS_NAME[coupon.status],
      description: coupon.description,
      createdAt: coupon.createdAt,
    };
  }

  /**
   * 后台发放优惠券 - MERCHANT_OWNER / MERCHANT_SUB_ADMIN / SUPER_ADMIN
   * 事务: 校验发行量 → received_count+N 原子更新 → 批量写用户券(快照)
   */
  public async grant(user: JwtPayload, couponId: number, body: {
    userPhones?: string[]; userIds?: number[]; grantCount?: number; source?: number;
  }) {
    const isOwner = user.principalType === 'MERCHANT_ADMIN' && user.isOwner === 1 && user.storeId === 0;
    const isSubAdmin = user.principalType === 'MERCHANT_ADMIN' && user.isOwner === 0 && user.storeId === 0;
    if (user.principalType !== 'SUPER_ADMIN' && !isOwner && !isSubAdmin) {
      throw new BizError(10003, '仅商户总管理员/子管理员可发放优惠券');
    }

    const coupon = await this.getAndCheckPermission(user, couponId);
    if (coupon.status !== 1) throw new BizError(70013, '优惠券已停用或已删除, 不可发放');

    const grantCount = Math.max(1, Number(body.grantCount) || 1);
    const source = body.source === 3 ? 3 : 2;

    // 解析目标用户
    const userIds = [...new Set((body.userIds || []).map(Number).filter(Boolean))];
    const phones = [...new Set((body.userPhones || []).map((p) => String(p).trim()).filter(Boolean))];
    if (phones.some((p) => !isValidPhone(p))) {
      throw new BizError(20001, '手机号格式错误');
    }
    if (userIds.length < 1 && phones.length < 1) throw new BizError(10002, '请指定发放用户');

    const users = await AppUser.findAll({
      where: { [Op.or]: [...(userIds.length ? [{ id: { [Op.in]: userIds } }] : []), ...(phones.length ? [{ phone: { [Op.in]: phones } }] : [])] },
      attributes: ['id', 'phone'],
    });
    if (users.length < 1) throw new BizError(10002, '未找到目标用户');

    // 限领过滤
    const grantList: AppUser[] = [];
    let skipped = 0;
    for (const u of users) {
      if (coupon.perUserLimit > 0) {
        const received = await MemberCoupon.count({ where: { couponId: coupon.id, userId: u.id } });
        if (received + grantCount > coupon.perUserLimit) {
          skipped += 1;
          continue;
        }
      }
      grantList.push(u);
    }
    if (grantList.length < 1) throw new BizError(70016, '所有用户均已超出限领张数');

    const totalNeed = grantList.length * grantCount;
    const applicableProductIds = await this.getCouponProductIds(coupon.id);
    const userCouponNos: string[] = [];

    await sequelize.transaction(async (t) => {
      // 发行量原子扣减 (防超发)
      const [affected] = await Coupon.update(
        { receivedCount: sequelize.literal(`received_count + ${totalNeed}`), version: sequelize.literal('version + 1') } as any,
        {
          where: {
            id: coupon.id,
            status: 1,
            [Op.or]: [{ totalCount: -1 }, sequelize.literal(`received_count + ${totalNeed} <= total_count`)],
          },
          transaction: t,
        }
      );
      if (affected === 0) throw new BizError(70017, '优惠券剩余数量不足');

      for (const u of grantList) {
        for (let i = 0; i < grantCount; i++) {
          const mc = await this.createUserCoupon(coupon, u.id, source, applicableProductIds, t);
          userCouponNos.push(mc.userCouponNo);
        }
      }
    });

    return { granted: grantList.length * grantCount, skipped, userCouponNos };
  }

  /**
   * 批量作废未使用券 - 仅 MERCHANT_OWNER
   * 只作废 status=1 的券, 已使用/已过期不处理
   */
  public async voidUnused(user: JwtPayload, couponId: number, _reason?: string) {
    const isOwner = user.principalType === 'MERCHANT_ADMIN' && user.isOwner === 1 && user.storeId === 0;
    if (!isOwner) throw new BizError(10003, '仅商户总管理员可批量作废');

    const coupon = await this.getAndCheckPermission(user, couponId);

    const [voided] = await MemberCoupon.update(
      { status: 4, version: sequelize.literal('version + 1') } as any,
      { where: { couponId: coupon.id, status: 1 } }
    );

    return { couponId: coupon.id, voidedCount: voided };
  }

  /**
   * 券统计 (领取/使用/过期/作废/抵扣总额 + 门店维度)
   */
  public async stat(user: JwtPayload, couponId: number) {
    const coupon = await this.getAndCheckPermission(user, couponId);

    const statusRows = await MemberCoupon.findAll({
      where: { couponId: coupon.id },
      attributes: ['status', [sequelize.fn('COUNT', sequelize.col('id')), 'cnt']],
      group: ['status'],
      raw: true,
    }) as unknown as { status: number; cnt: string }[];
    const statusMap = new Map(statusRows.map((r) => [Number(r.status), Number(r.cnt)]));

    // 门店管理员仅看本店统计
    const recordWhere: Record<string, any> = { couponId: coupon.id };
    if (user.principalType === 'MERCHANT_ADMIN' && user.storeId > 0) recordWhere.storeId = user.storeId;

    const storeRows = await CouponUseRecord.findAll({
      where: recordWhere,
      attributes: [
        'storeId',
        [sequelize.fn('COUNT', sequelize.col('id')), 'usedCount'],
        [sequelize.fn('SUM', sequelize.col('discount_amount')), 'discountAmount'],
      ],
      group: ['storeId'],
      raw: true,
    }) as unknown as { storeId: number; usedCount: string; discountAmount: string }[];

    const storeIds = storeRows.map((r) => r.storeId);
    const stores = storeIds.length
      ? await Store.findAll({ where: { id: { [Op.in]: storeIds } }, attributes: ['id', 'storeName'] })
      : [];
    const storeMap = new Map(stores.map((s) => [s.id, s]));

    const totalDiscount = storeRows.reduce((sum, r) => sum + Number(r.discountAmount || 0), 0);
    const issuedCount = [...statusMap.values()].reduce((a, b) => a + b, 0);
    const usedCount = statusMap.get(2) || 0;
    const expiredCount = statusMap.get(3) || 0;
    const voidedCount = statusMap.get(4) || 0;

    return {
      couponId: coupon.id,
      couponName: coupon.couponName,
      issuedCount,
      usedCount,
      expiredCount,
      voidedCount,
      remainUnused: statusMap.get(1) || 0,
      totalDiscount,
      storeStats: storeRows.map((r) => ({
        storeId: r.storeId,
        storeName: storeMap.get(r.storeId)?.storeName || '',
        usedCount: Number(r.usedCount),
        discountAmount: Number(r.discountAmount || 0),
      })),
    };
  }

  /**
   * 商户侧: 本店/本商户用户券列表
   */
  public async memberCouponList(user: JwtPayload, query: {
    page?: number; pageSize?: number; status?: number; keyword?: string; couponId?: number;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));

    const where: Record<string | symbol, any> = {};
    if (query.status) where.status = query.status;
    if (query.couponId) where.couponId = query.couponId;

    // 数据权限
    if (user.principalType === 'MERCHANT_ADMIN') {
      where.storeId = user.storeId;
      if (user.storeId > 0) {
        // 门店管理员仅看本店范围内可用券 (仅本门店 2 / 指定本店 3)
        const orConds: any[] = [
          { scopeType: 2 },
          { [Op.and]: [{ scopeType: 3 }, { scopeStoreId: user.storeId }] },
        ];
        where[Op.or] = orConds;
      }
    } else if (user.principalType === 'SALESPERSON') {
      const rels = await MerchantSalesperson.findAll({
        where: { salespersonId: user.principalId, status: 1 },
        attributes: ['storeId'],
      });
      where.storeId = { [Op.in]: rels.map((r) => r.storeId) };
    }

    if (query.keyword) {
      const users = await AppUser.findAll({
        where: { phone: { [Op.like]: `%${query.keyword}%` } },
        attributes: ['id'],
      });
      where.userId = { [Op.in]: users.map((u) => u.id) };
    }

    const { rows, count } = await MemberCoupon.findAndCountAll({
      where,
      order: [['id', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });

    const uids = [...new Set(rows.map((r) => r.userId))];
    const users = uids.length ? await AppUser.findAll({ where: { id: { [Op.in]: uids } }, attributes: ['id', 'phone'] }) : [];
    const userMap = new Map(users.map((u) => [u.id, u.phone]));

    return {
      total: count,
      page,
      pageSize,
      list: rows.map((mc) => ({
        userCouponId: mc.id,
        userCouponNo: mc.userCouponNo,
        userId: mc.userId,
        userPhone: this.maskPhone(userMap.get(mc.userId)),
        couponId: mc.couponId,
        couponName: mc.couponName,
        couponType: mc.couponType,
        faceValue: mc.faceValue,
        thresholdAmount: mc.thresholdAmount,
        scopeType: mc.scopeType,
        scopeTypeName: SCOPE_TYPE_NAME[mc.scopeType],
        validStartAt: mc.validStartAt,
        validEndAt: mc.validEndAt,
        status: mc.status,
        statusName: USER_COUPON_STATUS_NAME[mc.status],
        receivedAt: mc.receivedAt,
      })),
    };
  }

  /**
   * 商户侧: 扫码核销优惠券
   * 事务: 凭证置已核销(幂等闸门) → 用户券条件更新(防重复核销) → 写核销记录 → 模板used_count+1
   * 红线: 只抵扣金额/兑换权益, 不产生任何资金流水
   */
  public async verify(user: JwtPayload, codeNo: string, opts: {
    storeId?: number; productId?: number; orderAmount?: number; remark?: string;
  }) {
    if (!codeNo) throw new BizError(70009, '核销码无效或已过期');

    // ---- 前置校验 ----
    const vc = await VerifyCode.findOne({ where: { codeNo } });
    if (!vc || vc.bizType !== 2) throw new BizError(70009, '核销码无效或已过期');
    if (vc.status !== 1) throw new BizError(70010, '核销码已被使用');
    if (vc.expireAt.getTime() < Date.now()) throw new BizError(70009, '核销码无效或已过期');

    if (user.principalType === 'MERCHANT_ADMIN' && vc.storeId !== user.storeId) {
      throw new BizError(70009, '核销码无效或已过期');
    }

    const verifyStoreId = await this.resolveVerifyStoreId(user, vc.storeId, opts.storeId);
    const store = await Store.findOne({ where: { id: verifyStoreId } });
    if (!store) throw new BizError(30005, '门店不存在或不属于本商户');
    if (!isStoreActive(store.status)) {
      throw new BizError(30006, STORE_STATUS_BLOCK_MESSAGE[store.status] || '门店状态异常, 无法核销');
    }

    const mc = await MemberCoupon.findByPk(vc.bizId);
    if (!mc || mc.storeId !== vc.storeId) throw new BizError(70009, '核销码无效或已过期');
    this.assertUserCouponUsable(mc);

    const headStoreId = mc.storeId;
    if (!this.isScopeAvailable(mc.scopeType, mc.scopeStoreId, verifyStoreId, headStoreId)) {
      throw new BizError(70019, '该优惠券不适用于当前门店');
    }

    // 项目适用范围校验
    const orderAmount = Math.max(0, Number(opts.orderAmount) || 0);
    let productId = Number(opts.productId) || 0;
    if (mc.applyScope === 2) {
      const ids = this.parseProductIds(mc.applicableProductIds);
      if (mc.couponType === 3 && !productId) throw new BizError(10002, '兑换券必须指定使用项目');
      if (productId && !ids.includes(productId)) {
        throw new BizError(70019, '该优惠券不适用于当前项目');
      }
      if (mc.couponType === 3 && productId) {
        const product = await Product.findByPk(productId, { attributes: ['id', 'status', 'storeId'] });
        if (!product || product.status === 3 || product.storeId !== mc.storeId) {
          throw new BizError(70019, '兑换项目已删除, 该券不可用');
        }
      }
      if (!productId && mc.couponType !== 3) productId = 0;
    } else {
      productId = productId || 0;
    }

    // 门槛校验
    if (mc.thresholdAmount > 0 && orderAmount < mc.thresholdAmount) {
      throw new BizError(70018, '未达到优惠券使用门槛');
    }

    const discountAmount = this.calcDiscount(mc, orderAmount);

    // ---- 核销事务 ----
    const recordNo = genNo('CR');
    await sequelize.transaction(async (t) => {
      // ① 凭证状态条件更新 (幂等闸门: 只有第一次能成功)
      const [vcAffected] = await VerifyCode.update(
        { status: 2, usedAt: new Date(), usedByAdminId: user.principalId },
        { where: { codeNo, status: 1, expireAt: { [Op.gt]: new Date() } }, transaction: t }
      );
      if (vcAffected === 0) throw new BizError(70010, '核销码已被使用');

      // ② 用户券置已使用 (条件更新防重复核销)
      const [mcAffected] = await MemberCoupon.update(
        {
          status: 2,
          usedAt: new Date(),
          usedStoreId: verifyStoreId,
          usedProductId: productId,
          version: sequelize.literal('version + 1'),
        } as any,
        { where: { id: mc.id, status: 1, validEndAt: { [Op.gt]: new Date() } }, transaction: t }
      );
      if (mcAffected === 0) throw new BizError(70005, '优惠券已使用或已过期');

      // ③ 写核销记录 (uk_user_coupon 保证一张券只核销一次)
      await CouponUseRecord.create(
        {
          recordNo,
          userCouponId: mc.id,
          userCouponNo: mc.userCouponNo,
          couponId: mc.couponId,
          userId: mc.userId,
          storeId: verifyStoreId,
          productId,
          useType: 2,
          orderAmount,
          discountAmount,
          operatorType: 2,
          operatorId: user.principalId,
          remark: opts.remark,
        },
        { transaction: t }
      );

      // ④ 模板使用计数 +1
      await Coupon.update(
        { usedCount: sequelize.literal('used_count + 1') },
        { where: { id: mc.couponId }, transaction: t }
      );
      // 红线: 不产生任何资金流水
    });

    const userInfo = await AppUser.findByPk(mc.userId, { attributes: ['phone'] });
    return {
      userCouponId: mc.id,
      userCouponNo: mc.userCouponNo,
      couponName: mc.couponName,
      userPhone: this.maskPhone(userInfo?.phone),
      orderAmount,
      discountAmount,
      payableAmount: Math.max(0, orderAmount - discountAmount),
      storeName: store.storeName,
      verifiedAt: new Date(),
      recordNo,
    };
  }

  // ---------- C 端 ----------

  /**
   * C端: 门店可领优惠券列表 (无需登录也可浏览)
   * userId 可选: 登录用户按已领数量计算 canReceive
   */
  public async storeCouponList(storeId: number, query: { page?: number; pageSize?: number }, userId?: number) {
    const store = await Store.findOne({ where: { id: storeId, status: { [Op.in]: STORE_ACTIVE_STATUSES } } });
    if (!store) throw new BizError(30005, '门店不存在或已停业');

    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 10));
    const now = new Date();

    const where: Record<string, any> = {
      storeId,
      status: 1,
      issueType: 1,
      startAt: { [Op.lte]: now },
      [Op.and]: [
        { [Op.or]: [{ endAt: null }, { endAt: { [Op.gt]: now } }] },
        { [Op.or]: [{ totalCount: -1 }, sequelize.literal('received_count < total_count')] },
        {
          [Op.or]: [
            { scopeType: 2 },
            { [Op.and]: [{ scopeType: 3 }, { scopeStoreId: storeId }] },
          ],
        },
      ],
    };

    const { rows, count } = await Coupon.findAndCountAll({
      where,
      order: [['sort', 'DESC'], ['id', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });

    // 登录用户已领数量
    let receivedMap = new Map<number, number>();
    if (userId && rows.length) {
      const receivedRows = await MemberCoupon.findAll({
        where: { userId, couponId: { [Op.in]: rows.map((c) => c.id) } },
        attributes: ['couponId', [sequelize.fn('COUNT', sequelize.col('id')), 'cnt']],
        group: ['couponId'],
        raw: true,
      }) as unknown as { couponId: number; cnt: string }[];
      receivedMap = new Map(receivedRows.map((r) => [Number(r.couponId), Number(r.cnt)]));
    }

    return {
      total: count,
      page,
      pageSize,
      list: rows.map((c) => {
        const received = receivedMap.get(c.id) || 0;
        return {
          couponId: c.id,
          couponName: c.couponName,
          couponType: c.couponType,
          couponTypeName: COUPON_TYPE_NAME[c.couponType],
          faceValue: c.faceValue,
          faceValueDesc: this.faceValueDesc(c),
          discountRate: c.discountRate,
          thresholdAmount: c.thresholdAmount,
          thresholdDesc: c.thresholdAmount > 0 ? `满${(c.thresholdAmount / 100).toFixed(2)}元可用` : '无门槛',
          validType: c.validType,
          validDesc: c.validType === 2 ? `领取后${c.validDays}天内有效` : `${c.validStartAt} 至 ${c.validEndAt}`,
          receivedCount: c.receivedCount,
          totalCount: c.totalCount,
          canReceive: userId ? (c.perUserLimit === 0 || received < c.perUserLimit) : true,
        };
      }),
    };
  }

  /**
   * C端: 领取优惠券
   * 事务: 原子扣减发行量(防超发) → 写用户券(全部快照)
   */
  public async receive(user: JwtPayload, couponId: number, storeId: number) {
    if (!storeId) throw new BizError(10002, '请指定领取门店');

    const coupon = await Coupon.findByPk(couponId);
    if (!coupon || coupon.status === 3) throw new BizError(70004, '优惠券不存在');
    if (coupon.status !== 1 || coupon.issueType !== 1) throw new BizError(70013, '优惠券不可领取');

    const now = new Date();
    if (coupon.startAt.getTime() > now.getTime()) throw new BizError(70020, '优惠券尚未开始领取');
    if (coupon.endAt && coupon.endAt.getTime() < now.getTime()) throw new BizError(70020, '优惠券领取已结束');

    const store = await Store.findOne({ where: { id: storeId, status: { [Op.in]: STORE_ACTIVE_STATUSES } } });
    if (!store) throw new BizError(30005, '门店不存在或不属于本商户');

    const headStoreId = coupon.storeId;
    if (!this.isScopeAvailable(coupon.scopeType, coupon.scopeStoreId, storeId, headStoreId)) {
      throw new BizError(70019, '该优惠券不适用于当前门店');
    }

    // 每人限领
    if (coupon.perUserLimit > 0) {
      const received = await MemberCoupon.count({ where: { couponId: coupon.id, userId: user.principalId } });
      if (received >= coupon.perUserLimit) throw new BizError(70016, '超出每人限领张数');
    }

    const applicableProductIds = await this.getCouponProductIds(coupon.id);

    return sequelize.transaction(async (t) => {
      // ① 原子扣减发行量 (防超发)
      const [affected] = await Coupon.update(
        { receivedCount: sequelize.literal('received_count + 1'), version: sequelize.literal('version + 1') } as any,
        {
          where: {
            id: coupon.id,
            status: 1,
            [Op.or]: [{ totalCount: -1 }, { receivedCount: { [Op.lt]: sequelize.col('total_count') } }],
          },
          transaction: t,
        }
      );
      if (affected === 0) throw new BizError(70017, '优惠券已领完');

      // ② 写用户券 (全部字段快照)
      const mc = await this.createUserCoupon(coupon, user.principalId, 1, applicableProductIds, t);

      return {
        userCouponId: mc.id,
        userCouponNo: mc.userCouponNo,
        couponName: mc.couponName,
        validStartAt: mc.validStartAt,
        validEndAt: mc.validEndAt,
      };
    });
  }

  /**
   * C端: 我的优惠券列表 (强制本人, 惰性过期处理)
   */
  public async myList(user: JwtPayload, query: { status?: number; page?: number; pageSize?: number }) {
    // 惰性过期: 本人未使用且已过期的置为已过期
    await MemberCoupon.update(
      { status: 3, version: sequelize.literal('version + 1') } as any,
      { where: { userId: user.principalId, status: 1, validEndAt: { [Op.lt]: new Date() } } }
    );

    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 10));

    const where: Record<string, any> = { userId: user.principalId };
    if (query.status) where.status = query.status;

    const { rows, count } = await MemberCoupon.findAndCountAll({
      where,
      order: [['id', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });

    const storeIds = [...new Set(rows.map((r) => r.storeId))];
    const stores = storeIds.length
      ? await Store.findAll({ where: { id: { [Op.in]: storeIds } }, attributes: ['id', 'storeName'] })
      : [];
    const storeMap = new Map(stores.map((s) => [s.id, s.storeName]));

    const now = Date.now();
    return {
      total: count,
      page,
      pageSize,
      list: rows.map((mc) => ({
        userCouponId: mc.id,
        userCouponNo: mc.userCouponNo,
        couponName: mc.couponName,
        couponType: mc.couponType,
        couponTypeName: COUPON_TYPE_NAME[mc.couponType],
        faceValue: mc.faceValue,
        discountRate: mc.discountRate,
        thresholdAmount: mc.thresholdAmount,
        storeName: storeMap.get(mc.storeId) || '',
        scopeType: mc.scopeType,
        scopeTypeName: SCOPE_TYPE_NAME[mc.scopeType],
        validStartAt: mc.validStartAt,
        validEndAt: mc.validEndAt,
        validDesc: mc.status === 1 ? `剩余 ${Math.max(0, Math.ceil((mc.validEndAt.getTime() - now) / 86400_000))} 天` : USER_COUPON_STATUS_NAME[mc.status],
        status: mc.status,
        statusName: USER_COUPON_STATUS_NAME[mc.status],
        usable: mc.status === 1 && mc.validStartAt.getTime() <= now && mc.validEndAt.getTime() > now,
      })),
    };
  }

  /**
   * C端: 我的券详情 (含使用说明/适用门店/关联项目)
   */
  public async myDetail(user: JwtPayload, userCouponId: number) {
    const mc = await this.getOwnedUserCoupon(user.principalId, userCouponId);

    const [store, coupon] = await Promise.all([
      Store.findByPk(mc.storeId, { attributes: ['id', 'storeName'] }),
      Coupon.findByPk(mc.couponId, { attributes: ['id', 'description'] }),
    ]);

    // 适用门店列表 (单店模型: 仅本店; scopeType=3 时为指定门店)
    const targetStoreId = mc.scopeType === 3 ? mc.scopeStoreId : mc.storeId;
    const stores = await Store.findAll({
      where: { id: targetStoreId, status: { [Op.in]: STORE_ACTIVE_STATUSES } },
      attributes: ['id', 'storeName', 'address'],
    });

    // 关联项目列表
    let products: { productId: number; productName: string }[] = [];
    if (mc.applyScope === 2) {
      const ids = this.parseProductIds(mc.applicableProductIds);
      if (ids.length) {
        const rows = await Product.findAll({
          where: { id: { [Op.in]: ids } },
          attributes: ['id', 'productName'],
        });
        products = rows.map((p) => ({ productId: p.id, productName: p.productName }));
      }
    }

    return {
      userCouponId: mc.id,
      userCouponNo: mc.userCouponNo,
      couponName: mc.couponName,
      couponType: mc.couponType,
      couponTypeName: COUPON_TYPE_NAME[mc.couponType],
      faceValue: mc.faceValue,
      discountRate: mc.discountRate,
      maxDiscount: mc.maxDiscount,
      thresholdAmount: mc.thresholdAmount,
      storeName: store?.storeName || '',
      scopeType: mc.scopeType,
      scopeTypeName: SCOPE_TYPE_NAME[mc.scopeType],
      validStartAt: mc.validStartAt,
      validEndAt: mc.validEndAt,
      status: mc.status,
      statusName: USER_COUPON_STATUS_NAME[mc.status],
      description: coupon?.description || '',
      availableStores: stores.map((s) => ({ storeId: s.id, storeName: s.storeName, address: s.address })),
      products,
      receivedAt: mc.receivedAt,
      usedAt: mc.usedAt,
    };
  }

  /**
   * C端: 生成核销二维码 (用户出示, 商家扫)
   * 同一用户券旧的有效码置失效, 保证一次一码
   */
  public async genVerifyCode(user: JwtPayload, userCouponId: number, storeId?: number) {
    const mc = await this.getOwnedUserCoupon(user.principalId, userCouponId);
    this.assertUserCouponUsable(mc);

    // 若传 storeId 则提前校验适用范围
    if (storeId) {
      const store = await Store.findOne({ where: { id: storeId } });
      if (!store) throw new BizError(30005, '门店不存在');
      if (storeId !== mc.storeId) throw new BizError(70019, '该优惠券不适用于当前门店');
      const headStoreId = mc.storeId;
      if (!this.isScopeAvailable(mc.scopeType, mc.scopeStoreId, storeId, headStoreId)) {
        throw new BizError(70019, '该优惠券不适用于当前门店');
      }
    }

    const codeNo = crypto.randomBytes(16).toString('hex');
    const expireAt = new Date(Date.now() + VERIFY_CODE_TTL_SECONDS * 1000);

    await sequelize.transaction(async (t) => {
      await VerifyCode.update(
        { status: 3 },
        { where: { bizType: 2, bizId: mc.id, status: 1 }, transaction: t }
      );
      await VerifyCode.create(
        {
          codeNo,
          bizType: 2,
          bizId: mc.id,
          codeType: 1,
          userId: mc.userId,
          storeId: mc.storeId,
          status: 1,
          expireAt,
        },
        { transaction: t }
      );
    });

    return {
      codeNo,
      expireAt,
      expireSeconds: VERIFY_CODE_TTL_SECONDS,
      qrContent: `${QR_BASE_URL}${codeNo}`,
      tips: '请向店员出示此二维码, 2分钟内有效',
    };
  }

  // ---------- 私有方法 ----------

  /** 管理类角色白名单: 商户管理员(总/子/门店) + 超管; 代理商只读不可操作 */
  private assertManageRole(user: JwtPayload) {
    if (user.principalType === 'MERCHANT_ADMIN' || user.principalType === 'SUPER_ADMIN') return;
    throw new BizError(10003, '无权限操作');
  }

  /** 解析目标门店ID并校验数据权限 (同项目规则) */
  private async resolveStoreId(user: JwtPayload, bodyStoreId?: number): Promise<number> {
    if (user.principalType === 'MERCHANT_ADMIN') {
      if (!user.storeId) throw new BizError(10002, '缺少门店信息');
      return user.storeId;
    }
    if (!bodyStoreId) throw new BizError(10002, '缺少门店ID');
    return bodyStoreId;
  }

  /** 列表数据权限 WHERE (同项目规则) */
  private async scopeWhere(user: JwtPayload): Promise<Record<string, any>> {
    switch (user.principalType) {
      case 'SUPER_ADMIN':
        return {};
      case 'SALESPERSON': {
        const rels = await MerchantSalesperson.findAll({
          where: { salespersonId: user.principalId, status: 1 },
          attributes: ['storeId'],
        });
        return { storeId: { [Op.in]: rels.map((r) => r.storeId) } };
      }
      case 'MERCHANT_ADMIN': {
        if (user.storeId > 0) {
          const orConds: any[] = [
            { scopeType: 2 },
            { [Op.and]: [{ scopeType: 3 }, { scopeStoreId: user.storeId }] },
          ];
          return { storeId: user.storeId, [Op.or]: orConds };
        }
        return { storeId: user.storeId };
      }
      default:
        return { storeId: 0 };
    }
  }

  /** 查询券并校验操作权限 (门店管理员仅能操作本店券) */
  private async getAndCheckPermission(user: JwtPayload, couponId: number): Promise<Coupon> {
    const coupon = await Coupon.findByPk(couponId);
    if (!coupon || coupon.status === 3) throw new BizError(70004, '优惠券不存在或已删除');

    if (user.principalType === 'MERCHANT_ADMIN') {
      if (coupon.storeId !== user.storeId) throw new BizError(30002, '无权操作其他商户数据');
      if (user.storeId > 0) {
        if (!(coupon.scopeType === 3 && coupon.scopeStoreId === user.storeId)) {
          throw new BizError(10003, '门店管理员仅可管理本店优惠券');
        }
      }
    } else if (user.principalType === 'SALESPERSON') {
      const rel = await MerchantSalesperson.findOne({
        where: { salespersonId: user.principalId, storeId: coupon.storeId, status: 1 },
      });
      if (!rel) throw new BizError(10003, '无权操作该商户');
    }
    return coupon;
  }

  /** 校验用户券属于当前C端用户 */
  private async getOwnedUserCoupon(userId: number, userCouponId: number): Promise<MemberCoupon> {
    const mc = await MemberCoupon.findByPk(userCouponId);
    if (!mc) throw new BizError(70004, '优惠券不存在');
    if (mc.userId !== userId) throw new BizError(10003, '无权查看该优惠券');
    return mc;
  }

  /** 校验用户券可用: 未使用 + 未作废 + 在有效期内 */
  private assertUserCouponUsable(mc: MemberCoupon) {
    if (mc.status === 4) throw new BizError(70021, '优惠券已作废');
    if (mc.status !== 1) throw new BizError(70005, '优惠券已使用或已过期');
    const now = Date.now();
    if (mc.validStartAt.getTime() > now) throw new BizError(70020, '优惠券尚未生效');
    if (mc.validEndAt.getTime() < now) throw new BizError(70005, '优惠券已过期');
  }

  /** 适用范围判定: 2 仅本门店 3 指定门店 */
  private isScopeAvailable(scopeType: number, scopeStoreId: number, verifyStoreId: number, resourceStoreId: number): boolean {
    switch (scopeType) {
      case 2: return verifyStoreId === resourceStoreId;
      case 3: return verifyStoreId === scopeStoreId;
      default: return false;
    }
  }

  /** 解析核销门店: 单店模型下核销门店必须是资源所属门店; 门店管理员强制本店 */
  private async resolveVerifyStoreId(user: JwtPayload, resourceStoreId: number, storeId?: number): Promise<number> {
    if (user.principalType === 'MERCHANT_ADMIN' && user.storeId > 0) {
      if (user.storeId !== resourceStoreId) throw new BizError(70019, '该优惠券不适用于当前门店');
      return user.storeId;
    }
    if (storeId) {
      if (storeId !== resourceStoreId) throw new BizError(70019, '该优惠券不适用于当前门店');
      return storeId;
    }
    return resourceStoreId;
  }

  /** 写用户券 (全部字段快照, 模板后续修改不影响) */
  private async createUserCoupon(
    coupon: Coupon,
    userId: number,
    source: number,
    applicableProductIds: number[],
    t: Transaction
  ): Promise<MemberCoupon> {
    const now = new Date();
    let validStartAt: Date;
    let validEndAt: Date;
    if (coupon.validType === 1) {
      validStartAt = coupon.validStartAt!;
      validEndAt = coupon.validEndAt!;
    } else {
      validStartAt = now;
      validEndAt = new Date(now.getTime() + coupon.validDays! * 86400_000);
    }

    return MemberCoupon.create(
      {
        userCouponNo: genNo(NO_PREFIX.USER_COUPON),
        couponId: coupon.id,
        userId,
        storeId: coupon.storeId,
        couponName: coupon.couponName,
        couponType: coupon.couponType,
        faceValue: coupon.faceValue,
        discountRate: coupon.discountRate,
        maxDiscount: coupon.maxDiscount,
        thresholdAmount: coupon.thresholdAmount,
        scopeType: coupon.scopeType,
        scopeStoreId: coupon.scopeStoreId,
        applyScope: coupon.applyScope,
        applicableProductIds: coupon.applyScope === 2 ? JSON.stringify(applicableProductIds) : null,
        validStartAt,
        validEndAt,
        source,
        status: 1,
        receivedAt: now,
      },
      { transaction: t }
    );
  }

  /** 抵扣金额计算 (不找零, 最多抵到0元) */
  private calcDiscount(mc: MemberCoupon, orderAmount: number): number {
    if (orderAmount <= 0) return 0;
    if (mc.couponType === 1) {
      return Math.min(mc.faceValue, orderAmount);
    }
    if (mc.couponType === 2) {
      const raw = Math.floor((orderAmount * (10000 - mc.discountRate)) / 10000);
      return mc.maxDiscount > 0 ? Math.min(raw, mc.maxDiscount, orderAmount) : Math.min(raw, orderAmount);
    }
    if (mc.couponType === 3) {
      return Math.min(mc.faceValue, orderAmount);
    }
    return 0;
  }

  private async getCouponProductIds(couponId: number): Promise<number[]> {
    const rows = await CouponProduct.findAll({ where: { couponId }, attributes: ['productId'] });
    return rows.map((r) => r.productId);
  }

  private parseProductIds(json?: string | null): number[] {
    if (!json) return [];
    try {
      const arr = JSON.parse(json);
      return Array.isArray(arr) ? arr.map(Number).filter(Boolean) : [];
    } catch {
      return [];
    }
  }

  private faceValueDesc(c: Coupon): string {
    if (c.couponType === 2) return `${(c.discountRate / 1000).toFixed(1)}折`;
    return `¥${(c.faceValue / 100).toFixed(2)}`;
  }

  private maskPhone(phone?: string): string {
    if (!phone) return '';
    return phone.replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2');
  }
}

export default new CouponService();
