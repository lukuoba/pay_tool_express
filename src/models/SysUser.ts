import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface SysUserAttributes {
  id: number;
  userNo: string;
  phone: string;
  passwordHash: string;
  realName?: string;
  userType: number; // 1超级管理员 2代理商
  status: number; // 1正常 2禁用
  mustChangePwd: number; // 1首次/重置后需改密
  provinceCode?: string;
  cityCode?: string;
  districtCode?: string;
  lastLoginAt?: Date;
  createdBy: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface SysUserCreationAttributes
  extends Optional<
    SysUserAttributes,
    'id' | 'realName' | 'provinceCode' | 'cityCode' | 'districtCode' | 'lastLoginAt' | 'createdBy' | 'createdAt' | 'updatedAt'
  > {}

class SysUser extends Model<SysUserAttributes, SysUserCreationAttributes> implements SysUserAttributes {
  public id!: number;
  public userNo!: string;
  public phone!: string;
  public passwordHash!: string;
  public realName!: string;
  public userType!: number;
  public status!: number;
  public mustChangePwd!: number;
  public provinceCode!: string;
  public cityCode!: string;
  public districtCode!: string;
  public lastLoginAt!: Date;
  public createdBy!: number;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

SysUser.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    userNo: { type: DataTypes.STRING(32), allowNull: false, comment: '平台账号编号' },
    phone: { type: DataTypes.STRING(20), allowNull: false, comment: '手机号(登录账号)' },
    passwordHash: { type: DataTypes.STRING(128), allowNull: false, comment: 'bcrypt密码' },
    realName: { type: DataTypes.STRING(64), comment: '真实姓名/昵称' },
    userType: { type: DataTypes.TINYINT, allowNull: false, comment: '1超级管理员 2代理商' },
    status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1正常 2禁用' },
    mustChangePwd: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0, comment: '1需强制改密' },
    provinceCode: { type: DataTypes.STRING(12), allowNull: true, comment: '省编码 GB/T 2260' },
    cityCode: { type: DataTypes.STRING(12), allowNull: true, comment: '市编码 GB/T 2260' },
    districtCode: { type: DataTypes.STRING(12), allowNull: true, comment: '区/县编码 GB/T 2260' },
    lastLoginAt: { type: DataTypes.DATE, comment: '最后登录时间' },
    createdBy: { type: DataTypes.BIGINT.UNSIGNED, defaultValue: 0, comment: '创建者sys_user.id' },
  },
  {
    sequelize,
    tableName: 'sys_user',
    underscored: true,
    comment: '平台账号(超管/代理商)',
  }
);

export default SysUser;
