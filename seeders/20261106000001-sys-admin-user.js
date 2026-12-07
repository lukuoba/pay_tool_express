'use strict';
const bcrypt = require('bcryptjs');

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const salt = bcrypt.genSaltSync(10);
    const hash = bcrypt.hashSync('123456', salt);

    // 幂等: 迁移 20261125000002 已 upsert 超管, 此处仅在不存在时插入
    const exists = await queryInterface.rawSelect(
      'sys_user',
      { where: { phone: '15778182465' } },
      ['id']
    );
    if (exists) return;

    await queryInterface.bulkInsert(
      'sys_user',
      [
        {
          user_no: 'U0001',
          phone: '15778182465',
          password_hash: hash,
          real_name: '陆酷巴',
          user_type: 1,
          status: 1,
          must_change_pwd: 0,
          created_by: 0,
          created_at: new Date(),
          updated_at: new Date(),
        },
      ],
      {}
    );
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('sys_user', { phone: '15778182465' }, {});
  },
};
