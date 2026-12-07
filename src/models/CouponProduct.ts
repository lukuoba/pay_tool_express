import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface CouponProductAttributes {
  id: number;
  couponId: number;
  productId: number;
  createdAt?: Date;
}

export interface CouponProductCreationAttributes
  extends Optional<CouponProductAttributes, 'id' | 'createdAt'> {}

class CouponProduct extends Model<CouponProductAttributes, CouponProductCreationAttributes> implements CouponProductAttributes {
  public id!: number;
  public couponId!: number;
  public productId!: number;
  public readonly createdAt!: Date;
}

CouponProduct.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    couponId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '优惠券模板ID' },
    productId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '适用项目ID' },
  },
  {
    sequelize,
    tableName: 'coupon_product',
    underscored: true,
    timestamps: true,
    updatedAt: false,
    comment: '优惠券适用项目(多对多)',
  }
);

export default CouponProduct;
