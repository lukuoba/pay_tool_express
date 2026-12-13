import { Router } from 'express';
import ProductAppController from '@/controllers/app/ProductAppController';
import { optionalUserAuth } from '@/middlewares/auth';

const router = Router();

/**
 * C端项目 (游客可浏览, 无需鉴权; 详情接口带 token 时记录访问埋点)
 */
router.get('/store/:storeId/product/list', ProductAppController.storeProductList);
router.get('/product/:productId', optionalUserAuth, ProductAppController.detail);

export default router;
