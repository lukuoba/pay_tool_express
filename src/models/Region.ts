import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../db';

interface RegionAttributes {
  id: number;
  code: string; // 行政区划编码 (GB/T 2260)
  name: string; // 名称
  level: number; // 层级: 1省 2市 3区县
  parentCode: string; // 父级编码, 省为 '0'
}

interface RegionCreationAttributes extends Optional<RegionAttributes, 'id'> {}

class Region extends Model<RegionAttributes, RegionCreationAttributes> implements RegionAttributes {
  public id!: number;
  public code!: string;
  public name!: string;
  public level!: number;
  public parentCode!: string;
}

Region.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
      comment: '主键ID',
    },
    code: {
      type: DataTypes.STRING(12),
      allowNull: false,
      unique: true,
      comment: '行政区划编码',
    },
    name: {
      type: DataTypes.STRING(50),
      allowNull: false,
      comment: '名称',
    },
    level: {
      type: DataTypes.TINYINT,
      allowNull: false,
      comment: '层级: 1省 2市 3区县',
    },
    parentCode: {
      type: DataTypes.STRING(12),
      allowNull: false,
      defaultValue: '0',
      comment: '父级编码',
    },
  },
  {
    sequelize,
    tableName: 'Regions',
    timestamps: false,
    indexes: [{ fields: ['parentCode'] }, { fields: ['level'] }],
  }
);

export default Region;
