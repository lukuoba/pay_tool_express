import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface AppUserAttributes {
  id: number;
  userNo: string;
  phone?: string;
  nickname?: string;
  avatar?: string;
  gender: number; // 0未知 1男 2女
  birthday?: string; // 生日 YYYY-MM-DD
  openid?: string;
  unionid?: string;
  platform: number; // 1微信 2支付宝
  isGuest: number; // 1游客 0已注册
  memberLevel: number; // 0普通 1VIP 2超级VIP
  hasRecharged: number; // 是否充值过
  status: number; // 1正常 2禁用
  createdAt?: Date;
  updatedAt?: Date;
}

export interface AppUserCreationAttributes
  extends Optional<
    AppUserAttributes,
    'id' | 'phone' | 'nickname' | 'avatar' | 'gender' | 'birthday' | 'openid' | 'unionid' | 'platform' | 'isGuest' | 'memberLevel' | 'hasRecharged' | 'status' | 'createdAt' | 'updatedAt'
  > {}

class AppUser extends Model<AppUserAttributes, AppUserCreationAttributes> implements AppUserAttributes {
  public id!: number;
  public userNo!: string;
  public phone!: string;
  public nickname!: string;
  public avatar!: string;
  public gender!: number;
  public birthday!: string;
  public openid!: string;
  public unionid!: string;
  public platform!: number;
  public isGuest!: number;
  public memberLevel!: number;
  public hasRecharged!: number;
  public status!: number;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

AppUser.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    userNo: { type: DataTypes.STRING(32), allowNull: false, comment: '用户编号' },
    phone: { type: DataTypes.STRING(20), comment: '手机号, 注册后必填' },
    nickname: { type: DataTypes.STRING(64), comment: '昵称' },
    avatar: { type: DataTypes.STRING(255), comment: '头像URL' },
    gender: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0, comment: '0未知 1男 2女' },
    birthday: { type: DataTypes.DATEONLY, comment: '生日 YYYY-MM-DD' },
    openid: { type: DataTypes.STRING(64), comment: '微信小程序openid' },
    unionid: { type: DataTypes.STRING(64), comment: '微信unionid(多端打通)' },
    platform: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1微信 2支付宝' },
    isGuest: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1游客(未注册) 0已注册' },
    memberLevel: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0, comment: '0普通 1VIP 2超级VIP' },
    hasRecharged: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0, comment: '是否充值过' },
    status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1正常 2禁用' },
  },
  {
    sequelize,
    tableName: 'app_user',
    underscored: true,
    comment: 'C端用户',
  }
);

export default AppUser;
