import { setKey, getKey, delKey } from '@/utils/redis';
import { BizError } from '@/utils/error';

const svgCaptcha = require('svg-captcha');
const { v4: uuidv4 } = require('uuid');

const CAPTCHA_TTL = 300; // 5 分钟有效
const keyOf = (captchaId: string) => `app:captcha:${captchaId}`;

/**
 * C端图形验证码 (后续替换为短信验证码时仅需改此处与注册入参)
 */
export default class CaptchaService {
  /**
   * 生成图形验证码, 答案存 Redis
   */
  static async generate(): Promise<{ captchaId: string; img: string }> {
    const captcha = svgCaptcha.create({
      size: 4,
      ignoreChars: '0o1iIl',
      noise: 2,
      color: true,
      width: 120,
      height: 44,
    });

    const captchaId = uuidv4();
    await setKey(keyOf(captchaId), captcha.text.toLowerCase(), CAPTCHA_TTL);

    return { captchaId, img: captcha.data };
  }

  /**
   * 校验验证码: 一次性, 无论成败均销毁, 不区分大小写
   */
  static async verify(captchaId: string, captchaCode: string): Promise<void> {
    if (!captchaId || !captchaCode) {
      throw new BizError(20002, '验证码不能为空');
    }

    const cached = await getKey<string>(keyOf(captchaId));
    await delKey(keyOf(captchaId));

    if (!cached || cached !== String(captchaCode).trim().toLowerCase()) {
      throw new BizError(20002, '验证码错误或已过期');
    }
  }
}
