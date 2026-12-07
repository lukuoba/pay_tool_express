import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface MemberLevelConfigAttributes {
  id: number;
  level: number;
  levelName: string;
  discountRate: number; // 万分比, 10000=不打折
  rechargeGiftRate: number; // 充值赠送加成万分比
}

export interface MemberLevelConfigCreationAttributes
  extends Optional<MemberLevelConfigAttributes, 'id' | 'discountRate' | 'rechargeGiftRate'> {}

class MemberLevelConfig
  extends Model<MemberLevelConfigAttributes, MemberLevelConfigCreationAttributes>
  implements MemberLevelConfigAttributes
{
  public id!: number;
  public level!: number;
  public levelName!: string;
  public discountRate!: number;
  public rechargeGiftRate!: number;
}

MemberLevelConfig.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    level: { type: DataTypes.TINYINT, allowNull: false, comment: '等级: 0普通 1VIP 2超级VIP' },
    levelName: { type: DataTypes.STRING(32), allowNull: false, comment: '等级名称' },
    discountRate: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 10000, comment: '消费折扣万分比, 10000=不打折' },
    rechargeGiftRate: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '充值赠送加成万分比' },
  },
  {
    sequelize,
    tableName: 'member_level_config',
    underscored: true,
    timestamps: false,
    comment: '会员等级权益',
  }
);

export default MemberLevelConfig;
