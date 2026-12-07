'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      'sys_user',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        user_no: { type: Sequelize.STRING(32), allowNull: false, comment: '平台账号编号' },
        phone: { type: Sequelize.STRING(20), allowNull: false, comment: '手机号(登录账号)' },
        password_hash: { type: Sequelize.STRING(128), allowNull: false, comment: 'bcrypt密码' },
        real_name: { type: Sequelize.STRING(64), comment: '真实姓名' },
        user_type: { type: Sequelize.TINYINT, allowNull: false, comment: '1超级管理员 2业务员' },
        status: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1正常 2禁用' },
        must_change_pwd: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 0, comment: '1需强制改密' },
        last_login_at: { type: Sequelize.DATE, comment: '最后登录时间' },
        created_by: { type: Sequelize.BIGINT.UNSIGNED, defaultValue: 0, comment: '创建者sys_user.id' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
        updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP') },
      },
      { comment: '平台账号(超管/业务员)' }
    );
    await queryInterface.addIndex('sys_user', ['user_no'], { unique: true, name: 'uk_user_no' });
    await queryInterface.addIndex('sys_user', ['phone'], { unique: true, name: 'uk_phone' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('sys_user');
  },
};
