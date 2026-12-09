'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('logs', 'operator_id', {
      type: Sequelize.INTEGER.UNSIGNED,
      allowNull: true,
      comment: '操作人ID(平台为sys_user.id, 门店为store_admin.id, C端为app_user.id), 定时任务/匿名请求为NULL',
    });
    await queryInterface.addColumn('logs', 'operator_type', {
      type: Sequelize.STRING(32),
      allowNull: true,
      comment: '操作人类型: SUPER_ADMIN/SALESPERSON/MERCHANT_ADMIN/APP_USER, 匿名请求为NULL',
    });
    await queryInterface.addIndex('logs', ['operator_id'], {
      name: 'idx_logs_operator',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('logs', 'idx_logs_operator');
    await queryInterface.removeColumn('logs', 'operator_type');
    await queryInterface.removeColumn('logs', 'operator_id');
  },
};
