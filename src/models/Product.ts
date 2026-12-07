import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface ProductAttributes {
  id: number;
  productNo: string;
  storeId: number;
  scopeType: number; // 2仅本门店 3指定门店
  scopeStoreId: number;
  productName: string;
  productType: number; // 1单次服务项目 2次卡项目
  price: number; // 单位:分
  validDays?: number | null;
  timesCount?: number | null;
  stock: number; // -1不限量
  soldCount: number;
  usedTimes: number;
  startAt: Date;
  endAt?: Date | null;
  status: number; // 1上架 2下架 3已删除
  description?: string;
  sort: number;
  purchaseLimit: number; // 0不限购
  version: number;
  createdBy: number;
  createdByType: number; // 1平台账号 2门店管理员
  createdAt?: Date;
  updatedAt?: Date;
}

export interface ProductCreationAttributes
  extends Optional<
    ProductAttributes,
    'id' | 'scopeType' | 'scopeStoreId' | 'productType' | 'price' | 'validDays' | 'timesCount' | 'stock' | 'soldCount' | 'usedTimes' | 'startAt' | 'endAt' | 'status' | 'description' | 'sort' | 'purchaseLimit' | 'version' | 'createdBy' | 'createdByType' | 'createdAt' | 'updatedAt'
  > {}

class Product extends Model<ProductAttributes, ProductCreationAttributes> implements ProductAttributes {
  public id!: number;
  public productNo!: string;
  public storeId!: number;
  public scopeType!: number;
  public scopeStoreId!: number;
  public productName!: string;
  public productType!: number;
  public price!: number;
  public validDays!: number | null;
  public timesCount!: number | null;
  public stock!: number;
  public soldCount!: number;
  public usedTimes!: number;
  public startAt!: Date;
  public endAt!: Date | null;
  public status!: number;
  public description!: string;
  public sort!: number;
  public purchaseLimit!: number;
  public version!: number;
  public createdBy!: number;
  public createdByType!: number;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

Product.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    productNo: { type: DataTypes.STRING(32), allowNull: false, comment: '项目编号' },
    storeId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '所属门店ID' },
    scopeType: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 2, comment: '2仅本门店 3指定门店' },
    scopeStoreId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: 'scope_type=3时的门店ID' },
    productName: { type: DataTypes.STRING(128), allowNull: false, comment: '项目标题' },
    productType: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1单次服务项目 2次卡项目' },
    price: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, comment: '售价, 单位:分' },
    validDays: { type: DataTypes.INTEGER, comment: '有效期天数, NULL=不限期' },
    timesCount: { type: DataTypes.INTEGER, comment: '次卡总次数' },
    stock: { type: DataTypes.INTEGER, allowNull: false, defaultValue: -1, comment: '可售库存, -1=不限量' },
    soldCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '累计销量' },
    usedTimes: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '累计核销次数' },
    startAt: { type: DataTypes.DATE, allowNull: false, comment: '活动开始时间' },
    endAt: { type: DataTypes.DATE, comment: '活动结束时间' },
    status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1上架 2下架 3已删除' },
    description: { type: DataTypes.TEXT, comment: '项目详情描述' },
    sort: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '排序值' },
    purchaseLimit: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '每人限购份数, 0=不限购' },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '乐观锁版本号' },
    createdBy: { type: DataTypes.BIGINT.UNSIGNED, defaultValue: 0, comment: '创建者ID' },
    createdByType: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 2, comment: '1平台账号 2门店管理员' },
  },
  {
    sequelize,
    tableName: 'product',
    underscored: true,
    comment: '项目(服务项目/次卡模板)',
  }
);

export default Product;
