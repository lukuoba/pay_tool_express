import { Response } from 'express';
import TalkScriptService from '@/services/TalkScriptService';
import response from '@/utils/response';
import { catchAsync } from '@/utils/catchAsync';
import { AuthRequest } from '@/middlewares/auth';

class TalkScriptController {
  /**
   * 话术列表
   * GET /admin/talk-script
   */
  getTalkScriptList = catchAsync(async (req: AuthRequest, res: Response) => {
    const data = await TalkScriptService.getTalkScriptList({
      page: Number(req.query.page) || undefined,
      pageSize: Number(req.query.pageSize) || undefined,
      scene: req.query.scene as string | undefined,
    });
    response.success(res, data, '话术列表获取成功');
  });

  /**
   * 创建话术
   * POST /admin/talk-script
   */
  createTalkScript = catchAsync(async (req: AuthRequest, res: Response) => {
    const { scene, content } = req.body || {};
    const operatorId = req.user!.principalId;
    const data = await TalkScriptService.createTalkScript({ scene, content }, operatorId);
    response.success(res, data, '话术创建成功');
  });

  /**
   * 更新话术
   * PUT /admin/talk-script/:id
   */
  updateTalkScript = catchAsync(async (req: AuthRequest, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return response.badRequest(res, '话术ID不合法');
    }
    const { scene, content } = req.body || {};
    const data = await TalkScriptService.updateTalkScript(id, { scene, content });
    response.success(res, data, '话术更新成功');
  });

  /**
   * 删除话术
   * DELETE /admin/talk-script/:id
   */
  deleteTalkScript = catchAsync(async (req: AuthRequest, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return response.badRequest(res, '话术ID不合法');
    }
    await TalkScriptService.deleteTalkScript(id);
    response.success(res, {}, '话术删除成功');
  });
}

export default new TalkScriptController();
