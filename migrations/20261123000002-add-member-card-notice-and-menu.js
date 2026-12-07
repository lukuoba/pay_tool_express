'use strict';

/**
 * 会员卡新增字段: 使用须知、菜单配置
 * menu_config 存储 JSON 数组, 可选值: balance(会员卡余额) / coupon(优惠券) / timesCard(次卡)
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('merchant_member_card', 'usage_notice', {
      type: Sequelize.TEXT,
      allowNull: true,
      comment: '使用须知',
    });
    await queryInterface.addColumn('merchant_member_card', 'menu_config', {
      type: Sequelize.JSON,
      allowNull: true,
      comment: '菜单配置, JSON数组, 可选值: balance/coupon/timesCard',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('merchant_member_card', 'menu_config');
    await queryInterface.removeColumn('merchant_member_card', 'usage_notice');
  },
};
