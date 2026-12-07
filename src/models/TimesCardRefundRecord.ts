import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface TimesCardRefundRecordAttributes {
  id: number;
  refundNo: string;
  cardId: number;
  cardNo: string;
  userId: number;
  storeId: number;
  productId: number;
  totalTimes: number;
  usedTimes: number;
  refundTimes: number;
  refundAmount: number; // 单位:分, 仅记录
  refundMethod: number; // 1现金 2微信/支付宝转账 3其他
  operatorAdminId: number;
  operatorName?: string;
  remark?: string;
  createdAt?: Date;
}

export interface TimesCardRefundRecordCreationAttributes
  extends Optional<TimesCardRefundRecordAttributes, 'id' | 'refundAmount' | 'refundMethod' | 'operatorName' | 'remark' | 'createdAt'> {}

class TimesCardRefundRecord
  extends Model<TimesCardRefundRecordAttributes, TimesCardRefundRecordCreationAttributes>
  implements TimesCardRefundRecordAttributes
{
  public id!: number;
  public refundNo!: string;
  public cardId!: number;
  public cardNo!: string;
  public userId!: number;
  public storeId!: number;
  public productId!: number;
  public totalTimes!: number;
  public usedTimes!: number;
  public refundTimes!: number;
  public refundAmount!: number;
  public refundMethod!: number;
  public operatorAdminId!: number;
  public operatorName!: string;
  public remark!: string;
  public readonly createdAt!: Date;
}

TimesCardRefundRecord.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    refundNo: { type: DataTypes.STRING(32), allowNull: false, comment: '线下退款登记单号' },
    cardId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '次卡ID' },
    cardNo: { type: DataTypes.STRING(32), allowNull: false, comment: '次卡编号快照' },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: 'C端用户ID' },
    storeId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '办理门店ID' },
    productId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '项目ID' },
    totalTimes: { type: DataTypes.INTEGER, allowNull: false, comment: '购买时总次数' },
    usedTimes: { type: DataTypes.INTEGER, allowNull: false, comment: '登记时已核销次数(必须为0)' },
    refundTimes: { type: DataTypes.INTEGER, allowNull: false, comment: '本次作废的剩余次数' },
    refundAmount: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, comment: '线下实际退还金额, 单位:分(仅记录)' },
    refundMethod: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1现金 2微信/支付宝转账 3其他' },
    operatorAdminId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '录入人merchant_admin.id' },
    operatorName: { type: DataTypes.STRING(64), comment: '门店经办人姓名' },
    remark: { type: DataTypes.STRING(255), comment: '退款说明/凭证备注' },
  },
  {
    sequelize,
    tableName: 'times_card_refund_record',
    underscored: true,
    timestamps: true,
    updatedAt: false,
    comment: '次卡线下退款登记(资金由门店线下处理)',
  }
);

export default TimesCardRefundRecord;
