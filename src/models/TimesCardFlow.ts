import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface TimesCardFlowAttributes {
  id: number;
  flowNo: string;
  cardId: number;
  userId: number;
  storeId: number;
  productId: number;
  flowType: number; // 1购买发放 2核销扣次 3线下退款扣减 4过期清零 5人工调整 6系统赠送
  changeTimes: number;
  beforeTimes: number;
  afterTimes: number;
  bizNo?: string;
  operatorType: number; // 1用户 2门店管理员 3平台账号 4系统定时任务
  operatorId: number;
  remark?: string;
  createdAt?: Date;
}

export interface TimesCardFlowCreationAttributes
  extends Optional<TimesCardFlowAttributes, 'id' | 'bizNo' | 'operatorType' | 'operatorId' | 'remark' | 'createdAt'> {}

class TimesCardFlow extends Model<TimesCardFlowAttributes, TimesCardFlowCreationAttributes> implements TimesCardFlowAttributes {
  public id!: number;
  public flowNo!: string;
  public cardId!: number;
  public userId!: number;
  public storeId!: number;
  public productId!: number;
  public flowType!: number;
  public changeTimes!: number;
  public beforeTimes!: number;
  public afterTimes!: number;
  public bizNo!: string;
  public operatorType!: number;
  public operatorId!: number;
  public remark!: string;
  public readonly createdAt!: Date;
}

TimesCardFlow.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    flowNo: { type: DataTypes.STRING(32), allowNull: false, comment: '流水号' },
    cardId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '次卡ID' },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '持卡用户ID' },
    storeId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '核销门店ID' },
    productId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '项目ID' },
    flowType: { type: DataTypes.TINYINT, allowNull: false, comment: '1购买发放 2核销扣次 3线下退款扣减 4过期清零 5人工调整 6系统赠送' },
    changeTimes: { type: DataTypes.INTEGER, allowNull: false, comment: '次数变动' },
    beforeTimes: { type: DataTypes.INTEGER, allowNull: false, comment: '变动前剩余' },
    afterTimes: { type: DataTypes.INTEGER, allowNull: false, comment: '变动后剩余' },
    bizNo: { type: DataTypes.STRING(32), comment: '关联业务单号' },
    operatorType: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1用户 2门店管理员 3平台账号 4系统定时任务' },
    operatorId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '操作者ID' },
    remark: { type: DataTypes.STRING(255), comment: '备注' },
  },
  {
    sequelize,
    tableName: 'times_card_flow',
    underscored: true,
    timestamps: true,
    updatedAt: false,
    comment: '次卡流水(不可修改, 只追加)',
  }
);

export default TimesCardFlow;
