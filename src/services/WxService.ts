const BASE_URL = 'https://api.weixin.qq.com';

/**
 * 微信 API 统一错误
 */
class WxApiError extends Error {
  errcode: number;
  errmsg: string;
  constructor(errcode: number, errmsg: string) {
    super(`微信接口错误: ${errmsg} (code: ${errcode})`);
    this.errcode = errcode;
    this.errmsg = errmsg;
    this.name = 'WxApiError';
  }
}

/**
 * 微信小程序 Service
 */
export default class WxService {
  /**
   * 登录凭证校验 (code2session)
   * 小程序 wx.login() 获取 code → 换取 openid + session_key
   */
  static async code2session(code: string): Promise<{
    openid: string;
    session_key: string;
    unionid?: string;
  }> {
    const WX_APPID = process.env.WX_APPID || '';
    const WX_SECRET = process.env.WX_SECRET || '';
    const url = `${BASE_URL}/sns/jscode2session?appid=${WX_APPID}&secret=${WX_SECRET}&js_code=${code}&grant_type=authorization_code`;

    const res = await fetch(url);
    const data: any = await res.json();

    if (data.errcode) {
      throw new WxApiError(data.errcode, data.errmsg);
    }

    return {
      openid: data.openid,
      session_key: data.session_key,
      unionid: data.unionid,
    };
  }
}
