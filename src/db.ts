import { Sequelize } from 'sequelize';
import config from '../config/config.json';

const env = process.env.NODE_ENV || 'development';
const dbConfig = (config as any)[env];

const sequelize = new Sequelize(
  dbConfig.database,
  dbConfig.username,
  dbConfig.password,
  {
    host: dbConfig.host,
    port: dbConfig.port,
    dialect: dbConfig.dialect as any,
    // 统一时区: 读写均按 UTC+8, DATETIME 落库为 UTC+8 墙上时间
    timezone: dbConfig.timezone || '+08:00',
    logging: false,
  }
);

export default sequelize;
