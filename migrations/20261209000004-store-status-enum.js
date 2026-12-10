'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.changeColumn('store', 'status', {
      type: Sequelize.TINYINT,
      allowNull: false,
      defaultValue: 3,
      comment: '1营业 2禁用 3待缴费 4即将到期 5暂停使用',
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.changeColumn('store', 'status', {
      type: Sequelize.TINYINT,
      allowNull: false,
      defaultValue: 1,
      comment: '1正常 2停业',
    });
  },
};
