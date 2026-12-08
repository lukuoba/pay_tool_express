'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('store', 'expires_at', {
      type: Sequelize.DATEONLY,
      allowNull: true,
      comment: '年费到期日期(一年后的第二天), NULL=未设置',
      after: 'status',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('store', 'expires_at');
  },
};
