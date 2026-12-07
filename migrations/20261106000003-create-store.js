'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable(
      'store',
      {
        id: { type: Sequelize.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
        store_no: { type: Sequelize.STRING(32), allowNull: false, comment: '门店编号' },
        owner_type: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 2, comment: '归属类型:1超管 2代理商' },
        owner_id: { type: Sequelize.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0, comment: '归属者sys_user.id' },
        store_name: { type: Sequelize.STRING(128), allowNull: false, comment: '门店名称' },
        contact_name: { type: Sequelize.STRING(64), comment: '联系人姓名' },
        contact_phone: { type: Sequelize.STRING(20), comment: '联系人手机号' },
        province_code: { type: Sequelize.STRING(12), allowNull: false, comment: '省编码(GB/T 2260)' },
        city_code: { type: Sequelize.STRING(12), allowNull: false, comment: '市编码(GB/T 2260)' },
        district_code: { type: Sequelize.STRING(12), allowNull: false, comment: '区/县编码(GB/T 2260)' },
        address: { type: Sequelize.STRING(255), comment: '详细地址' },
        status: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 1, comment: '1正常 2停业' },
        deleted_at: { type: Sequelize.DATE, comment: '软删除时间' },
        created_by: { type: Sequelize.BIGINT.UNSIGNED, defaultValue: 0, comment: '创建者ID' },
        created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
        updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP') },
      },
      { comment: '门店(唯一经营主体)' }
    );

    await queryInterface.addIndex('store', ['store_no'], { unique: true, name: 'uk_store_no' });
    await queryInterface.addIndex('store', ['owner_type', 'owner_id'], { name: 'idx_store_owner' });
    await queryInterface.addIndex('store', ['status'], { name: 'idx_store_status' });
  },

  async down(queryInterface) {
    await queryInterface.dropTable('store');
  },
};
