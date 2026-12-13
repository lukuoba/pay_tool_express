import { Response } from 'express';
import ProductService from '@/services/ProductService';
import response from '@/utils/response';
import { BizError } from '@/utils/error';
import { AuthRequest } from '@/middlewares/auth';

class ProductAppController {
  /** 门店可购项目列表 GET /app/store/:storeId/product/list (游客可浏览) */
  storeProductList = async (req: AuthRequest, res: Response) => {
    const storeId = Number(req.params.storeId);
    if (!storeId) throw new BizError(10002, '参数错误');
    const data = await ProductService.appStoreProductList(storeId, req.query as any);
    return response.success(res, data);
  };

  /** 项目详情 GET /app/product/:productId (带 token 时记录访问埋点) */
  detail = async (req: AuthRequest, res: Response) => {
    const productId = Number(req.params.productId);
    if (!productId) throw new BizError(10002, '参数错误');
    const userId = req.user?.principalType === 'APP_USER' ? req.user.principalId : null;
    const data = await ProductService.appProductDetail(productId, userId);
    return response.success(res, data);
  };
}

export default new ProductAppController();
