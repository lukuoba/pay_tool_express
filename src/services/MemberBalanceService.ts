import { Op, Transaction } from 'sequelize';
import sequelize from '@/db';
import { JwtPayload } from '@/middlewares/auth';
import { BizError } from '@/utils/error';
import { genNo, NO_PREFIX } from '@/utils/genNo';
import Store from '@/models/Store';
import AppUser from '@/models/AppUser';
import MerchantAdmin from '@/models/MerchantAdmin';
import MerchantMember from '@/models/MerchantMember';
import MemberAccount from '@/models/MemberAccount';
import MemberBalanceBucket from '@/models/MemberBalanceBucket';
import MemberFlow from '@/models/MemberFlow';
import RechargeRecord from '@/models/RechargeRecord';
import RechargeActivity from '@/models/RechargeActivity';
import RechargeActivityTier from '@/models/RechargeActivityTier';
import RechargeActivityGiftCoupon from '@/models/RechargeActivityGiftCoupon';
import RechargeActivityGiftTimesCard from '@/models/RechargeActivityGiftTimesCard';
import RechargeGiftIssueRecord from '@/models/RechargeGiftIssueRecord';
import CouponService from '@/services/CouponService';
import TimesCardService from '@/services/TimesCardService';
import { STORE_ACTIVE_STATUSES } from '@/constants/storeStatus';

interface RechargeBody {
  userId?: number;
  cashAmount?: number;
  activityId?: number;
  tierId?: number;
  remark?: string;
}

interface ConsumeBody {
  userId?: number;
  amount?: number;
  bizNo?: string;
  remark?: string;
}

class MemberBalanceService {
  private resolveStoreId(user: JwtPayload): number {
    if (user.principalType !== 'MERCHANT_ADMIN') throw new BizError(10003, '仅门店账号可操作会员储值');
    if (!user.storeId) throw new BizError(10002, '缺少门店信息');
    return user.storeId;
  }

  private async validateMember(storeId: number, userId: number) {
    if (!Number.isInteger(userId) || userId <= 0) throw new BizError(10002, '会员ID不合法');
    const store = await Store.findOne({ where: { id: storeId, status: { [Op.in]: STORE_ACTIVE_STATUSES } }, attributes: ['id'] });
    if (!store) throw new BizError(30005, '门店不存在或已停业');
    const appUser = await AppUser.findOne({ where: { id: userId, status: 1 }, attributes: ['id'] });
    if (!appUser) throw new BizError(10002, '会员不存在或已禁用');
    const member = await MerchantMember.findOne({ where: { storeId, userId }, attributes: ['id'] });
    if (!member) throw new BizError(10003, '该会员尚未绑定本门店');
  }

  private async syncAccountBalance(account: MemberAccount, t: Transaction) {
    const balance = await MemberBalanceBucket.sum('remainAmount', {
      where: {
        storeId: account.storeId,
        userId: account.userId,
        status: 1,
        remainAmount: { [Op.gt]: 0 },
        [Op.or]: [{ expireAt: null }, { expireAt: { [Op.gt]: new Date() } }],
      },
      transaction: t,
    });
    await account.update(
      { totalBalance: Number(balance) || 0, version: sequelize.literal('version + 1') } as any,
      { transaction: t }
    );
    return account.totalBalance;
  }

  private async addBucket(params: {
    userId: number; storeId: number; rechargeRecordId: number; activityId: number;
    bucketType: number; amount: number; expireAt: Date | null; bizNo: string;
    operator: JwtPayload; operatorName: string; remark?: string;
  }, t: Transaction) {
    const bucket = await MemberBalanceBucket.create({
      bucketNo: genNo(NO_PREFIX.BUCKET),
      userId: params.userId,
      storeId: params.storeId,
      rechargeRecordId: params.rechargeRecordId,
      activityId: params.activityId,
      bucketType: params.bucketType,
      totalAmount: params.amount,
      usedAmount: 0,
      remainAmount: params.amount,
      expireAt: params.expireAt,
      status: 1,
    }, { transaction: t });

    await MemberFlow.create({
      flowNo: genNo(NO_PREFIX.FLOW),
      userId: params.userId,
      storeId: params.storeId,
      bucketId: bucket.id,
      flowType: params.bucketType,
      changeAmount: params.amount,
      beforeAmount: 0,
      afterAmount: params.amount,
      bizNo: params.bizNo,
      operatorType: 2,
      operatorId: params.operator.principalId,
      operatorName: params.operatorName,
      remark: params.remark,
    }, { transaction: t });
    return bucket;
  }

  /** 现金充值录单: 充值记录、账户、桶、流水和活动赠品在同一事务处理 */
  public async recharge(user: JwtPayload, body: RechargeBody) {
    const storeId = this.resolveStoreId(user);
    const userId = Number(body.userId);
    const cashAmount = Number(body.cashAmount);
    if (!Number.isSafeInteger(cashAmount) || cashAmount <= 0) throw new BizError(10002, '充值金额必须为大于0的整数(分)');
    const remark = String(body.remark || '').trim();
    if (remark.length > 255) throw new BizError(10002, '备注最长255字');
    await this.validateMember(storeId, userId);
    const operator = await MerchantAdmin.findByPk(user.principalId, { attributes: ['realName'] });
    const operatorName = operator?.realName || '';

    return sequelize.transaction(async (t) => {
      const activityId = Number(body.activityId || 0);
      const tierId = Number(body.tierId || 0);
      let giftAmount = 0;
      let giftValidDays: number | null = null;
      let activity: RechargeActivity | null = null;

      if (activityId || tierId) {
        if (!Number.isInteger(activityId) || activityId <= 0 || !Number.isInteger(tierId) || tierId <= 0) {
          throw new BizError(10002, '参与活动时必须同时传activityId和tierId');
        }
        activity = await RechargeActivity.findOne({
          where: { id: activityId, storeId, status: { [Op.ne]: 3 } },
          transaction: t,
          lock: t.LOCK.UPDATE,
        });
        if (!activity) throw new BizError(70023, '充值活动不存在或已删除');
        if (activity.status !== 1) throw new BizError(70026, '充值活动已停用');
        const now = new Date();
        if ((activity.startAt && activity.startAt > now) || (activity.endAt && activity.endAt < now)) {
          throw new BizError(70025, '充值活动未开始或已结束');
        }
        if (activity.totalCount >= 0 && activity.usedCount >= activity.totalCount) {
          throw new BizError(70027, '活动参与次数已达上限');
        }
        const tier = await RechargeActivityTier.findOne({ where: { id: tierId, activityId }, transaction: t });
        if (!tier) throw new BizError(10002, '充值档位不属于当前活动');
        if (cashAmount < tier.rechargeAmount) throw new BizError(10002, '充值金额未达到所选档位');
        if (activity.perUserLimit > 0) {
          const used = await RechargeRecord.count({ where: { activityId, userId, status: 1 }, transaction: t });
          if (used >= activity.perUserLimit) throw new BizError(70027, '超出该活动每人限充次数');
        }
        giftAmount = Number(tier.giftAmount) || 0;
        giftValidDays = tier.giftValidDays;
      }

      const record = await RechargeRecord.create({
        recordNo: genNo('RC'),
        storeId,
        userId,
        activityId: activity?.id || 0,
        tierId: activity ? tierId : 0,
        cashAmount,
        giftAmount,
        creditAmount: cashAmount + giftAmount,
        payMethod: 1,
        status: 1,
        operatorType: 2,
        operatorId: user.principalId,
        operatorName,
        remark: remark || null,
      }, { transaction: t });

      let account = await MemberAccount.findOne({ where: { storeId, userId }, transaction: t, lock: t.LOCK.UPDATE });
      if (!account) {
        account = await MemberAccount.create({ accountNo: genNo(NO_PREFIX.ACCOUNT), storeId, userId }, { transaction: t });
      }

      const buckets = [];
      buckets.push(await this.addBucket({
        userId, storeId, rechargeRecordId: record.id, activityId: record.activityId,
        bucketType: 1, amount: cashAmount, expireAt: null, bizNo: record.recordNo,
        operator: user, operatorName, remark,
      }, t));
      if (giftAmount > 0) {
        buckets.push(await this.addBucket({
          userId, storeId, rechargeRecordId: record.id, activityId: record.activityId,
          bucketType: 2, amount: giftAmount,
          expireAt: giftValidDays ? new Date(Date.now() + giftValidDays * 86400000) : null,
          bizNo: record.recordNo, operator: user, operatorName, remark,
        }, t));
      }
      await this.syncAccountBalance(account, t);

      if (activity) {
        await activity.update({ usedCount: activity.usedCount + 1, version: sequelize.literal('version + 1') } as any, { transaction: t });
      }
      await AppUser.update({ hasRecharged: 1 }, { where: { id: userId }, transaction: t });

      const giftIssues = activity ? await this.issueGifts(record, activity.id, tierId, t) : [];
      return {
        recordId: record.id,
        recordNo: record.recordNo,
        userId,
        storeId,
        cashAmount,
        giftAmount,
        creditAmount: record.creditAmount,
        activityId: record.activityId,
        tierId: record.tierId,
        totalBalance: account.totalBalance,
        buckets: buckets.map((b) => ({
          bucketId: b.id, bucketNo: b.bucketNo, bucketType: b.bucketType,
          totalAmount: b.totalAmount, remainAmount: b.remainAmount, expireAt: b.expireAt,
        })),
        giftIssues,
        createdAt: record.createdAt,
      };
    });
  }

  private async issueGifts(record: RechargeRecord, activityId: number, tierId: number, t: Transaction) {
    const [couponGifts, cardGifts] = await Promise.all([
      RechargeActivityGiftCoupon.findAll({ where: { activityId, tierId }, transaction: t }),
      RechargeActivityGiftTimesCard.findAll({ where: { activityId, tierId }, transaction: t }),
    ]);
    const result: any[] = [];

    for (const gift of couponGifts) {
      const issue = await RechargeGiftIssueRecord.create({
        activityId, tierId, rechargeOrderNo: record.recordNo, userId: record.userId, storeId: record.storeId,
        giftType: 1, giftRefId: gift.couponId, quantity: gift.quantity,
      }, { transaction: t });
      try {
        await CouponService.issueForRecharge(gift.couponId, record.userId, gift.quantity, t);
        await issue.update({ issuedCount: gift.quantity, status: 2 }, { transaction: t });
      } catch (error) {
        await issue.update({ status: 3, failReason: error instanceof Error ? error.message.slice(0, 255) : '发放失败' }, { transaction: t });
      }
      result.push({ giftType: 1, giftRefId: gift.couponId, quantity: gift.quantity, issuedCount: issue.issuedCount, status: issue.status });
    }

    for (const gift of cardGifts) {
      const issue = await RechargeGiftIssueRecord.create({
        activityId, tierId, rechargeOrderNo: record.recordNo, userId: record.userId, storeId: record.storeId,
        giftType: 2, giftRefId: gift.productId, quantity: gift.quantity,
      }, { transaction: t });
      let issuedCount = 0;
      try {
        for (let i = 0; i < gift.quantity; i++) {
          await TimesCardService.issueOnPaid({
            userId: record.userId, productId: gift.productId, storeId: record.storeId,
            orderNo: `${record.recordNo}-G${gift.id}-${i + 1}`, payAmount: 0,
          }, t);
          issuedCount++;
        }
        await issue.update({ issuedCount, status: 2 }, { transaction: t });
      } catch (error) {
        await issue.update({ issuedCount, status: 3, failReason: error instanceof Error ? error.message.slice(0, 255) : '发放失败' }, { transaction: t });
      }
      result.push({ giftType: 2, giftRefId: gift.productId, quantity: gift.quantity, issuedCount, status: issue.status });
    }
    return result;
  }

  /** 余额消费: 锁账户与桶，按有效期、赠送优先顺序扣减 */
  public async consume(user: JwtPayload, body: ConsumeBody) {
    const storeId = this.resolveStoreId(user);
    const userId = Number(body.userId);
    const amount = Number(body.amount);
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new BizError(10002, '消费金额必须为大于0的整数(分)');
    const remark = String(body.remark || '').trim();
    if (remark.length > 255) throw new BizError(10002, '消费说明最长255字');
    const suppliedBizNo = String(body.bizNo || '').trim();
    if (suppliedBizNo.length > 32) throw new BizError(10002, '业务单号最长32字');
    await this.validateMember(storeId, userId);
    const operator = await MerchantAdmin.findByPk(user.principalId, { attributes: ['realName'] });
    const operatorName = operator?.realName || '';
    const bizNo = suppliedBizNo || genNo('BC');

    if (suppliedBizNo) {
      const existing = await MemberFlow.findAll({ where: { storeId, userId, flowType: 3, bizNo: suppliedBizNo } });
      if (existing.length) {
        const totalBalance = await MemberBalanceBucket.sum('remainAmount', {
          where: { storeId, userId, status: 1, remainAmount: { [Op.gt]: 0 }, [Op.or]: [{ expireAt: null }, { expireAt: { [Op.gt]: new Date() } }] },
        });
        return { userId, storeId, amount: -existing.reduce((sum, f) => sum + Number(f.changeAmount), 0), totalBalance: Number(totalBalance) || 0, bizNo: suppliedBizNo, idempotent: true };
      }
    }

    return sequelize.transaction(async (t) => {
      const account = await MemberAccount.findOne({ where: { storeId, userId }, transaction: t, lock: t.LOCK.UPDATE });
      if (!account) throw new BizError(70029, '会员账户不存在');
      const buckets = await MemberBalanceBucket.findAll({
        where: { storeId, userId, status: 1, remainAmount: { [Op.gt]: 0 } },
        order: [sequelize.literal('expire_at IS NULL ASC'), ['expireAt', 'ASC'], ['bucketType', 'DESC'], ['id', 'ASC']],
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
      const now = new Date();
      let available = 0;
      const usable: MemberBalanceBucket[] = [];
      for (const bucket of buckets) {
        if (bucket.expireAt && bucket.expireAt <= now) {
          const before = Number(bucket.remainAmount);
          await bucket.update({ remainAmount: 0, status: 2, version: sequelize.literal('version + 1') } as any, { transaction: t });
          await MemberFlow.create({
            flowNo: genNo(NO_PREFIX.FLOW), userId, storeId, bucketId: bucket.id, flowType: 6,
            changeAmount: -before, beforeAmount: before, afterAmount: 0, bizNo,
            operatorType: 0, operatorId: 0, operatorName: '系统', remark: '余额过期清零',
          }, { transaction: t });
          continue;
        }
        available += Number(bucket.remainAmount);
        usable.push(bucket);
      }
      if (available < amount) throw new BizError(70028, '余额不足');

      let need = amount;
      for (const bucket of usable) {
        if (need <= 0) break;
        const before = Number(bucket.remainAmount);
        const deduct = Math.min(before, need);
        const after = before - deduct;
        const [affected] = await MemberBalanceBucket.update({
          usedAmount: sequelize.literal(`used_amount + ${deduct}`),
          remainAmount: after,
          status: after === 0 ? 3 : 1,
          version: sequelize.literal('version + 1'),
        } as any, { where: { id: bucket.id, version: bucket.version, remainAmount: { [Op.gte]: deduct } }, transaction: t });
        if (!affected) throw new BizError(70028, '余额发生变动，请重试');
        await MemberFlow.create({
          flowNo: genNo(NO_PREFIX.FLOW), userId, storeId, bucketId: bucket.id, flowType: 3,
          changeAmount: -deduct, beforeAmount: before, afterAmount: after, bizNo,
          operatorType: 2, operatorId: user.principalId, operatorName, remark: remark || null,
        }, { transaction: t });
        need -= deduct;
      }
      await this.syncAccountBalance(account, t);
      return { userId, storeId, amount, totalBalance: account.totalBalance, bizNo, idempotent: false };
    });
  }
}

export default new MemberBalanceService();
