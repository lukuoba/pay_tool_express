'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('product_view_log', {
      id: {
        type: Sequelize.BIGINT.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
      },
      product_id: {
        type: Sequelize.BIGINT.UNSIGNED,
        allowNull: false,
        comment: '项目ID',
      },
      store_id: {
        type: Sequelize.BIGINT.UNSIGNED,
        allowNull: false,
        comment: '门店ID',
      },
      user_id: {
        type: Sequelize.BIGINT.UNSIGNED,
        allowNull: false,
        comment: 'C端用户ID',
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
        comment: '访问时间',
      },
    }, {
      comment: '项目访问记录(埋点)',
    });

    await queryInterface.addIndex('product_view_log', ['product_id', 'user_id'], {
      name: 'idx_product_user',
    });
    await queryInterface.addIndex('product_view_log', ['product_id'], {
      name: 'idx_product',
    });
    await queryInterface.addIndex('product_view_log', ['created_at'], {
      name: 'idx_created',
    });
  },

  down: async (queryInterface) => {
    await queryInterface.dropTable('product_view_log');
  },
};
