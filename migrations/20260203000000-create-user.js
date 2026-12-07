'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('Users', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.INTEGER,
        comment: '主键ID'
      },
      nickname: {
        type: Sequelize.STRING(50),
        allowNull: true,
        comment: '昵称'
      },
      iphone: {
        type: Sequelize.STRING(20),
        allowNull: true,
        unique: true,
        comment: '手机号'
      },
      username: {
        type: Sequelize.STRING(50),
        allowNull: false,
        unique: true,
        comment: '用户名/账号'
      },
      password: {
        type: Sequelize.STRING,
        allowNull: false,
        comment: '密码(加密)'
      },
      role: {
        type: Sequelize.ENUM('user', 'admin'),
        defaultValue: 'user',
        comment: '角色: user-普通用户, admin-管理员'
      },
      sex: {
        type: Sequelize.ENUM('male', 'female', 'unknown'),
        defaultValue: 'unknown',
        comment: '性别: male-男, female-女, unknown-未知'
      },
      avatar: {
        type: Sequelize.STRING,
        allowNull: true,
        comment: '头像URL'
      },
      email: {
        type: Sequelize.STRING(100),
        allowNull: true,
        unique: true,
        comment: '邮箱'
      },
      status: {
        type: Sequelize.INTEGER,
        defaultValue: 1,
        comment: '状态: 1-正常, 0-禁用'
      },
      lastLoginAt: {
        type: Sequelize.DATE,
        allowNull: true,
        comment: '最后登录时间'
      },
      createdAt: {
        allowNull: false,
        type: Sequelize.DATE
      },
      updatedAt: {
        allowNull: false,
        type: Sequelize.DATE
      }
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('Users');
  }
};
