import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

/** 菜单配置可选值 (与前端约定) */
export const MEMBER_CARD_MENU_VALUES = ['balance', 'coupon', 'timesCard'] as const;
export type MemberCardMenuValue = (typeof MEMBER_CARD_MENU_VALUES)[number];

export interface MerchantMemberCardAttributes {
  id: number;
  storeId: number;
  cardName: string;
  description?: string | null;
  cardImage?: string | null;
  usageNotice?: string | null;
  menuConfig?: MemberCardMenuValue[] | null;
  createdBy: number;
  createdByType: number; // 1平台账号 2门店管理员
  createdAt?: Date;
  updatedAt?: Date;
}

export interface MerchantMemberCardCreationAttributes
  extends Optional<
    MerchantMemberCardAttributes,
    | 'id'
    | 'description'
    | 'cardImage'
    | 'usageNotice'
    | 'menuConfig'
    | 'createdBy'
    | 'createdByType'
    | 'createdAt'
    | 'updatedAt'
  > {}

class MerchantMemberCard
  extends Model<MerchantMemberCardAttributes, MerchantMemberCardCreationAttributes>
  implements MerchantMemberCardAttributes
{
  public id!: number;
  public storeId!: number;
  public cardName!: string;
  public description!: string | null;
  public cardImage!: string | null;
  public usageNotice!: string | null;
  public menuConfig!: MemberCardMenuValue[] | null;
  public createdBy!: number;
  public createdByType!: number;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

MerchantMemberCard.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true, comment: '主键ID' },
    storeId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '所属门店ID, 每门店唯一' },
    cardName: { type: DataTypes.STRING(128), allowNull: false, comment: '会员卡名称' },
    description: { type: DataTypes.STRING(512), comment: '会员卡描述' },
    cardImage: { type: DataTypes.STRING(512), comment: '会员卡图片URL' },
    usageNotice: { type: DataTypes.TEXT, comment: '使用须知' },
    menuConfig: {
      type: DataTypes.JSON,
      comment: '菜单配置, JSON数组, 可选值: balance(会员卡余额)/coupon(优惠券)/timesCard(次卡)',
    },
    createdBy: { type: DataTypes.BIGINT.UNSIGNED, defaultValue: 0, comment: '创建者ID' },
    createdByType: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 2, comment: '1平台账号 2门店管理员' },
  },
  {
    sequelize,
    tableName: 'merchant_member_card',
    underscored: true,
    comment: '门店会员卡(每门店唯一)',
  }
);

export default MerchantMemberCard;
