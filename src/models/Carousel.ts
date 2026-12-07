import { DataTypes, Model } from 'sequelize';
import sequelize from '../db';

interface CarouselAttributes {
  id?: number;
  imageUrl: string;
  sortOrder: number;
  productId?: number;
  title?: string;
  isActive?: boolean;
}

/**
 * 轮播图模型类，继承自Model并实现CarouselAttributes接口
 * 用于定义和管理轮播图数据结构
 */
class Carousel extends Model<CarouselAttributes> implements CarouselAttributes {
  public id!: number;
  public imageUrl!: string;
  public sortOrder!: number;
  public productId?: number; 
  public title?: string;
  public isActive?: boolean;

  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

Carousel.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    imageUrl: {
      type: DataTypes.STRING,
      allowNull: false,
      comment: '图片地址',
      validate: {
        notNull: { msg: '图片地址必须填写。' },
        notEmpty: { msg: '图片地址不能为空。' },
      },
    },
    sortOrder: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      comment: '排序号',
      validate: {
        isInt: { msg: '排序号必须是整数。' },
      },
    },
    productId: {
      type: DataTypes.INTEGER,
      allowNull: true,
      comment: '跳转商品ID',
      validate: {
        isInt: { msg: '商品ID必须是整数。' },
      },
    },
    title: {
      type: DataTypes.STRING,
      allowNull: true,
      comment: '标题/描述',
      validate: {
        len: { args: [2, 100], msg: '标题长度必须在2到100之间。' },
      },
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      comment: '是否启用',
    },
  },
  {
    sequelize,
    tableName: 'Carousels',
  }
);

export default Carousel;
