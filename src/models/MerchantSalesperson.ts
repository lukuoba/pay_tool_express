import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface MerchantSalespersonAttributes {
  id: number;
  storeId: number;
  salespersonId: number;
  relationType: number; // 1拓展 2维护
  status: number; // 1有效 0失效
  createdAt?: Date;
}

export interface MerchantSalespersonCreationAttributes
  extends Optional<MerchantSalespersonAttributes, 'id' | 'relationType' | 'status' | 'createdAt'> {}

class MerchantSalesperson extends Model<MerchantSalespersonAttributes, MerchantSalespersonCreationAttributes> implements MerchantSalespersonAttributes {
  public id!: number;
  public storeId!: number;
  public salespersonId!: number;
  public relationType!: number;
  public status!: number;
  public readonly createdAt!: Date;
}

MerchantSalesperson.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    storeId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '门店ID' },
    salespersonId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '代理商sys_user.id' },
    relationType: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1拓展 2维护' },
    status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1有效 0失效' },
  },
  {
    sequelize,
    tableName: 'merchant_salesperson',
    underscored: true,
    timestamps: true,
    updatedAt: false,
    comment: '代理商-门店关系(多对多)',
  }
);

export default MerchantSalesperson;
