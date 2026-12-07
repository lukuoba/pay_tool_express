'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      'app_user',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        user_no: { type: Sequelize.STRING(32), allowNull: false, comment: '用户编号' },
        phone: { type: Sequelize.STRING(20), comment: '手机号, 注册后必填' },
        nickname: { type: Sequelize.STRING(64), comment: '昵称' },
        avatar: { type: Sequelize.STRING(255), comment: '头像URL' },
        openid: { type: Sequelize.STRING(64), comment: '微信小程序openid' },
        unionid: { type: Sequelize.STRING(64), comment: '微信unionid(多端打通)' },
        is_guest: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1游客(未注册) 0已注册' },
        member_level: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 0, comment: '0普通 1VIP 2超级VIP' },
        has_recharged: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 0, comment: '是否充值过' },
        status: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1正常 2禁用' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
        updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP') },
      },
      { comment: 'C端用户' }
    );
    await queryInterface.addIndex('app_user', ['user_no'], { unique: true, name: 'uk_user_no' });
    await queryInterface.addIndex('app_user', ['phone'], { name: 'idx_phone' });
    await queryInterface.addIndex('app_user', ['member_level'], { name: 'idx_level' });
    await queryInterface.addIndex('app_user', ['is_guest'], { name: 'idx_guest' });
    await queryInterface.addIndex('app_user', ['openid'], { name: 'idx_openid' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('app_user');
  },
};
