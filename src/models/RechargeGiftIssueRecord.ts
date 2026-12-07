import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface RechargeGiftIssueRecordAttributes {
  id: number;
  activityId: number;
  tierId: number;
  rechargeOrderNo: string;
  userId: number;
  storeId: number;
  giftType: number; // 1优惠券 2次卡
  giftRefId: number;
  quantity: number;
  issuedCount: number;
  status: number; // 1待发放 2已发放 3失败
  retryCount: number;
  failReason?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface RechargeGiftIssueRecordCreationAttributes
  extends Optional<
    RechargeGiftIssueRecordAttributes,
    'id' | 'quantity' | 'issuedCount' | 'status' | 'retryCount' | 'failReason' | 'createdAt' | 'updatedAt'
  > {}

class RechargeGiftIssueRecord
  extends Model<RechargeGiftIssueRecordAttributes, RechargeGiftIssueRecordCreationAttributes>
  implements RechargeGiftIssueRecordAttributes {
  public id!: number;
  public activityId!: number;
  public tierId!: number;
  public rechargeOrderNo!: string;
  public userId!: number;
  public storeId!: number;
  public giftType!: number;
  public giftRefId!: number;
  public quantity!: number;
  public issuedCount!: number;
  public status!: number;
  public retryCount!: number;
  public failReason!: string | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

RechargeGiftIssueRecord.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    activityId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '活动ID' },
    tierId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '档位ID' },
    rechargeOrderNo: { type: DataTypes.STRING(32), allowNull: false, comment: '充值订单号' },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: 'C端用户ID' },
    storeId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '所属门店ID' },
    giftType: { type: DataTypes.TINYINT, allowNull: false, comment: '1优惠券 2次卡' },
    giftRefId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '券模板ID或次卡项目ID' },
    quantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, comment: '应发数量' },
    issuedCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '已发数量' },
    status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1待发放 2已发放 3失败' },
    retryCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '重试次数' },
    failReason: { type: DataTypes.STRING(255), comment: '失败原因' },
  },
  {
    sequelize,
    tableName: 'recharge_gift_issue_record',
    underscored: true,
    comment: '充值送赠品发放记录(待补发)',
  }
);

export default RechargeGiftIssueRecord;
