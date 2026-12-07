/**
 * 业务错误类
 * 业务校验失败时抛出, 由 errorHandler 统一处理为 { code, message }
 */
export class BizError extends Error {
  public readonly code: number;
  public readonly httpStatus: number;

  /**
   * @param code 业务错误码 (70001~79999)
   * @param message 错误消息
   * @param httpStatus HTTP 状态码, 默认 400
   */
  constructor(code: number, message: string, httpStatus: number = 400) {
    super(message);
    this.name = 'BizError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export default BizError;
