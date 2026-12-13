import { Router } from 'express';
import CommonController from '@/controllers/admin/CommonController';
import { sharedAuth } from '@/middlewares/auth';

const router = Router();

/**
 * 公共能力 (OSS 上传)
 * 平台管理员/运营商与门店管理员/门店员工均可调用, 不区分平台侧与门店侧
 */
router.get('/oss-config', sharedAuth, CommonController.getOssConfig);
router.get('/presigned-url', sharedAuth, CommonController.getPresignedUrl);

export default router;
