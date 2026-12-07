import { Request, Response, NextFunction } from 'express';

/**
 * 异步函数包装器，用于捕获异步函数中的错误并传递给 NextFunction
 * @param fn 异步控制器函数
 */
export const catchAsync = (fn: (req: Request, res: Response, next: NextFunction) => Promise<any>) => {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
};
