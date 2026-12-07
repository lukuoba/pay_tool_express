'use strict';
const bcrypt = require('bcryptjs');

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const salt = bcrypt.genSaltSync(10);
    const hash = bcrypt.hashSync('123456', salt);

    // 清理旧超管种子
    await queryInterface.bulkDelete('sys_user', { phone: '18888888888' }, {});

    // 幂等写入/更新新超管
    const rows = await queryInterface.sequelize.query(
      "SELECT id FROM sys_user WHERE phone = '15778182465' LIMIT 1",
      { type: Sequelize.QueryTypes.SELECT }
    );
    if (rows && rows.length > 0) {
      await queryInterface.bulkUpdate(
        'sys_user',
        {
          password_hash: hash,
          real_name: '陆酷巴',
          user_type: 1,
          status: 1,
          must_change_pwd: 0,
          updated_at: new Date(),
        },
        { phone: '15778182465' }
      );
    } else {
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
    }
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('sys_user', { phone: '15778182465' }, {});
  },
};
