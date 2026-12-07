import { Router } from 'express';
import MemberCardController from '@/controllers/merchant/MemberCardController';
import { adminAuth } from '@/middlewares/auth';

const router = Router();

/**
 * 门店侧会员卡管理
 * 每个门店有且只有一张会员卡; 角色白名单与数据权限在 Service 层校验
 */
router.get('/member-card', adminAuth, MemberCardController.detail);
router.post('/member-card', adminAuth, MemberCardController.create);
router.put('/member-card', adminAuth, MemberCardController.update);

export default router;
