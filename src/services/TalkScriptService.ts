import TalkScript from '@/models/TalkScript';
import SysUser from '@/models/SysUser';
import { BizError } from '@/utils/error';
import { Op } from 'sequelize';

export interface TalkScriptListQuery {
  page?: number;
  pageSize?: number;
  scene?: string;
}

export interface CreateTalkScriptParams {
  scene: string;
  content: string;
}

export interface UpdateTalkScriptParams {
  scene?: string;
  content?: string;
}

class TalkScriptService {
  /**
   * 话术列表 (分页)
   */
  public async getTalkScriptList(query: TalkScriptListQuery) {
    const page = Math.max(Number(query.page) || 1, 1);
    const pageSize = Math.min(Math.max(Number(query.pageSize) || 10, 1), 100);
    const where: any = {};

    if (query.scene && typeof query.scene === 'string' && query.scene.trim()) {
      where.scene = { [Op.like]: `%${query.scene.trim()}%` };
    }

    const { rows, count } = await TalkScript.findAndCountAll({
      where,
      order: [['id', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });

    return {
      list: rows.map((item) => ({
        id: item.id,
        scene: item.scene,
        content: item.content,
        creatorId: item.creatorId,
        creatorName: item.creatorName,
        createdAt: item.createdAt,
      })),
      total: count,
      page,
      pageSize,
    };
  }

  /**
   * 创建话术
   */
  public async createTalkScript(params: CreateTalkScriptParams, operatorId: number) {
    const { scene, content } = params;

    if (!scene || typeof scene !== 'string' || !scene.trim()) {
      throw new BizError(10002, '场景不能为空');
    }
    if (scene.trim().length > 64) {
      throw new BizError(10002, '场景长度不能超过64字符');
    }
    if (!content || typeof content !== 'string' || !content.trim()) {
      throw new BizError(10002, '话术内容不能为空');
    }

    // 查询创建人姓名
    const creator = await SysUser.findByPk(operatorId, { attributes: ['realName'] });
    const creatorName = creator?.realName || '';

    const script = await TalkScript.create({
      scene: scene.trim(),
      content: content.trim(),
      creatorId: operatorId,
      creatorName,
    });

    return {
      id: script.id,
      scene: script.scene,
      content: script.content,
      creatorId: script.creatorId,
      creatorName: script.creatorName,
      createdAt: script.createdAt,
    };
  }

  /**
   * 更新话术
   */
  public async updateTalkScript(id: number, params: UpdateTalkScriptParams) {
    const script = await TalkScript.findByPk(id);
    if (!script) {
      throw new BizError(30001, '话术不存在');
    }

    const updates: any = {};

    if (params.scene !== undefined) {
      if (typeof params.scene !== 'string' || !params.scene.trim()) {
        throw new BizError(10002, '场景不能为空');
      }
      if (params.scene.trim().length > 64) {
        throw new BizError(10002, '场景长度不能超过64字符');
      }
      updates.scene = params.scene.trim();
    }

    if (params.content !== undefined) {
      if (typeof params.content !== 'string' || !params.content.trim()) {
        throw new BizError(10002, '话术内容不能为空');
      }
      updates.content = params.content.trim();
    }

    if (!Object.keys(updates).length) {
      throw new BizError(10002, '没有需要更新的内容');
    }

    await script.update(updates);

    return {
      id: script.id,
      scene: script.scene,
      content: script.content,
      creatorId: script.creatorId,
      creatorName: script.creatorName,
      createdAt: script.createdAt,
    };
  }

  /**
   * 删除话术
   */
  public async deleteTalkScript(id: number) {
    const script = await TalkScript.findByPk(id);
    if (!script) {
      throw new BizError(30001, '话术不存在');
    }

    await script.destroy();
  }
}

export default new TalkScriptService();
