import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface MemberCouponAttributes {
  id: number;
  userCouponNo: string;
  couponId: number;
  userId: number;
  storeId: number;
  couponName: string;
  couponType: number; // 1满减 2折扣 3兑换
  faceValue: number;
  discountRate: number;
  maxDiscount: number;
  thresholdAmount: number;
  scopeType: number;
  scopeStoreId: number;
  applyScope: number;
  applicableProductIds?: string | null; // JSON数组快照
  validStartAt: Date;
  validEndAt: Date;
  source: number; // 1主动领取 2后台发放 3充值赠送 4活动赠送
  status: number; // 1未使用 2已使用 3已过期 4已作废
  receivedAt: Date;
  usedAt?: Date | null;
  usedStoreId: number;
  usedProductId: number;
  usedOrderNo?: string | null;
  version: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface MemberCouponCreationAttributes
  extends Optional<
    MemberCouponAttributes,
    | 'id' | 'faceValue' | 'discountRate' | 'maxDiscount' | 'thresholdAmount' | 'scopeType' | 'scopeStoreId'
    | 'applyScope' | 'applicableProductIds' | 'source' | 'status' | 'receivedAt' | 'usedAt' | 'usedStoreId'
    | 'usedProductId' | 'usedOrderNo' | 'version' | 'createdAt' | 'updatedAt'
  > {}

class MemberCoupon extends Model<MemberCouponAttributes, MemberCouponCreationAttributes> implements MemberCouponAttributes {
  public id!: number;
  public userCouponNo!: string;
  public couponId!: number;
  public userId!: number;
  public storeId!: number;
  public couponName!: string;
  public couponType!: number;
  public faceValue!: number;
  public discountRate!: number;
  public maxDiscount!: number;
  public thresholdAmount!: number;
  public scopeType!: number;
  public scopeStoreId!: number;
  public applyScope!: number;
  public applicableProductIds!: string | null;
  public validStartAt!: Date;
  public validEndAt!: Date;
  public source!: number;
  public status!: number;
  public receivedAt!: Date;
  public usedAt!: Date | null;
  public usedStoreId!: number;
  public usedProductId!: number;
  public usedOrderNo!: string | null;
  public version!: number;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

MemberCoupon.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    userCouponNo: { type: DataTypes.STRING(32), allowNull: false, comment: '用户券码' },
    couponId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '来源券模板ID' },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: 'C端用户ID' },
    storeId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '门店ID' },
    couponName: { type: DataTypes.STRING(128), allowNull: false, comment: '券名称快照' },
    couponType: { type: DataTypes.TINYINT, allowNull: false, comment: '券类型快照:1满减 2折扣 3兑换' },
    faceValue: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, comment: '面额快照, 单位:分' },
    discountRate: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 10000, comment: '折扣率快照, 万分比' },
    maxDiscount: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, comment: '最高抵扣快照, 单位:分' },
    thresholdAmount: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, comment: '使用门槛快照, 单位:分' },
    scopeType: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 2, comment: '适用范围快照: 2仅本门店 3指定门店' },
    scopeStoreId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '指定门店ID快照' },
    applyScope: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1全部项目 2指定项目' },
    applicableProductIds: { type: DataTypes.STRING(512), comment: '适用项目ID列表快照(JSON数组)' },
    validStartAt: { type: DataTypes.DATE, allowNull: false, comment: '生效时间' },
    validEndAt: { type: DataTypes.DATE, allowNull: false, comment: '失效时间' },
    source: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1主动领取 2后台发放 3充值赠送 4活动赠送' },
    status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1未使用 2已使用 3已过期 4已作废' },
    receivedAt: { type: DataTypes.DATE, allowNull: false, comment: '领取时间' },
    usedAt: { type: DataTypes.DATE, comment: '使用时间' },
    usedStoreId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '使用门店ID' },
    usedProductId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '使用项目ID' },
    usedOrderNo: { type: DataTypes.STRING(32), comment: '关联订单号' },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '乐观锁版本号' },
  },
  {
    sequelize,
    tableName: 'member_coupon',
    underscored: true,
    comment: '用户优惠券(一个用户可持有多张不同门店/门店的券)',
  }
);

export default MemberCoupon;
