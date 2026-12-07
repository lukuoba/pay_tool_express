'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('sys_user', 'province_code', {
      type: Sequelize.STRING(12),
      allowNull: true,
      comment: '省编码 GB/T 2260',
    });
    await queryInterface.addColumn('sys_user', 'city_code', {
      type: Sequelize.STRING(12),
      allowNull: true,
      comment: '市编码 GB/T 2260',
    });
    await queryInterface.addColumn('sys_user', 'district_code', {
      type: Sequelize.STRING(12),
      allowNull: true,
      comment: '区/县编码 GB/T 2260',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('sys_user', 'province_code');
    await queryInterface.removeColumn('sys_user', 'city_code');
    await queryInterface.removeColumn('sys_user', 'district_code');
  },
};
