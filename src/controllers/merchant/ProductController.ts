import { Response } from 'express';
import ProductService from '@/services/ProductService';
import response from '@/utils/response';
import { AuthRequest } from '@/middlewares/auth';
import { BizError } from '@/utils/error';

class ProductController {
  /** 创建项目 POST /merchant/product */
  create = async (req: AuthRequest, res: Response) => {
    const data = await ProductService.create(req.user!, req.body);
    return response.success(res, data, '创建成功');
  };

  /** 编辑项目 PUT /merchant/product/:productId */
  update = async (req: AuthRequest, res: Response) => {
    const productId = Number(req.params.productId);
    if (!productId) throw new BizError(10002, '参数错误');
    await ProductService.update(req.user!, productId, req.body);
    return response.success(res, null, '修改成功');
  };

  /** 上架/下架 POST /merchant/product/:productId/toggle-status */
  toggleStatus = async (req: AuthRequest, res: Response) => {
    const productId = Number(req.params.productId);
    const { status, reason } = req.body;
    if (!productId) throw new BizError(10002, '参数错误');
    await ProductService.toggleStatus(req.user!, productId, Number(status), reason);
    return response.success(res, null, status === 1 ? '上架成功' : '下架成功');
  };

  /** 删除项目 DELETE /merchant/product/:productId */
  remove = async (req: AuthRequest, res: Response) => {
    const productId = Number(req.params.productId);
    if (!productId) throw new BizError(10002, '参数错误');
    await ProductService.remove(req.user!, productId);
    return response.success(res, null, '删除成功');
  };

  /** 项目列表 GET /merchant/product/list */
  list = async (req: AuthRequest, res: Response) => {
    const data = await ProductService.list(req.user!, req.query as any);
    return response.success(res, data);
  };

  /** 项目详情 GET /merchant/product/:productId */
  detail = async (req: AuthRequest, res: Response) => {
    const productId = Number(req.params.productId);
    if (!productId) throw new BizError(10002, '参数错误');
    const data = await ProductService.detail(req.user!, productId);
    return response.success(res, data);
  };

  /** 项目使用统计 GET /merchant/product/:productId/stat */
  stat = async (req: AuthRequest, res: Response) => {
    const productId = Number(req.params.productId);
    if (!productId) throw new BizError(10002, '参数错误');
    const data = await ProductService.stat(req.user!, productId, req.query as any);
    return response.success(res, data);
  };
}

export default new ProductController();
