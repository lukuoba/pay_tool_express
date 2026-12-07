import { Router } from 'express';
import TimesCardAppController from '@/controllers/app/TimesCardAppController';
import { userAuth } from '@/middlewares/auth';

const router = Router();

/**
 * C端我的次卡 (强制本人, user_id=token.principalId)
 */
router.get('/times-card/list', userAuth, TimesCardAppController.myList);
router.get('/times-card/:cardId', userAuth, TimesCardAppController.myDetail);
router.get('/times-card/:cardId/flow', userAuth, TimesCardAppController.myFlows);
router.post('/times-card/:cardId/verify-code', userAuth, TimesCardAppController.genVerifyCode);

export default router;
