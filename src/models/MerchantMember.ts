import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface MerchantMemberAttributes {
  id: number;
  storeId: number;
  userId: number;
  source: number;             // 1扫码进入 2搜索进入 3分享进入 4后台导入
  boundAt: Date;              // 绑定时间
  createdAt?: Date;
  updatedAt?: Date;
}

export interface MerchantMemberCreationAttributes
  extends Optional<MerchantMemberAttributes, 'id' | 'source' | 'boundAt' | 'createdAt' | 'updatedAt'> {}

class MerchantMember extends Model<MerchantMemberAttributes, MerchantMemberCreationAttributes> implements MerchantMemberAttributes {
  public id!: number;
  public storeId!: number;
  public userId!: number;
  public source!: number;
  public boundAt!: Date;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

MerchantMember.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    storeId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '门店ID' },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: 'C端用户ID' },
    source: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '绑定来源:1扫码 2搜索 3分享 4后台导入' },
    boundAt: { type: DataTypes.DATE, allowNull: false, comment: '绑定时间' },
  },
  {
    sequelize,
    tableName: 'merchant_member',
    underscored: true,
    comment: '门店-会员绑定关系(首次接触即绑定)',
  }
);

export default MerchantMember;
