import { Request, Response, NextFunction } from 'express';
import { setKey, getKey } from '@/utils/redis';
import response from '@/utils/response';

const IDEMPOTENCY_TTL = 3600; // 1 小时

/**
 * 幂等中间件
 * 基于 Idempotency-Key 请求头 + Redis 缓存实现
 *
 * 首次请求: 执行业务, 将响应结果缓存
 * 重复请求 (相同 key): 直接返回缓存结果, 不重复执行业务
 *
 * 使用: router.post('/xxx', idempotency, controller.method)
 *
 * 注意: 仅用于写操作 (POST/PUT/DELETE)
 */
export const idempotency = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const idemKey = req.headers['idempotency-key'] as string;

  // 未传幂等键, 放行 (由业务层自行保证幂等, 如条件 UPDATE)
  if (!idemKey) {
    return next();
  }

  const cacheKey = `idem:${idemKey}`;

  // 检查是否已处理
  const cached = await getKey(cacheKey);
  if (cached) {
    // 返回首次结果
    return res.status(cached.status || 200).json(cached.body);
  }

  // 首次请求: 劫持 res.json 缓存响应
  const originalJson = res.json.bind(res);
  let captured: any = null;

  res.json = (body: any) => {
    captured = { status: res.statusCode, body };
    // 缓存成功响应 (2xx), 不缓存错误
    if (res.statusCode >= 200 && res.statusCode < 300) {
      setKey(cacheKey, captured, IDEMPOTENCY_TTL);
    }
    return originalJson(body);
  };

  next();
};

export default idempotency;
