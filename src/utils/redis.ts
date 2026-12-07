import { createClient, RedisClientType } from 'redis';
import logger from './logger';

// 定义 Redis 客户端类型
type RedisClient = RedisClientType;

// 创建全局的 Redis 客户端实例
let client: RedisClient | null = null;

/**
 * 初始化 Redis 客户端 (单例模式)
 */
export const redisClient = async (): Promise<RedisClient> => {
  if (client) return client;

  try {
    const newClient = createClient({
      url: process.env.REDIS_URL || 'redis://localhost:6379',
    });

    newClient.on('error', (err) => {
      logger.error('Redis Client Error', err);
    });

    newClient.on('connect', () => {
      logger.info('Redis Client Connected');
    });

    await newClient.connect();
    client = newClient as RedisClient;
    return client;
  } catch (error) {
    logger.error('Redis Connection Failed', error);
    throw error;
  }
};

/**
 * 存入数据 (支持对象自动序列化)
 * @param key 键名
 * @param value 要存储的值
 * @param ttlSeconds 可选，过期时间(秒)
 */
export const setKey = async (key: string, value: any, ttlSeconds?: number): Promise<void> => {
  try {
    const redis = await redisClient();
    const stringValue = JSON.stringify(value);

    if (ttlSeconds) {
      // 使用 SET 的 EX 选项进行原子操作
      await redis.set(key, stringValue, { EX: ttlSeconds });
    } else {
      await redis.set(key, stringValue);
    }
  } catch (error) {
    logger.error(`Redis setKey Error [${key}]`, error);
    // 不抛出错误，避免缓存故障影响主业务逻辑
  }
};

/**
 * 读取数据 (自动反序列化)
 * @param key 键名
 * @returns 解析后的对象或 null
 */
export const getKey = async <T = any>(key: string): Promise<T | null> => {
  try {
    const redis = await redisClient();
    const value = await redis.get(key);

    if (!value) return null;

    return JSON.parse(value) as T;
  } catch (error) {
    logger.error(`Redis getKey Error [${key}]`, error);
    return null;
  }
};

/**
 * 删除数据
 * @param key 键名
 */
export const delKey = async (key: string): Promise<void> => {
  try {
    const redis = await redisClient();
    await redis.del(key);
  } catch (error) {
    logger.error(`Redis delKey Error [${key}]`, error);
  }
};

/**
 * 按通配符批量删除 (SCAN, 避免 KEYS 阻塞 Redis)
 * 注意: redis.del 不支持通配符, 必须先 SCAN 匹配再删除
 * @param pattern 匹配模式, 如 'app:product:*'
 * @returns 实际删除的 key 数量
 */
export const delByPattern = async (pattern: string): Promise<number> => {
  let deleted = 0;
  try {
    const redis = await redisClient();
    let cursor = '0';
    do {
      const reply: any = await redis.scan(cursor, {
        MATCH: pattern,
        COUNT: 100,
      });
      cursor = reply.cursor;
      if (reply.keys.length > 0) {
        deleted += await redis.del(reply.keys);
      }
    } while (cursor !== '0');
  } catch (error) {
    logger.error(`Redis delByPattern Error [${pattern}]`, error);
  }
  return deleted;
};

// 导出默认对象，兼容性更好
export default {
  redisClient,
  setKey,
  getKey,
  delKey,
  delByPattern,
};
