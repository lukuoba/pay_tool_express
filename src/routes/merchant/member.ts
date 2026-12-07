import { Router } from 'express';
import { adminAuth } from '@/middlewares/auth';
import MerchantMemberController from '@/controllers/merchant/MerchantMemberController';

const router = Router();

router.get('/member/list', adminAuth, MerchantMemberController.list);
router.get('/member/:memberId', adminAuth, MerchantMemberController.detail);

export default router;
