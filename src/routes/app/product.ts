import { Router } from 'express';
import ProductAppController from '@/controllers/app/ProductAppController';

const router = Router();

/**
 * C端项目 (游客可浏览, 无需鉴权)
 */
router.get('/store/:storeId/product/list', ProductAppController.storeProductList);
router.get('/product/:productId', ProductAppController.detail);

export default router;
