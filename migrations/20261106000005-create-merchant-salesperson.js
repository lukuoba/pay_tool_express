'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      'merchant_salesperson',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '门店ID' },
        salesperson_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '代理商sys_user.id' },
        relation_type: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1拓展 2维护' },
        status: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1有效 0失效' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      },
      { comment: '门店-代理商拓展关系(多对多)' }
    );
    await queryInterface.addIndex('merchant_salesperson', ['store_id', 'salesperson_id'], { unique: true, name: 'uk_store_salesperson' });
    await queryInterface.addIndex('merchant_salesperson', ['salesperson_id', 'status'], { name: 'idx_salesperson' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('merchant_salesperson');
  },
};
