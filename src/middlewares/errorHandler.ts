import { Request, Response, NextFunction } from 'express';
import { ValidationError } from 'sequelize';
import response, { HttpCode } from '@/utils/response';
import logger from '@/utils/logger';
import { BizError } from '@/utils/error';

/**
 * 全局错误处理中间件
 */
export const errorHandler = (err: any, req: Request, res: Response, next: NextFunction) => {
  // 记录完整错误信息到日志文件和数据库 (不只是终端)
  logger.error('[Global Error Handler]', {
    method: req.method,
    url: req.originalUrl,
    body: req.body,
    query: req.query,
    error: {
      name: err.name,
      message: err.message,
      stack: err.stack,
      sql: err.sql,
      sqlMessage: err.sqlMessage,
      code: err.code,
    },
  });

  // 1. 处理业务错误 (BizError)
  if (err instanceof BizError) {
    return res.status(err.httpStatus).json({ code: err.code, message: err.message });
  }

  // 2. 处理 Sequelize 验证错误
  if (err instanceof ValidationError) {
    const message = err.errors.map(e => e.message).join('; ');
    return response.badRequest(res, message);
  }

  // 3. 处理其他特定类型的错误（如果有自定义错误类，可以在这里添加）
  // if (err instanceof AppError) { ... }

  // 3. 处理 JWT 认证错误
  if (err.name === 'JsonWebTokenError') {
    return response.unauthorized(res, '无效的 Token');
  }
  if (err.name === 'TokenExpiredError') {
    return response.unauthorized(res, 'Token 已过期');
  }

  // 4. 默认处理：系统内部错误
  // 如果错误对象中有 status 或 statusCode，也可以利用
  const statusCode = err.status || err.statusCode || HttpCode.INTERNAL_SERVER_ERROR;
  const message = err.message || '系统异常，请联系管理员';

  // 只有在非 500 错误时，才直接返回错误消息；500 错误通常隐藏具体堆栈（response.error 会在 dev 模式下处理显示）
  if (statusCode !== HttpCode.INTERNAL_SERVER_ERROR) {
      return response.error(res, message, statusCode, err);
  }

  return response.error(res, '系统异常，请联系管理员', HttpCode.INTERNAL_SERVER_ERROR, err);
};
