import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '@/db';

export interface CouponAttributes {
  id: number;
  couponNo: string;
  storeId: number;
  scopeType: number; // 2仅本门店 3指定门店
  scopeStoreId: number;
  couponName: string;
  couponType: number; // 1满减券 2折扣券 3兑换券
  faceValue: number; // 单位:分
  discountRate: number; // 万分比
  maxDiscount: number; // 单位:分, 0=不封顶
  thresholdAmount: number; // 单位:分, 0=无门槛
  applyScope: number; // 1全部项目 2指定项目
  issueType: number; // 1用户可主动领取 2仅后台/充值发放
  totalCount: number; // -1不限量
  receivedCount: number;
  usedCount: number;
  perUserLimit: number; // 0不限
  validType: number; // 1固定日期区间 2领取后N天
  validStartAt?: Date | null;
  validEndAt?: Date | null;
  validDays?: number | null;
  startAt: Date;
  endAt?: Date | null;
  status: number; // 1启用 2停用 3已删除
  description?: string;
  sort: number;
  version: number;
  createdBy: number;
  createdByType: number; // 1平台账号 2门店管理员
  createdAt?: Date;
  updatedAt?: Date;
}

export interface CouponCreationAttributes
  extends Optional<
    CouponAttributes,
    | 'id' | 'scopeType' | 'scopeStoreId' | 'faceValue' | 'discountRate' | 'maxDiscount' | 'thresholdAmount'
    | 'applyScope' | 'issueType' | 'totalCount' | 'receivedCount' | 'usedCount' | 'perUserLimit' | 'validType'
    | 'validStartAt' | 'validEndAt' | 'validDays' | 'startAt' | 'endAt' | 'status' | 'description' | 'sort'
    | 'version' | 'createdBy' | 'createdByType' | 'createdAt' | 'updatedAt'
  > {}

class Coupon extends Model<CouponAttributes, CouponCreationAttributes> implements CouponAttributes {
  public id!: number;
  public couponNo!: string;
  public storeId!: number;
  public scopeType!: number;
  public scopeStoreId!: number;
  public couponName!: string;
  public couponType!: number;
  public faceValue!: number;
  public discountRate!: number;
  public maxDiscount!: number;
  public thresholdAmount!: number;
  public applyScope!: number;
  public issueType!: number;
  public totalCount!: number;
  public receivedCount!: number;
  public usedCount!: number;
  public perUserLimit!: number;
  public validType!: number;
  public validStartAt!: Date | null;
  public validEndAt!: Date | null;
  public validDays!: number | null;
  public startAt!: Date;
  public endAt!: Date | null;
  public status!: number;
  public description!: string;
  public sort!: number;
  public version!: number;
  public createdBy!: number;
  public createdByType!: number;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

Coupon.init(
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    couponNo: { type: DataTypes.STRING(32), allowNull: false, comment: '券模板编号' },
    storeId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, comment: '所属门店ID' },
    scopeType: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 2, comment: '2仅本门店 3指定门店' },
    scopeStoreId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: 'scope_type=3时的门店ID, 其他=0' },
    couponName: { type: DataTypes.STRING(128), allowNull: false, comment: '优惠券名称' },
    couponType: { type: DataTypes.TINYINT, allowNull: false, comment: '1满减券 2折扣券 3兑换券' },
    faceValue: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, comment: '券面额, 单位:分' },
    discountRate: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 10000, comment: '折扣率, 万分比; 8000=8折' },
    maxDiscount: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, comment: '折扣券最高抵扣金额, 单位:分; 0=不封顶' },
    thresholdAmount: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0, comment: '使用门槛, 单位:分; 0=无门槛' },
    applyScope: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1全部项目 2指定项目' },
    issueType: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1用户可主动领取 2仅后台/充值发放' },
    totalCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: -1, comment: '发行总量, -1=不限量' },
    receivedCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '已领取数量' },
    usedCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '已核销数量' },
    perUserLimit: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1, comment: '每人限领张数, 0=不限' },
    validType: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1固定日期区间 2领取后N天有效' },
    validStartAt: { type: DataTypes.DATE, comment: '固定有效期开始时间' },
    validEndAt: { type: DataTypes.DATE, comment: '固定有效期结束时间' },
    validDays: { type: DataTypes.INTEGER, comment: '领取后有效天数' },
    startAt: { type: DataTypes.DATE, allowNull: false, comment: '领取开始时间' },
    endAt: { type: DataTypes.DATE, comment: '领取结束时间, NULL=不限' },
    status: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 1, comment: '1启用 2停用 3已删除' },
    description: { type: DataTypes.STRING(512), comment: '使用说明' },
    sort: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '排序值' },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0, comment: '乐观锁版本号' },
    createdBy: { type: DataTypes.BIGINT.UNSIGNED, defaultValue: 0, comment: '创建者ID' },
    createdByType: { type: DataTypes.TINYINT, allowNull: false, defaultValue: 2, comment: '1平台账号 2门店管理员' },
  },
  {
    sequelize,
    tableName: 'coupon',
    underscored: true,
    comment: '优惠券模板(门店发放的活动券)',
  }
);

export default Coupon;
