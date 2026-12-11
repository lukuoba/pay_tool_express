import { Router } from 'express';
import ProductController from '@/controllers/merchant/ProductController';
import { merchantAdminAuth } from '@/middlewares/auth';

const router = Router();

/**
 * 门店侧项目管理
 * 仅门店老板 / 门店员工可调用
 * 平台超级管理员 / 代理商均返回 403, 后续平台管理需求单独提供接口
 */
router.post('/product', merchantAdminAuth, ProductController.create);
router.put('/product/:productId', merchantAdminAuth, ProductController.update);
router.post('/product/:productId/toggle-status', merchantAdminAuth, ProductController.toggleStatus);
router.delete('/product/:productId', merchantAdminAuth, ProductController.remove);
router.get('/product/list', merchantAdminAuth, ProductController.list);
router.get('/product/:productId/stat', merchantAdminAuth, ProductController.stat);
router.get('/product/:productId', merchantAdminAuth, ProductController.detail);

export default router;
