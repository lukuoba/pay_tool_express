import { Request, Response } from 'express';
import { Op } from 'sequelize';
import { User } from '@/models';
import response from '@/utils/response';
import { catchAsync } from '@/utils/catchAsync';
import { getPagination, getPaginationResult } from '@/utils/pagination';

/**
 * 用户管理
 */
class UserController {
  /**
   * 获取微信用户列表 (分页 + 筛选)
   * GET /admin/user?current=1&pageSize=10&nickname=xx&phone=xx&status=1
   */
  getUserList = catchAsync(async (req: Request, res: Response) => {
    const { current, pageSize, limit, offset } = getPagination(req);
    const { nickname, phone, status } = req.query;

    const where: any = { role: 'user' };

    // 昵称模糊搜索
    if (nickname) {
      where.nickname = { [Op.like]: `%${nickname}%` };
    }

    // 手机号精确搜索
    if (phone) {
      where.iphone = { [Op.like]: `%${phone}%` };
    }

    // 状态筛选
    if (status !== undefined && status !== '') {
      where.status = Number(status);
    }

    const { count, rows } = await User.findAndCountAll({
      where,
      limit,
      offset,
      order: [['createdAt', 'DESC']],
      attributes: { exclude: ['password', 'sessionKey'] },
    });

    response.success(res, getPaginationResult(rows, count, current, pageSize));
  });

  /**
   * 更新用户状态 (启用/禁用)
   * PUT /admin/user/:id/status
   */
  updateUserStatus = catchAsync(async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const user = await User.findByPk(id);
    if (!user) {
      return response.notFound(res, '用户不存在');
    }

    if (user.role !== 'user') {
      return response.badRequest(res, '不能操作管理员账号');
    }

    const newStatus = user.status === 1 ? 0 : 1;
    await user.update({ status: newStatus });

    response.success(res, { status: newStatus }, newStatus === 1 ? '用户已启用' : '用户已禁用');
  });
}

export default new UserController();
