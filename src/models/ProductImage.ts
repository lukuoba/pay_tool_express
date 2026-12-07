import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface ProductImageAttributes {
  id: number;
  productId: number;
  imageUrl: string;
  isCover: number; // 1封面 0详情图
  sort: number;
  createdAt?: Date;
}

export interface ProductImageCreationAttributes
  extends Optional<ProductImageAttributes, 'id' | 'isCover' | 'sort' | 'createdAt'> {}

class ProductImage extends Model<ProductImageAttributes, ProductImageCreationAttributes> implements ProductImageAttributes {
  public id!: number;
  public productId!: number;
  public imageUrl!: string;
  public isCover!: number;
  public sort!: number;
  public readonly createdAt!: Date;
}

ProductImage.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    productId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '所属项目ID' },
    imageUrl: { type: DataTypes.STRING(512), allowNull: false, comment: '图片URL' },
    isCover: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 0, comment: '1封面图 0详情图' },
    sort: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '排序值' },
  },
  {
    sequelize,
    tableName: 'product_image',
    underscored: true,
    timestamps: true,
    updatedAt: false,
    comment: '项目图片',
  }
);

export default ProductImage;
