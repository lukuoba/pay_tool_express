import { Op, Transaction } from 'sequelize';
import crypto from 'crypto';
import sequelize from '@/db';
import MemberTimesCard from '@/models/MemberTimesCard';
import TimesCardFlow from '@/models/TimesCardFlow';
import VerifyCode from '@/models/VerifyCode';
import TimesCardRefundRecord from '@/models/TimesCardRefundRecord';
import Product from '@/models/Product';
import ProductImage from '@/models/ProductImage';
import Store from '@/models/Store';
import AppUser from '@/models/AppUser';
import MerchantSalesperson from '@/models/MerchantSalesperson';
import { genNo, NO_PREFIX } from '@/utils/genNo';
import { BizError } from '@/utils/error';
import { JwtPayload } from '@/middlewares/auth';
import { STORE_ACTIVE_STATUSES, isStoreActive, STORE_STATUS_BLOCK_MESSAGE } from '@/constants/storeStatus';

const VERIFY_CODE_TTL_SECONDS = 120;
const QR_BASE_URL = process.env.VERIFY_QR_BASE_URL || 'https://app.example.com/verify?code=';

const CARD_STATUS_NAME: Record<number, string> = {
  1: '未激活', 2: '生效中', 3: '已用完', 4: '已过期', 5: '已退款', 6: '已冻结',
};
const FLOW_TYPE_NAME: Record<number, string> = {
  1: '购买发放', 2: '核销扣次', 3: '线下退款扣减', 4: '过期清零', 5: '人工调整', 6: '系统赠送',
};

class TimesCardService {
  /**
   * 支付成功回调生成次卡 (供交易域支付回调调用, 必须在同一事务)
   * 幂等: 以 buy_order_no 判重, 重复回调直接返回已生成的卡
   */
  public async issueOnPaid(
    params: { userId: number; productId: number; storeId: number; orderNo: string; payAmount: number },
    t: Transaction
  ): Promise<MemberTimesCard> {
    const { userId, productId, storeId, orderNo, payAmount } = params;

    // 幂等: 同一订单只发一次卡
    const existed = await MemberTimesCard.findOne({ where: { buyOrderNo: orderNo }, transaction: t });
    if (existed) return existed;

    const product = await Product.findByPk(productId, { transaction: t });
    if (!product || product.productType !== 2 || product.timesCount == null || product.timesCount < 0) {
      throw new BizError(70013, '次卡项目不存在');
    }

    const cover = await ProductImage.findOne({ where: { productId, isCover: 1 }, transaction: t });
    const expireAt = product.validDays ? new Date(Date.now() + product.validDays * 86400_000) : null;

    const card = await MemberTimesCard.create(
      {
        cardNo: genNo(NO_PREFIX.TIMES_CARD),
        userId,
        storeId,
        productId: product.id,
        productName: product.productName,
        productImage: cover?.imageUrl,
        scopeType: product.scopeType,
        scopeStoreId: product.scopeStoreId,
        totalTimes: product.timesCount,
        usedTimes: 0,
        remainTimes: product.timesCount,
        payAmount,
        buyOrderNo: orderNo,
        expireAt,
        status: 2, // 支付成功即生效
      },
      { transaction: t }
    );

    // 购买发放流水
    await TimesCardFlow.create(
      {
        flowNo: genNo(NO_PREFIX.FLOW),
        cardId: card.id,
        userId,
        storeId,
        productId: product.id,
        flowType: 1,
        changeTimes: card.totalTimes,
        beforeTimes: 0,
        afterTimes: card.totalTimes,
        bizNo: orderNo,
        operatorType: 1,
        operatorId: userId,
        remark: '购买发放',
      },
      { transaction: t }
    );

    // 销量 +1
    await Product.update(
      { soldCount: sequelize.literal('sold_count + 1') },
      { where: { id: product.id }, transaction: t }
    );

    return card;
  }

  /**
   * C端: 我的次卡列表 (强制本人)
   * 可选 storeId: 只返回该门店可核销的次卡 (按 scope_type 判定)
   */
  public async myList(user: JwtPayload, query: { status?: number; page?: number; pageSize?: number; storeId?: number }) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 10));

    const where: Record<string, any> = { userId: user.principalId };
    if (query.status) where.status = query.status;

    // 按门店过滤: 该门店能用的次卡 = 仅本门店(2) + 指定该门店(3)
    const storeId = Number(query.storeId);
    if (Number.isInteger(storeId) && storeId > 0) {
      const store = await Store.findOne({ where: { id: storeId, status: { [Op.in]: STORE_ACTIVE_STATUSES } }, attributes: ['id'] });
      if (!store) throw new BizError(30005, '门店不存在或已停业');
      const scopeConds: any[] = [{ scopeType: 2 }, { scopeType: 3, scopeStoreId: storeId }];
      where.storeId = store.id;
      (where as any)[Op.or] = scopeConds;
    }

    const { rows, count } = await MemberTimesCard.findAndCountAll({
      where,
      order: [['id', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });

    const storeIds = [...new Set([...rows.map((c) => c.storeId), ...rows.filter((c) => c.scopeType === 3).map((c) => c.scopeStoreId)])];
    const stores = storeIds.length
      ? await Store.findAll({ where: { id: { [Op.in]: storeIds } }, attributes: ['id', 'storeName'] })
      : [];
    const storeMap = new Map(stores.map((s) => [s.id, s.storeName]));

    const now = Date.now();
    return {
      total: count,
      page,
      pageSize,
      list: rows.map((c) => ({
        cardId: c.id,
        cardNo: c.cardNo,
        productName: c.productName,
        coverImage: c.productImage || null,
        storeName: storeMap.get(c.storeId) || '',
        totalTimes: c.totalTimes,
        usedTimes: c.usedTimes,
        remainTimes: c.remainTimes,
        expireAt: c.expireAt,
        expireDesc: c.expireAt ? `剩余 ${Math.max(0, Math.ceil((c.expireAt.getTime() - now) / 86400_000))} 天` : '不限期',
        status: c.status,
        statusName: CARD_STATUS_NAME[c.status],
        availableStoreNames: this.availableStoreNames(c, storeMap),
      })),
    };
  }

  /**
   * C端: 我的次卡详情 (强制本人)
   */
  public async myDetail(user: JwtPayload, cardId: number) {
    const card = await this.getOwnedCard(user.principalId, cardId);
    const storeIds = [...new Set([card.storeId, card.scopeStoreId].filter((id) => id > 0))];
    const stores = await Store.findAll({ where: { id: { [Op.in]: storeIds } }, attributes: ['id', 'storeName'] });
    const storeMap = new Map(stores.map((s) => [s.id, s.storeName]));

    return {
      cardId: card.id,
      cardNo: card.cardNo,
      productId: card.productId,
      productName: card.productName,
      coverImage: card.productImage || null,
      storeName: storeMap.get(card.storeId) || '',
      scopeType: card.scopeType,
      totalTimes: card.totalTimes,
      usedTimes: card.usedTimes,
      remainTimes: card.remainTimes,
      payAmount: card.payAmount,
      expireAt: card.expireAt,
      status: card.status,
      statusName: CARD_STATUS_NAME[card.status],
      availableStoreNames: this.availableStoreNames(card, storeMap),
      createdAt: card.createdAt,
    };
  }

  /**
   * C端: 次卡使用记录 (强制本人)
   */
  public async myFlows(user: JwtPayload, cardId: number, query: { page?: number; pageSize?: number }) {
    await this.getOwnedCard(user.principalId, cardId);

    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 20));
    const { rows, count } = await TimesCardFlow.findAndCountAll({
      where: { cardId },
      order: [['id', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });

    const storeIds = [...new Set(rows.map((f) => f.storeId))];
    const stores = storeIds.length ? await Store.findAll({ where: { id: { [Op.in]: storeIds } }, attributes: ['id', 'storeName'] }) : [];
    const storeMap = new Map(stores.map((s) => [s.id, s.storeName]));

    return {
      total: count,
      page,
      pageSize,
      list: rows.map((f) => ({
        flowNo: f.flowNo,
        flowType: f.flowType,
        flowTypeName: FLOW_TYPE_NAME[f.flowType],
        changeTimes: f.changeTimes,
        beforeTimes: f.beforeTimes,
        afterTimes: f.afterTimes,
        storeName: storeMap.get(f.storeId) || '',
        remark: f.remark,
        createdAt: f.createdAt,
      })),
    };
  }

  /**
   * C端: 生成核销二维码 (用户出示, 模式A)
   * 同一张卡旧的有效码置失效, 保证一次一码
   */
  public async genUserVerifyCode(user: JwtPayload, cardId: number, storeId?: number) {
    const card = await this.getOwnedCard(user.principalId, cardId);
    this.assertCardUsable(card);

    // 若传 storeId 则提前校验适用范围; 单店模型下核销门店必须等于次卡归属门店
    if (storeId) {
      if (storeId !== card.storeId) throw new BizError(30005, '门店不存在或不属于本门店');
      const store = await Store.findOne({ where: { id: storeId } });
      if (!store) throw new BizError(30005, '门店不存在或不属于本门店');
      if (!this.isCardAvailable(card, storeId)) {
        throw new BizError(70011, '该次卡不适用于当前门店');
      }
    }

    return this.createVerifyCode(card, 1);
  }

  /**
   * 商户侧: 生成核销凭证 (商家出示模式, 可选)
   */
  public async genMerchantVerifyCode(user: JwtPayload, cardId: number, storeId?: number) {
    const card = await MemberTimesCard.findByPk(cardId);
    if (!card) throw new BizError(70014, '次卡不存在');
    this.assertMerchantCardPermission(user, card);
    this.assertCardUsable(card);

    const verifyStoreId = await this.resolveVerifyStoreId(user, card.storeId, storeId);
    if (!this.isCardAvailable(card, verifyStoreId)) {
      throw new BizError(70011, '该次卡不适用于当前门店');
    }

    return this.createVerifyCode(card, 2, verifyStoreId);
  }

  /**
   * 商户侧: 本店/本商户次卡列表
   */
  public async merchantCardList(user: JwtPayload, query: {
    page?: number; pageSize?: number; status?: number; keyword?: string; productId?: number; storeId?: number;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));

    const where: Record<string, any> = {};
    if (query.status) where.status = query.status;
    if (query.productId) where.productId = query.productId;

    // 数据权限
    if (user.principalType === 'MERCHANT_ADMIN') {
      where.storeId = user.storeId;
      if (user.storeId > 0) where.storeId = user.storeId;
    } else if (user.principalType === 'SALESPERSON') {
      const rels = await MerchantSalesperson.findAll({
        where: { salespersonId: user.principalId, status: 1 },
        attributes: ['storeId'],
      });
      where.storeId = { [Op.in]: rels.map((r) => r.storeId) };
    }

    // 门店筛选: 按购卡门店过滤; 门店管理员只能查本店
    const storeId = Number(query.storeId);
    if (Number.isInteger(storeId) && storeId > 0) {
      const store = await Store.findOne({
        where: { id: storeId, deletedAt: { [Op.is]: null } } as any,
        attributes: ['id'],
      });
      if (!store) throw new BizError(30005, '门店不存在');
      if (user.principalType === 'MERCHANT_ADMIN') {
        if (user.storeId !== storeId) throw new BizError(10003, '无权查看该门店的次卡');
      }
      where.storeId = storeId;
    }

    // 关键字: 用户手机号
    if (query.keyword) {
      const users = await AppUser.findAll({
        where: { phone: { [Op.like]: `%${query.keyword}%` } },
        attributes: ['id'],
      });
      where.userId = { [Op.in]: users.map((u) => u.id) };
    }

    const { rows, count } = await MemberTimesCard.findAndCountAll({
      where,
      order: [['id', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });

    const userIds = [...new Set(rows.map((c) => c.userId))];
    const storeIds = [...new Set(rows.map((c) => c.storeId))];
    const [users, stores] = await Promise.all([
      userIds.length ? AppUser.findAll({ where: { id: { [Op.in]: userIds } }, attributes: ['id', 'phone'] }) : [],
      storeIds.length ? Store.findAll({ where: { id: { [Op.in]: storeIds } }, attributes: ['id', 'storeName'] }) : [],
    ]);
    const userMap = new Map(users.map((u) => [u.id, u.phone]));
    const storeMap = new Map(stores.map((s) => [s.id, s.storeName]));

    return {
      total: count,
      page,
      pageSize,
      list: rows.map((c) => ({
        cardId: c.id,
        cardNo: c.cardNo,
        userId: c.userId,
        userPhone: this.maskPhone(userMap.get(c.userId)),
        productId: c.productId,
        productName: c.productName,
        storeId: c.storeId,
        storeName: storeMap.get(c.storeId) || '',
        totalTimes: c.totalTimes,
        usedTimes: c.usedTimes,
        remainTimes: c.remainTimes,
        expireAt: c.expireAt,
        status: c.status,
        statusName: CARD_STATUS_NAME[c.status],
        createdAt: c.createdAt,
      })),
    };
  }

  /**
   * 商户侧: 核销次卡 (扫码/手动输入核销码)
   * 事务: 凭证置已核销(幂等闸门) → 原子扣次(防超扣) → 写流水 → 项目核销数+1
   */
  public async verify(user: JwtPayload, codeNo: string, storeId?: number, remark?: string) {
    if (!codeNo) throw new BizError(70009, '核销码无效或已过期');

    // ---- 前置校验 (任一失败即返回, 不做扣减) ----
    const vc = await VerifyCode.findOne({ where: { codeNo } });
    if (!vc || vc.bizType !== 1) throw new BizError(70009, '核销码无效或已过期');
    if (vc.status !== 1) throw new BizError(70010, '核销码已被使用');
    if (vc.expireAt.getTime() < Date.now()) throw new BizError(70009, '核销码无效或已过期');

    if (user.principalType === 'MERCHANT_ADMIN' && vc.storeId !== user.storeId) {
      throw new BizError(70009, '核销码无效或已过期');
    }

    const verifyStoreId = await this.resolveVerifyStoreId(user, vc.storeId, storeId);
    const store = await Store.findOne({ where: { id: verifyStoreId } });
    if (!store) throw new BizError(30005, '门店不存在或不属于本门店');
    if (!isStoreActive(store.status)) {
      throw new BizError(30006, STORE_STATUS_BLOCK_MESSAGE[store.status] || '门店状态异常, 无法核销');
    }

    const card = await MemberTimesCard.findByPk(vc.bizId);
    if (!card || card.storeId !== vc.storeId) throw new BizError(70009, '核销码无效或已过期');
    if (card.status !== 2) throw new BizError(70014, '次卡已过期/已用完/已冻结, 不可核销');
    if (card.expireAt && card.expireAt.getTime() < Date.now()) {
      throw new BizError(70014, '次卡已过期, 不可核销');
    }
    // totalTimes=0 表示不限次, 不校验剩余次数
    const isUnlimited = card.totalTimes === 0;
    if (!isUnlimited && card.remainTimes <= 0) throw new BizError(70003, '次卡剩余次数不足');

    if (!this.isCardAvailable(card, verifyStoreId)) {
      throw new BizError(70011, '该次卡不适用于当前门店');
    }

    // ---- 扣减事务 ----
    const flowNo = genNo(NO_PREFIX.FLOW);
    const beforeTimes = card.remainTimes;

    await sequelize.transaction(async (t) => {
      // ① 凭证状态条件更新 (幂等闸门: 只有第一次能成功)
      const [vcAffected] = await VerifyCode.update(
        { status: 2, usedAt: new Date(), usedByAdminId: user.principalId },
        { where: { codeNo, status: 1, expireAt: { [Op.gt]: new Date() } }, transaction: t }
      );
      if (vcAffected === 0) throw new BizError(70010, '核销码已被使用');

      // ② 次卡原子扣次 (条件更新防超扣; 不限次卡只累计已用次数)
      const [cardAffected] = await MemberTimesCard.update(
        isUnlimited
          ? {
              usedTimes: sequelize.literal('used_times + 1'),
              version: sequelize.literal('version + 1'),
            }
          : {
              usedTimes: sequelize.literal('used_times + 1'),
              remainTimes: sequelize.literal('remain_times - 1'),
              status: sequelize.literal('IF(remain_times - 1 = 0, 3, 2)'),
              version: sequelize.literal('version + 1'),
            } as any,
        {
          where: isUnlimited
            ? { id: card.id, status: 2 }
            : { id: card.id, remainTimes: { [Op.gt]: 0 }, status: 2 },
          transaction: t,
        }
      );
      if (cardAffected === 0) throw new BizError(70003, '次卡剩余次数不足');

      // ③ 写核销流水 (只追加)
      await TimesCardFlow.create(
        {
          flowNo,
          cardId: card.id,
          userId: card.userId,
          storeId: verifyStoreId,
          productId: card.productId,
          flowType: 2,
          changeTimes: isUnlimited ? 0 : -1,
          beforeTimes,
          afterTimes: isUnlimited ? beforeTimes : beforeTimes - 1,
          bizNo: codeNo,
          operatorType: 2,
          operatorId: user.principalId,
          remark,
        },
        { transaction: t }
      );

      // ④ 项目累计核销次数 +1 (统计冗余)
      await Product.update(
        { usedTimes: sequelize.literal('used_times + 1') },
        { where: { id: card.productId }, transaction: t }
      );
    });

    const userInfo = await AppUser.findByPk(card.userId, { attributes: ['phone'] });
    const afterTimes = isUnlimited ? beforeTimes : beforeTimes - 1;
    return {
      cardId: card.id,
      cardNo: card.cardNo,
      productName: card.productName,
      userPhone: this.maskPhone(userInfo?.phone),
      beforeTimes,
      afterTimes,
      flowNo,
      cardStatus: !isUnlimited && afterTimes === 0 ? 3 : 2,
      verifiedAt: new Date(),
    };
  }

  /**
   * 商户侧: 线下退款登记 (仅登记事实, 不发起任何资金操作)
   * 仅 MERCHANT_OWNER; 仅 used_times=0 可登记
   */
  public async offlineRefund(
    user: JwtPayload,
    cardId: number,
    body: { refundAmount: number; refundMethod: number; operatorName?: string; remark?: string }
  ) {
    // 仅商户总管理员
    const isOwner = user.principalType === 'MERCHANT_ADMIN' && user.isOwner === 1 && user.storeId === 0;
    if (!isOwner) throw new BizError(10003, '仅商户总管理员可登记线下退款');

    if (!body.refundAmount || body.refundAmount < 0) throw new BizError(10002, '退款金额不合法');
    if (![1, 2, 3].includes(body.refundMethod)) throw new BizError(10002, '退款方式不合法');

    const card = await MemberTimesCard.findByPk(cardId);
    if (!card) throw new BizError(70014, '次卡不存在');
    if (card.storeId !== user.storeId) throw new BizError(30002, '无权操作其他商户数据');
    if (card.usedTimes !== 0) throw new BizError(70015, '次卡已有核销记录, 不可登记线下退款');
    if (![2, 4].includes(card.status)) throw new BizError(70014, '次卡状态异常, 不可登记');

    const refundNo = genNo('RF');
    const flowNo = genNo(NO_PREFIX.FLOW);
    const remainTimes = card.remainTimes;

    await sequelize.transaction(async (t) => {
      // ① 卡片置已退款 + 剩余清零 (条件更新保证状态一致)
      const [affected] = await MemberTimesCard.update(
        { status: 5, remainTimes: 0, version: sequelize.literal('version + 1') } as any,
        { where: { id: card.id, usedTimes: 0, status: { [Op.in]: [2, 4] } }, transaction: t }
      );
      if (affected === 0) throw new BizError(70015, '次卡已有核销记录, 不可登记线下退款');

      // ② 写线下退款登记 (uk_card 保证一卡只登记一次)
      try {
        await TimesCardRefundRecord.create(
          {
            refundNo,
            cardId: card.id,
            cardNo: card.cardNo,
            userId: card.userId,
            storeId: card.storeId,
            productId: card.productId,
            totalTimes: card.totalTimes,
            usedTimes: card.usedTimes,
            refundTimes: remainTimes,
            refundAmount: body.refundAmount,
            refundMethod: body.refundMethod,
            operatorAdminId: user.principalId,
            operatorName: body.operatorName,
            remark: body.remark,
          },
          { transaction: t }
        );
      } catch (e: any) {
        if (e?.name === 'SequelizeUniqueConstraintError') {
          throw new BizError(70010, '该次卡已登记过线下退款');
        }
        throw e;
      }

      // ③ 写线下退款扣减流水 (剩余次数清零)
      await TimesCardFlow.create(
        {
          flowNo,
          cardId: card.id,
          userId: card.userId,
          storeId: card.storeId,
          productId: card.productId,
          flowType: 3,
          changeTimes: -remainTimes,
          beforeTimes: remainTimes,
          afterTimes: 0,
          bizNo: refundNo,
          operatorType: 2,
          operatorId: user.principalId,
          remark: body.remark,
        },
        { transaction: t }
      );
      // 红线: 不写任何资金流水, 不调用第三方接口
    });

    return {
      cardId: card.id,
      cardNo: card.cardNo,
      refundNo,
      refundAmount: body.refundAmount,
      cardStatus: 5,
      cardStatusName: CARD_STATUS_NAME[5],
      flowNo,
    };
  }

  // ---------- 私有方法 ----------

  /** 校验卡属于当前C端用户 */
  private async getOwnedCard(userId: number, cardId: number): Promise<MemberTimesCard> {
    const card = await MemberTimesCard.findByPk(cardId);
    if (!card) throw new BizError(70014, '次卡不存在');
    if (card.userId !== userId) throw new BizError(10003, '无权查看该次卡');
    return card;
  }

  /** 校验卡可核销/可出示: 生效中 + 未过期 + 剩余>0 (不限次卡 totalTimes=0 不校验剩余) */
  private assertCardUsable(card: MemberTimesCard) {
    if (card.status !== 2) throw new BizError(70014, '次卡已过期/已用完/已冻结');
    if (card.expireAt && card.expireAt.getTime() < Date.now()) {
      throw new BizError(70014, '次卡已过期');
    }
    if (card.totalTimes > 0 && card.remainTimes <= 0) throw new BizError(70003, '次卡剩余次数不足');
  }

  /** 商户侧卡数据权限: 商户管理员仅本商户, 门店管理员仅本店购买的卡 */
  private assertMerchantCardPermission(user: JwtPayload, card: MemberTimesCard) {
    if (user.principalType === 'MERCHANT_ADMIN') {
      if (card.storeId !== user.storeId) throw new BizError(30002, '无权操作其他门店数据');
    } else if (user.principalType !== 'SUPER_ADMIN' && user.principalType !== 'SALESPERSON') {
      throw new BizError(10003, '无权限操作');
    }
  }

  /**
   * 适用范围判定 (卡内快照)
   * 2 仅本门店 → 核销门店=卡所属门店; 3 指定门店 → 核销门店=快照门店
   */
  private isCardAvailable(card: MemberTimesCard, verifyStoreId: number): boolean {
    switch (card.scopeType) {
      case 2: return verifyStoreId === card.storeId;
      case 3: return verifyStoreId === card.scopeStoreId;
      default: return false;
    }
  }

  /** 卡的适用门店名称 (用于C端展示); 单店模型下门店即主体 */
  private availableStoreNames(card: MemberTimesCard, storeMap: Map<number, string>): string[] {
    const targetId = card.scopeType === 3 ? card.scopeStoreId : card.storeId;
    const n = storeMap.get(targetId);
    return n ? [n] : [];
  }

  /** 解析核销门店: 核销必须在资源(次卡)所属门店; 门店管理员强制本店 */
  private async resolveVerifyStoreId(user: JwtPayload, resourceStoreId: number, clientStoreId?: number): Promise<number> {
    if (user.principalType === 'MERCHANT_ADMIN' && user.storeId > 0) {
      if (user.storeId !== resourceStoreId) throw new BizError(30005, '核销门店与次卡归属不一致');
      return user.storeId;
    }
    if (clientStoreId) {
      if (clientStoreId !== resourceStoreId) throw new BizError(30005, '核销门店与次卡归属不一致');
      return clientStoreId;
    }
    return resourceStoreId;
  }

  /** 生成一次性核销凭证: 同卡旧有效码置失效 */
  private async createVerifyCode(card: MemberTimesCard, codeType: 1 | 2, storeId?: number) {
    const codeNo = crypto.randomBytes(16).toString('hex'); // 32位随机串
    const expireAt = new Date(Date.now() + VERIFY_CODE_TTL_SECONDS * 1000);

    await sequelize.transaction(async (t) => {
      await VerifyCode.update(
        { status: 3 },
        { where: { bizType: 1, bizId: card.id, status: 1 }, transaction: t }
      );
      await VerifyCode.create(
        {
          codeNo,
          bizType: 1,
          bizId: card.id,
          codeType,
          userId: card.userId,
          storeId: storeId ?? card.storeId,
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
      tips: '请向店员出示此二维码, 二维码2分钟内有效',
    };
  }

  private maskPhone(phone?: string): string {
    if (!phone) return '';
    return phone.replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2');
  }
}

export default new TimesCardService();
