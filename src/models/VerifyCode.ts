import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface VerifyCodeAttributes {
  id: number;
  codeNo: string;
  bizType: number; // 1次卡 2优惠券
  bizId: number;
  codeType: number; // 1用户出示(商家扫) 2商家出示(用户扫)
  userId: number;
  storeId: number;
  status: number; // 1待核销 2已核销 3已失效
  expireAt: Date;
  usedAt?: Date | null;
  usedByAdminId: number;
  createdAt?: Date;
}

export interface VerifyCodeCreationAttributes
  extends Optional<VerifyCodeAttributes, 'id' | 'codeType' | 'status' | 'usedAt' | 'usedByAdminId' | 'createdAt'> {}

class VerifyCode extends Model<VerifyCodeAttributes, VerifyCodeCreationAttributes> implements VerifyCodeAttributes {
  public id!: number;
  public codeNo!: string;
  public bizType!: number;
  public bizId!: number;
  public codeType!: number;
  public userId!: number;
  public storeId!: number;
  public status!: number;
  public expireAt!: Date;
  public usedAt!: Date | null;
  public usedByAdminId!: number;
  public readonly createdAt!: Date;
}

VerifyCode.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    codeNo: { type: DataTypes.STRING(64), allowNull: false, comment: '一次性核销凭证串' },
    bizType: { type: DataTypes.TINYINT, allowNull: false, comment: '1次卡 2优惠券' },
    bizId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '业务对象ID' },
    codeType: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1用户出示 2商家出示' },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: 'C端用户ID' },
    storeId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '门店ID' },
    status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1待核销 2已核销 3已失效' },
    expireAt: { type: DataTypes.DATE, allowNull: false, comment: '凭证过期时间' },
    usedAt: { type: DataTypes.DATE, comment: '核销时间' },
    usedByAdminId: { type: DataTypes.BIGINT.UNSIGNED, defaultValue: 0, comment: '核销操作的管理员ID' },
  },
  {
    sequelize,
    tableName: 'verify_code',
    underscored: true,
    timestamps: true,
    updatedAt: false,
    comment: '核销凭证(一次性动态码, 次卡/优惠券通用)',
  }
);

export default VerifyCode;
