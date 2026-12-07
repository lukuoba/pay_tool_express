import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface MemberTimesCardAttributes {
  id: number;
  cardNo: string;
  userId: number;
  storeId: number;
  productId: number;
  productName: string;
  productImage?: string;
  scopeType: number; // 2仅本门店 3指定门店
  scopeStoreId: number;
  totalTimes: number;
  usedTimes: number;
  remainTimes: number;
  payAmount: number; // 单位:分
  buyOrderNo?: string;
  expireAt?: Date | null;
  status: number; // 1未激活 2生效中 3已用完 4已过期 5已退款 6已冻结
  version: number;
  remark?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface MemberTimesCardCreationAttributes
  extends Optional<
    MemberTimesCardAttributes,
    'id' | 'productImage' | 'scopeType' | 'scopeStoreId' | 'usedTimes' | 'payAmount' | 'buyOrderNo' | 'expireAt' | 'status' | 'version' | 'remark' | 'createdAt' | 'updatedAt'
  > {}

class MemberTimesCard extends Model<MemberTimesCardAttributes, MemberTimesCardCreationAttributes> implements MemberTimesCardAttributes {
  public id!: number;
  public cardNo!: string;
  public userId!: number;
  public storeId!: number;
  public productId!: number;
  public productName!: string;
  public productImage!: string;
  public scopeType!: number;
  public scopeStoreId!: number;
  public totalTimes!: number;
  public usedTimes!: number;
  public remainTimes!: number;
  public payAmount!: number;
  public buyOrderNo!: string;
  public expireAt!: Date | null;
  public status!: number;
  public version!: number;
  public remark!: string;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

MemberTimesCard.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    cardNo: { type: DataTypes.STRING(32), allowNull: false, comment: '次卡编号' },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: 'C端用户ID' },
    storeId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '购买门店ID' },
    productId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '来源项目ID' },
    productName: { type: DataTypes.STRING(128), allowNull: false, comment: '项目标题快照' },
    productImage: { type: DataTypes.STRING(512), comment: '封面图快照URL' },
    scopeType: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 2, comment: '适用范围快照: 2仅本门店 3指定门店' },
    scopeStoreId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '指定门店ID快照' },
    totalTimes: { type: DataTypes.INTEGER, allowNull: false, comment: '总次数' },
    usedTimes: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '已核销次数' },
    remainTimes: { type: DataTypes.INTEGER, allowNull: false, comment: '剩余次数' },
    payAmount: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, comment: '实付金额, 单位:分' },
    buyOrderNo: { type: DataTypes.STRING(32), comment: '购买订单号' },
    expireAt: { type: DataTypes.DATE, comment: '失效时间, NULL=不限期' },
    status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 2, comment: '1未激活 2生效中 3已用完 4已过期 5已退款 6已冻结' },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '乐观锁版本号' },
    remark: { type: DataTypes.STRING(255), comment: '备注' },
  },
  {
    sequelize,
    tableName: 'member_times_card',
    underscored: true,
    comment: '用户次卡',
  }
);

export default MemberTimesCard;
