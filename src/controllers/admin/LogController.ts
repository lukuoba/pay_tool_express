import { Request, Response } from 'express';
import { Op } from 'sequelize';
import Log from '@/models/log';
import { catchAsync } from '@/utils/catchAsync';
import response from '@/utils/response';
import { getPagination, getPaginationResult } from '@/utils/pagination';
import { parseDateTime } from '@/utils/datetime';

/** meta 为入库时的 JSON 字符串, 出参统一转为对象, 解析失败时原样返回 */
const parseMeta = (meta: string): unknown => {
  if (!meta) return null;
  try {
    return JSON.parse(meta);
  } catch {
    return meta;
  }
};

class LogController {
  /**
   * 获取日志列表
   * 支持按级别/关键词/时间区间/操作人筛选
   */
  getLogList = catchAsync(async (req: Request, res: Response) => {
    const { current, pageSize, limit, offset } = getPagination(req);
    const { level, keyword, startTime, endTime, operatorId, operatorType } = req.query as Record<string, string>;

    const where: Record<string | symbol, any> = {};

    if (level) {
      where.level = level;
    }

    if (keyword) {
      where.message = { [Op.like]: `%${keyword}%` };
    }

    if (startTime || endTime) {
      const range: Record<symbol, Date> = {};
      if (startTime) range[Op.gte] = parseDateTime(startTime)!;
      if (endTime) {
        // 仅传日期时补齐到当天 23:59:59，避免漏掉当天日志
        range[Op.lte] = parseDateTime(/^\d{4}-\d{2}-\d{2}$/.test(endTime) ? `${endTime} 23:59:59` : endTime)!;
      }
      where.timestamp = range;
    }

    if (operatorId) {
      where.operatorId = Number(operatorId);
    }

    if (operatorType) {
      where.operatorType = operatorType;
    }

    const { count, rows } = await Log.findAndCountAll({
      where,
      limit,
      offset,
      order: [['timestamp', 'DESC']],
    });

    const list = rows.map((row) => ({
      id: row.id,
      level: row.level,
      message: row.message,
      meta: parseMeta(row.meta),
      operatorId: row.operatorId ?? null,
      operatorType: row.operatorType ?? null,
      timestamp: row.timestamp,
    }));

    response.success(res, getPaginationResult(list, count, current, pageSize), '日志列表获取成功');
  });
  /**
   * 删除日志 (统一接口)
   * 支持批量删除和单个删除（通过传递包含一个 ID 的数组）
   * Method: DELETE
   * Body: { ids: number[] | string }
   */
  deleteLog = catchAsync(async (req: Request, res: Response) => {
    let { ids } = req.body;

    // 尝试解析 string 类型的 ids (处理前端可能传来的 JSON 字符串, e.g. "{ ids: '[1, 2]' }")
    if (typeof ids === 'string') {
      try {
        ids = JSON.parse(ids);
      } catch (error) {
        return response.badRequest(res, '参数格式错误：ids 解析失败');
      }
    }

    // 验证 ids 是否为数组
    if (!ids || !Array.isArray(ids)) {
      return response.badRequest(res, '参数错误：ids 必须为数组');
    }

    if (ids.length === 0) {
      return response.badRequest(res, '请选择要删除的日志');
    }

    const deletedCount = await Log.destroy({
      where: {
        id: ids,
      },
    });

    return response.success(res, { count: deletedCount }, `成功删除 ${deletedCount} 条日志`);
  });
}

export default new LogController();
