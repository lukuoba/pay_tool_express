import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface CouponUseRecordAttributes {
  id: number;
  recordNo: string;
  userCouponId: number;
  userCouponNo: string;
  couponId: number;
  userId: number;
  storeId: number;
  productId: number;
  orderNo?: string | null;
  useType: number; // 1消费下单抵扣 2到店扫码核销
  orderAmount: number;
  discountAmount: number;
  operatorType: number; // 1用户 2门店管理员 3平台账号 4系统
  operatorId: number;
  remark?: string;
  createdAt?: Date;
}

export interface CouponUseRecordCreationAttributes
  extends Optional<
    CouponUseRecordAttributes,
    'id' | 'productId' | 'orderNo' | 'useType' | 'orderAmount' | 'discountAmount' | 'operatorType' | 'operatorId' | 'remark' | 'createdAt'
  > {}

class CouponUseRecord extends Model<CouponUseRecordAttributes, CouponUseRecordCreationAttributes> implements CouponUseRecordAttributes {
  public id!: number;
  public recordNo!: string;
  public userCouponId!: number;
  public userCouponNo!: string;
  public couponId!: number;
  public userId!: number;
  public storeId!: number;
  public productId!: number;
  public orderNo!: string | null;
  public useType!: number;
  public orderAmount!: number;
  public discountAmount!: number;
  public operatorType!: number;
  public operatorId!: number;
  public remark!: string;
  public readonly createdAt!: Date;
}

CouponUseRecord.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    recordNo: { type: DataTypes.STRING(32), allowNull: false, comment: '核销记录号' },
    userCouponId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '用户券ID' },
    userCouponNo: { type: DataTypes.STRING(32), allowNull: false, comment: '用户券码快照' },
    couponId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '券模板ID' },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '用户ID' },
    storeId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '使用门店ID' },
    productId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '使用项目ID, 0=未指定' },
    orderNo: { type: DataTypes.STRING(32), comment: '关联消费订单号' },
    useType: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1消费下单抵扣 2到店扫码核销' },
    orderAmount: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, comment: '订单原始金额, 单位:分' },
    discountAmount: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, comment: '实际抵扣金额, 单位:分' },
    operatorType: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 2, comment: '1用户 2门店管理员 3平台账号 4系统' },
    operatorId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '操作者ID' },
    remark: { type: DataTypes.STRING(255), comment: '备注' },
  },
  {
    sequelize,
    tableName: 'coupon_use_record',
    underscored: true,
    timestamps: true,
    updatedAt: false,
    comment: '优惠券核销记录(只追加, 不修改)',
  }
);

export default CouponUseRecord;
