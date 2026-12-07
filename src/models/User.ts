import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../db';

// 定义 User 属性接口
interface UserAttributes {
  id: number;
  nickname?: string;
  iphone?: string;
  username?: string;
  password?: string;
  openid?: string;
  unionid?: string;
  sessionKey?: string;
  role: 'user' | 'admin';
  sex: 'male' | 'female' | 'unknown';
  avatar?: string;
  email?: string;
  status: number;
  lastLoginAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

// 创建用户时可选字段
interface UserCreationAttributes extends Optional<UserAttributes, 'id' | 'nickname' | 'iphone' | 'username' | 'password' | 'openid' | 'unionid' | 'sessionKey' | 'role' | 'sex' | 'avatar' | 'email' | 'status' | 'lastLoginAt' | 'createdAt' | 'updatedAt'> {}

class User extends Model<UserAttributes, UserCreationAttributes> implements UserAttributes {
  public id!: number;
  public nickname?: string;
  public iphone?: string;
  public username?: string;
  public password?: string;
  public openid?: string;
  public unionid?: string;
  public sessionKey?: string;
  public role!: 'user' | 'admin';
  public sex!: 'male' | 'female' | 'unknown';
  public avatar?: string;
  public email?: string;
  public status!: number;
  public lastLoginAt?: Date;
  
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

User.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
      comment: '主键ID',
    },
    nickname: {
      type: DataTypes.STRING(50),
      allowNull: true,
      comment: '昵称',
    },
    iphone: {
      type: DataTypes.STRING(20),
      allowNull: true,
      unique: true,
      comment: '手机号',
    },
    username: {
      type: DataTypes.STRING(50),
      allowNull: true,
      unique: true,
      comment: '用户名/账号(微信用户为空)',
    },
    password: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: '密码(加密,微信用户为空)',
    },
    openid: {
      type: DataTypes.STRING(64),
      allowNull: true,
      unique: true,
      comment: '微信小程序openid',
    },
    unionid: {
      type: DataTypes.STRING(64),
      allowNull: true,
      comment: '微信unionid(多端打通)',
    },
    sessionKey: {
      type: DataTypes.STRING(100),
      allowNull: true,
      comment: '微信session_key',
      field: 'session_key',
    },
    role: {
      type: DataTypes.ENUM('user', 'admin'),
      defaultValue: 'user',
      comment: '角色: user-普通用户, admin-管理员',
    },
    sex: {
      type: DataTypes.ENUM('male', 'female', 'unknown'),
      defaultValue: 'unknown',
      comment: '性别: male-男, female-女, unknown-未知',
    },
    avatar: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: '头像URL',
    },
    email: {
      type: DataTypes.STRING(100),
      allowNull: true,
      unique: true,
      comment: '邮箱',
    },
    status: {
      type: DataTypes.INTEGER,
      defaultValue: 1,
      comment: '状态: 1-正常, 0-禁用',
    },
    lastLoginAt: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: '最后登录时间',
    },
  },
  {
    sequelize,
    tableName: 'Users',
  }
);

export default User;
