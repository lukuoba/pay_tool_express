import { sms } from 'tencentcloud-sdk-nodejs-sms';
import MerchantAdmin from '@/models/MerchantAdmin';
import SysUser from '@/models/SysUser';
import { setKey, getKey, delKey, redisClient } from '@/utils/redis';
import { BizError } from '@/utils/error';
import { isValidPhone } from '@/utils/validate';
import logger from '@/utils/logger';

const CODE_TTL_SECONDS = 300; // 验证码有效期 5 分钟
const SEND_INTERVAL_SECONDS = 60; // 同手机号发送间隔 60 秒
const DAILY_LIMIT_PER_PHONE = 10; // 单手机号每日上限

const codeKeyOf = (phone: string) => `sms:merchant_open:${phone}`;
const intervalKeyOf = (phone: string) => `sms:merchant_open:interval:${phone}`;
const phoneDayKeyOf = (phone: string, day: string) => `sms:merchant_open:day:phone:${phone}:${day}`;

function todayStr(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
}

interface SmsConfig {
  secretId: string;
  secretKey: string;
  sdkAppId: string;
  signName: string;
  templateId: string;
  region: string;
}

/**
 * 腾讯云短信服务
 * 场景: 门店自助开店注册验证码 (模板: 门店注册验证码)
 */
class SmsService {
  private client: any = null;

  private config(): SmsConfig {
    return {
      secretId: process.env.TENCENT_SMS_SECRET_ID || '',
      secretKey: process.env.TENCENT_SMS_SECRET_KEY || '',
      sdkAppId: process.env.TENCENT_SMS_SDK_APP_ID || '',
      signName: process.env.TENCENT_SMS_SIGN_NAME || '',
      templateId: process.env.TENCENT_SMS_TEMPLATE_ID || '',
      region: process.env.TENCENT_SMS_REGION || 'ap-guangzhou',
    };
  }

  /**
   * 校验短信配置是否完整, 缺失时直接抛业务错误
   */
  private ensureConfigured(): SmsConfig {
    const cfg = this.config();
    const missing = [
      ['TENCENT_SMS_SECRET_ID', cfg.secretId],
      ['TENCENT_SMS_SECRET_KEY', cfg.secretKey],
      ['TENCENT_SMS_SDK_APP_ID', cfg.sdkAppId],
      ['TENCENT_SMS_SIGN_NAME', cfg.signName],
      ['TENCENT_SMS_TEMPLATE_ID', cfg.templateId],
    ]
      .filter(([, v]) => !v)
      .map(([k]) => k);

    if (missing.length) {
      logger.error(`[SMS] 配置缺失: ${missing.join(', ')}`);
      throw new BizError(20006, '短信服务未配置，请联系管理员');
    }
    return cfg;
  }

  private getClient(cfg: SmsConfig) {
    if (!this.client) {
      const SmsClient = sms.v20210111.Client;
      this.client = new SmsClient({
        credential: { secretId: cfg.secretId, secretKey: cfg.secretKey },
        region: cfg.region,
        profile: {
          httpProfile: { endpoint: 'sms.tencentcloudapi.com', reqTimeout: 10 },
        },
      });
    }
    return this.client;
  }

  /**
   * 同手机号发送间隔限制 (Redis SET NX EX, 原子)
   */
  private async acquireInterval(phone: string): Promise<void> {
    const redis = await redisClient();
    const ok = await redis.set(intervalKeyOf(phone), '1', {
      NX: true,
      EX: SEND_INTERVAL_SECONDS,
    });
    if (!ok) {
      throw new BizError(20007, '验证码发送过于频繁，请稍后再试');
    }
  }

  /**
   * 每日发送次数限制
   */
  private async incrDaily(key: string, limit: number, label: string): Promise<void> {
    const redis = await redisClient();
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, 86400);
    }
    if (count > limit) {
      throw new BizError(20007, `今日短信发送次数已达上限(${label})`);
    }
  }

  /**
   * 发送门店注册验证码
   * @param phone 手机号
   */
  public async sendMerchantRegisterCode(phone: unknown): Promise<{ expiresIn: number }> {
    if (!isValidPhone(phone)) {
      throw new BizError(20001, '手机号格式错误');
    }

    // 配置缺失时不消耗频率配额
    const cfg = this.ensureConfigured();

    // 已注册的手机号不再发送
    const adminExists = await MerchantAdmin.findOne({ where: { phone } });
    if (adminExists) {
      throw new BizError(10006, '该手机号已注册为门店管理员');
    }
    const sysExists = await SysUser.findOne({ where: { phone } });
    if (sysExists) {
      throw new BizError(10006, '该手机号已注册为平台账号');
    }

    const day = todayStr();
    await this.acquireInterval(phone);
    await this.incrDaily(phoneDayKeyOf(phone, day), DAILY_LIMIT_PER_PHONE, '手机号');

    const code = String(Math.floor(100000 + Math.random() * 900000));
    await setKey(codeKeyOf(phone), code, CODE_TTL_SECONDS);

    try {
      const client = this.getClient(cfg);
      const res = await client.SendSms({
        PhoneNumberSet: [`+86${phone}`],
        SmsSdkAppId: cfg.sdkAppId,
        SignName: cfg.signName,
        TemplateId: cfg.templateId,
        // 模板: 您正在申请商家注册，验证码为 {1}，有效期 {2} 分钟，请勿泄露。
        TemplateParamSet: [code, String(Math.floor(CODE_TTL_SECONDS / 60))],
      });

      const status = res?.SendStatusSet?.[0];
      if (!status || status.Code !== 'Ok') {
        logger.error('[SMS] 腾讯云返回发送失败', { phone, status });
        await delKey(codeKeyOf(phone));
        throw new BizError(20006, `短信发送失败: ${status?.Message || '未知错误'}`);
      }
    } catch (e: any) {
      await delKey(codeKeyOf(phone));
      if (e instanceof BizError) throw e;
      logger.error('[SMS] 腾讯云短信调用异常', { phone, error: e?.message || e });
      throw new BizError(20006, `短信发送失败: ${e?.message || '服务异常'}`);
    }

    // 开发环境打印验证码, 便于联调
    if (process.env.NODE_ENV !== 'production') {
      logger.info(`[SMS] ${phone} 验证码: ${code}`);
    }

    return { expiresIn: CODE_TTL_SECONDS };
  }

  /**
   * 校验门店注册验证码 (一次性, 无论成败均销毁)
   */
  public async verifyMerchantRegisterCode(phone: unknown, code: unknown): Promise<void> {
    if (!isValidPhone(phone)) {
      throw new BizError(20001, '手机号格式错误');
    }
    const codeStr = String(code ?? '').trim();
    if (!/^\d{6}$/.test(codeStr)) {
      throw new BizError(20004, '验证码无效或已过期');
    }

    const cached = await getKey<string>(codeKeyOf(phone));
    await delKey(codeKeyOf(phone));

    if (!cached || String(cached) !== codeStr) {
      throw new BizError(20004, '验证码无效或已过期');
    }
  }
}

export default new SmsService();
