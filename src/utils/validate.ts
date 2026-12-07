/**
 * 中国大陆手机号校验
 * 规则: 1 开头, 第二位 3-9, 共 11 位数字
 */
export const PHONE_REGEX = /^1[3-9]\d{9}$/;

/**
 * 判断是否为合法大陆手机号
 * 仅接受字符串类型, 防止前端传数字/对象等非法类型
 */
export function isValidPhone(phone: unknown): phone is string {
  return typeof phone === 'string' && PHONE_REGEX.test(phone);
}

/**
 * 中国大陆固定电话校验
 * 支持: 区号(0开头2-3位) + 7-8位号码, 可带 "-" 与分机号; 400/800 号码
 */
export const LANDLINE_REGEX = /^(0\d{2,3}-?\d{7,8}(-\d{1,6})?|(400|800)\d{7})$/;

export function isValidLandline(landline: unknown): landline is string {
  return typeof landline === 'string' && LANDLINE_REGEX.test(landline);
}

/**
 * 图片地址校验
 * 接受 http(s) 绝对地址或站内相对路径 (以 / 开头)
 */
export const IMAGE_URL_REGEX = /^(https?:\/\/|\/)\S+$/;

export function isValidImageUrl(url: unknown): url is string {
  return typeof url === 'string' && url.length <= 512 && IMAGE_URL_REGEX.test(url);
}
