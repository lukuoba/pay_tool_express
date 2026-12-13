import { QueryTypes, Op } from 'sequelize';
import sequelize from '@/db';
import Store from '@/models/Store';
import MerchantMember from '@/models/MerchantMember';
import { BizError } from '@/utils/error';
import { CST_OFFSET_MS, formatDateTime, makeCstDate } from '@/utils/datetime';
import { JwtPayload } from '@/middlewares/auth';
import { STORE_ACTIVE_STATUSES } from '@/constants/storeStatus';

export type MemberStatsRange = 'today' | 'yesterday' | 'last7' | 'last30';

export interface MemberStatsResult {
  storeId: number;          // 0 = 全部门店
  storeName: string;
  range: MemberStatsRange;
  totalMemberCount: number; // 截止 compareEndAt 的会员总数 (去重 userId)
  newMemberCount: number;   // 时间窗口内的新增 = bound_at 落在 (compareStartAt, compareEndAt] 的 DISTINCT user_id
  compareEndAt: string;     // 快照时刻
  compareStartAt: string;   // 对比基线时刻
}

class StoreStatsService {
  /** 取某一时刻的 UTC+8 日历分量 */
  private cstParts(d: Date) {
    const cst = new Date(d.getTime() + CST_OFFSET_MS);
    return {
      year: cst.getUTCFullYear(),
      month: cst.getUTCMonth(),
      day: cst.getUTCDate(),
    };
  }

  /**
   * 时间窗口 (本地时区)
   * ------------------------------------------------------------------
   * range        compareStartAt       compareEndAt              含义
   * ------------------------------------------------------------------
   * today        昨日 23:59:59        请求时刻                  今日到现在的新增
   * yesterday    前日 23:59:59        昨日 23:59:59             昨日新增
   * last7        7 天前 23:59:59      昨日 23:59:59             近 7 日累计新增 (不含今天)
   * last30       30 天前 23:59:59     昨日 23:59:59             近 30 日累计新增 (不含今天)
   * ------------------------------------------------------------------
   *
   * 语义: newMemberCount = COUNT(<=end) - COUNT(<=start)
   *      等价于 bound_at > start AND bound_at <= end
   */
  private resolveRange(range: MemberStatsRange): { start: Date; end: Date } {
    const now = new Date();

    let end: Date;
    if (range === 'today') {
      // 今日新增: end = 请求时刻
      end = now;
    } else {
      // 其他: end = 昨日 23:59:59 (UTC+8)
      const { year, month, day } = this.cstParts(new Date(now.getTime() - 86400000));
      end = makeCstDate(year, month, day, 23, 59, 59);
    }

    let daysBack: number;
    switch (range) {
      case 'today':     daysBack = 1;  break; // start = 昨日 23:59:59
      case 'yesterday': daysBack = 1;  break;
      case 'last7':     daysBack = 7;  break;
      case 'last30':    daysBack = 30; break;
      default:          throw new BizError(10002, 'range 不合法');
    }
    const { year, month, day } = this.cstParts(new Date(end.getTime() - daysBack * 86400000));
    const start = makeCstDate(year, month, day, 23, 59, 59);

    return { start, end };
  }

  /**
   * 会员统计: 会员总数 (截止快照时刻) + 指定时间窗口内新增
   * storeId > 0: 单门店统计 (merchant_member.store_id)
   * storeId = 0 / 不传: 门店账号回退本门店; 超管为全部门店汇总; 代理商为归属门店汇总
   * 门店老板与门店员工权限一致, 均仅可查看本门店
   */
  public async memberStats(user: JwtPayload, storeId?: number, range: MemberStatsRange = 'yesterday'): Promise<MemberStatsResult> {
    const resolvedStoreId = storeId ?? 0;
    if (!Number.isInteger(resolvedStoreId) || resolvedStoreId < 0) throw new BizError(10002, 'storeId 不合法');
    if (!['today', 'yesterday', 'last7', 'last30'].includes(range)) throw new BizError(10002, 'range 不合法, 可选值: today / yesterday / last7 / last30');

    const requestedAll = resolvedStoreId === 0;
    let targetStoreId = 0;
    let storeName = '全部门店';

    if (requestedAll) {
      if (user.principalType === 'MERCHANT_ADMIN') {
        // 门店管理员仅本门店: 不传 storeId 时回退到本门店
        if (!user.storeId) throw new BizError(10002, '缺少门店信息');
        targetStoreId = user.storeId;
        const s = await Store.findByPk(targetStoreId, { attributes: ['storeName'] });
        storeName = s?.storeName || '';
      } else if (user.principalType === 'SUPER_ADMIN' || user.principalType === 'SALESPERSON') {
        targetStoreId = 0; // 全部门店 (代理商按下方归属集过滤)
      } else {
        throw new BizError(10003, '无权查看全部门店汇总');
      }
    } else {
      const found = await Store.findOne({ where: { id: resolvedStoreId, status: { [Op.in]: STORE_ACTIVE_STATUSES } } });
      if (!found) throw new BizError(30005, '门店不存在或已停业');
      storeName = found.storeName || '';
      targetStoreId = found.id;

      if (user.principalType === 'MERCHANT_ADMIN') {
        if (user.storeId !== targetStoreId) throw new BizError(10003, '门店管理员只能查看自身门店');
      } else if (user.principalType === 'SUPER_ADMIN') {
        // 超管可查所有门店
      } else if (user.principalType === 'SALESPERSON') {
        const MerchantSalesperson = (await import('@/models/MerchantSalesperson')).default;
        const rel = await MerchantSalesperson.findOne({
          where: { salespersonId: user.principalId, storeId: targetStoreId, status: 1 },
        });
        if (!rel) throw new BizError(10003, '无权操作该门店');
      } else {
        throw new BizError(10003, '无权操作');
      }
    }

    const { start, end } = this.resolveRange(range);
    const startStr = formatDateTime(start)!;
    const endStr = formatDateTime(end)!;

    // 统一 where 条件: 按 store_id 统计 (会员只属单店、不跨门店)
    let baseWhereClause: string;
    let baseWhereParams: any[] = [];
    if (targetStoreId === 0) {
      if (user.principalType === 'SALESPERSON') {
        // 代理商仅统计其归属门店
        const MerchantSalesperson = (await import('@/models/MerchantSalesperson')).default;
        const rels = await MerchantSalesperson.findAll({
          where: { salespersonId: user.principalId, status: 1 },
          attributes: ['storeId'],
          raw: true,
        });
        const ids = rels.map((r) => r.storeId);
        if (ids.length === 0) {
          baseWhereClause = '1 = 0';
        } else {
          baseWhereClause = `store_id IN (${ids.map(() => '?').join(',')})`;
          baseWhereParams = ids;
        }
      } else {
        baseWhereClause = '1 = 1'; // 超管全部门店
      }
    } else {
      baseWhereClause = 'store_id = ?';
      baseWhereParams = [targetStoreId];
    }

    // 1) 会员总数 = 截止 end (昨日 23:59:59) 已绑定的去重 userId 数
    //    bound_at <= end 等价于"在 end 时刻快照中已存在"
    const totalSql = `SELECT COUNT(DISTINCT user_id) AS totalMemberCount
                      FROM merchant_member
                      WHERE ${baseWhereClause} AND bound_at <= ?`;
    const [totalRows] = await sequelize.query<any[]>(totalSql, {
      replacements: [...baseWhereParams, endStr],
      type: QueryTypes.SELECT,
    });
    const totalMemberCount = Number((totalRows as any as { totalMemberCount: number } | null)?.totalMemberCount ?? 0);

    // 2) 时间窗口内新增 = bound_at 落在 (start, end] 的去重 userId 数
    //    等价于: COUNT(<=end) - COUNT(<=start)
    const newSql = `SELECT COUNT(DISTINCT user_id) AS newMemberCount
                    FROM merchant_member
                    WHERE ${baseWhereClause} AND bound_at > ? AND bound_at <= ?`;
    const [newRows] = await sequelize.query<any[]>(newSql, {
      replacements: [...baseWhereParams, startStr, endStr],
      type: QueryTypes.SELECT,
    });
    const newMemberCount = Number((newRows as any as { newMemberCount: number } | null)?.newMemberCount ?? 0);

    return {
      storeId: targetStoreId,
      storeName,
      range,
      totalMemberCount,
      newMemberCount,
      compareStartAt: startStr,
      compareEndAt: endStr,
    };
  }
  /** 门店资金统计: 当前有效储值、累计充值/赠送/消费、今日充值/消费 */
  public async financeStats(user: JwtPayload) {
    if (user.principalType !== 'MERCHANT_ADMIN' || !user.storeId) {
      throw new BizError(10003, '仅门店账号可查看本门店资金统计');
    }
    const storeId = user.storeId;
    const store = await Store.findByPk(storeId, { attributes: ['id', 'storeName'] });
    if (!store) throw new BizError(30005, '门店不存在');

    const now = new Date();
    const { year, month, day } = this.cstParts(now);
    const todayStart = makeCstDate(year, month, day);
    const tomorrowStart = new Date(todayStart.getTime() + 86400000);

    const [storedRows, rechargeRows, consumeRows] = await Promise.all([
      sequelize.query<any>(
        `SELECT COALESCE(SUM(remain_amount), 0) AS storedAmount
         FROM member_balance_bucket
         WHERE store_id = ? AND status = 1 AND remain_amount > 0
           AND (expire_at IS NULL OR expire_at > ?)`,
        { replacements: [storeId, now], type: QueryTypes.SELECT }
      ),
      sequelize.query<any>(
        `SELECT COALESCE(SUM(cash_amount), 0) AS rechargeAmount,
                COALESCE(SUM(gift_amount), 0) AS giftAmount,
                COALESCE(SUM(CASE WHEN created_at >= ? AND created_at < ? THEN cash_amount ELSE 0 END), 0) AS todayRechargeAmount
         FROM recharge_record
         WHERE store_id = ? AND status = 1`,
        { replacements: [todayStart, tomorrowStart, storeId], type: QueryTypes.SELECT }
      ),
      sequelize.query<any>(
        `SELECT COALESCE(SUM(-change_amount), 0) AS consumeAmount,
                COALESCE(SUM(CASE WHEN created_at >= ? AND created_at < ? THEN -change_amount ELSE 0 END), 0) AS todayConsumeAmount
         FROM member_flow
         WHERE store_id = ? AND flow_type = 3`,
        { replacements: [todayStart, tomorrowStart, storeId], type: QueryTypes.SELECT }
      ),
    ]);

    return {
      storeId,
      storeName: store.storeName,
      amountUnit: 'fen',
      currency: 'CNY',
      storedAmount: Number(storedRows[0]?.storedAmount || 0),
      rechargeAmount: Number(rechargeRows[0]?.rechargeAmount || 0),
      giftAmount: Number(rechargeRows[0]?.giftAmount || 0),
      consumeAmount: Number(consumeRows[0]?.consumeAmount || 0),
      todayRechargeAmount: Number(rechargeRows[0]?.todayRechargeAmount || 0),
      todayConsumeAmount: Number(consumeRows[0]?.todayConsumeAmount || 0),
      statsAt: formatDateTime(now),
    };
  }
}

export default new StoreStatsService();
