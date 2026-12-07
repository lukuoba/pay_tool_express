'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      'merchant_admin',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        admin_no: { type: Sequelize.STRING(32), allowNull: false, comment: '管理员编号' },
        store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '所属门店ID' },
        phone: { type: Sequelize.STRING(20), allowNull: false, comment: '手机号(登录账号)' },
        password_hash: { type: Sequelize.STRING(128), allowNull: false, comment: 'bcrypt密码' },
        real_name: { type: Sequelize.STRING(64), comment: '真实姓名' },
        is_owner: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 0, comment: '1门店老板 0门店员工' },
        status: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1正常 2禁用' },
        must_change_pwd: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 0, comment: '1需强制改密' },
        last_login_at: { type: Sequelize.DATE, comment: '最后登录时间' },
        created_by: { type: Sequelize.BIGINT.UNSIGNED, defaultValue: 0, comment: '创建者ID' },
        created_by_type: { type: Sequelize.TINYINT, defaultValue: 1, comment: '1平台账号 2门店老板' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
        updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP') },
      },
      { comment: '门店管理员(老板/员工)' }
    );

    // 生成列: 一门店仅一个老板
    await queryInterface.sequelize.query(`
      ALTER TABLE merchant_admin
        ADD COLUMN owner_uk BIGINT UNSIGNED GENERATED ALWAYS AS (IF(is_owner = 1, store_id, NULL)) STORED,
        ADD UNIQUE KEY uk_store_owner (owner_uk)
    `);

    await queryInterface.addIndex('merchant_admin', ['admin_no'], { unique: true, name: 'uk_admin_no' });
    await queryInterface.addIndex('merchant_admin', ['store_id', 'phone'], { unique: true, name: 'uk_store_phone' });
    await queryInterface.addIndex('merchant_admin', ['store_id', 'status'], { name: 'idx_store_status' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('merchant_admin');
  },
};
