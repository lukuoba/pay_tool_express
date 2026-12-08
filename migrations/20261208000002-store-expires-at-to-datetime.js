'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.changeColumn('store', 'expires_at', {
      type: Sequelize.DATE,
      allowNull: true,
      comment: '年费到期时间(一年后的第二天 00:00:00, UTC+8), NULL=未设置',
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.changeColumn('store', 'expires_at', {
      type: Sequelize.DATEONLY,
      allowNull: true,
      comment: '年费到期日期(一年后的第二天), NULL=未设置',
    });
  },
};
