import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../db';

interface LogAttributes {
  id: number;
  level: string;
  message: string;
  meta: string;
  timestamp: Date;
  operatorId?: number | null;
  operatorType?: string | null;
}

interface LogCreationAttributes extends Optional<LogAttributes, 'id'> {}

class Log extends Model<LogAttributes, LogCreationAttributes> {
  public id!: number;
  public level!: string;
  public message!: string;
  public meta!: string;
  public timestamp!: Date;
  public operatorId?: number | null;
  public operatorType?: string | null;
}

Log.init({
  id: {
    allowNull: false,
    autoIncrement: true,
    primaryKey: true,
    type: DataTypes.INTEGER.UNSIGNED,
  },
  level: {
    allowNull: false,
    type: DataTypes.STRING(16),
  },
  message: {
    allowNull: false,
    type: DataTypes.STRING(2048),
  },
  meta: {
    allowNull: false,
    type: DataTypes.STRING(2048),
  },
  timestamp: {
    allowNull: false,
    type: DataTypes.DATE,
  },
  operatorId: {
    type: DataTypes.INTEGER.UNSIGNED,
    allowNull: true,
    field: 'operator_id',
    comment: '操作人ID',
  },
  operatorType: {
    type: DataTypes.STRING(32),
    allowNull: true,
    field: 'operator_type',
    comment: '操作人类型',
  },
}, {
  sequelize,
  modelName: 'Log',
  timestamps: false, // 没有 createdAt 与 updatedAt
});

export default Log;
