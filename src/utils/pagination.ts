import { Request } from 'express';

interface PaginationResult {
  current: number;
  pageSize: number;
  limit: number;
  offset: number;
}

/**
 * 获取分页参数
 * @param req Express Request 对象
 * @returns 分页参数对象 { current, pageSize, limit, offset }
 */
export const getPagination = (req: Request): PaginationResult => {
  const { current = 1, pageSize = 10 } = req.query;
  const page = Math.max(Number(current) || 1, 1);
  const limit = Math.max(Number(pageSize) || 10, 1);
  const offset = (page - 1) * limit;

  return {
    current: page,
    pageSize: limit,
    limit,
    offset,
  };
};

/**
 * 构造分页响应数据
 * @param rows 数据列表
 * @param count 总条数
 * @param current 当前页码
 * @param pageSize 每页条数
 * @returns 标准分页响应结构
 */
export const getPaginationResult = (
  rows: any[],
  count: number,
  current: number,
  pageSize: number
) => {
  return {
    list: rows,
    total: count,
    current,
    pageSize,
  };
};
