'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      'times_card_refund_record',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        refund_no: { type: Sequelize.STRING(32), allowNull: false, comment: '线下退款登记单号' },
        card_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '次卡ID' },
        card_no: { type: Sequelize.STRING(32), allowNull: false, comment: '次卡编号快照' },
        user_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: 'C端用户ID' },
        store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '办理门店ID' },
        product_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '项目ID' },
        total_times: { type: Sequelize.INTEGER, allowNull: false, comment: '购买时总次数' },
        used_times: { type: Sequelize.INTEGER, allowNull: false, comment: '登记时已核销次数(必须为0)' },
        refund_times: { type: Sequelize.INTEGER, allowNull: false, comment: '本次作废的剩余次数' },
        refund_amount: { type: Sequelize.BIGINT, allowNull: false, defaultValue: 0, comment: '线下实际退还金额, 单位:分(仅记录)' },
        refund_method: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1现金 2微信/支付宝转账 3其他' },
        operator_admin_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '录入人merchant_admin.id' },
        operator_name: { type: Sequelize.STRING(64), comment: '门店经办人姓名' },
        remark: { type: Sequelize.STRING(255), comment: '退款说明/凭证备注' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      },
      { comment: '次卡线下退款登记(资金由门店线下处理)' }
    );

    await queryInterface.addIndex('times_card_refund_record', ['refund_no'], { unique: true, name: 'uk_refund_no' });
    await queryInterface.addIndex('times_card_refund_record', ['card_id'], { unique: true, name: 'uk_card' });
    await queryInterface.addIndex('times_card_refund_record', ['user_id'], { name: 'idx_user' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('times_card_refund_record');
  },
};
