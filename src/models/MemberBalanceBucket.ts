import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface MemberBalanceBucketAttributes {
  id: number;
  bucketNo: string;
  userId: number;
  storeId: number;
  rechargeRecordId: number;
  activityId: number;
  bucketType: number;
  totalAmount: number;
  usedAmount: number;
  remainAmount: number;
  expireAt?: Date | null;
  status: number;
  version: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface MemberBalanceBucketCreationAttributes extends Optional<MemberBalanceBucketAttributes, 'id' | 'rechargeRecordId' | 'activityId' | 'usedAmount' | 'expireAt' | 'status' | 'version' | 'createdAt' | 'updatedAt'> {}

class MemberBalanceBucket extends Model<MemberBalanceBucketAttributes, MemberBalanceBucketCreationAttributes> implements MemberBalanceBucketAttributes {
  public id!: number;
  public bucketNo!: string;
  public userId!: number;
  public storeId!: number;
  public rechargeRecordId!: number;
  public activityId!: number;
  public bucketType!: number;
  public totalAmount!: number;
  public usedAmount!: number;
  public remainAmount!: number;
  public expireAt!: Date | null;
  public status!: number;
  public version!: number;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

MemberBalanceBucket.init({
  id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
  bucketNo: { type: DataTypes.STRING(32), allowNull: false, comment: '桶编号' },
  userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: 'C端会员ID' },
  storeId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '归属及可用门店ID' },
  rechargeRecordId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '来源充值记录ID,0=调账' },
  activityId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '来源活动ID,0=无活动' },
  bucketType: { type: DataTypes.TINYINT, allowNull: false, comment: '1本金 2赠送' },
  totalAmount: { type: DataTypes.BIGINT, allowNull: false, comment: '桶总金额,单位:分' },
  usedAmount: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, comment: '已消费金额,单位:分' },
  remainAmount: { type: DataTypes.BIGINT, allowNull: false, comment: '剩余可用金额,单位:分' },
  expireAt: { type: DataTypes.DATE, allowNull: true, comment: '失效时间,NULL=永久有效' },
  status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1有效 2已过期 3已用完 4已作废' },
  version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '乐观锁版本号' },
}, { sequelize, tableName: 'member_balance_bucket', underscored: true, comment: '会员储值桶(本金与赠送分桶)' });

export default MemberBalanceBucket;
