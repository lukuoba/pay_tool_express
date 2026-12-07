'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.bulkInsert(
      'member_level_config',
      [
        { level: 0, level_name: '普通用户', discount_rate: 10000, recharge_gift_rate: 0 },
        { level: 1, level_name: 'VIP用户', discount_rate: 9500, recharge_gift_rate: 0 },
        { level: 2, level_name: '超级VIP', discount_rate: 9000, recharge_gift_rate: 500 },
      ],
      {}
    );
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('member_level_config', null, {});
  },
};
