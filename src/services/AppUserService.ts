import jwt from 'jsonwebtoken';
import { Transaction, Op } from 'sequelize';
import sequelize from '@/db';
import AppUser from '@/models/AppUser';
import AppUserIdentity, { IDENTITY_PLATFORM } from '@/models/AppUserIdentity';
import Store from '@/models/Store';
import MemberLevelConfig from '@/models/MemberLevelConfig';
import MemberTimesCard from '@/models/MemberTimesCard';
import TimesCardFlow from '@/models/TimesCardFlow';
import MemberCoupon from '@/models/MemberCoupon';
import CouponUseRecord from '@/models/CouponUseRecord';
import TimesCardRefundRecord from '@/models/TimesCardRefundRecord';
import VerifyCode from '@/models/VerifyCode';
import { genNo } from '@/utils/genNo';
import { BizError } from '@/utils/error';
import { isValidPhone } from '@/utils/validate';
import { isStoreActive, STORE_STATUS_BLOCK_MESSAGE } from '@/constants/storeStatus';

const JWT_SECRET = process.env.JWT_SECRET || 'shop_tool_express_secret';
const JWT_EXPIRES_IN: string = process.env.JWT_EXPIRES_IN || '30d';

export interface WxSession {
  openid: string;
  unionid?: string;
}

export interface AlipaySession {
  openId: string;
  unionId?: string;
}

export interface RegisterParams {
  phone: string;
  storeId: number; // 注册门店, 必填
  nickname?: string;
  avatar?: string;
  gender?: number; // 0未知 1男 2女
  birthday?: string; // YYYY-MM-DD
}

/** 游客注册合并时需迁移 userId 的业务表 */
const USER_DATA_MODELS = [MemberTimesCard, TimesCardFlow, MemberCoupon, CouponUseRecord, TimesCardRefundRecord, VerifyCode];

class AppUserService {
  /**
   * 微信授权登录: 不存在则创建游客, 返回 token
   */
  public async wxLogin(wx: WxSession): Promise<{ token: string; user: AppUser }> {
    const user = await this.resolveIdentity(IDENTITY_PLATFORM.WECHAT, wx.openid, wx.unionid);
    return this.issueToken(user);
  }

  /**
   * 支付宝授权登录: 不存在则创建游客, 返回 token
   */
  public async alipayLogin(ali: AlipaySession): Promise<{ token: string; user: AppUser }> {
    const user = await this.resolveIdentity(IDENTITY_PLATFORM.ALIPAY, ali.openId, ali.unionId);
    return this.issueToken(user);
  }

  /**
   * 注册(绑定手机号): 游客 -> VIP
   * 若手机号已被其他已注册账号占用, 将当前游客数据合并到目标账号并返回目标账号的新 token
   */
  public async register(userId: number, params: RegisterParams): Promise<{ token: string; user: AppUser }> {
    const { phone, storeId, nickname, avatar, gender, birthday } = params;
    if (!isValidPhone(phone)) {
      throw new BizError(20001, '手机号格式错误');
    }
    if (!Number.isInteger(storeId) || storeId <= 0) {
      throw new BizError(10002, '门店ID不合法');
    }

    // 注册必须绑定有效门店
    const store = await Store.findOne({
      where: { id: storeId, deletedAt: { [Op.is]: null } } as any,
    });
    if (!store) throw new BizError(30005, '门店不存在');
    if (!isStoreActive(store.status)) {
      throw new BizError(30006, STORE_STATUS_BLOCK_MESSAGE[store.status] || '门店状态异常, 暂不可注册');
    }

    return sequelize.transaction(async (t) => {
      const user = await AppUser.findByPk(userId, { lock: t.LOCK.UPDATE, transaction: t });
      if (!user) throw new BizError(10004, '用户不存在');

      // 幂等: 已注册且同手机号, 直接返回
      if (user.isGuest === 0 && user.phone === phone) {
        await this.bindStoreOnRegister(user.id, storeId, t);
        return { token: this.signToken(user.id), user };
      }
      if (user.isGuest === 0) throw new BizError(10007, '该账号已注册, 不可重复绑定');

      // 手机号已被其他已注册用户占用 -> 合并到已有账号
      const conflict = await AppUser.findOne({
        where: { phone, isGuest: 0 },
        lock: t.LOCK.UPDATE,
        transaction: t,
      });
      if (conflict && conflict.id !== user.id) {
        const merged = await this.mergeGuestInto(user, conflict, params, t);
        await this.bindStoreOnRegister(merged.id, storeId, t);
        return { token: this.signToken(merged.id), user: merged };
      }

      // 游客 -> VIP: is_guest 1->0, member_level 0->1 (只升不降)
      await user.update(
        {
          phone,
          nickname: nickname || user.nickname,
          avatar: avatar || user.avatar,
          gender: gender ?? user.gender,
          birthday: birthday || user.birthday,
          isGuest: 0,
          memberLevel: Math.max(user.memberLevel, 1),
        },
        { transaction: t }
      );

      await this.bindStoreOnRegister(user.id, storeId, t);

      return { token: this.signToken(user.id), user };
    });
  }

  /**
   * 充值成功后升级: member_level -> 2 (只升不降)
   * 供充值回调调用, 必须在同一事务内
   */
  public async upgradeOnRecharge(userId: number, t: Transaction): Promise<void> {
    // 条件 UPDATE 保证只升不降
    const [affected] = await AppUser.update(
      { memberLevel: 2, hasRecharged: 1 },
      { where: { id: userId, memberLevel: { [Op.lt]: 2 } }, transaction: t }
    );
    void affected;
  }

  /**
   * 获取用户等级权益
   */
  public async getLevelInfo(userId: number) {
    const user = await AppUser.findByPk(userId);
    if (!user) throw new BizError(10004, '用户不存在');
    const config = await MemberLevelConfig.findOne({ where: { level: user.memberLevel } });
    return {
      userNo: user.userNo,
      nickname: user.nickname,
      avatar: user.avatar,
      isGuest: user.isGuest,
      memberLevel: user.memberLevel,
      levelName: config?.levelName || '普通用户',
      discountRate: config?.discountRate ?? 10000,
      hasRecharged: user.hasRecharged,
    };
  }

  /**
   * 等级列表 (C端展示)
   */
  public async getLevelList() {
    return MemberLevelConfig.findAll({ order: [['level', 'ASC']] });
  }

  /**
   * 按 (platform, openId) 解析用户身份: 命中身份 -> 回退历史 openid -> 创建游客
   */
  private async resolveIdentity(platform: number, openId: string, unionId?: string): Promise<AppUser> {
    const identity = await AppUserIdentity.findOne({ where: { platform, openId } });
    if (identity) {
      const user = await AppUser.findByPk(identity.userId);
      if (user) {
        if (unionId && !identity.unionId) await identity.update({ unionId });
        return user;
      }
      // 孤儿身份(用户已不存在), 清理后重建
      await identity.destroy();
    }

    // 兼容历史数据: 早期仅存于 app_user.openid
    let user = await AppUser.findOne({ where: { platform, openid: openId } });
    if (!user) {
      user = await AppUser.create({
        userNo: genNo('U'),
        openid: openId,
        unionid: unionId,
        platform,
        isGuest: 1,
        memberLevel: 0,
        status: 1,
      });
    } else if (unionId && !user.unionid) {
      await user.update({ unionid: unionId });
    }

    try {
      await AppUserIdentity.create({ userId: user.id, platform, openId, unionId });
    } catch (error) {
      // 并发创建身份: 唯一索引冲突时复用已存在的身份
      const again = await AppUserIdentity.findOne({ where: { platform, openId } });
      if (!again) throw error;
      const exist = await AppUser.findByPk(again.userId);
      if (exist) return exist;
    }

    return user;
  }

  /**
   * 将游客业务数据迁移到已有注册账号, 合并等级/充值标记后删除游客
   */
  private async mergeGuestInto(
    guest: AppUser,
    target: AppUser,
    params: RegisterParams,
    t: Transaction
  ): Promise<AppUser> {
    const { nickname, avatar, gender, birthday } = params;
    for (const model of USER_DATA_MODELS) {
      await (model as any).update({ userId: target.id }, { where: { userId: guest.id }, transaction: t });
    }
    await AppUserIdentity.update({ userId: target.id }, { where: { userId: guest.id }, transaction: t });

    await target.update(
      {
        nickname: target.nickname || nickname || guest.nickname,
        avatar: target.avatar || avatar || guest.avatar,
        gender: target.gender || gender || guest.gender,
        birthday: target.birthday || birthday || guest.birthday,
        memberLevel: Math.max(target.memberLevel, guest.memberLevel, 1),
        hasRecharged: target.hasRecharged || guest.hasRecharged,
      },
      { transaction: t }
    );

    await guest.destroy({ transaction: t });
    return target;
  }

  /**
   * 校验账号状态并签发 token
   */
  private issueToken(user: AppUser): { token: string; user: AppUser } {
    if (user.status !== 1) {
      throw new BizError(10003, '账号已被禁用');
    }
    return { token: this.signToken(user.id), user };
  }

  private signToken(userId: number): string {
    return jwt.sign(
      {
        principalType: 'APP_USER',
        principalId: userId,
        storeId: 0,
        isOwner: 0,
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN as any }
    );
  }

  /**
   * 建立门店-会员绑定 (幂等): 首次接触某门店时调用
   * 已绑定则跳过; 未绑定则插入新记录
   */
  public async bindStore(userId: number, storeId: number, source: number = 1): Promise<void> {
    if (!Number.isInteger(storeId) || storeId <= 0) return;
    if (!Number.isInteger(userId) || userId <= 0) return;
    const MerchantMember = (await import('@/models/MerchantMember')).default;
    await MerchantMember.findOrCreate({
      where: { storeId, userId },
      defaults: {
        storeId,
        userId,
        source,
        boundAt: new Date(),
      },
    });
  }

  /**
   * 注册时强制绑定门店 (幂等): 按 (storeId, userId) 建立/复用绑定关系
   */
  private async bindStoreOnRegister(userId: number, storeId: number, t: Transaction) {
    const MerchantMember = (await import('@/models/MerchantMember')).default;
    await MerchantMember.findOrCreate({
      where: { storeId, userId },
      defaults: {
        storeId,
        userId,
        source: 1,
        boundAt: new Date(),
      },
      transaction: t,
    });
  }
}

export default new AppUserService();
