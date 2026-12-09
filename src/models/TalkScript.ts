import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface TalkScriptAttributes {
  id: number;
  scene: string; // 话术场景
  content: string; // 话术内容
  creatorId: number; // 创建人 sys_user.id
  creatorName: string; // 创建人姓名
  createdAt?: Date;
  updatedAt?: Date;
}

export interface TalkScriptCreationAttributes
  extends Optional<TalkScriptAttributes, 'id' | 'creatorId' | 'creatorName' | 'createdAt' | 'updatedAt'> {}

class TalkScript extends Model<TalkScriptAttributes, TalkScriptCreationAttributes> implements TalkScriptAttributes {
  public id!: number;
  public scene!: string;
  public content!: string;
  public creatorId!: number;
  public creatorName!: string;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

TalkScript.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true, comment: '主键ID' },
    scene: { type: DataTypes.STRING(64), allowNull: false, comment: '话术场景' },
    content: { type: DataTypes.TEXT, allowNull: false, comment: '话术内容' },
    creatorId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '创建人sys_user.id' },
    creatorName: { type: DataTypes.STRING(64), allowNull: false, defaultValue: '', comment: '创建人姓名' },
    createdAt: { type: DataTypes.DATE, allowNull: false, comment: '创建时间' },
    updatedAt: { type: DataTypes.DATE, allowNull: false, comment: '更新时间' },
  },
  {
    sequelize,
    tableName: 'talk_scripts',
    underscored: true,
    timestamps: true,
    comment: '话术管理表',
  }
);

export default TalkScript;
