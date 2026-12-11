import { Op } from 'sequelize';
import sequelize from '@/db';
import RechargeActivity from '@/models/RechargeActivity';
import RechargeActivityTier from '@/models/RechargeActivityTier';
import RechargeActivityGiftCoupon from '@/models/RechargeActivityGiftCoupon';
import RechargeActivityGiftTimesCard from '@/models/RechargeActivityGiftTimesCard';
import Coupon from '@/models/Coupon';
import Product from '@/models/Product';
import Store from '@/models/Store';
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
   * 事务: INSERT 活动 → INSERT 档位 → 按需 INSERT 赠券/赠次卡
   */
  public async create(user: JwtPayload, body: RechargeActivityBody) {
    this.assertManageRole(user);
    const storeId = this.resolveStoreId(user);
    await MemberCardService.assertExists(storeId, '充值活动');
    const data = await this.normalize(storeId, body);

    return sequelize.transaction(async (t) => {
      const activity = await RechargeActivity.create(
        {
          activityNo: genNo(NO_PREFIX.RECHARGE_ACTIVITY),
          storeId,
          activityName: data.activityName,
          startAt: data.startAt,
          endAt: data.endAt,
          sort: data.sort,
          status: 1,
          createdBy: user.principalId,
          createdByType: user.principalType === 'MERCHANT_ADMIN' ? 2 : 1,
        },
        { transaction: t }
      );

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
   * 编辑活动 (整组替换档位与赠品)
   */
  public async update(user: JwtPayload, activityId: number, body: RechargeActivityBody) {
    this.assertManageRole(user);
    const activity = await this.getAndCheckPermission(user, activityId);
    const data = await this.normalize(activity.storeId, body);

    await sequelize.transaction(async (t) => {
      await activity.update(
        {
          activityName: data.activityName,
          startAt: data.startAt,
          endAt: data.endAt,
          sort: data.sort,
          version: sequelize.literal('version + 1'),
        } as any,
        { transaction: t }
      );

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

    const where: any = { storeId: user.storeId };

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

    // 单店模型: 仅本门店活动
    const storeId = Number(query.storeId);
    if (Number.isInteger(storeId) && storeId > 0 && storeId !== user.storeId) {
      throw new BizError(10003, '无权查看该门店的活动');
    }

    const { rows, count } = await RechargeActivity.findAndCountAll({
      where,
      order: [['sort', 'DESC'], ['id', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });

    const activityIds = rows.map((r) => r.id);
    const tierMap = await this.buildTierViews(activityIds);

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
    const tierMap = await this.buildTierViews([activity.id]);

    return {
      activityId: activity.id,
      activityNo: activity.activityNo,
      storeId: activity.storeId,
      activityName: activity.activityName,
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

    const now = new Date();

    const rows = await RechargeActivity.findAll({
      where: {
        storeId,
        status: 1,
        [Op.and]: [
          { [Op.or]: [{ startAt: null }, { startAt: { [Op.lte]: now } }] },
          { [Op.or]: [{ endAt: null }, { endAt: { [Op.gte]: now } }] },
        ],
      } as any,
      order: [['sort', 'DESC'], ['id', 'DESC']],
    });

    const activityIds = rows.map((r) => r.id);
    const tierMap = await this.buildTierViews(activityIds);

    return {
      storeId: store.id,
      list: rows.map((a) => ({
        activityId: a.id,
        activityName: a.activityName,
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

  /** 门店侧接口仅允许门店账号(门店老板/门店员工) */
  private assertManageRole(user: JwtPayload) {
    if (user.principalType === 'MERCHANT_ADMIN') return;
    throw new BizError(10003, '仅门店账号可操作充值送活动');
  }

  /** 门店ID固定取Token */
  private resolveStoreId(user: JwtPayload): number {
    if (user.principalType !== 'MERCHANT_ADMIN') throw new BizError(10003, '仅门店账号可操作充值送活动');
    if (!user.storeId) throw new BizError(10002, '缺少门店信息');
    return user.storeId;
  }

  /** 查询活动并校验数据权限 */
  private async getAndCheckPermission(user: JwtPayload, activityId: number): Promise<RechargeActivity> {
    const activity = await RechargeActivity.findByPk(activityId);
    if (!activity || activity.status === 3) throw new BizError(70023, '活动不存在或已删除');

    if (user.principalType !== 'MERCHANT_ADMIN') throw new BizError(10003, '仅门店账号可操作充值送活动');
    if (activity.storeId !== user.storeId) {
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
