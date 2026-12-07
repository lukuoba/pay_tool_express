'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      'member_level_config',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        level: { type: Sequelize.TINYINT, allowNull: false, comment: '等级: 0普通 1VIP 2超级VIP' },
        level_name: { type: Sequelize.STRING(32), allowNull: false, comment: '等级名称' },
        discount_rate: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 10000, comment: '消费折扣万分比, 10000=不打折' },
        recharge_gift_rate: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '充值赠送加成万分比' },
      },
      { comment: '会员等级权益' }
    );
    await queryInterface.addIndex('member_level_config', ['level'], { unique: true, name: 'uk_level' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('member_level_config');
  },
};
