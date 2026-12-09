'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('talk_scripts', {
      id: {
        type: Sequelize.BIGINT.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
        allowNull: false,
        comment: '主键ID',
      },
      scene: {
        type: Sequelize.STRING(64),
        allowNull: false,
        comment: '话术场景 (如: 门店入驻/会员促活/次卡推荐等)',
      },
      content: {
        type: Sequelize.TEXT,
        allowNull: false,
        comment: '话术内容',
      },
      creator_id: {
        type: Sequelize.BIGINT.UNSIGNED,
        allowNull: false,
        defaultValue: 0,
        comment: '创建人 sys_user.id',
      },
      creator_name: {
        type: Sequelize.STRING(64),
        allowNull: false,
        defaultValue: '',
        comment: '创建人姓名 (冗余 sys_user.real_name)',
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        comment: '创建时间',
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        comment: '更新时间',
      },
    });

    await queryInterface.addIndex('talk_scripts', ['scene'], {
      name: 'idx_talk_scripts_scene',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('talk_scripts');
  },
};
