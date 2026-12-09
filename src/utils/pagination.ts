import { Request } from 'express';

interface PaginationResult {
  page: number;
  pageSize: number;
  limit: number;
  offset: number;
}

/**
 * 获取分页参数
 * @param req Express Request 对象
 * @returns 分页参数对象 { page, pageSize, limit, offset }
 */
export const getPagination = (req: Request): PaginationResult => {
  const { page = 1, pageSize = 10 } = req.query;
  const pageNum = Math.max(Number(page) || 1, 1);
  const limit = Math.max(Number(pageSize) || 10, 1);
  const offset = (pageNum - 1) * limit;

  return {
    page: pageNum,
    pageSize: limit,
    limit,
    offset,
  };
};

/**
 * 构造分页响应数据
 * @param rows 数据列表
 * @param count 总条数
 * @param page 当前页码
 * @param pageSize 每页条数
 * @returns 标准分页响应结构 { list, total, page, pageSize }
 */
export const getPaginationResult = (
  rows: any[],
  count: number,
  page: number,
  pageSize: number
) => {
  return {
    list: rows,
    total: count,
    page,
    pageSize,
  };
};
