'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      'product_image',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        product_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '所属项目ID' },
        image_url: { type: Sequelize.STRING(512), allowNull: false, comment: '图片URL(CDN绝对地址)' },
        is_cover: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 0, comment: '1封面图 0详情图' },
        sort: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '排序值' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      },
      { comment: '项目图片' }
    );

    await queryInterface.addIndex('product_image', ['product_id', 'sort'], { name: 'idx_product' });
    await queryInterface.addIndex('product_image', ['product_id', 'is_cover'], { name: 'idx_cover' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('product_image');
  },
};
