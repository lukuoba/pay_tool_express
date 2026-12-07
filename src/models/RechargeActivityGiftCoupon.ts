import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface RechargeActivityGiftCouponAttributes {
  id: number;
  activityId: number;
  tierId: number;
  couponId: number;
  quantity: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RechargeActivityGiftCouponCreationAttributes
  extends Optional<RechargeActivityGiftCouponAttributes, 'id' | 'quantity' | 'createdAt' | 'updatedAt'> {}

class RechargeActivityGiftCoupon
  extends Model<RechargeActivityGiftCouponAttributes, RechargeActivityGiftCouponCreationAttributes>
  implements RechargeActivityGiftCouponAttributes {
  public id!: number;
  public activityId!: number;
  public tierId!: number;
  public couponId!: number;
  public quantity!: number;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

RechargeActivityGiftCoupon.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    activityId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '活动ID' },
    tierId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '档位ID' },
    couponId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '优惠券模板ID' },
    quantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, comment: '赠送张数' },
  },
  {
    sequelize,
    tableName: 'recharge_activity_gift_coupon',
    underscored: true,
    comment: '充值送活动档位赠券',
  }
);

export default RechargeActivityGiftCoupon;
