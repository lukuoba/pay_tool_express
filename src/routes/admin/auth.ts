import { Router } from 'express';
import CarouselController from '@/controllers/admin/CarouselController';
import LogController from '@/controllers/admin/LogController';
import { adminAuth, authenticate, requireRole, superAdminAuth } from '@/middlewares/auth';
import CommonController from '@/controllers/admin/CommonController';
import UserController from '@/controllers/admin/UserController';
import AuthController from '@/controllers/admin/AuthController';
import MerchantController from '@/controllers/admin/MerchantController';
import SysUserController from '@/controllers/admin/SysUserController';
import TalkScriptController from '@/controllers/admin/TalkScriptController';

const router = Router();

/**
 *  认证相关
 */
router.post('/logout', authenticate, AuthController.logout);
router.post('/change-password', authenticate, AuthController.changePassword);

/**
 *  平台账号管理 (仅超级管理员)
 */
router.get('/users', authenticate, superAdminAuth, SysUserController.getUserList);
// 新增平台账号 (超管): 支持 userType=1 管理员 / userType=2 代理商, 均需绑定省市区
router.post('/users', authenticate, superAdminAuth, SysUserController.createUser);
router.get('/users/:userId', authenticate, superAdminAuth, SysUserController.getUserDetail);
router.put('/users/:userId', authenticate, superAdminAuth, SysUserController.updateUser);
router.post('/users/:userId/toggle-status', authenticate, superAdminAuth, SysUserController.toggleUserStatus);
router.post('/users/:userId/reset-password', authenticate, superAdminAuth, SysUserController.resetUserPassword);

/**
 *  门店
 */
router.post('/merchant/open-store/sms-code', adminAuth, MerchantController.sendOpenStoreSmsCode);
router.post('/merchant/open-store', adminAuth, MerchantController.openStore);
router.get('/merchant/list', adminAuth, MerchantController.getMerchantList);
router.put('/store/:storeId', authenticate, superAdminAuth, MerchantController.updateStore);
router.post('/store/:storeId/pay', authenticate, superAdminAuth, MerchantController.payStoreFee);
router.put('/store/:storeId/status', authenticate, superAdminAuth, MerchantController.updateStoreStatus);

/**
 *  轮播图相关
 *  列表: 超级管理员 + 代理商(运营商) 均可调用
 *  新增/编辑/删除: 仅超级管理员
 */
router.get('/carousel', authenticate, requireRole('SUPER_ADMIN', 'SALESPERSON'), CarouselController.getCarouselList);
router.post('/carousel', authenticate, superAdminAuth, CarouselController.createCarousel);
router.put('/carousel/:id', authenticate, superAdminAuth, CarouselController.updateCarousel);
router.delete('/carousel/:id', authenticate, superAdminAuth, CarouselController.deleteCarousel);

/**
 *  话术管理
 *  列表: 超级管理员 + 代理商 均可调用
 *  新增/编辑/删除: 仅超级管理员
 */
router.get('/talk-script', authenticate, requireRole('SUPER_ADMIN', 'SALESPERSON'), TalkScriptController.getTalkScriptList);
router.post('/talk-script', authenticate, superAdminAuth, TalkScriptController.createTalkScript);
router.put('/talk-script/:id', authenticate, superAdminAuth, TalkScriptController.updateTalkScript);
router.delete('/talk-script/:id', authenticate, superAdminAuth, TalkScriptController.deleteTalkScript);

/**
 *  用户相关 (仅超级管理员)
 */
router.get('/user', authenticate, superAdminAuth, UserController.getUserList);
router.put('/user/:id/status', authenticate, superAdminAuth, UserController.updateUserStatus);

/**
 *  日志相关 (仅超级管理员)
 */
router.get('/logs', authenticate, superAdminAuth, LogController.getLogList);
router.delete('/logs', authenticate, superAdminAuth, LogController.deleteLog); // 批量删除
/**
 *  公共相关
 * 上传文件到OSS签名
 */
router.get('/common/oss-config', adminAuth, CommonController.getOssConfig);
router.get('/common/presigned-url', adminAuth, CommonController.getPresignedUrl);

export default router;
