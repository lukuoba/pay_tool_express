'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('store', 'landline', {
      type: Sequelize.STRING(20),
      allowNull: true,
      comment: '门店固定电话',
      after: 'store_name',
    });
    await queryInterface.addColumn('store', 'store_photo', {
      type: Sequelize.STRING(512),
      allowNull: true,
      comment: '门店照片URL',
      after: 'address',
    });
    await queryInterface.addColumn('store', 'front_photo', {
      type: Sequelize.STRING(512),
      allowNull: true,
      comment: '前台照片URL',
      after: 'store_photo',
    });
    await queryInterface.addColumn('store', 'environment_photo', {
      type: Sequelize.STRING(512),
      allowNull: true,
      comment: '店内环境照片URL',
      after: 'front_photo',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('store', 'landline');
    await queryInterface.removeColumn('store', 'store_photo');
    await queryInterface.removeColumn('store', 'front_photo');
    await queryInterface.removeColumn('store', 'environment_photo');
  },
};
