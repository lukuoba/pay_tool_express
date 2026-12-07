'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('Regions', {
      id: {
        type: Sequelize.INTEGER,
        autoIncrement: true,
        primaryKey: true,
        comment: '主键ID',
      },
      code: {
        type: Sequelize.STRING(12),
        allowNull: false,
        unique: true,
        comment: '行政区划编码',
      },
      name: {
        type: Sequelize.STRING(50),
        allowNull: false,
        comment: '名称',
      },
      level: {
        type: Sequelize.TINYINT,
        allowNull: false,
        comment: '层级: 1省 2市 3区县',
      },
      parentCode: {
        type: Sequelize.STRING(12),
        allowNull: false,
        defaultValue: '0',
        comment: '父级编码',
      },
    });

    await queryInterface.addIndex('Regions', ['parentCode']);
    await queryInterface.addIndex('Regions', ['level']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('Regions');
  },
};
