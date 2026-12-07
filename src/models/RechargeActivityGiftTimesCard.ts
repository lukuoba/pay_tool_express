import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface RechargeActivityGiftTimesCardAttributes {
  id: number;
  activityId: number;
  tierId: number;
  productId: number;
  quantity: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RechargeActivityGiftTimesCardCreationAttributes
  extends Optional<RechargeActivityGiftTimesCardAttributes, 'id' | 'quantity' | 'createdAt' | 'updatedAt'> {}

class RechargeActivityGiftTimesCard
  extends Model<RechargeActivityGiftTimesCardAttributes, RechargeActivityGiftTimesCardCreationAttributes>
  implements RechargeActivityGiftTimesCardAttributes {
  public id!: number;
  public activityId!: number;
  public tierId!: number;
  public productId!: number;
  public quantity!: number;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

RechargeActivityGiftTimesCard.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    activityId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '活动ID' },
    tierId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '档位ID' },
    productId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '次卡项目ID(product_type=2)' },
    quantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, comment: '赠送张数' },
  },
  {
    sequelize,
    tableName: 'recharge_activity_gift_times_card',
    underscored: true,
    comment: '充值送活动档位赠次卡',
  }
);

export default RechargeActivityGiftTimesCard;
