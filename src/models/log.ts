import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../db';

interface LogAttributes {
  id: number;
  level: string;
  message: string;
  meta: string;
  timestamp: Date;
}

interface LogCreationAttributes extends Optional<LogAttributes, 'id'> {}

class Log extends Model<LogAttributes, LogCreationAttributes> {
  public id!: number;
  public level!: string;
  public message!: string;
  public meta!: string;
  public timestamp!: Date;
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
}, {
  sequelize,
  modelName: 'Log',
  timestamps: false, // 没有 createdAt 与 updatedAt
});

export default Log;
