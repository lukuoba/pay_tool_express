import { Router } from 'express';
import ProductController from '@/controllers/merchant/ProductController';
import { adminAuth } from '@/middlewares/auth';

const router = Router();

/**
 * 门店侧项目管理
 * 角色白名单: STORE_OWNER / STORE_STAFF / STORE_OWNER / STORE_STAFF / SUPER_ADMIN / SALESPERSON
 * (adminAuth 涵盖以上角色; 细粒度数据权限在 Service 层)
 */
router.post('/product', adminAuth, ProductController.create);
router.put('/product/:productId', adminAuth, ProductController.update);
router.post('/product/:productId/toggle-status', adminAuth, ProductController.toggleStatus);
router.delete('/product/:productId', adminAuth, ProductController.remove);
router.get('/product/list', adminAuth, ProductController.list);
router.get('/product/:productId/stat', adminAuth, ProductController.stat);
router.get('/product/:productId', adminAuth, ProductController.detail);

export default router;
