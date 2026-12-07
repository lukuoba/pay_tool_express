'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      'verify_code',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        code_no: { type: Sequelize.STRING(64), allowNull: false, comment: '一次性核销凭证串(32位随机)' },
        biz_type: { type: Sequelize.TINYINT, allowNull: false, comment: '业务类型:1次卡 2优惠券' },
        biz_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '业务对象ID' },
        code_type: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1用户出示(商家扫) 2商家出示(用户扫)' },
        user_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: 'C端用户ID' },
        store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '门店ID' },
        status: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1待核销 2已核销 3已失效' },
        expire_at: { type: Sequelize.DATE, allowNull: false, comment: '凭证过期时间, 默认生成后120秒' },
        used_at: { type: Sequelize.DATE, comment: '核销时间' },
        used_by_admin_id: { type: Sequelize.BIGINT.UNSIGNED, defaultValue: 0, comment: '核销操作的管理员ID' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      },
      { comment: '核销凭证(一次性动态码, 次卡/优惠券通用)' }
    );

    await queryInterface.addIndex('verify_code', ['code_no'], { unique: true, name: 'uk_code_no' });
    await queryInterface.addIndex('verify_code', ['user_id', 'biz_type', 'status'], { name: 'idx_user_status' });
    await queryInterface.addIndex('verify_code', ['biz_type', 'biz_id', 'status'], { name: 'idx_biz' });
    await queryInterface.addIndex('verify_code', ['status', 'expire_at'], { name: 'idx_expire' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('verify_code');
  },
};
