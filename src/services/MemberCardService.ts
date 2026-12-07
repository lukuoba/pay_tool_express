import { Transaction, Op } from 'sequelize';
import MerchantMemberCard, {
  MEMBER_CARD_MENU_VALUES,
  MemberCardMenuValue,
} from '@/models/MerchantMemberCard';
import Store from '@/models/Store';
import { BizError } from '@/utils/error';
import { JwtPayload } from '@/middlewares/auth';

export interface MemberCardBody {
  storeId?: number; // 平台账号操作时必传
  cardName?: string;
  description?: string | null;
  cardImage?: string | null;
  usageNotice?: string | null;
  /** 菜单配置, 可选值 balance / coupon / timesCard */
  menuConfig?: MemberCardMenuValue[] | null;
}

class MemberCardService {
  /**
   * 查询当前门店会员卡
   * 每门店有且只有一张, 未创建时 exists=false
   */
  public async detail(user: JwtPayload, query: { storeId?: number }) {
    this.assertManageRole(user);
    const storeId = await this.resolveStoreId(user, query.storeId);
    const card = await MerchantMemberCard.findOne({ where: { storeId } });
    if (!card) return { storeId, exists: false };
    return { exists: true, ...this.toView(card) };
  }

  /**
   * C端: 根据门店ID查询该门店的会员卡 (公开, 不走权限校验)
   */
  public async detailByStore(storeId: number) {
    if (!Number.isInteger(storeId) || storeId <= 0) throw new BizError(10002, '门店ID不合法');
    const store = await Store.findOne({
      where: { id: storeId, deletedAt: { [Op.is]: null } } as any,
      attributes: ['id'],
    });
    if (!store) throw new BizError(30005, '门店不存在');
    const card = await MerchantMemberCard.findOne({ where: { storeId: store.id } });
    if (!card) return { storeId: store.id, exists: false };
    return { exists: true, ...this.toView(card) };
  }

  /**
   * 创建会员卡 (每门店唯一)
   */
  public async create(user: JwtPayload, body: MemberCardBody) {
    this.assertManageRole(user);
    const storeId = await this.resolveStoreId(user, body.storeId);

    const cardName = String(body.cardName ?? '').trim();
    if (!cardName) throw new BizError(10002, '会员卡名称不能为空');
    if (cardName.length > 128) throw new BizError(10002, '会员卡名称不能超过128字');
    const description = this.normalizeOptionalText(body.description, 512, '会员卡描述');
    const cardImage = this.normalizeOptionalText(body.cardImage, 512, '会员卡图片');
    const usageNotice = this.normalizeOptionalText(body.usageNotice, 2000, '使用须知');
    const menuConfig = this.normalizeMenuConfig(body.menuConfig);

    const existed = await MerchantMemberCard.findOne({ where: { storeId }, attributes: ['id'] });
    if (existed) throw new BizError(70024, '该门店已创建会员卡, 不可重复创建');

    try {
      const card = await MerchantMemberCard.create({
        storeId,
        cardName,
        description: description ?? null,
        cardImage: cardImage ?? null,
        usageNotice: usageNotice ?? null,
        menuConfig: menuConfig,
        createdBy: user.principalId,
        createdByType: user.principalType === 'MERCHANT_ADMIN' ? 2 : 1,
      });
      return this.toView(card);
    } catch (e: any) {
      // uk_merchant 唯一索引兜底并发重复创建
      if (e?.name === 'SequelizeUniqueConstraintError') {
        throw new BizError(70024, '该门店已创建会员卡, 不可重复创建');
      }
      throw e;
    }
  }

  /**
   * 编辑会员卡 (名称/描述/图片/使用须知/菜单配置, 传空则清空非必填字段)
   */
  public async update(user: JwtPayload, body: MemberCardBody) {
    this.assertManageRole(user);
    const storeId = await this.resolveStoreId(user, body.storeId);

    const card = await MerchantMemberCard.findOne({ where: { storeId } });
    if (!card) throw new BizError(70024, '请先创建会员卡');

    const patch: Record<string, any> = {};
    if (body.cardName !== undefined) {
      const cardName = String(body.cardName ?? '').trim();
      if (!cardName) throw new BizError(10002, '会员卡名称不能为空');
      if (cardName.length > 128) throw new BizError(10002, '会员卡名称不能超过128字');
      patch.cardName = cardName;
    }
    if (body.description !== undefined) {
      patch.description = this.normalizeOptionalText(body.description, 512, '会员卡描述') ?? null;
    }
    if (body.cardImage !== undefined) {
      patch.cardImage = this.normalizeOptionalText(body.cardImage, 512, '会员卡图片') ?? null;
    }
    if (body.usageNotice !== undefined) {
      patch.usageNotice = this.normalizeOptionalText(body.usageNotice, 2000, '使用须知') ?? null;
    }
    if (body.menuConfig !== undefined) {
      patch.menuConfig = this.normalizeMenuConfig(body.menuConfig);
    }

    if (Object.keys(patch).length > 0) {
      await card.update(patch);
    }
    return this.toView(card);
  }

  /**
   * 校验门店已创建会员卡 (供充值活动/优惠券/次卡项目创建前调用)
   */
  public async assertExists(storeId: number, bizName: string): Promise<void> {
    const card = await MerchantMemberCard.findOne({ where: { storeId }, attributes: ['id'] });
    if (!card) throw new BizError(70024, `请先创建会员卡后再创建${bizName}`);
  }

  /**
   * 内部: 为指定门店直接创建会员卡, 不走 JWT 权限校验, 支持传入事务
   * 场景: 新建门店时系统自动创建会员卡
   *
   * @throws BizError 10002 参数不合法 / 70024 已存在
   */
  public async createForMerchant(
    params: {
      storeId: number;
      cardName: string;
      description?: string | null;
      cardImage?: string | null;
      usageNotice?: string | null;
      menuConfig?: MemberCardMenuValue[] | null;
      /** 创建者类型 1平台账号 2门店管理员, 默认 1 (开店操作者多为平台侧) */
      createdByType?: number;
      createdBy?: number;
    },
    transaction?: Transaction
  ): Promise<MerchantMemberCard> {
    const storeId = Number(params.storeId);
    if (!storeId) throw new BizError(10002, '门店ID不合法');

    const cardName = String(params.cardName ?? '').trim();
    if (!cardName) throw new BizError(10002, '会员卡名称不能为空');
    if (cardName.length > 128) throw new BizError(10002, '会员卡名称不能超过128字');

    const existed = await MerchantMemberCard.findOne({
      where: { storeId },
      attributes: ['id'],
      transaction,
    });
    if (existed) throw new BizError(70024, '该门店已创建会员卡, 不可重复创建');

    try {
      const card = await MerchantMemberCard.create(
        {
          storeId,
          cardName,
          description: params.description ? String(params.description).trim() : null,
          cardImage: params.cardImage ? String(params.cardImage).trim() : null,
          usageNotice: params.usageNotice ? String(params.usageNotice).trim() : null,
          menuConfig: params.menuConfig ?? null,
          createdBy: params.createdBy ?? 0,
          createdByType: params.createdByType ?? 1,
        },
        { transaction }
      );
      return card;
    } catch (e: any) {
      if (e?.name === 'SequelizeUniqueConstraintError') {
        throw new BizError(70024, '该门店已创建会员卡, 不可重复创建');
      }
      throw e;
    }
  }

  // ---------- 私有方法 ----------

  /** 管理角色白名单: 仅超管与门店老板可操作, 门店员工与代理商不可操作 */
  private assertManageRole(user: JwtPayload) {
    if (user.principalType === 'SUPER_ADMIN') return;
    if (user.principalType === 'MERCHANT_ADMIN' && user.isOwner === 1) return;
    throw new BizError(10003, '无权限操作会员卡');
  }

  /** 解析目标门店ID: 门店管理员取 token, 平台账号取传参 */
  private async resolveStoreId(user: JwtPayload, bodyStoreId?: number): Promise<number> {
    if (user.principalType === 'MERCHANT_ADMIN') {
      if (!user.storeId) throw new BizError(10002, '缺少门店信息');
      return user.storeId;
    }
    const storeId = Number(bodyStoreId);
    if (!storeId) throw new BizError(10002, '缺少门店ID');
    return storeId;
  }

  /** 非必填文本归一化: 未传返回 undefined, 空串/null 返回 null */
  private normalizeOptionalText(value: any, max: number, label: string): string | null | undefined {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const text = String(value).trim();
    if (!text) return null;
    if (text.length > max) throw new BizError(10002, `${label}不能超过${max}字`);
    return text;
  }

  /**
   * 菜单配置归一化与校验
   * 未传 → undefined (不更新)
   * null → null (清空)
   * 数组 → 白名单过滤+去重, 非法值抛错
   */
  private normalizeMenuConfig(value: any): MemberCardMenuValue[] | null | undefined {
    if (value === undefined) return undefined;
    if (value === null) return null;
    if (!Array.isArray(value)) throw new BizError(10002, '菜单配置必须为数组');

    const whiteList = new Set<string>(MEMBER_CARD_MENU_VALUES);
    const seen = new Set<string>();
    const result: MemberCardMenuValue[] = [];
    for (const item of value) {
      const key = String(item).trim();
      if (!whiteList.has(key)) {
        throw new BizError(
          10002,
          `菜单配置非法值: ${key}, 仅支持 ${MEMBER_CARD_MENU_VALUES.join(' / ')}`
        );
      }
      if (seen.has(key)) continue; // 重复项自动去重
      seen.add(key);
      result.push(key as MemberCardMenuValue);
    }
    return result.length === 0 ? null : result;
  }

  private toView(card: MerchantMemberCard) {
    return {
      cardId: card.id,
      storeId: card.storeId,
      cardName: card.cardName,
      description: card.description ?? null,
      cardImage: card.cardImage ?? null,
      usageNotice: card.usageNotice ?? null,
      menuConfig: card.menuConfig ?? [],
      createdBy: card.createdBy,
      createdByType: card.createdByType,
      createdAt: card.createdAt,
      updatedAt: card.updatedAt,
    };
  }
}

export default new MemberCardService();
