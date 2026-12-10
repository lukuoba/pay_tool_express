import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface StoreAttributes {
  id: number;
  storeNo: string;
  ownerType: number; // 1超管 2代理商
  ownerId: number; // 归属者 sys_user.id
  storeName: string;
  contactName?: string; // 联系人姓名
  contactPhone?: string; // 联系人手机号
  landline?: string; // 门店固定电话
  provinceCode: string; // 省编码 (GB/T 2260)
  cityCode: string; // 市编码 (GB/T 2260)
  districtCode: string; // 区/县编码 (GB/T 2260)
  address?: string;
  storePhoto?: string; // 门店照片URL
  frontPhoto?: string; // 前台照片URL
  environmentPhoto?: string; // 店内环境照片URL
  status: number; // 1营业 2禁用 3待缴费 4即将到期 5暂停使用
  expiresAt?: Date; // 年费到期时间 (一年后的第二天 00:00:00 UTC+8), NULL=未设置
  deletedAt?: Date;
  createdBy: number;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface StoreCreationAttributes
  extends Optional<StoreAttributes, 'id' | 'ownerType' | 'ownerId' | 'contactName' | 'contactPhone' | 'landline' | 'address' | 'status' | 'deletedAt' | 'createdBy' | 'createdAt' | 'updatedAt'> {}

class Store extends Model<StoreAttributes, StoreCreationAttributes> implements StoreAttributes {
  public id!: number;
  public storeNo!: string;
  public ownerType!: number;
  public ownerId!: number;
  public storeName!: string;
  public contactName!: string;
  public contactPhone!: string;
  public landline!: string;
  public provinceCode!: string;
  public cityCode!: string;
  public districtCode!: string;
  public address!: string;
  public storePhoto!: string;
  public frontPhoto!: string;
  public environmentPhoto!: string;
  public status!: number;
  public expiresAt!: Date;
  public deletedAt!: Date;
  public createdBy!: number;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

Store.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    storeNo: { type: DataTypes.STRING(32), allowNull: false, comment: '门店编号' },
    ownerType: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 2, comment: '归属类型:1超管 2代理商' },
    ownerId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '归属者sys_user.id' },
    storeName: { type: DataTypes.STRING(128), allowNull: false, comment: '门店名称' },
    contactName: { type: DataTypes.STRING(64), comment: '联系人姓名' },
    contactPhone: { type: DataTypes.STRING(20), comment: '联系人手机号' },
    landline: { type: DataTypes.STRING(20), comment: '门店固定电话' },
    provinceCode: { type: DataTypes.STRING(12), allowNull: false, comment: '省编码(GB/T 2260)' },
    cityCode: { type: DataTypes.STRING(12), allowNull: false, comment: '市编码(GB/T 2260)' },
    districtCode: { type: DataTypes.STRING(12), allowNull: false, comment: '区/县编码(GB/T 2260)' },
    address: { type: DataTypes.STRING(255), comment: '详细地址' },
    storePhoto: { type: DataTypes.STRING(512), comment: '门店照片URL' },
    frontPhoto: { type: DataTypes.STRING(512), comment: '前台照片URL' },
    environmentPhoto: { type: DataTypes.STRING(512), comment: '店内环境照片URL' },
    status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 3, comment: '1营业 2禁用 3待缴费 4即将到期 5暂停使用' },
    expiresAt: { type: DataTypes.DATE, comment: '年费到期时间(一年后的第二天 00:00:00), NULL=未设置' },
    deletedAt: { type: DataTypes.DATE, comment: '软删除时间' },
    createdBy: { type: DataTypes.BIGINT.UNSIGNED, defaultValue: 0, comment: '创建者ID' },
  },
  {
    sequelize,
    tableName: 'store',
    underscored: true,
    comment: '门店(唯一经营主体)',
  }
);

export default Store;
