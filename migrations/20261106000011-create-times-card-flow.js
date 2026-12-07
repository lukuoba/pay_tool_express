'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      'times_card_flow',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        flow_no: { type: Sequelize.STRING(32), allowNull: false, comment: '流水号' },
        card_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '次卡ID' },
        user_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '持卡用户ID' },
        store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '核销门店ID' },
        product_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '项目ID' },
        flow_type: { type: Sequelize.TINYINT, allowNull: false, comment: '1购买发放 2核销扣次 3线下退款扣减 4过期清零 5人工调整 6系统赠送' },
        change_times: { type: Sequelize.INTEGER, allowNull: false, comment: '次数变动: 正数=增加, 负数=减少' },
        before_times: { type: Sequelize.INTEGER, allowNull: false, comment: '变动前剩余次数' },
        after_times: { type: Sequelize.INTEGER, allowNull: false, comment: '变动后剩余次数' },
        biz_no: { type: Sequelize.STRING(32), comment: '关联业务单号' },
        operator_type: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1用户 2商户管理员 3平台账号 4系统定时任务' },
        operator_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '操作者ID' },
        remark: { type: Sequelize.STRING(255), comment: '备注' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      },
      { comment: '次卡流水(不可修改, 只追加)' }
    );

    await queryInterface.addIndex('times_card_flow', ['flow_no'], { unique: true, name: 'uk_flow_no' });
    await queryInterface.addIndex('times_card_flow', ['card_id', 'created_at'], { name: 'idx_card' });
    await queryInterface.addIndex('times_card_flow', ['user_id', 'created_at'], { name: 'idx_user' });
    await queryInterface.addIndex('times_card_flow', ['store_id', 'product_id', 'flow_type'], { name: 'idx_store_product' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('times_card_flow');
  },
};
