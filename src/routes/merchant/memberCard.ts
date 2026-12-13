import { Router } from 'express';
import MemberCardController from '@/controllers/merchant/MemberCardController';
import { merchantAdminAuth } from '@/middlewares/auth';

const router = Router();

/**
 * 门店侧会员卡管理
 * 每个门店有且只有一张会员卡; 角色白名单与数据权限在 Service 层校验
 */
router.get('/member-card', merchantAdminAuth, MemberCardController.detail);
router.post('/member-card', merchantAdminAuth, MemberCardController.create);
router.put('/member-card', merchantAdminAuth, MemberCardController.update);

export default router;
