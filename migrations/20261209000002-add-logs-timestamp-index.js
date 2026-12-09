'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.addIndex('logs', ['timestamp'], {
      name: 'idx_logs_timestamp',
    });
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('logs', 'idx_logs_timestamp');
  },
};
