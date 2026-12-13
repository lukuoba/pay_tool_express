import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface MemberFlowAttributes {
  id: number;
  flowNo: string;
  userId: number;
  storeId: number;
  bucketId: number;
  flowType: number;
  changeAmount: number;
  beforeAmount: number;
  afterAmount: number;
  bizNo: string;
  operatorType: number;
  operatorId: number;
  operatorName?: string | null;
  remark?: string | null;
  createdAt?: Date;
}

export interface MemberFlowCreationAttributes extends Optional<MemberFlowAttributes, 'id' | 'bucketId' | 'bizNo' | 'operatorType' | 'operatorId' | 'operatorName' | 'remark' | 'createdAt'> {}

class MemberFlow extends Model<MemberFlowAttributes, MemberFlowCreationAttributes> implements MemberFlowAttributes {
  public id!: number;
  public flowNo!: string;
  public userId!: number;
  public storeId!: number;
  public bucketId!: number;
  public flowType!: number;
  public changeAmount!: number;
  public beforeAmount!: number;
  public afterAmount!: number;
  public bizNo!: string;
  public operatorType!: number;
  public operatorId!: number;
  public operatorName!: string | null;
  public remark!: string | null;
  public readonly createdAt!: Date;
}

MemberFlow.init({
  id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
  flowNo: { type: DataTypes.STRING(32), allowNull: false, comment: '流水号' },
  userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: 'C端会员ID' },
  storeId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '归属门店ID' },
  bucketId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '储值桶ID,0=账户级操作' },
  flowType: { type: DataTypes.TINYINT, allowNull: false, comment: '1充值本金 2活动赠送 3消费 4调账增加 5调账扣减 6过期清零 7撤销充值' },
  changeAmount: { type: DataTypes.BIGINT, allowNull: false, comment: '变动金额(分),增加为正,扣减为负' },
  beforeAmount: { type: DataTypes.BIGINT, allowNull: false, comment: '变动前桶余额(分)' },
  afterAmount: { type: DataTypes.BIGINT, allowNull: false, comment: '变动后桶余额(分)' },
  bizNo: { type: DataTypes.STRING(32), allowNull: false, defaultValue: '', comment: '业务单号' },
  operatorType: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0, comment: '0系统 1平台账号 2门店管理员 3C端会员' },
  operatorId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '操作人ID' },
  operatorName: { type: DataTypes.STRING(64), allowNull: true, comment: '操作人姓名' },
  remark: { type: DataTypes.STRING(255), allowNull: true, comment: '备注' },
}, { sequelize, tableName: 'member_flow', underscored: true, updatedAt: false, comment: '会员余额流水(只追加)' });

export default MemberFlow;
