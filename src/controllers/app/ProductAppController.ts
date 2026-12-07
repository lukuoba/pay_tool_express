import { Request, Response } from 'express';
import ProductService from '@/services/ProductService';
import response from '@/utils/response';
import { BizError } from '@/utils/error';

class ProductAppController {
  /** 门店可购项目列表 GET /app/store/:storeId/product/list (游客可浏览) */
  storeProductList = async (req: Request, res: Response) => {
    const storeId = Number(req.params.storeId);
    if (!storeId) throw new BizError(10002, '参数错误');
    const data = await ProductService.appStoreProductList(storeId, req.query as any);
    return response.success(res, data);
  };

  /** 项目详情 GET /app/product/:productId */
  detail = async (req: Request, res: Response) => {
    const productId = Number(req.params.productId);
    if (!productId) throw new BizError(10002, '参数错误');
    const data = await ProductService.appProductDetail(productId);
    return response.success(res, data);
  };
}

export default new ProductAppController();
