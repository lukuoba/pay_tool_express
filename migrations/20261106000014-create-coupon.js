'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      'coupon',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        coupon_no: { type: Sequelize.STRING(32), allowNull: false, comment: '券模板编号' },
        store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '所属门店ID' },
        scope_type: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 2, comment: '适用范围: 2仅本门店 3指定门店' },
        scope_store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '保留字段, 单店模型下等于store_id' },
        coupon_name: { type: Sequelize.STRING(128), allowNull: false, comment: '优惠券名称' },
        coupon_type: { type: Sequelize.TINYINT, allowNull: false, comment: '1满减券 2折扣券 3兑换券' },
        face_value: { type: Sequelize.BIGINT, allowNull: false, defaultValue: 0, comment: '券面额, 单位:分' },
        discount_rate: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 10000, comment: '折扣率, 万分比; 8000=8折' },
        max_discount: { type: Sequelize.BIGINT, allowNull: false, defaultValue: 0, comment: '折扣券最高抵扣金额, 单位:分; 0=不封顶' },
        threshold_amount: { type: Sequelize.BIGINT, allowNull: false, defaultValue: 0, comment: '使用门槛, 单位:分; 0=无门槛' },
        apply_scope: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1全部项目 2指定项目' },
        issue_type: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1用户可主动领取 2仅后台/充值发放' },
        total_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: -1, comment: '发行总量, -1=不限量' },
        received_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '已领取数量' },
        used_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '已核销数量' },
        per_user_limit: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 1, comment: '每人限领张数, 0=不限' },
        valid_type: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1固定日期区间 2领取后N天有效' },
        valid_start_at: { type: Sequelize.DATE, comment: '固定有效期开始时间' },
        valid_end_at: { type: Sequelize.DATE, comment: '固定有效期结束时间' },
        valid_days: { type: Sequelize.INTEGER, comment: '领取后有效天数' },
        start_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'), comment: '领取开始时间' },
        end_at: { type: Sequelize.DATE, comment: '领取结束时间, NULL=不限' },
        status: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1启用 2停用 3已删除' },
        description: { type: Sequelize.STRING(512), comment: '使用说明' },
        sort: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '排序值' },
        version: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '乐观锁版本号' },
        created_by: { type: Sequelize.BIGINT.UNSIGNED, defaultValue: 0, comment: '创建者ID' },
        created_by_type: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 2, comment: '1平台账号 2门店管理员' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
        updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP') },
      },
      { comment: '优惠券模板(门店发放的活动券)' }
    );

    await queryInterface.addIndex('coupon', ['coupon_no'], { unique: true, name: 'uk_coupon_no' });
    await queryInterface.addIndex('coupon', ['store_id', 'status'], { name: 'idx_store' });
    await queryInterface.addIndex('coupon', ['store_id', 'scope_type', 'scope_store_id'], { name: 'idx_scope' });
    await queryInterface.addIndex('coupon', ['start_at', 'end_at'], { name: 'idx_time' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('coupon');
  },
};
