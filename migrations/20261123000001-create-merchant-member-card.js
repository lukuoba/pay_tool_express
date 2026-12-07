'use strict';

/**
 * 门店会员卡
 * 业务: 每个门店有且只有一张会员卡, 新增充值活动/优惠券活动/次卡项目前必须先创建会员卡
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      'merchant_member_card',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '所属门店ID' },
        card_name: { type: Sequelize.STRING(128), allowNull: false, comment: '会员卡名称' },
        description: { type: Sequelize.STRING(512), comment: '会员卡描述' },
        card_image: { type: Sequelize.STRING(512), comment: '会员卡图片URL' },
        created_by: { type: Sequelize.BIGINT.UNSIGNED, defaultValue: 0, comment: '创建者ID' },
        created_by_type: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 2, comment: '1平台账号 2商户管理员' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
        updated_at: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'),
        },
      },
      { comment: '门店会员卡(每门店唯一)' }
    );

    await queryInterface.addIndex('merchant_member_card', ['store_id'], {
      unique: true,
      name: 'uk_store',
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('merchant_member_card');
  },
};
