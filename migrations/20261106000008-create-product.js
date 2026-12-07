'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      'product',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        product_no: { type: Sequelize.STRING(32), allowNull: false, comment: '项目编号' },
        store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '所属门店ID' },
        scope_type: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 2, comment: '适用范围: 2仅本门店 3指定门店' },
        scope_store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '保留字段, 单店模型下等于store_id' },
        product_name: { type: Sequelize.STRING(128), allowNull: false, comment: '项目标题' },
        product_type: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1单次服务项目 2次卡项目' },
        price: { type: Sequelize.BIGINT, allowNull: false, defaultValue: 0, comment: '售价, 单位:分; 0=免费' },
        valid_days: { type: Sequelize.INTEGER, comment: '有效期天数, NULL=不限期' },
        times_count: { type: Sequelize.INTEGER, comment: '次卡总次数, product_type=2必填' },
        stock: { type: Sequelize.INTEGER, allowNull: false, defaultValue: -1, comment: '可售库存, -1=不限量' },
        sold_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '累计销量' },
        used_times: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '累计核销次数(统计冗余)' },
        start_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'), comment: '活动开始时间' },
        end_at: { type: Sequelize.DATE, comment: '活动结束时间, NULL=不限' },
        status: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1上架 2下架 3已删除' },
        description: { type: Sequelize.TEXT, comment: '项目详情描述' },
        sort: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '排序值, 越大越靠前' },
        purchase_limit: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '每人限购份数, 0=不限购' },
        version: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '乐观锁版本号' },
        created_by: { type: Sequelize.BIGINT.UNSIGNED, defaultValue: 0, comment: '创建者ID' },
        created_by_type: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 2, comment: '1平台账号 2门店管理员' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
        updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP') },
      },
      { comment: '项目(服务项目/次卡模板)' }
    );

    await queryInterface.addIndex('product', ['product_no'], { unique: true, name: 'uk_product_no' });
    await queryInterface.addIndex('product', ['store_id'], { name: 'idx_store' });
    await queryInterface.addIndex('product', ['store_id', 'scope_type', 'scope_store_id'], { name: 'idx_scope' });
    await queryInterface.addIndex('product', ['store_id', 'status'], { name: 'idx_status' });
    await queryInterface.addIndex('product', ['start_at', 'end_at'], { name: 'idx_start_end' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('product');
  },
};
