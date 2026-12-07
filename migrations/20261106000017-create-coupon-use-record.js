'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      'coupon_use_record',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        record_no: { type: Sequelize.STRING(32), allowNull: false, comment: '核销记录号' },
        user_coupon_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '用户券ID' },
        user_coupon_no: { type: Sequelize.STRING(32), allowNull: false, comment: '用户券码快照' },
        coupon_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '券模板ID' },
        user_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '用户ID' },
        store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '使用门店ID' },
        product_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '使用项目ID, 0=未指定' },
        order_no: { type: Sequelize.STRING(32), comment: '关联消费订单号' },
        use_type: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1消费下单抵扣 2到店扫码核销' },
        order_amount: { type: Sequelize.BIGINT, allowNull: false, defaultValue: 0, comment: '订单原始金额, 单位:分' },
        discount_amount: { type: Sequelize.BIGINT, allowNull: false, defaultValue: 0, comment: '实际抵扣金额, 单位:分' },
        operator_type: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 2, comment: '1用户 2商户管理员 3平台账号 4系统' },
        operator_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '操作者ID' },
        remark: { type: Sequelize.STRING(255), comment: '备注' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      },
      { comment: '优惠券核销记录(只追加, 不修改)' }
    );

    await queryInterface.addIndex('coupon_use_record', ['record_no'], { unique: true, name: 'uk_record_no' });
    await queryInterface.addIndex('coupon_use_record', ['user_coupon_id'], { unique: true, name: 'uk_user_coupon' });
    await queryInterface.addIndex('coupon_use_record', ['user_id', 'created_at'], { name: 'idx_user' });
    await queryInterface.addIndex('coupon_use_record', ['store_id', 'created_at'], { name: 'idx_store' });
    await queryInterface.addIndex('coupon_use_record', ['coupon_id'], { name: 'idx_coupon' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('coupon_use_record');
  },
};
