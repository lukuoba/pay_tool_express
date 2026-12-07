import { Op } from 'sequelize';
import sequelize from '@/db';
import AppUser from '@/models/AppUser';
import MemberCoupon from '@/models/MemberCoupon';
import MemberTimesCard from '@/models/MemberTimesCard';
import CouponUseRecord from '@/models/CouponUseRecord';
import MemberLevelConfig from '@/models/MemberLevelConfig';
import MerchantSalesperson from '@/models/MerchantSalesperson';
import MerchantMember from '@/models/MerchantMember';
import Store from '@/models/Store';
import { BizError } from '@/utils/error';
import { JwtPayload } from '@/middlewares/auth';

const GENDER_NAME: Record<number, string> = { 0: '未知', 1: '男', 2: '女' };
const MEMBER_LEVEL_NAME: Record<number, string> = { 0: '普通会员', 1: 'VIP', 2: '超级VIP' };
const STATUS_NAME: Record<number, string> = { 1: '正常', 2: '禁用' };

export interface MemberListQuery {
  page?: number;
  pageSize?: number;
  keyword?: string;
  storeId?: number;         // 可选门店筛选, 仅返回归属该门店的会员
  registerOnly?: number; // 1 只看已注册会员, 0/不传 = 有本门店资产(券/次卡)或已注册
}

class MemberService {
  /**
   * 解析目标门店 ID 并校验数据权限 (复用 ProductService 约定)
   */
  private async resolveStoreId(user: JwtPayload, bodyStoreId?: number): Promise<number> {
    if (user.principalType === 'MERCHANT_ADMIN') {
      if (!user.storeId) throw new BizError(10002, '缺少门店信息');
      return user.storeId;
    }
    if (!bodyStoreId) throw new BizError(10002, '缺少门店ID');
    if (user.principalType === 'SALESPERSON') {
      const rel = await MerchantSalesperson.findOne({
        where: { salespersonId: user.principalId, storeId: bodyStoreId, status: 1 },
      });
      if (!rel) throw new BizError(10003, '无权操作该门店');
    }
    return bodyStoreId;
  }

  /**
   * 会员数据范围: 按 (store_id, user_id) 归属, 会员只属单店、不跨店
   * 门店管理员: 仅本门店 (merchant_member.store_id = token.storeId)
   * 平台/商户级管理员: 可选 storeId 筛选单店
   */
  private async memberScope(user: JwtPayload, storeId: number, storeIdParam?: number): Promise<Record<string, any>> {
    const where: Record<string, any> = { storeId };
    // 分店管理员硬锁本店, 忽略客户端 storeId
    if (user.principalType === 'MERCHANT_ADMIN' && user.storeId > 0) {
      where.storeId = user.storeId;
      return where;
    }
    // 可选 storeId 筛选: 校验门店存在 + 归属
    const targetStoreId = Number(storeIdParam);
    if (Number.isInteger(targetStoreId) && targetStoreId > 0) {
      const store = await Store.findOne({
        where: { id: targetStoreId, deletedAt: { [Op.is]: null } } as any,
        attributes: ['id'],
      });
      if (!store) throw new BizError(30005, '门店不存在');
      if (user.principalType === 'MERCHANT_ADMIN' && store.id !== user.storeId) {
        throw new BizError(10003, '无权查看该门店的会员');
      }
      where.storeId = targetStoreId;
    }
    return where;
  }

  /**
   * 本门店会员列表
   * 判定: merchant_member 表中存在绑定关系; 门店管理员仅返回绑定到本门店的会员
   */
  public async list(user: JwtPayload, query: MemberListQuery) {
    const storeId = await this.resolveStoreId(user, query.storeId);
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 10));

    // 第一步: 从绑定表拿数据范围内的 user_id 集合
    const boundRows = await MerchantMember.findAll({
      where: await this.memberScope(user, storeId, query.storeId),
      attributes: ['userId'],
    });
    const boundUserIds = boundRows.map((r) => r.userId);

    if (!boundUserIds.length) {
      return { total: 0, page, pageSize, list: [] };
    }

    // 第二步: 查 app_user 中这些已绑定用户
    let where: Record<string, any> = {
      id: { [Op.in]: boundUserIds },
      isGuest: 0,
      phone: { [Op.ne]: null },
    };
    const keyword = String(query.keyword || '').trim();
    if (keyword) {
      const kwInt = Number(keyword);
      const orConds: any[] = [
        { nickname: { [Op.like]: `%${keyword}%` } },
        { phone: { [Op.like]: `%${keyword}%` } },
        { userNo: { [Op.like]: `%${keyword}%` } },
      ];
      if (Number.isInteger(kwInt) && kwInt > 0) orConds.push({ id: kwInt });
      where = { ...where, [Op.or]: orConds };
    }

    const { rows, count } = await AppUser.findAndCountAll({
      where,
      order: [['id', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });

    if (!rows.length) {
      return { total: 0, page, pageSize, list: [] };
    }

    // 批量补会员等级名 + 本门店下的资产统计
    const levelIds = [...new Set(rows.map((u) => u.memberLevel))];
    const levelMap = await this.buildLevelNameMap(levelIds);
    const userIdList = rows.map((u) => u.id);
    const [couponMap, couponActiveMap, timesCardMap] = await Promise.all([
      this.buildCountMap(MemberCoupon, { storeId, userId: { [Op.in]: userIdList } }, 'userId'),
      this.buildCountMap(MemberCoupon, { storeId, userId: { [Op.in]: userIdList }, status: 1 }, 'userId'),
      this.buildCountMap(MemberTimesCard, { storeId, userId: { [Op.in]: userIdList } }, 'userId'),
    ]);

    return {
      total: count,
      page,
      pageSize,
      list: rows.map((u) => ({
        userId: u.id,
        userNo: u.userNo,
        nickname: u.nickname || '',
        avatar: u.avatar || '',
        phone: u.phone || '',
        gender: u.gender,
        genderName: GENDER_NAME[u.gender] ?? '未知',
        birthday: u.birthday,
        memberLevel: u.memberLevel,
        memberLevelName: levelMap.get(u.memberLevel) || MEMBER_LEVEL_NAME[u.memberLevel] || '普通会员',
        isGuest: u.isGuest,
        hasRecharged: u.hasRecharged,
        couponCount: couponMap.get(u.id) || 0,
        activeCouponCount: couponActiveMap.get(u.id) || 0,
        timesCardCount: timesCardMap.get(u.id) || 0,
        totalBalance: 0,
        frozenAmount: 0,
        status: u.status,
        statusName: STATUS_NAME[u.status] || '正常',
        createdAt: u.createdAt,
      })),
    };
  }

  /**
   * 商家端会员详情
   * 判定: merchant_member 表中存在 (storeId, memberUserId) 绑定关系
   */
  public async detail(user: JwtPayload, memberUserId: number, storeIdParam?: number) {
    const storeId = await this.resolveStoreId(user, storeIdParam);
    if (!Number.isInteger(memberUserId) || memberUserId <= 0) throw new BizError(10002, '用户ID不合法');

    const member = await AppUser.findOne({ where: { id: memberUserId, isGuest: 0 } });
    if (!member) throw new BizError(10002, '会员不存在');

    // 校验: 该会员是否在数据范围内 (门店管理员仅本门店)
    const bound = await MerchantMember.findOne({
      where: { ...await this.memberScope(user, storeId), userId: memberUserId },
    });
    if (!bound) throw new BizError(10003, '该会员不在本门店名下');

    const levelMap = await this.buildLevelNameMap([member.memberLevel]);
    const levelName = levelMap.get(member.memberLevel) || MEMBER_LEVEL_NAME[member.memberLevel] || '普通会员';

    const [couponCount, activeCouponCount, timesCardCount] = await Promise.all([
      MemberCoupon.count({ where: { storeId, userId: memberUserId } }),
      MemberCoupon.count({ where: { storeId, userId: memberUserId, status: 1 } }),
      MemberTimesCard.count({ where: { storeId, userId: memberUserId } }),
    ]);

    // 最近一次在本门店的核销/消费记录 (券核销)
    const latestUse = await CouponUseRecord.findOne({
      where: { storeId, userId: memberUserId },
      order: [['createdAt', 'DESC']],
      attributes: ['createdAt', 'storeId', 'orderNo'],
    });

    return {
      userId: member.id,
      userNo: member.userNo,
      nickname: member.nickname || '',
      avatar: member.avatar || '',
      phone: member.phone || '',
      gender: member.gender,
      genderName: GENDER_NAME[member.gender] ?? '未知',
      birthday: member.birthday,
      memberLevel: member.memberLevel,
      memberLevelName: levelName,
      hasRecharged: member.hasRecharged,
      status: member.status,
      statusName: STATUS_NAME[member.status] || '正常',
      registeredAt: member.createdAt,
      assets: {
        totalBalance: 0, // 余额桶表落地后替换
        frozenAmount: 0,
        couponCount,
        activeCouponCount,
        timesCardCount,
      },
      latestConsume: latestUse
        ? {
            at: latestUse.createdAt,
            storeId: latestUse.storeId,
            orderNo: latestUse.orderNo,
          }
        : null,
    };
  }

  // --- helpers ---

  private async buildLevelNameMap(levels: number[]): Promise<Map<number, string>> {
    const result = new Map<number, string>();
    if (!levels.length) return result;
    const rows = await MemberLevelConfig.findAll({
      where: { level: { [Op.in]: levels } },
      attributes: ['level', 'levelName'],
    });
    for (const r of rows) result.set(r.level, r.levelName);
    return result;
  }

  private async buildCountMap(
    model: any,
    where: Record<string, any>,
    keyField: 'userId' | 'storeId' = 'userId',
    extraWhere?: Record<string, any>
  ): Promise<Map<number, number>> {
    const result = new Map<number, number>();
    const finalWhere = extraWhere ? { ...where, ...extraWhere } : where;
    const rows: any[] = await model.findAll({ where: finalWhere, attributes: [keyField, [sequelize.fn('COUNT', sequelize.col('id')), 'n']], group: [keyField] });
    for (const row of rows) result.set(Number((row as any)[keyField]), Number((row as any).n) || 0);
    return result;
  }
}

export default new MemberService();
