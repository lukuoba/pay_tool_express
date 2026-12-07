'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('app_user', 'gender', {
      type: Sequelize.TINYINT,
      allowNull: false,
      defaultValue: 0,
      comment: '0未知 1男 2女',
      after: 'avatar',
    });
    await queryInterface.addColumn('app_user', 'birthday', {
      type: Sequelize.DATEONLY,
      allowNull: true,
      comment: '生日 YYYY-MM-DD',
      after: 'gender',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('app_user', 'birthday');
    await queryInterface.removeColumn('app_user', 'gender');
  },
};
