import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

/** 第三方身份平台: 1微信 2支付宝 */
export const IDENTITY_PLATFORM = {
  WECHAT: 1,
  ALIPAY: 2,
} as const;

export interface AppUserIdentityAttributes {
  id: number;
  userId: number;
  platform: number;
  openId: string;
  unionId?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface AppUserIdentityCreationAttributes
  extends Optional<AppUserIdentityAttributes, 'id' | 'unionId' | 'createdAt' | 'updatedAt'> {}

class AppUserIdentity
  extends Model<AppUserIdentityAttributes, AppUserIdentityCreationAttributes>
  implements AppUserIdentityAttributes
{
  public id!: number;
  public userId!: number;
  public platform!: number;
  public openId!: string;
  public unionId!: string;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

AppUserIdentity.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: 'C端用户ID' },
    platform: { type: DataTypes.TINYINT, allowNull: false, comment: '1微信 2支付宝' },
    openId: { type: DataTypes.STRING(64), allowNull: false, comment: '第三方用户标识(微信openid/支付宝open_id)' },
    unionId: { type: DataTypes.STRING(64), comment: '第三方unionid' },
  },
  {
    sequelize,
    tableName: 'app_user_identity',
    underscored: true,
    comment: 'C端用户第三方身份',
    indexes: [
      { name: 'uk_platform_openid', unique: true, fields: ['platform', 'open_id'] },
      { name: 'idx_user', fields: ['user_id'] },
    ],
  }
);

export default AppUserIdentity;
