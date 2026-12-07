'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      'coupon_product',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        coupon_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '优惠券模板ID' },
        product_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '适用项目ID' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      },
      { comment: '优惠券适用项目(多对多)' }
    );

    await queryInterface.addIndex('coupon_product', ['coupon_id', 'product_id'], { unique: true, name: 'uk_coupon_product' });
    await queryInterface.addIndex('coupon_product', ['product_id'], { name: 'idx_product' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('coupon_product');
  },
};
