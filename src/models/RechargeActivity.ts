import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface RechargeActivityAttributes {
  id: number;
  activityNo: string;
  storeId: number;
  activityName: string;
  scopeType: number; // 2仅本门店 3指定门店
  scopeStoreId: number;
  startAt?: Date | null;
  endAt?: Date | null;
  totalCount: number; // -1不限
  usedCount: number;
  perUserLimit: number; // 0不限
  status: number; // 1启用 2停用 3已删除
  sort: number;
  version: number;
  createdBy: number;
  createdByType: number; // 1平台账号 2门店管理员
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RechargeActivityCreationAttributes
  extends Optional<
    RechargeActivityAttributes,
    | 'id' | 'scopeType' | 'scopeStoreId' | 'startAt' | 'endAt' | 'totalCount' | 'usedCount' | 'perUserLimit'
    | 'status' | 'sort' | 'version' | 'createdBy' | 'createdByType' | 'createdAt' | 'updatedAt'
  > {}

class RechargeActivity extends Model<RechargeActivityAttributes, RechargeActivityCreationAttributes> implements RechargeActivityAttributes {
  public id!: number;
  public activityNo!: string;
  public storeId!: number;
  public activityName!: string;
  public scopeType!: number;
  public scopeStoreId!: number;
  public startAt!: Date | null;
  public endAt!: Date | null;
  public totalCount!: number;
  public usedCount!: number;
  public perUserLimit!: number;
  public status!: number;
  public sort!: number;
  public version!: number;
  public createdBy!: number;
  public createdByType!: number;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

RechargeActivity.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    activityNo: { type: DataTypes.STRING(32), allowNull: false, comment: '活动编号' },
    storeId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '所属门店ID' },
    activityName: { type: DataTypes.STRING(15), allowNull: false, comment: '活动标题, 最长15字' },
    scopeType: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 2, comment: '2仅本门店 3指定门店' },
    scopeStoreId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '历史单门店字段, 新数据固定0; 多门店见recharge_activity_store' },
    startAt: { type: DataTypes.DATE, comment: '活动开始时间, NULL=无限制' },
    endAt: { type: DataTypes.DATE, comment: '活动结束时间, NULL=无限制' },
    totalCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: -1, comment: '参与总次数上限, -1=不限' },
    usedCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '已参与次数' },
    perUserLimit: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '每人参与上限, 0=不限' },
    status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1启用 2停用 3已删除' },
    sort: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '排序值' },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '乐观锁版本号' },
    createdBy: { type: DataTypes.BIGINT.UNSIGNED, defaultValue: 0, comment: '创建者ID' },
    createdByType: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 2, comment: '1平台账号 2门店管理员' },
  },
  {
    sequelize,
    tableName: 'recharge_activity',
    underscored: true,
    comment: '充值送活动',
  }
);

export default RechargeActivity;
