import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface RechargeRecordAttributes {
  id: number;
  recordNo: string;
  storeId: number;
  userId: number;
  activityId: number;
  tierId: number;
  cashAmount: number;
  giftAmount: number;
  creditAmount: number;
  payMethod: number;
  status: number;
  operatorType: number;
  operatorId: number;
  operatorName?: string | null;
  remark?: string | null;
  revokedAt?: Date | null;
  revokedBy: number;
  revokeReason?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RechargeRecordCreationAttributes extends Optional<RechargeRecordAttributes, 'id' | 'activityId' | 'tierId' | 'giftAmount' | 'payMethod' | 'status' | 'operatorType' | 'operatorId' | 'operatorName' | 'remark' | 'revokedAt' | 'revokedBy' | 'revokeReason' | 'createdAt' | 'updatedAt'> {}

class RechargeRecord extends Model<RechargeRecordAttributes, RechargeRecordCreationAttributes> implements RechargeRecordAttributes {
  public id!: number;
  public recordNo!: string;
  public storeId!: number;
  public userId!: number;
  public activityId!: number;
  public tierId!: number;
  public cashAmount!: number;
  public giftAmount!: number;
  public creditAmount!: number;
  public payMethod!: number;
  public status!: number;
  public operatorType!: number;
  public operatorId!: number;
  public operatorName!: string | null;
  public remark!: string | null;
  public revokedAt!: Date | null;
  public revokedBy!: number;
  public revokeReason!: string | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

RechargeRecord.init({
  id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
  recordNo: { type: DataTypes.STRING(32), allowNull: false, comment: '充值记录号' },
  storeId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '收款门店ID' },
  userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: 'C端会员ID' },
  activityId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '活动ID,0=无活动' },
  tierId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '活动档位ID,0=无活动' },
  cashAmount: { type: DataTypes.BIGINT, allowNull: false, comment: '实收现金,单位:分' },
  giftAmount: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, comment: '赠送金额,单位:分' },
  creditAmount: { type: DataTypes.BIGINT, allowNull: false, comment: '入账合计=现金+赠送,单位:分' },
  payMethod: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '收款方式:1现金' },
  status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1已确认 2已撤销' },
  operatorType: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 2, comment: '1平台账号 2门店管理员' },
  operatorId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '录单人员ID' },
  operatorName: { type: DataTypes.STRING(64), allowNull: true, comment: '录单人员姓名' },
  remark: { type: DataTypes.STRING(255), allowNull: true, comment: '备注' },
  revokedAt: { type: DataTypes.DATE, allowNull: true, comment: '撤销时间' },
  revokedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '撤销人ID' },
  revokeReason: { type: DataTypes.STRING(255), allowNull: true, comment: '撤销原因' },
}, { sequelize, tableName: 'recharge_record', underscored: true, comment: '现金充值记录' });

export default RechargeRecord;
