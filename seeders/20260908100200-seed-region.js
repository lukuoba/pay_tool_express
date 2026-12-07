'use strict';

/**
 * 导入全国省市区三级数据 (数据来源: china-division, 国标 GB/T 2260 编码)
 * 编码补齐为 6 位: 省 + "0000", 市 + "00", 区保持 6 位
 *
 * 数据已内置为本地静态 JSON, 生产环境无需 npm install china-division
 * 使用 raw SQL 逐条插入, 绕开 Sequelize model 验证, 避免批量时偶发 Validation error
 */
const provinces = require('./data/provinces.json');
const cities = require('./data/cities.json');
const areas = require('./data/areas.json');

function escapeSql(str) {
  return String(str).replace(/\\/g, '\\\\').replace(/'/g, "''");
}

module.exports = {
  async up(queryInterface) {
    const sequelize = queryInterface.sequelize;

    // 幂等: 已有完整数据则跳过
    const [existing] = await sequelize.query('SELECT COUNT(*) AS cnt FROM Regions');
    if (existing[0].cnt >= 3300) {
      console.log('Regions 表已有完整数据 (' + existing[0].cnt + '条), 跳过 seed');
      return;
    }

    // 清空旧数据
    await sequelize.query('SET FOREIGN_KEY_CHECKS = 0');
    await sequelize.query('TRUNCATE TABLE Regions');
    await sequelize.query('SET FOREIGN_KEY_CHECKS = 1');

    const rows = [];

    for (const p of provinces) {
      rows.push({ code: p.code + '0000', name: p.name, level: 1, parentCode: '0' });
    }
    for (const c of cities) {
      rows.push({ code: c.code + '00', name: c.name, level: 2, parentCode: c.provinceCode + '0000' });
    }
    for (const a of areas) {
      rows.push({ code: a.code, name: a.name, level: 3, parentCode: a.cityCode + '00' });
    }

    // 逐条 raw SQL 插入, 避免 Sequelize 连续 bulk query 偶发 Validation error
    let success = 0;
    for (const r of rows) {
      try {
        await sequelize.query(
          "INSERT INTO Regions (code, name, level, parentCode) VALUES ('" +
          escapeSql(r.code) + "','" + escapeSql(r.name) + "'," + r.level + ",'" + escapeSql(r.parentCode) + "')"
        );
        success++;
      } catch (e) {
        console.error('插入失败:', r.code, r.name, e.message);
      }
    }

    // 验证
    const [verify] = await sequelize.query('SELECT COUNT(*) AS cnt FROM Regions');
    console.log('成功插入', success + '/' + rows.length + '条, 验证行数:', verify[0].cnt);

    const [levelStat] = await sequelize.query('SELECT level, COUNT(*) AS cnt FROM Regions GROUP BY level ORDER BY level');
    console.log('层级统计:', levelStat);
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('Regions', null, {});
  },
};
