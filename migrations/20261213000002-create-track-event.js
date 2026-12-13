'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('track_event', {
      id: {
        type: Sequelize.BIGINT.UNSIGNED,
        autoIncrement: true,
        primaryKey: true,
      },
      event_type: {
        type: Sequelize.TINYINT.UNSIGNED,
        allowNull: false,
        comment: '事件类型:1页面浏览 2商品浏览 3门店浏览 4次卡浏览 5优惠券浏览 6充值活动浏览 7领券 8购买 9核销 10分享',
      },
      store_id: {
        type: Sequelize.BIGINT.UNSIGNED,
        allowNull: false,
        defaultValue: 0,
        comment: '门店ID, 0=未关联门店',
      },
      user_id: {
        type: Sequelize.BIGINT.UNSIGNED,
        allowNull: false,
        defaultValue: 0,
        comment: 'C端用户ID, 0=游客',
      },
      anonymous_id: {
        type: Sequelize.STRING(64),
        allowNull: false,
        defaultValue: '',
        comment: '游客标识',
      },
      target_id: {
        type: Sequelize.BIGINT.UNSIGNED,
        allowNull: false,
        defaultValue: 0,
        comment: '目标对象ID',
      },
      page_path: {
        type: Sequelize.STRING(128),
        allowNull: false,
        defaultValue: '',
        comment: '页面路径',
      },
      source: {
        type: Sequelize.STRING(32),
        allowNull: false,
        defaultValue: '',
        comment: '来源渠道',
      },
      device_type: {
        type: Sequelize.TINYINT.UNSIGNED,
        allowNull: false,
        defaultValue: 0,
        comment: '设备类型:0未知 1iOS 2Android 3H5 4小程序',
      },
      occurred_at: {
        type: Sequelize.DATE,
        allowNull: false,
        comment: '前端事件发生时间',
      },
      extra: {
        type: Sequelize.JSON,
        allowNull: true,
        comment: '扩展参数',
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
        comment: '入库时间',
      },
    }, {
      comment: 'C端行为埋点事件(只追加)',
    });

    await queryInterface.addIndex('track_event', ['event_type', 'created_at'], { name: 'idx_type_time' });
    await queryInterface.addIndex('track_event', ['store_id', 'event_type', 'created_at'], { name: 'idx_store_type_time' });
    await queryInterface.addIndex('track_event', ['event_type', 'target_id'], { name: 'idx_target' });
    await queryInterface.addIndex('track_event', ['user_id'], { name: 'idx_user' });
    await queryInterface.addIndex('track_event', ['anonymous_id'], { name: 'idx_anonymous' });

    // 旧表 product_view_log 数据并入本表 (event_type=2 商品浏览), 随后下线旧表
    const [tables] = await queryInterface.sequelize.query(
      "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'product_view_log'"
    );
    if (tables.length) {
      await queryInterface.sequelize.query(
        `INSERT INTO track_event (event_type, store_id, user_id, anonymous_id, target_id, occurred_at, created_at)
         SELECT 2, store_id, user_id, '', product_id, created_at, created_at FROM product_view_log`
      );
      await queryInterface.dropTable('product_view_log');
    }
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('product_view_log', {
      id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
      product_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '项目ID' },
      store_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: '门店ID' },
      user_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, comment: 'C端用户ID' },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
        comment: '访问时间',
      },
    }, { comment: '项目访问记录(埋点)' });

    await queryInterface.dropTable('track_event');
  },
};
