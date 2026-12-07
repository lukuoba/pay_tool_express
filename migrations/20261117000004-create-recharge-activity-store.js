'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      'recharge_activity_store',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        activity_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '活动ID' },
        store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '适用门店ID' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
        updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP') },
      },
      { comment: '充值送活动适用门店' }
    );

    await queryInterface.addIndex('recharge_activity_store', ['activity_id', 'store_id'], {
      unique: true,
      name: 'uk_activity_store',
    });
    await queryInterface.addIndex('recharge_activity_store', ['store_id'], { name: 'idx_store' });

    await queryInterface.sequelize.query(`
      INSERT INTO recharge_activity_store (activity_id, store_id, created_at, updated_at)
      SELECT id, scope_store_id, NOW(), NOW()
      FROM recharge_activity
      WHERE scope_type = 3 AND scope_store_id > 0
    `);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('recharge_activity_store');
  },
};
