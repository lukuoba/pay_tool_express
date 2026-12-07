'use strict';

/**
 * 门店-会员绑定关系表
 * 业务: C 端用户首次接触某门店即建立绑定, 会员只属单店、不跨店
 * 历史数据回填: 从 member_coupon / member_times_card / coupon_use_record 提取已有 (store_id, user_id) 对
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('merchant_member', {
      id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '所属门店ID' },
      user_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: 'C端用户ID' },
      source: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '绑定来源:1扫码 2搜索 3分享 4后台导入' },
      bound_at: { type: Sequelize.DATE, allowNull: false, comment: '绑定时间' },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP') },
    });

    await queryInterface.addIndex('merchant_member', ['store_id', 'user_id'], { unique: true, name: 'uk_store_user' });
    await queryInterface.addIndex('merchant_member', ['user_id'], { name: 'idx_user' });
    await queryInterface.addIndex('merchant_member', ['store_id'], { name: 'idx_store' });

    // 历史数据回填: 已有券/次卡/核销记录的用户自动建立绑定
    await queryInterface.sequelize.query(`
      INSERT IGNORE INTO merchant_member (store_id, user_id, source, bound_at, created_at, updated_at)
      SELECT store_id, user_id, 4, NOW(), NOW(), NOW() FROM member_coupon
      UNION
      SELECT store_id, user_id, 4, NOW(), NOW(), NOW() FROM member_times_card
      UNION
      SELECT store_id, user_id, 4, NOW(), NOW(), NOW() FROM coupon_use_record
    `);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('merchant_member');
  },
};
