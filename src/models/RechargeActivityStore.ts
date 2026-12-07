import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface RechargeActivityStoreAttributes {
  id: number;
  activityId: number;
  storeId: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RechargeActivityStoreCreationAttributes
  extends Optional<RechargeActivityStoreAttributes, 'id' | 'createdAt' | 'updatedAt'> {}

class RechargeActivityStore
  extends Model<RechargeActivityStoreAttributes, RechargeActivityStoreCreationAttributes>
  implements RechargeActivityStoreAttributes
{
  public id!: number;
  public activityId!: number;
  public storeId!: number;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

RechargeActivityStore.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    activityId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '活动ID' },
    storeId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '适用门店ID' },
  },
  {
    sequelize,
    tableName: 'recharge_activity_store',
    underscored: true,
    comment: '充值送活动适用门店',
    indexes: [
      { name: 'uk_activity_store', unique: true, fields: ['activity_id', 'store_id'] },
      { name: 'idx_store', fields: ['store_id'] },
    ],
  }
);

export default RechargeActivityStore;
