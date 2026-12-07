'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // 1. 充值送活动
    await queryInterface.createTable(
      'recharge_activity',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        activity_no: { type: Sequelize.STRING(32), allowNull: false, comment: '活动编号' },
        store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '所属门店ID' },
        activity_name: { type: Sequelize.STRING(15), allowNull: false, comment: '活动标题, 最长15字' },
        scope_type: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 2, comment: '适用范围: 2仅本门店 3指定门店' },
        scope_store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '保留字段, 单店模型下等于store_id' },
        start_at: { type: Sequelize.DATE, comment: '活动开始时间, NULL=无限制' },
        end_at: { type: Sequelize.DATE, comment: '活动结束时间, NULL=无限制' },
        total_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: -1, comment: '参与总次数上限, -1=不限' },
        used_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '已参与次数' },
        per_user_limit: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '每人参与上限, 0=不限' },
        status: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1启用 2停用 3已删除' },
        sort: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '排序值' },
        version: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '乐观锁版本号' },
        created_by: { type: Sequelize.BIGINT.UNSIGNED, defaultValue: 0, comment: '创建者ID' },
        created_by_type: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 2, comment: '1平台账号 2门店管理员' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
        updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP') },
      },
      { comment: '充值送活动' }
    );

    await queryInterface.addIndex('recharge_activity', ['activity_no'], { unique: true, name: 'uk_activity_no' });
    await queryInterface.addIndex('recharge_activity', ['store_id', 'status'], { name: 'idx_store_status' });
    await queryInterface.addIndex('recharge_activity', ['store_id', 'scope_type', 'scope_store_id'], { name: 'idx_scope' });
    await queryInterface.addIndex('recharge_activity', ['start_at', 'end_at'], { name: 'idx_time' });

    // 2. 活动档位
    await queryInterface.createTable(
      'recharge_activity_tier',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        activity_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '活动ID' },
        recharge_amount: { type: Sequelize.BIGINT, allowNull: false, comment: '单次充值满额, 单位:分' },
        gift_amount: { type: Sequelize.BIGINT, allowNull: false, defaultValue: 0, comment: '赠送金额, 单位:分' },
        gift_valid_days: { type: Sequelize.INTEGER, comment: '赠送金额有效期天数, NULL=不限' },
        sort: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '档位排序' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
        updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP') },
      },
      { comment: '充值送活动档位' }
    );

    await queryInterface.addIndex('recharge_activity_tier', ['activity_id'], { name: 'idx_activity' });

    // 3. 档位赠券
    await queryInterface.createTable(
      'recharge_activity_gift_coupon',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        activity_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '活动ID' },
        tier_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '档位ID' },
        coupon_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '优惠券模板ID' },
        quantity: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 1, comment: '赠送张数' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
        updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP') },
      },
      { comment: '充值送活动档位赠券' }
    );

    await queryInterface.addIndex('recharge_activity_gift_coupon', ['tier_id'], { name: 'idx_tier' });
    await queryInterface.addIndex('recharge_activity_gift_coupon', ['activity_id'], { name: 'idx_activity' });

    // 4. 档位赠次卡
    await queryInterface.createTable(
      'recharge_activity_gift_times_card',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        activity_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '活动ID' },
        tier_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '档位ID' },
        product_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '次卡项目ID(product_type=2)' },
        quantity: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 1, comment: '赠送张数' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
        updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP') },
      },
      { comment: '充值送活动档位赠次卡' }
    );

    await queryInterface.addIndex('recharge_activity_gift_times_card', ['tier_id'], { name: 'idx_tier' });
    await queryInterface.addIndex('recharge_activity_gift_times_card', ['activity_id'], { name: 'idx_activity' });

    // 5. 赠品发放记录 (待补发)
    await queryInterface.createTable(
      'recharge_gift_issue_record',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        activity_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '活动ID' },
        tier_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '档位ID' },
        recharge_order_no: { type: Sequelize.STRING(32), allowNull: false, comment: '充值订单号' },
        user_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: 'C端用户ID' },
        store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '所属门店ID' },
        gift_type: { type: Sequelize.TINYINT, allowNull: false, comment: '1优惠券 2次卡' },
        gift_ref_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '券模板ID或次卡项目ID' },
        quantity: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 1, comment: '应发数量' },
        issued_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '已发数量' },
        status: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1待发放 2已发放 3失败' },
        retry_count: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0, comment: '重试次数' },
        fail_reason: { type: Sequelize.STRING(255), comment: '失败原因' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
        updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP') },
      },
      { comment: '充值送赠品发放记录(待补发)' }
    );

    await queryInterface.addIndex('recharge_gift_issue_record', ['recharge_order_no', 'gift_type', 'gift_ref_id'], {
      unique: true,
      name: 'uk_order_gift',
    });
    await queryInterface.addIndex('recharge_gift_issue_record', ['status'], { name: 'idx_status' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('recharge_gift_issue_record');
    await queryInterface.dropTable('recharge_activity_gift_times_card');
    await queryInterface.dropTable('recharge_activity_gift_coupon');
    await queryInterface.dropTable('recharge_activity_tier');
    await queryInterface.dropTable('recharge_activity');
  },
};
