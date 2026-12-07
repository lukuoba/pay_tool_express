import crypto from 'crypto';
import logger from '@/utils/logger';
import { BizError } from '@/utils/error';

const ALIPAY_GATEWAY = process.env.ALIPAY_GATEWAY || 'https://openapi.alipay.com/gateway.do';

export interface AlipaySession {
  openId: string;
  unionId?: string;
}

/**
 * 环境变量中的密钥可能以 "\n" 字面量形式保存, 统一还原为真实换行
 * 若传入的是无 PEM 头尾的裸 base64 (单行或多行), 自动补全 PKCS#8 头尾 + 64 字符换行
 */
function normalizeKey(key?: string): string {
  if (!key) return '';
  let normalized = key.replace(/\\n/g, '\n').trim();
  // 已是 PEM 格式 -> 直接返回
  if (normalized.includes('-----BEGIN')) return normalized;
  // 裸 base64 -> 补 PEM 头尾, 每行 64 字符
  const lines = normalized.replace(/\s+/g, '').match(/.{1,64}/g) || [];
  return '-----BEGIN PRIVATE KEY-----\n' + lines.join('\n') + '\n-----END PRIVATE KEY-----';
}

/**
 * 支付宝小程序 Service
 */
export default class AlipayService {
  /**
   * 是否已配置支付宝应用参数
   */
  static isConfigured(): boolean {
    return Boolean(process.env.ALIPAY_APP_ID && process.env.ALIPAY_PRIVATE_KEY);
  }

  /**
   * RSA2 签名: 按参数名 ASCII 升序拼接 k=v, 排除 sign 与空值
   */
  private static sign(params: Record<string, string>): string {
    const content = Object.keys(params)
      .filter((k) => k !== 'sign' && params[k] !== undefined && params[k] !== null && params[k] !== '')
      .sort()
      .map((k) => `${k}=${params[k]}`)
      .join('&');

    try {
      return crypto
        .createSign('RSA-SHA256')
        .update(content, 'utf8')
        .sign(normalizeKey(process.env.ALIPAY_PRIVATE_KEY), 'base64');
    } catch (error: any) {
      logger.error('[AlipayService] 签名失败', error?.message);
      throw new BizError(10006, '支付宝签名失败, 请检查私钥配置');
    }
  }

  /**
   * 支付宝要求的北京时间 yyyy-MM-dd HH:mm:ss
   */
  private static timestamp(): string {
    return new Date(Date.now() + 8 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 19);
  }

  /**
   * 小程序授权码换 open_id (alipay.system.oauth.token)
   */
  static async code2Session(code: string): Promise<AlipaySession> {
    if (!AlipayService.isConfigured()) {
      throw new BizError(10006, '支付宝登录未配置, 请联系管理员');
    }

    const params: Record<string, string> = {
      app_id: process.env.ALIPAY_APP_ID!,
      method: 'alipay.system.oauth.token',
      charset: 'utf-8',
      sign_type: 'RSA2',
      timestamp: AlipayService.timestamp(),
      version: '1.0',
      grant_type: 'authorization_code',
      code,
    };
    params.sign = AlipayService.sign(params);

    const query = Object.keys(params)
      .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(params[k])}`)
      .join('&');

    let res;
    try {
      res = await fetch(`${ALIPAY_GATEWAY}?${query}`);
    } catch (error: any) {
      logger.error('[AlipayService] code2Session 网络异常', error?.message);
      throw new BizError(10006, '支付宝登录失败: 网络异常');
    }
    const text = await res.text();

    let data: any;
    try {
      data = JSON.parse(text);
    } catch {
      logger.error('[AlipayService] code2Session 返回非 JSON', text);
      throw new BizError(10006, '支付宝登录失败, 请稍后重试');
    }

    if (data.error_response) {
      logger.error('[AlipayService] code2Session 失败', data.error_response);
      throw new BizError(10006, `支付宝登录失败: ${data.error_response.sub_msg || data.error_response.msg || '未知错误'}`);
    }

    const tokenResp = data.alipay_system_oauth_token_response;
    const openId: string | undefined = tokenResp?.open_id || tokenResp?.user_id;
    if (!openId) {
      logger.error('[AlipayService] code2Session 未返回用户标识', data);
      throw new BizError(10006, '支付宝登录失败: 未获取到用户标识');
    }

    return { openId, unionId: tokenResp?.union_id };
  }
}
