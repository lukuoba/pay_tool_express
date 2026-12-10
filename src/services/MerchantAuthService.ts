import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import MerchantAdmin from '@/models/MerchantAdmin';
import Store from '@/models/Store';
import { BizError } from '@/utils/error';
import { setKey } from '@/utils/redis';
import { isValidPhone } from '@/utils/validate';
import { isStoreActive, STORE_STATUS_BLOCK_MESSAGE } from '@/constants/storeStatus';

const JWT_SECRET = process.env.JWT_SECRET || 'shop_tool_express_secret';
const JWT_EXPIRES_IN: string = process.env.JWT_EXPIRES_IN || '7d';

export interface MerchantLoginResult {
  token: string;
  user: {
    id: number;
    adminNo: string;
    storeId: number;
    isOwner: number;
    phone: string;
    realName: string;
    role: string;
  };
}

class MerchantAuthService {
  /**
   * 商户管理员登录
   * 根据 isOwner + storeId + 门店是否总店 判定角色
   */
  public async login(phone: string, password: string): Promise<MerchantLoginResult> {
    if (!isValidPhone(phone)) {
      throw new BizError(20001, '手机号格式错误');
    }
    const admin = await MerchantAdmin.findOne({ where: { phone } });
    if (!admin) {
      throw new BizError(10004, '账号或密码错误');
    }
    if (admin.status !== 1) {
      throw new BizError(10003, '账号已被禁用');
    }

    const store = await Store.findByPk(admin.storeId);
    if (!store || !isStoreActive(store.status)) {
      const reason = store ? STORE_STATUS_BLOCK_MESSAGE[store.status] : '门店不存在';
      throw new BizError(30006, reason || '门店状态异常, 暂不可登录');
    }

    const valid = await bcrypt.compare(password, admin.passwordHash);
    if (!valid) {
      throw new BizError(10004, '账号或密码错误');
    }

    // 判定角色: 单店模型下 isOwner=1 门店老板, =0 门店员工
    const role = admin.isOwner === 1 ? 'STORE_OWNER' : 'STORE_STAFF';

    const token = jwt.sign(
      {
        principalType: 'MERCHANT_ADMIN',
        principalId: admin.id,
        storeId: admin.storeId,
        isOwner: admin.isOwner,
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN as any }
    );

    await MerchantAdmin.update({ lastLoginAt: new Date() }, { where: { id: admin.id } });

    return {
      token,
      user: {
        id: admin.id,
        adminNo: admin.adminNo,
        storeId: admin.storeId,
        isOwner: admin.isOwner,
        phone: admin.phone,
        realName: admin.realName || '',
        role,
      },
    };
  }

  public async logout(token: string): Promise<void> {
    const decoded = jwt.decode(token) as { exp: number };
    if (decoded?.exp) {
      const ttl = decoded.exp - Math.floor(Date.now() / 1000);
      if (ttl > 0) {
        await setKey(`token:blacklist:${token}`, '1', ttl);
      }
    }
  }
}

export default new MerchantAuthService();
