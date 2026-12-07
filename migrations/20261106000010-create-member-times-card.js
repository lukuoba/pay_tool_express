'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      'member_times_card',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        card_no: { type: Sequelize.STRING(32), allowNull: false, comment: '次卡编号' },
        user_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: 'C端用户ID' },
        store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '购买门店ID(归属门店)' },
        product_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '来源项目ID' },
        product_name: { type: Sequelize.STRING(128), allowNull: false, comment: '项目标题快照' },
        product_image: { type: Sequelize.STRING(512), comment: '封面图快照URL' },
        scope_type: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 2, comment: '适用范围快照: 2仅本门店 3指定门店' },
        scope_store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '门店ID快照(=store_id)' },
        total_times: { type: Sequelize.INTEGER, allowNull: false, comment: '总次数(购买时确定, 不可变)' },
        used_times: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '已核销次数' },
        remain_times: { type: Sequelize.INTEGER, allowNull: false, comment: '剩余次数' },
        pay_amount: { type: Sequelize.BIGINT, allowNull: false, defaultValue: 0, comment: '实收金额, 单位:分' },
        buy_order_no: { type: Sequelize.STRING(32), comment: '售卡单号(内部流水)' },
        expire_at: { type: Sequelize.DATE, comment: '失效时间, NULL=不限期' },
        status: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 2, comment: '2生效中 3已用完 4已过期 5已退款 6已冻结' },
        version: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '乐观锁版本号' },
        remark: { type: Sequelize.STRING(255), comment: '备注' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
        updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP') },
      },
      { comment: '用户次卡' }
    );

    await queryInterface.addIndex('member_times_card', ['card_no'], { unique: true, name: 'uk_card_no' });
    await queryInterface.addIndex('member_times_card', ['user_id', 'status'], { name: 'idx_user' });
    await queryInterface.addIndex('member_times_card', ['user_id', 'store_id'], { name: 'idx_user_store' });
    await queryInterface.addIndex('member_times_card', ['store_id'], { name: 'idx_store' });
    await queryInterface.addIndex('member_times_card', ['product_id'], { name: 'idx_product' });
    await queryInterface.addIndex('member_times_card', ['status', 'expire_at'], { name: 'idx_expire' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('member_times_card');
  },
};
