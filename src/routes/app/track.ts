import { Router } from 'express';
import TrackAppController from '@/controllers/app/TrackAppController';
import { optionalUserAuth } from '@/middlewares/auth';

const router = Router();

/**
 * C端行为埋点
 * 登录用户按 user_id 记录, 游客按 anonymousId 记录
 */
router.post('/track/events', optionalUserAuth, TrackAppController.report);

export default router;
