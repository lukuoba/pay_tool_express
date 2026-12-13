import { Router } from 'express';
import AdminTrackController from '@/controllers/admin/AdminTrackController';
import { adminAuth } from '@/middlewares/auth';

const router = Router();

/**
 * 平台行为总览 (仅超级管理员 / 代理商)
 */
router.get('/track/overview', adminAuth, AdminTrackController.overview);

export default router;
