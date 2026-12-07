'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      'member_coupon',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        user_coupon_no: { type: Sequelize.STRING(32), allowNull: false, comment: '用户券码' },
        coupon_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '来源券模板ID' },
        user_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: 'C端用户ID' },
        store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '发放门店ID(归属门店)' },
        coupon_name: { type: Sequelize.STRING(128), allowNull: false, comment: '券名称快照' },
        coupon_type: { type: Sequelize.TINYINT, allowNull: false, comment: '券类型快照:1满减 2折扣 3兑换' },
        face_value: { type: Sequelize.BIGINT, allowNull: false, defaultValue: 0, comment: '面额快照, 单位:分' },
        discount_rate: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 10000, comment: '折扣率快照, 万分比' },
        max_discount: { type: Sequelize.BIGINT, allowNull: false, defaultValue: 0, comment: '最高抵扣快照, 单位:分' },
        threshold_amount: { type: Sequelize.BIGINT, allowNull: false, defaultValue: 0, comment: '使用门槛快照, 单位:分' },
        scope_type: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 2, comment: '适用范围快照: 2仅本门店 3指定门店' },
        scope_store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '门店ID快照(=store_id)' },
        apply_scope: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1全部项目 2指定项目' },
        applicable_product_ids: { type: Sequelize.STRING(512), comment: '适用项目ID列表快照(JSON数组)' },
        valid_start_at: { type: Sequelize.DATE, allowNull: false, comment: '生效时间' },
        valid_end_at: { type: Sequelize.DATE, allowNull: false, comment: '失效时间' },
        source: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1主动领取 2后台发放 3充值赠送 4活动赠送' },
        status: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1未使用 2已使用 3已过期 4已作废' },
        received_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'), comment: '领取时间' },
        used_at: { type: Sequelize.DATE, comment: '使用时间' },
        used_store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '使用门店ID' },
        used_product_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '使用项目ID' },
        used_order_no: { type: Sequelize.STRING(32), comment: '关联订单号' },
        version: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '乐观锁版本号' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
        updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP') },
      },
      { comment: '用户优惠券(单店归属)' }
    );

    await queryInterface.addIndex('member_coupon', ['user_coupon_no'], { unique: true, name: 'uk_user_coupon_no' });
    await queryInterface.addIndex('member_coupon', ['user_id', 'status'], { name: 'idx_user' });
    await queryInterface.addIndex('member_coupon', ['user_id', 'store_id', 'status'], { name: 'idx_user_store' });
    await queryInterface.addIndex('member_coupon', ['coupon_id'], { name: 'idx_coupon' });
    await queryInterface.addIndex('member_coupon', ['status', 'valid_end_at'], { name: 'idx_expire' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('member_coupon');
  },
};
