import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface MemberAccountAttributes {
  id: number;
  accountNo: string;
  storeId: number;
  userId: number;
  totalBalance: number;
  version: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface MemberAccountCreationAttributes extends Optional<MemberAccountAttributes, 'id' | 'totalBalance' | 'version' | 'createdAt' | 'updatedAt'> {}

class MemberAccount extends Model<MemberAccountAttributes, MemberAccountCreationAttributes> implements MemberAccountAttributes {
  public id!: number;
  public accountNo!: string;
  public storeId!: number;
  public userId!: number;
  public totalBalance!: number;
  public version!: number;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

MemberAccount.init({
  id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
  accountNo: { type: DataTypes.STRING(32), allowNull: false, comment: '账户编号' },
  storeId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '所属门店ID' },
  userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: 'C端会员ID' },
  totalBalance: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, comment: '当前总余额,单位:分' },
  version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '乐观锁版本号' },
}, { sequelize, tableName: 'member_account', underscored: true, comment: '会员储值账户(按门店+会员聚合)' });

export default MemberAccount;
