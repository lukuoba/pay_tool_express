'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // 放宽 username/password 的 NOT NULL 约束
    await queryInterface.changeColumn('Users', 'username', {
      type: Sequelize.STRING(50),
      allowNull: true,
      unique: true,
      comment: '用户名/账号(微信用户为空)',
    });
    await queryInterface.changeColumn('Users', 'password', {
      type: Sequelize.STRING,
      allowNull: true,
      comment: '密码(加密,微信用户为空)',
    });

    // 新增微信字段
    await queryInterface.addColumn('Users', 'openid', {
      type: Sequelize.STRING(64),
      allowNull: true,
      unique: true,
      comment: '微信小程序openid',
    });
    await queryInterface.addColumn('Users', 'unionid', {
      type: Sequelize.STRING(64),
      allowNull: true,
      comment: '微信unionid(多端打通)',
    });
    await queryInterface.addColumn('Users', 'session_key', {
      type: Sequelize.STRING(100),
      allowNull: true,
      comment: '微信session_key',
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeColumn('Users', 'session_key');
    await queryInterface.removeColumn('Users', 'unionid');
    await queryInterface.removeColumn('Users', 'openid');
    await queryInterface.changeColumn('Users', 'password', {
      type: Sequelize.STRING,
      allowNull: false,
      comment: '密码(加密)',
    });
    await queryInterface.changeColumn('Users', 'username', {
      type: Sequelize.STRING(50),
      allowNull: false,
      unique: true,
      comment: '用户名/账号',
    });
  },
};
