import { Response } from 'express';
import logger from './logger';
import { normalizeDates } from './datetime';

/**
 * 提取 Error 对象的关键属性 (包括不可枚举属性)
 * 解决 JSON.stringify(Error) 返回 {} 的问题
 */
function extractError(err: any): any {
  if (err == null) return err;

  // 非 Error 对象直接返回 (已经是普通对象/字符串)
  if (!(err instanceof Error)) return err;

  const e = err as any;
  const detail: Record<string, any> = {
    name: e.name,
    message: e.message,
    stack: e.stack,
  };

  // 提取 Sequelize 错误的额外字段
  if (e.sql) detail.sql = e.sql;
  if (e.sqlMessage) detail.sqlMessage = e.sqlMessage;
  if (e.code) detail.code = e.code;
  if (e.fields) detail.fields = e.fields;
  if (e.value) detail.value = e.value;
  if (e.errors) detail.errors = e.errors;

  // 提取原始错误 (嵌套)
  if (e.original) detail.original = extractError(e.original);
  if (e.parent) detail.parent = extractError(e.parent);

  return detail;
}

/**
 * HTTP 状态码枚举
 */
export enum HttpCode {
  OK = 200,
  CREATED = 201,
  BAD_REQUEST = 400,
  UNAUTHORIZED = 401,
  FORBIDDEN = 403,
  NOT_FOUND = 404,
  INTERNAL_SERVER_ERROR = 500,
}

/**
 * 统一响应接口
 */
interface ApiResponse<T = any> {
  code: number;
  message: string;
  data?: T;
}

/**
 * 提取当前请求的操作人信息 (登录态由 auth 中间件挂载到 req.user)
 * 匿名请求返回空对象
 */
function extractOperator(res: Response): { operatorId?: number; operatorType?: string } {
  const user = (res.req as any)?.user;
  if (!user?.principalId) return {};
  return { operatorId: user.principalId, operatorType: user.principalType };
}

/**
 * 成功响应
 * @param res Express Response 对象
 * @param data 返回的数据
 * @param message 消息提示
 * @param code HTTP 状态码
 */
export const success = <T>(
  res: Response,
  data: T,
  message: string = 'Success',
  code: number = HttpCode.OK
) => {
  // 时间统一出参格式: Date → 'YYYY-MM-DD HH:mm:ss' (UTC+8)
  const normalized = normalizeDates(data);
  const response: ApiResponse<T> = {
    code,
    message,
    data: normalized,
  };
  logger.info(`[Response Success] ${message}`, {
    code,
    data: process.env.NODE_ENV === 'development' ? normalized : undefined,
    ...extractOperator(res),
  });
  return res.status(code).json(response);
};

/**
 * 错误响应
 * @param res Express Response 对象
 * @param message 错误消息
 * @param code HTTP 状态码
 * @param error 具体的错误信息（可选，用于调试）
 */
export const error = (
  res: Response,
  message: string = 'Internal Server Error',
  code: number = HttpCode.INTERNAL_SERVER_ERROR,
  err?: any
) => {
  const response: ApiResponse = {
    code,
    message,
  };
  
  // 在开发环境下返回具体错误信息
  if (process.env.NODE_ENV === 'development' && err) {
    response.data = err;
  }

  // 提取 Error 对象的可枚举+不可枚举属性, 避免 JSON.stringify(Error) 变成 {}
  const errorDetail = err ? extractError(err) : undefined;
  logger.error(`[Response Error] ${message}`, { code, error: errorDetail, ...extractOperator(res) });

  return res.status(code).json(response);
};

/**
 * 404 Not Found
 */
export const notFound = (res: Response, message: string = 'Resource Not Found') => {
  return error(res, message, HttpCode.NOT_FOUND);
};

/**
 * 401 Unauthorized
 */
export const unauthorized = (res: Response, message: string = 'Unauthorized') => {
  return error(res, message, HttpCode.UNAUTHORIZED);
};

/**
 * 403 Forbidden
 */
export const forbidden = (res: Response, message: string = 'Forbidden') => {
  return error(res, message, HttpCode.FORBIDDEN);
};

/**
 * 400 Bad Request
 */
export const badRequest = (res: Response, message: string = 'Bad Request') => {
  return error(res, message, HttpCode.BAD_REQUEST);
};

export default {
  HttpCode,
  success,
  error,
  notFound,
  unauthorized,
  forbidden,
  badRequest,
};
