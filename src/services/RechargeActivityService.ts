import { Op } from 'sequelize';
import sequelize from '@/db';
import RechargeActivity from '@/models/RechargeActivity';
import RechargeActivityStore from '@/models/RechargeActivityStore';
import RechargeActivityTier from '@/models/RechargeActivityTier';
import RechargeActivityGiftCoupon from '@/models/RechargeActivityGiftCoupon';
import RechargeActivityGiftTimesCard from '@/models/RechargeActivityGiftTimesCard';
import Coupon from '@/models/Coupon';
import Product from '@/models/Product';
import Store from '@/models/Store';
import MerchantSalesperson from '@/models/MerchantSalesperson';
import MemberCardService from '@/services/MemberCardService';
import { parseDateTime, parseRequiredDateTime } from '@/utils/datetime';
import { genNo, NO_PREFIX } from '@/utils/genNo';
import { BizError } from '@/utils/error';
import { JwtPayload } from '@/middlewares/auth';
import { STORE_ACTIVE_STATUSES } from '@/constants/storeStatus';

const ACTIVITY_STATUS_NAME: Record<number, string> = { 1: '启用', 2: '停用', 3: '已删除' };

export interface RechargeGiftCouponInput {
  couponId?: number;
  quantity?: number;
}

export interface RechargeGiftTimesCardInput {
  productId?: number;
  quantity?: number;
}

export interface RechargeTierInput {
  rechargeAmount?: number;
  giftAmount?: number;
  giftValidDays?: number | null;
  giftCoupons?: RechargeGiftCouponInput[];
  giftTimesCards?: RechargeGiftTimesCardInput[];
}

export interface RechargeActivityBody {
  storeId?: number;
  activityName?: string;
  scopeType?: number;
  scopeStoreIds?: number[];
  startAt?: string | null;
  endAt?: string | Date | null;
  sort?: number;
  tiers?: RechargeTierInput[];
}

interface NormalizedTier {
  rechargeAmount: number;
  giftAmount: number;
  giftValidDays: number | null;
  giftCoupons: { couponId: number; quantity: number }[];
  giftTimesCards: { productId: number; quantity: number }[];
}

interface NormalizedActivity {
  activityName: string;
  scopeType: number;
  scopeStoreIds: number[];
  startAt: Date | null;
  endAt: Date | null;
  sort: number;
  tiers: NormalizedTier[];
}

interface TierView {
  tierId: number;
  rechargeAmount: number;
  giftAmount: number;
  giftValidDays: number | null;
  giftCoupons: { couponId: number; couponName: string; quantity: number }[];
  giftTimesCards: { productId: number; productName: string; quantity: number }[];
}

class RechargeActivityService {
  /**
   * 创建并发布充值送活动
   * 事务: INSERT 活动 → INSERT 适用门店/档位 → 按需 INSERT 赠券/赠次卡
   */
  public async create(user: JwtPayload, body: RechargeActivityBody) {
    this.assertManageRole(user);
    const storeId = await this.resolveStoreId(user, body.storeId);
    await MemberCardService.assertExists(storeId, '充值活动');
    const data = await this.normalize(storeId, body);

    return sequelize.transaction(async (t) => {
      const activity = await RechargeActivity.create(
        {
          activityNo: genNo(NO_PREFIX.RECHARGE_ACTIVITY),
          storeId,
          activityName: data.activityName,
          scopeType: data.scopeType,
          startAt: data.startAt,
          endAt: data.endAt,
          sort: data.sort,
          status: 1,
          createdBy: user.principalId,
          createdByType: user.principalType === 'MERCHANT_ADMIN' ? 2 : 1,
        },
        { transaction: t }
      );

      await this.replaceActivityStores(activity.id, data.scopeStoreIds, t);
      await this.insertTiers(activity.id, data.tiers, t);

      return {
        activityId: activity.id,
        activityNo: activity.activityNo,
        activityName: activity.activityName,
        status: activity.status,
      };
    });
  }

  /**
   * 编辑活动 (整组替换适用门店、档位与赠品)
   */
  public async update(user: JwtPayload, activityId: number, body: RechargeActivityBody) {
    this.assertManageRole(user);
    const activity = await this.getAndCheckPermission(user, activityId);
    const data = await this.normalize(activity.storeId, body);

    await sequelize.transaction(async (t) => {
      await activity.update(
        {
          activityName: data.activityName,
          scopeType: data.scopeType,
          scopeStoreId: 0,
          startAt: data.startAt,
          endAt: data.endAt,
          sort: data.sort,
          version: sequelize.literal('version + 1'),
        } as any,
        { transaction: t }
      );

      await this.replaceActivityStores(activityId, data.scopeStoreIds, t);
      await RechargeActivityGiftCoupon.destroy({ where: { activityId }, transaction: t });
      await RechargeActivityGiftTimesCard.destroy({ where: { activityId }, transaction: t });
      await RechargeActivityTier.destroy({ where: { activityId }, transaction: t });

      await this.insertTiers(activityId, data.tiers, t);
    });
  }

  /**
   * 启用/停用
   */
  public async toggleStatus(user: JwtPayload, activityId: number, status: number) {
    this.assertManageRole(user);
    if (![1, 2].includes(Number(status))) throw new BizError(10002, '状态不合法');
    const activity = await this.getAndCheckPermission(user, activityId);
    if (activity.status === Number(status)) throw new BizError(10002, '活动已处于该状态');

    await RechargeActivity.update(
      { status: Number(status), version: sequelize.literal('version + 1') } as any,
      { where: { id: activity.id, status: { [Op.in]: [1, 2] } } }
    );
  }

  /**
   * 软删除
   */
  public async remove(user: JwtPayload, activityId: number) {
    this.assertManageRole(user);
    const activity = await this.getAndCheckPermission(user, activityId);

    await RechargeActivity.update(
      { status: 3, version: sequelize.literal('version + 1') } as any,
      { where: { id: activity.id, status: { [Op.in]: [1, 2] } } }
    );
  }

  /**
   * 商家端活动列表
   */
  public async list(
    user: JwtPayload,
    query: { status?: number; keyword?: string; storeId?: number; page?: number; pageSize?: number }
  ) {
    this.assertManageRole(user);
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 10));

    const where: any = {};
    if (user.principalType === 'MERCHANT_ADMIN') {
      where.storeId = user.storeId;
    } else if (user.principalType === 'SALESPERSON') {
      const rels = await MerchantSalesperson.findAll({
        where: { salespersonId: user.principalId, status: 1 },
        attributes: ['storeId'],
      });
      where.storeId = { [Op.in]: rels.map((r) => r.storeId) };
    }

    const status = Number(query.status);
    if ([1, 2, 3].includes(status)) {
      where.status = status;
    } else {
      where.status = { [Op.ne]: 3 };
    }

    const keyword = String(query.keyword || '').trim();
    if (keyword) {
      where[Op.or] = [
        { activityName: { [Op.like]: `%${keyword}%` } },
        { activityNo: { [Op.like]: `%${keyword}%` } },
      ];
    }

    // 门店筛选: 仅返回在该门店可用的活动 (本门店活动 scopeType=2 / 指定门店含该门店 scopeType=3)
    const storeId = Number(query.storeId);
    if (Number.isInteger(storeId) && storeId > 0) {
      const store = await Store.findOne({
        where: { id: storeId, deletedAt: { [Op.is]: null } } as any,
      });
      if (!store) throw new BizError(30005, '门店不存在');
      if (user.principalType === 'MERCHANT_ADMIN' && store.id !== user.storeId) {
        throw new BizError(10003, '无权查看该门店的活动');
      }

      const scopeRows = await RechargeActivityStore.findAll({
        where: { storeId },
        attributes: ['activityId'],
      });
      const scopedActivityIds = scopeRows.map((r) => r.activityId);
      const scopeConds: any[] = [{ scopeType: 2 }];
      scopeConds.push({ [Op.and]: [{ scopeType: 3 }, { id: { [Op.in]: scopedActivityIds } }] });
      where[Op.and] = [{ [Op.or]: scopeConds }];
    }

    const { rows, count } = await RechargeActivity.findAndCountAll({
      where,
      order: [['sort', 'DESC'], ['id', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });

    const activityIds = rows.map((r) => r.id);
    const [tierMap, scopeStoreMap] = await Promise.all([
      this.buildTierViews(activityIds),
      this.buildScopeStoreMap(activityIds),
    ]);

    return {
      total: count,
      page,
      pageSize,
      list: rows.map((a) => {
        const tiers = tierMap.get(a.id) || [];
        return {
          activityId: a.id,
          activityNo: a.activityNo,
          storeId: a.storeId,
          activityName: a.activityName,
          scopeType: a.scopeType,
          scopeStoreIds: scopeStoreMap.get(a.id) || [],
          startAt: a.startAt,
          endAt: a.endAt,
          status: a.status,
          statusName: ACTIVITY_STATUS_NAME[a.status],
          sort: a.sort,
          tierCount: tiers.length,
          tiers: tiers.map((t) => ({
            tierId: t.tierId,
            rechargeAmount: t.rechargeAmount,
            giftAmount: t.giftAmount,
            giftValidDays: t.giftValidDays,
            giftCouponQuantity: t.giftCoupons.reduce((sum, g) => sum + g.quantity, 0),
            giftTimesCardQuantity: t.giftTimesCards.reduce((sum, g) => sum + g.quantity, 0),
          })),
          createdAt: a.createdAt,
        };
      }),
    };
  }

  /**
   * 商家端活动详情
   */
  public async detail(user: JwtPayload, activityId: number) {
    this.assertManageRole(user);
    const activity = await this.getAndCheckPermission(user, activityId);
    const [tierMap, scopeStoreMap] = await Promise.all([
      this.buildTierViews([activity.id]),
      this.buildScopeStoreMap([activity.id]),
    ]);

    return {
      activityId: activity.id,
      activityNo: activity.activityNo,
      storeId: activity.storeId,
      activityName: activity.activityName,
      scopeType: activity.scopeType,
      scopeStoreIds: scopeStoreMap.get(activity.id) || [],
      startAt: activity.startAt,
      endAt: activity.endAt,
      status: activity.status,
      statusName: ACTIVITY_STATUS_NAME[activity.status],
      sort: activity.sort,
      tiers: tierMap.get(activity.id) || [],
      createdAt: activity.createdAt,
      updatedAt: activity.updatedAt,
    };
  }

  /**
   * C端: 门店充值送活动列表 (游客可浏览)
   */
  public async storeActivityList(storeId: number) {
    const store = await Store.findOne({
      where: { id: storeId, status: { [Op.in]: STORE_ACTIVE_STATUSES } },
      attributes: ['id'],
    });
    if (!store) throw new BizError(30005, '门店不存在');

    const scopedStores = await RechargeActivityStore.findAll({
      where: { storeId },
      attributes: ['activityId'],
    });
    const scopedActivityIds = scopedStores.map((row) => row.activityId);

    const now = new Date();
    const scopeConds: any[] = [
      { scopeType: 2 },
      { [Op.and]: [{ scopeType: 3 }, { id: { [Op.in]: scopedActivityIds } }] },
    ];

    const rows = await RechargeActivity.findAll({
      where: {
        storeId,
        status: 1,
        [Op.and]: [
          { [Op.or]: [{ startAt: null }, { startAt: { [Op.lte]: now } }] },
          { [Op.or]: [{ endAt: null }, { endAt: { [Op.gte]: now } }] },
          { [Op.or]: scopeConds },
        ],
      } as any,
      order: [['sort', 'DESC'], ['id', 'DESC']],
    });

    const activityIds = rows.map((r) => r.id);
    const [tierMap, scopeStoreMap] = await Promise.all([
      this.buildTierViews(activityIds),
      this.buildScopeStoreMap(activityIds),
    ]);

    return {
      storeId: store.id,
      list: rows.map((a) => ({
        activityId: a.id,
        activityName: a.activityName,
        scopeType: a.scopeType,
        scopeStoreIds: scopeStoreMap.get(a.id) || [],
        startAt: a.startAt,
        endAt: a.endAt,
        tiers: (tierMap.get(a.id) || []).map((t) => ({
          tierId: t.tierId,
          rechargeAmount: t.rechargeAmount,
          giftAmount: t.giftAmount,
          giftValidDays: t.giftValidDays,
          giftCoupons: t.giftCoupons,
          giftTimesCards: t.giftTimesCards,
        })),
      })),
    };
  }

  // ---------- 私有方法 ----------

  /** 管理角色白名单: 仅超管与门店老板, 门店员工与代理商不可操作 */
  private assertManageRole(user: JwtPayload) {
    if (user.principalType === 'SUPER_ADMIN') return;
    if (user.principalType === 'MERCHANT_ADMIN' && user.isOwner === 1) return;
    throw new BizError(10003, '无权限操作充值送活动');
  }

  /** 解析目标门店ID并校验数据权限 */
  private async resolveStoreId(user: JwtPayload, bodyStoreId?: number): Promise<number> {
    if (user.principalType === 'MERCHANT_ADMIN') {
      if (!user.storeId) throw new BizError(10002, '缺少门店信息');
      return user.storeId;
    }
    const storeId = Number(bodyStoreId);
    if (!storeId) throw new BizError(10002, '缺少门店ID');
    return storeId;
  }

  /**
   * 赠券 / 赠次卡项目 的适用范围 与 活动自身范围 必须有交集, 否则会出现"充了但无处核销"的配置
   * 单店模型: 活动归属 storeId, scopeType=2 覆盖本门店, scopeType=3 覆盖 scopeStoreIds
   * - 券 / 次卡 scopeType=2 (仅本门店): 活动覆盖门店必须含 storeId
   * - 券 / 次卡 scopeType=3 (指定门店): 券 / 次卡覆盖的门店 必须在 活动覆盖门店内
   */
  private async assertGiftScopeOverlap(
    storeId: number,
    scopeType: number,
    scopeStoreIds: number[],
    tiers: { giftCoupons?: { couponId: number; quantity: number }[]; giftTimesCards?: { productId: number; quantity: number }[] }[]
  ) {
    // 活动覆盖的门店集合 (scopeType=2 仅本门店; 否则为指定门店)
    const activityStoreIds: Set<number> =
      scopeType === 2 ? new Set([storeId]) : new Set(scopeStoreIds);

    // 收集所有 couponId / productId
    const couponIds: number[] = [];
    const productIds: number[] = [];
    for (const tier of tiers) {
      (tier.giftCoupons || []).forEach((g) => couponIds.push(g.couponId));
      (tier.giftTimesCards || []).forEach((g) => productIds.push(g.productId));
    }

    // 批量查券的 scope
    if (couponIds.length) {
      const coupons = await Coupon.findAll({
        where: { id: { [Op.in]: couponIds } },
        attributes: ['id', 'couponName', 'scopeType', 'scopeStoreId'],
      });
      const couponMap = new Map(coupons.map((c) => [c.id, c]));
      const couponNames = new Set<string>();
      for (const id of couponIds) {
        const c = couponMap.get(id);
        if (!c) continue;
        if (c.scopeType === 3) {
          // 券指定门店: 必须落在活动覆盖门店内
          if (!activityStoreIds.has(c.scopeStoreId)) couponNames.add(c.couponName);
        } else {
          // 券仅适用本门店, 活动覆盖门店必须含本门店
          if (!activityStoreIds.has(storeId)) couponNames.add(c.couponName);
        }
      }
      if (couponNames.size) {
        throw new BizError(70014, `优惠券与活动适用门店无交集: ${[...couponNames].join('、')}`);
      }
    }

    // 批量查次卡项目的 scope
    if (productIds.length) {
      const products = await Product.findAll({
        where: { id: { [Op.in]: productIds } },
        attributes: ['id', 'productName', 'scopeType', 'scopeStoreId'],
      });
      const productMap = new Map(products.map((p) => [p.id, p]));
      const productNames = new Set<string>();

      for (const id of productIds) {
        const p = productMap.get(id);
        if (!p) continue;
        if (p.scopeType === 3) {
          if (!activityStoreIds.has(p.scopeStoreId)) productNames.add(p.productName);
        } else {
          // 次卡项目仅适用本门店, 活动覆盖门店必须含本门店
          if (!activityStoreIds.has(storeId)) productNames.add(p.productName);
        }
      }
      if (productNames.size) {
        throw new BizError(70015, `次卡项目与活动适用门店无交集: ${[...productNames].join('、')}`);
      }
    }
  }

  /** 查询活动并校验数据权限 */
  private async getAndCheckPermission(user: JwtPayload, activityId: number): Promise<RechargeActivity> {
    const activity = await RechargeActivity.findByPk(activityId);
    if (!activity || activity.status === 3) throw new BizError(70023, '活动不存在或已删除');

    if (user.principalType === 'MERCHANT_ADMIN' && activity.storeId !== user.storeId) {
      throw new BizError(30002, '无权操作其他门店数据');
    }
    return activity;
  }

  /** 参数归一化与校验 */
  private async normalize(storeId: number, body: RechargeActivityBody): Promise<NormalizedActivity> {
    const activityName = String(body.activityName ?? '').trim();
    if (!activityName) throw new BizError(10002, '活动标题不能为空');
    if (activityName.length > 15) throw new BizError(10002, '活动标题不能超过15字');

    const rawTiers = Array.isArray(body.tiers) ? body.tiers : [];
    if (rawTiers.length < 1) throw new BizError(10002, '至少配置一个充值档位');

    const tiers: NormalizedTier[] = [];
    let prevAmount = -1;
    for (const raw of rawTiers) {
      const rechargeAmount = Number(raw.rechargeAmount);
      if (!Number.isInteger(rechargeAmount) || rechargeAmount <= 0) {
        throw new BizError(10002, '单次充值金额必须为大于0的整数(分)');
      }
      if (rechargeAmount <= prevAmount) {
        throw new BizError(10002, '充值档位必须按金额升序且不得重复');
      }
      prevAmount = rechargeAmount;

      const giftAmount = Number(raw.giftAmount ?? 0);
      if (!Number.isInteger(giftAmount) || giftAmount < 0) {
        throw new BizError(10002, '赠送金额必须为大于等于0的整数(分)');
      }

      let giftValidDays: number | null = null;
      if (raw.giftValidDays !== undefined && raw.giftValidDays !== null) {
        giftValidDays = Number(raw.giftValidDays);
        if (!Number.isInteger(giftValidDays) || giftValidDays < 1) {
          throw new BizError(10002, '赠送金额有效期天数必须大于等于1');
        }
      }

      tiers.push({
        rechargeAmount,
        giftAmount,
        giftValidDays,
        giftCoupons: this.normalizeGiftCoupons(raw.giftCoupons),
        giftTimesCards: this.normalizeGiftTimesCards(raw.giftTimesCards),
      });
    }

    // 赠券归属与状态校验
    const couponIds = [...new Set(tiers.flatMap((t) => t.giftCoupons.map((g) => g.couponId)))];
    if (couponIds.length) {
      const cnt = await Coupon.count({ where: { id: { [Op.in]: couponIds }, storeId, status: 1 } });
      if (cnt !== couponIds.length) throw new BizError(70004, '优惠券不存在或不属于本门店');
    }

    // 赠次卡项目归属与类型校验
    const productIds = [...new Set(tiers.flatMap((t) => t.giftTimesCards.map((g) => g.productId)))];
    if (productIds.length) {
      const cnt = await Product.count({
        where: { id: { [Op.in]: productIds }, storeId, productType: 2, status: { [Op.ne]: 3 } },
      });
      if (cnt !== productIds.length) throw new BizError(70013, '次卡项目不存在或不属于本门店');
    }

    // 适用范围: scope_type=1 (全商户) 已废弃, 单店模型下坍缩为本店(2); 仅允许 2(本门店) / 3(指定门店)
    const rawScopeType = Number(body.scopeType ?? 2);
    const scopeType = rawScopeType === 1 ? 2 : rawScopeType;
    if (![2, 3].includes(scopeType)) throw new BizError(10002, '适用范围不合法');
    let scopeStoreIds: number[] = [];
    if (scopeType === 3) {
      if (!Array.isArray(body.scopeStoreIds) || !body.scopeStoreIds.length) {
        throw new BizError(10002, '请指定适用门店');
      }
      scopeStoreIds = body.scopeStoreIds.map((id) => Number(id));
      if (scopeStoreIds.some((id) => !Number.isInteger(id) || id <= 0)) {
        throw new BizError(10002, '适用门店ID不合法');
      }
      if (new Set(scopeStoreIds).size !== scopeStoreIds.length) {
        throw new BizError(10002, '适用门店不可重复');
      }
      const storeCount = await Store.count({
        where: { id: { [Op.in]: scopeStoreIds }, status: { [Op.in]: STORE_ACTIVE_STATUSES } },
      });
      if (storeCount !== scopeStoreIds.length) throw new BizError(30005, '门店不存在');
    }

    // 赠券 / 赠次卡项目 与 活动适用范围 必须有交集, 否则用户充值后在活动覆盖门店无法核销
    await this.assertGiftScopeOverlap(storeId, scopeType, scopeStoreIds, tiers);

    // 时间窗
    const startRaw = body.startAt;
    const endRaw = body.endAt;
    const hasStart = startRaw !== undefined && startRaw !== null && String(startRaw).trim() !== '';
    const hasEnd = endRaw !== undefined && endRaw !== null && String(endRaw).trim() !== '';
    if (hasStart !== hasEnd) throw new BizError(10002, '开始时间与结束时间必须同时设置或同时为空');

    let startAt: Date | null = null;
    let endAt: Date | null = null;
    if (hasStart && hasEnd) {
      startAt = parseRequiredDateTime(startRaw, '活动开始时间');
      endAt = parseRequiredDateTime(endRaw, '活动结束时间');
      if (startAt >= endAt) {
        throw new BizError(10002, '活动起止时间不合法');
      }
    }

    return {
      activityName,
      scopeType,
      scopeStoreIds,
      startAt,
      endAt,
      sort: Number.isInteger(Number(body.sort)) ? Number(body.sort) : 0,
      tiers,
    };
  }

  /** 赠券参数归一化: 非必填, 同档不得重复 */
  private normalizeGiftCoupons(raw: RechargeGiftCouponInput[] | undefined) {
    if (raw === undefined || raw === null) return [];
    if (!Array.isArray(raw)) throw new BizError(10002, '赠券配置格式不合法');

    const seen = new Set<number>();
    return raw.map((item) => {
      const couponId = Number(item?.couponId);
      if (!couponId) throw new BizError(10002, '赠券ID不合法');
      if (seen.has(couponId)) throw new BizError(10002, '同一档位不可重复选择同一张优惠券');
      seen.add(couponId);

      const quantity = Number(item?.quantity ?? 1);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 9999) {
        throw new BizError(10002, '赠券数量必须在1~9999之间');
      }
      return { couponId, quantity };
    });
  }

  /** 赠次卡参数归一化: 非必填, 同档不得重复 */
  private normalizeGiftTimesCards(raw: RechargeGiftTimesCardInput[] | undefined) {
    if (raw === undefined || raw === null) return [];
    if (!Array.isArray(raw)) throw new BizError(10002, '赠次卡配置格式不合法');

    const seen = new Set<number>();
    return raw.map((item) => {
      const productId = Number(item?.productId);
      if (!productId) throw new BizError(10002, '次卡项目ID不合法');
      if (seen.has(productId)) throw new BizError(10002, '同一档位不可重复选择同一个次卡项目');
      seen.add(productId);

      const quantity = Number(item?.quantity ?? 1);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) {
        throw new BizError(10002, '赠次卡数量必须在1~999之间');
      }
      return { productId, quantity };
    });
  }

  /** 整组替换活动适用门店 */
  private async replaceActivityStores(activityId: number, storeIds: number[], t: any) {
    await RechargeActivityStore.destroy({ where: { activityId }, transaction: t });
    if (!storeIds.length) return;
    await RechargeActivityStore.bulkCreate(
      storeIds.map((storeId) => ({ activityId, storeId })),
      { transaction: t }
    );
  }

  /** 批量查询活动适用门店 */
  private async buildScopeStoreMap(activityIds: number[]): Promise<Map<number, number[]>> {
    const result = new Map<number, number[]>();
    if (!activityIds.length) return result;

    const rows = await RechargeActivityStore.findAll({
      where: { activityId: { [Op.in]: activityIds } },
      order: [['id', 'ASC']],
    });
    for (const row of rows) {
      const storeIds = result.get(row.activityId) || [];
      storeIds.push(Number(row.storeId));
      result.set(row.activityId, storeIds);
    }
    return result;
  }

  /** 批量插入档位与赠品 */
  private async insertTiers(activityId: number, tiers: NormalizedTier[], t: any) {
    for (let i = 0; i < tiers.length; i++) {
      const tier = tiers[i];
      const row = await RechargeActivityTier.create(
        {
          activityId,
          rechargeAmount: tier.rechargeAmount,
          giftAmount: tier.giftAmount,
          giftValidDays: tier.giftValidDays,
          sort: i,
        },
        { transaction: t }
      );

      if (tier.giftCoupons.length) {
        await RechargeActivityGiftCoupon.bulkCreate(
          tier.giftCoupons.map((g) => ({ activityId, tierId: row.id, couponId: g.couponId, quantity: g.quantity })),
          { transaction: t }
        );
      }
      if (tier.giftTimesCards.length) {
        await RechargeActivityGiftTimesCard.bulkCreate(
          tier.giftTimesCards.map((g) => ({ activityId, tierId: row.id, productId: g.productId, quantity: g.quantity })),
          { transaction: t }
        );
      }
    }
  }

  /** 组装活动的档位与赠品视图 (含券/项目名称) */
  private async buildTierViews(activityIds: number[]): Promise<Map<number, TierView[]>> {
    const result = new Map<number, TierView[]>();
    if (!activityIds.length) return result;

    const tiers = await RechargeActivityTier.findAll({
      where: { activityId: { [Op.in]: activityIds } },
      order: [['rechargeAmount', 'ASC'], ['id', 'ASC']],
    });
    const tierIds = tiers.map((t) => t.id);

    const [giftCoupons, giftTimesCards] = await Promise.all([
      tierIds.length
        ? RechargeActivityGiftCoupon.findAll({ where: { tierId: { [Op.in]: tierIds } } })
        : Promise.resolve([] as RechargeActivityGiftCoupon[]),
      tierIds.length
        ? RechargeActivityGiftTimesCard.findAll({ where: { tierId: { [Op.in]: tierIds } } })
        : Promise.resolve([] as RechargeActivityGiftTimesCard[]),
    ]);

    const couponIds = [...new Set(giftCoupons.map((g) => g.couponId))];
    const productIds = [...new Set(giftTimesCards.map((g) => g.productId))];
    const [coupons, products] = await Promise.all([
      couponIds.length ? Coupon.findAll({ where: { id: { [Op.in]: couponIds } }, attributes: ['id', 'couponName'] }) : Promise.resolve([] as Coupon[]),
      productIds.length ? Product.findAll({ where: { id: { [Op.in]: productIds } }, attributes: ['id', 'productName'] }) : Promise.resolve([] as Product[]),
    ]);
    const couponMap = new Map(coupons.map((c) => [c.id, c.couponName]));
    const productMap = new Map(products.map((p) => [p.id, p.productName]));

    const couponByTier = new Map<number, RechargeActivityGiftCoupon[]>();
    for (const g of giftCoupons) {
      const arr = couponByTier.get(g.tierId) || [];
      arr.push(g);
      couponByTier.set(g.tierId, arr);
    }
    const cardByTier = new Map<number, RechargeActivityGiftTimesCard[]>();
    for (const g of giftTimesCards) {
      const arr = cardByTier.get(g.tierId) || [];
      arr.push(g);
      cardByTier.set(g.tierId, arr);
    }

    for (const tier of tiers) {
      const view: TierView = {
        tierId: tier.id,
        rechargeAmount: Number(tier.rechargeAmount),
        giftAmount: Number(tier.giftAmount),
        giftValidDays: tier.giftValidDays,
        giftCoupons: (couponByTier.get(tier.id) || []).map((g) => ({
          couponId: g.couponId,
          couponName: couponMap.get(g.couponId) || '',
          quantity: g.quantity,
        })),
        giftTimesCards: (cardByTier.get(tier.id) || []).map((g) => ({
          productId: g.productId,
          productName: productMap.get(g.productId) || '',
          quantity: g.quantity,
        })),
      };
      const arr = result.get(tier.activityId) || [];
      arr.push(view);
      result.set(tier.activityId, arr);
    }

    return result;
  }
}

export default new RechargeActivityService();
