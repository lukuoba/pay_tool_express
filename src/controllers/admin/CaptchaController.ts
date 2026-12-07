import { Request, Response } from 'express';
const svgCaptcha = require('svg-captcha');
const { setKey } = require('@/utils/redis');
const { v4: uuidv4 } = require('uuid');
import response from '@/utils/response';
import { catchAsync } from '@/utils/catchAsync';

class CaptchaController {
  /**
   * 获取验证码
   */
  getCaptcha = catchAsync(async (req: Request, res: Response) => {
    const captcha = svgCaptcha.create({
      size: 4,
      ignoreChars: '0o1i',
      noise: 3,
      color: true,
      background: '#cc9966',
      width: 100, // 宽
      height: 40,
    });

    const captchaId = uuidv4();
    await setKey(`captcha:${captchaId}`, captcha.text, 60);

    response.success(
      res,
      {
        captchaId,
        img: captcha.data,
      },
      '验证码获取成功',
    );
  });
}

export default new CaptchaController();
