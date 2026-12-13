import 'dotenv/config'; // Must be the first import
import express, { Request, Response } from 'express';
import sequelize from '@/db';
import '@/models'; // Import models to ensure they are registered
import router from '@/routes';
import { errorHandler } from '@/middlewares/errorHandler';
import { startLogCleanupJob } from '@/jobs/logCleanup';
import { startStoreStatusJob } from '@/jobs/storeStatusJob';
import { parseQuery } from '@/utils/query';

const app = express();
const port = process.env.PORT || 3000;

// 统一 Query 解析: 剔除前端序列化产生的字面量 undefined / null
app.set('query parser', parseQuery);

app.use(express.json());
app.use(express.urlencoded({ extended: true })); // Support form-data/urlencoded

app.use('/', router);

// Global Error Handler (Must be after routes)
app.use(errorHandler);

app.get('/', (req: Request, res: Response) => {
  res.send('Hello, TypeScript + Express!');
});

// Database connection and server start
(async () => {
  try {
    await sequelize.authenticate();
    console.log('Connection has been established successfully.');
    
    // Sync all models
    // alter: true updates tables to match models
    await sequelize.sync({ alter: false });
    // console.log('All models were synchronized successfully.');

    app.listen(port, () => {
      console.log(`Server is running at http://localhost:${port}`);
      // 数据库日志定时清理 (每日 03:00 UTC+8)
      startLogCleanupJob();
      // 门店年费状态自动流转 (每日 00:10 UTC+8)
      startStoreStatusJob();
    });
  } catch (error) {
    console.error('Unable to connect to the database:', error);
  }
})();
