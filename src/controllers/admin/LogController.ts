import { Request, Response } from 'express';
import Log from '@/models/log';
import { catchAsync } from '@/utils/catchAsync';
import response from '@/utils/response';
import { getPagination, getPaginationResult } from '@/utils/pagination';

class LogController {
  /**
   * 获取日志列表
   */
  getLogList = catchAsync(async (req: Request, res: Response) => {
    const { current, pageSize, limit, offset } = getPagination(req);

    const { count, rows } = await Log.findAndCountAll({
      limit,
      offset,
      order: [['timestamp', 'DESC']],
    });

    response.success(res, getPaginationResult(rows, count, current, pageSize), '日志列表获取成功');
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
