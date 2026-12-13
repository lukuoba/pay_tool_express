'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('member_account', {
      id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      account_no: { type: Sequelize.STRING(32), allowNull: false, comment: '账户编号' },
      store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '所属门店ID' },
      user_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: 'C端会员ID' },
      total_balance: { type: Sequelize.BIGINT, allowNull: false, defaultValue: 0, comment: '当前总余额,单位:分' },
      version: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '乐观锁版本号' },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    }, { comment: '会员储值账户(按门店+会员聚合)' });
    await queryInterface.addConstraint('member_account', { fields: ['account_no'], type: 'unique', name: 'uk_account_no' });
    await queryInterface.addConstraint('member_account', { fields: ['store_id', 'user_id'], type: 'unique', name: 'uk_store_user' });
    await queryInterface.addIndex('member_account', ['store_id'], { name: 'idx_account_store' });

    await queryInterface.createTable('member_balance_bucket', {
      id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      bucket_no: { type: Sequelize.STRING(32), allowNull: false, comment: '桶编号' },
      user_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: 'C端会员ID' },
      store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '归属及可用门店ID' },
      recharge_record_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '来源充值记录ID,0=调账' },
      activity_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '来源活动ID,0=无活动' },
      bucket_type: { type: Sequelize.TINYINT, allowNull: false, comment: '1本金 2赠送' },
      total_amount: { type: Sequelize.BIGINT, allowNull: false, comment: '桶总金额,单位:分' },
      used_amount: { type: Sequelize.BIGINT, allowNull: false, defaultValue: 0, comment: '已消费金额,单位:分' },
      remain_amount: { type: Sequelize.BIGINT, allowNull: false, comment: '剩余可用金额,单位:分' },
      expire_at: { type: Sequelize.DATE, allowNull: true, comment: '失效时间,NULL=永久有效' },
      status: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1有效 2已过期 3已用完 4已作废' },
      version: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '乐观锁版本号' },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    }, { comment: '会员储值桶(本金与赠送分桶)' });
    await queryInterface.addConstraint('member_balance_bucket', { fields: ['bucket_no'], type: 'unique', name: 'uk_bucket_no' });
    await queryInterface.addIndex('member_balance_bucket', ['store_id', 'user_id', 'status'], { name: 'idx_bucket_store_user' });
    await queryInterface.addIndex('member_balance_bucket', ['recharge_record_id'], { name: 'idx_bucket_record' });
    await queryInterface.addIndex('member_balance_bucket', ['status', 'expire_at'], { name: 'idx_bucket_expire' });

    await queryInterface.createTable('member_flow', {
      id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      flow_no: { type: Sequelize.STRING(32), allowNull: false, comment: '流水号' },
      user_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: 'C端会员ID' },
      store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '归属门店ID' },
      bucket_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '储值桶ID,0=账户级操作' },
      flow_type: { type: Sequelize.TINYINT, allowNull: false, comment: '1充值本金 2活动赠送 3消费 4调账增加 5调账扣减 6过期清零 7撤销充值' },
      change_amount: { type: Sequelize.BIGINT, allowNull: false, comment: '变动金额(分),增加为正,扣减为负' },
      before_amount: { type: Sequelize.BIGINT, allowNull: false, comment: '变动前桶余额(分)' },
      after_amount: { type: Sequelize.BIGINT, allowNull: false, comment: '变动后桶余额(分)' },
      biz_no: { type: Sequelize.STRING(32), allowNull: false, defaultValue: '', comment: '业务单号' },
      operator_type: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 0, comment: '0系统 1平台账号 2门店管理员 3C端会员' },
      operator_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '操作人ID' },
      operator_name: { type: Sequelize.STRING(64), allowNull: true, comment: '操作人姓名' },
      remark: { type: Sequelize.STRING(255), allowNull: true, comment: '备注' },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    }, { comment: '会员余额流水(只追加)' });
    await queryInterface.addConstraint('member_flow', { fields: ['flow_no'], type: 'unique', name: 'uk_flow_no' });
    await queryInterface.addIndex('member_flow', ['store_id', 'flow_type', 'created_at'], { name: 'idx_flow_store_type_time' });
    await queryInterface.addIndex('member_flow', ['user_id', 'created_at'], { name: 'idx_flow_user_time' });
    await queryInterface.addIndex('member_flow', ['bucket_id'], { name: 'idx_flow_bucket' });
    await queryInterface.addIndex('member_flow', ['store_id', 'biz_no'], { name: 'idx_flow_store_biz' });

    await queryInterface.createTable('recharge_record', {
      id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      record_no: { type: Sequelize.STRING(32), allowNull: false, comment: '充值记录号' },
      store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '收款门店ID' },
      user_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: 'C端会员ID' },
      activity_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '活动ID,0=无活动' },
      tier_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '活动档位ID,0=无活动' },
      cash_amount: { type: Sequelize.BIGINT, allowNull: false, comment: '实收现金,单位:分' },
      gift_amount: { type: Sequelize.BIGINT, allowNull: false, defaultValue: 0, comment: '赠送金额,单位:分' },
      credit_amount: { type: Sequelize.BIGINT, allowNull: false, comment: '入账合计=现金+赠送,单位:分' },
      pay_method: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '收款方式:1现金' },
      status: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1已确认 2已撤销' },
      operator_type: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 2, comment: '1平台账号 2门店管理员' },
      operator_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '录单人员ID' },
      operator_name: { type: Sequelize.STRING(64), allowNull: true, comment: '录单人员姓名' },
      remark: { type: Sequelize.STRING(255), allowNull: true, comment: '备注' },
      revoked_at: { type: Sequelize.DATE, allowNull: true, comment: '撤销时间' },
      revoked_by: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '撤销人ID' },
      revoke_reason: { type: Sequelize.STRING(255), allowNull: true, comment: '撤销原因' },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    }, { comment: '现金充值记录' });
    await queryInterface.addConstraint('recharge_record', { fields: ['record_no'], type: 'unique', name: 'uk_recharge_record_no' });
    await queryInterface.addIndex('recharge_record', ['store_id', 'created_at'], { name: 'idx_recharge_store_time' });
    await queryInterface.addIndex('recharge_record', ['store_id', 'user_id'], { name: 'idx_recharge_store_user' });
    await queryInterface.addIndex('recharge_record', ['activity_id'], { name: 'idx_recharge_activity' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('recharge_record');
    await queryInterface.dropTable('member_flow');
    await queryInterface.dropTable('member_balance_bucket');
    await queryInterface.dropTable('member_account');
  },
};
