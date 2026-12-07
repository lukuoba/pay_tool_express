import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface RechargeActivityTierAttributes {
  id: number;
  activityId: number;
  rechargeAmount: number; // 单位:分
  giftAmount: number; // 单位:分
  giftValidDays?: number | null;
  sort: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RechargeActivityTierCreationAttributes
  extends Optional<
    RechargeActivityTierAttributes,
    'id' | 'giftAmount' | 'giftValidDays' | 'sort' | 'createdAt' | 'updatedAt'
  > {}

class RechargeActivityTier extends Model<RechargeActivityTierAttributes, RechargeActivityTierCreationAttributes> implements RechargeActivityTierAttributes {
  public id!: number;
  public activityId!: number;
  public rechargeAmount!: number;
  public giftAmount!: number;
  public giftValidDays!: number | null;
  public sort!: number;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

RechargeActivityTier.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    activityId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '活动ID' },
    rechargeAmount: { type: DataTypes.BIGINT, allowNull: false, comment: '单次充值满额, 单位:分' },
    giftAmount: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, comment: '赠送金额, 单位:分' },
    giftValidDays: { type: DataTypes.INTEGER, comment: '赠送金额有效期天数, NULL=不限' },
    sort: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '档位排序' },
  },
  {
    sequelize,
    tableName: 'recharge_activity_tier',
    underscored: true,
    comment: '充值送活动档位',
  }
);

export default RechargeActivityTier;
