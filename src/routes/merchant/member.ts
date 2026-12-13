import { Router } from 'express';
import { merchantAdminAuth } from '@/middlewares/auth';
import MerchantMemberController from '@/controllers/merchant/MerchantMemberController';

const router = Router();

router.get('/member/list', merchantAdminAuth, MerchantMemberController.list);
router.get('/member/:memberId', merchantAdminAuth, MerchantMemberController.detail);

export default router;
