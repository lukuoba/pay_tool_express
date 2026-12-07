'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // app_user 增加平台标识, 历史数据默认微信
    await queryInterface.addColumn('app_user', 'platform', {
      type: Sequelize.TINYINT,
      allowNull: false,
      defaultValue: 1,
      comment: '1微信 2支付宝',
      after: 'unionid',
    });

    // 一个账号可绑定多个第三方身份 (微信/支付宝)
    await queryInterface.createTable(
      'app_user_identity',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        user_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: 'C端用户ID' },
        platform: { type: Sequelize.TINYINT, allowNull: false, comment: '1微信 2支付宝' },
        open_id: { type: Sequelize.STRING(64), allowNull: false, comment: '第三方用户标识(微信openid/支付宝open_id)' },
        union_id: { type: Sequelize.STRING(64), comment: '第三方unionid' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
        updated_at: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'),
        },
      },
      { comment: 'C端用户第三方身份' }
    );
    await queryInterface.addIndex('app_user_identity', ['platform', 'open_id'], {
      unique: true,
      name: 'uk_platform_openid',
    });
    await queryInterface.addIndex('app_user_identity', ['user_id'], { name: 'idx_user' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('app_user_identity');
    await queryInterface.removeColumn('app_user', 'platform');
  },
};
