import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface TrackEventAttributes {
  id: number;
  eventType: number;
  storeId: number;
  userId: number;
  anonymousId: string;
  targetId: number;
  pagePath: string;
  source: string;
  deviceType: number;
  occurredAt: Date;
  extra?: Record<string, any> | null;
  createdAt?: Date;
}

export interface TrackEventCreationAttributes
  extends Optional<TrackEventAttributes, 'id' | 'storeId' | 'userId' | 'anonymousId' | 'targetId' | 'pagePath' | 'source' | 'deviceType' | 'extra' | 'createdAt'> {}

class TrackEvent extends Model<TrackEventAttributes, TrackEventCreationAttributes> implements TrackEventAttributes {
  public id!: number;
  public eventType!: number;
  public storeId!: number;
  public userId!: number;
  public anonymousId!: string;
  public targetId!: number;
  public pagePath!: string;
  public source!: string;
  public deviceType!: number;
  public occurredAt!: Date;
  public extra!: Record<string, any> | null;
  public readonly createdAt!: Date;
}

TrackEvent.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    eventType: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, comment: '事件类型:1页面浏览 2商品浏览 3门店浏览 4次卡浏览 5优惠券浏览 6充值活动浏览 7领券 8购买 9核销 10分享' },
    storeId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '门店ID, 0=未关联门店' },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: 'C端用户ID, 0=游客' },
    anonymousId: { type: DataTypes.STRING(64), allowNull: false, defaultValue: '', comment: '游客标识' },
    targetId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '目标对象ID' },
    pagePath: { type: DataTypes.STRING(128), allowNull: false, defaultValue: '', comment: '页面路径' },
    source: { type: DataTypes.STRING(32), allowNull: false, defaultValue: '', comment: '来源渠道' },
    deviceType: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '设备类型:0未知 1iOS 2Android 3H5 4小程序' },
    occurredAt: { type: DataTypes.DATE, allowNull: false, comment: '前端事件发生时间' },
    extra: { type: DataTypes.JSON, allowNull: true, comment: '扩展参数' },
  },
  {
    sequelize,
    tableName: 'track_event',
    underscored: true,
    timestamps: true,
    updatedAt: false,
    comment: 'C端行为埋点事件(只追加)',
  }
);

export default TrackEvent;
