import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface MerchantAdminAttributes {
  id: number;
  adminNo: string;
  storeId: number; // 所属门店ID(必填)
  phone: string;
  passwordHash: string;
  realName?: string;
  isOwner: number; // 1门店老板 0门店员工
  status: number; // 1正常 2禁用
  mustChangePwd: number;
  lastLoginAt?: Date;
  createdBy: number;
  createdByType: number; // 1平台账号 2门店老板
  createdAt?: Date;
  updatedAt?: Date;
}

export interface MerchantAdminCreationAttributes
  extends Optional<MerchantAdminAttributes, 'id' | 'realName' | 'isOwner' | 'status' | 'mustChangePwd' | 'lastLoginAt' | 'createdBy' | 'createdByType' | 'createdAt' | 'updatedAt'> {}

class MerchantAdmin extends Model<MerchantAdminAttributes, MerchantAdminCreationAttributes> implements MerchantAdminAttributes {
  public id!: number;
  public adminNo!: string;
  public storeId!: number;
  public phone!: string;
  public passwordHash!: string;
  public realName!: string;
  public isOwner!: number;
  public status!: number;
  public mustChangePwd!: number;
  public lastLoginAt!: Date;
  public createdBy!: number;
  public createdByType!: number;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

MerchantAdmin.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    adminNo: { type: DataTypes.STRING(32), allowNull: false, comment: '管理员编号' },
    storeId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '所属门店ID' },
    phone: { type: DataTypes.STRING(20), allowNull: false, comment: '手机号(登录账号)' },
    passwordHash: { type: DataTypes.STRING(128), allowNull: false, comment: 'bcrypt密码' },
    realName: { type: DataTypes.STRING(64), comment: '真实姓名' },
    isOwner: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0, comment: '1门店老板 0门店员工' },
    status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1正常 2禁用' },
    mustChangePwd: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0, comment: '1需强制改密' },
    lastLoginAt: { type: DataTypes.DATE, comment: '最后登录时间' },
    createdBy: { type: DataTypes.BIGINT.UNSIGNED, defaultValue: 0, comment: '创建者ID' },
    createdByType: { type: DataTypes.TINYINT, defaultValue: 1, comment: '1平台账号 2门店老板' },
  },
  {
    sequelize,
    tableName: 'merchant_admin',
    underscored: true,
    comment: '门店管理员(老板/员工)',
  }
);

export default MerchantAdmin;
