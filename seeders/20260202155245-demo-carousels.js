'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.bulkInsert('Carousels', [
      {
        imageUrl: 'https://taoyuebucket.s3.cn-south-1.jdcloud-oss.com/shopping/banner2.png',
        sortOrder: 1,
        productId: 101,
        title: '夏季大促',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        imageUrl: 'https://taoyuebucket.s3.cn-south-1.jdcloud-oss.com/shopping/banner3.png',
        sortOrder: 2,
        productId: 102,
        title: '新品上市',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        imageUrl: 'https://taoyuebucket.s3.cn-south-1.jdcloud-oss.com/shopping/banner4.png',
        sortOrder: 3,
        productId: null,
        title: '品牌介绍',
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date()
      }
    ], {});
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.bulkDelete('Carousels', null, {});
  }
};
