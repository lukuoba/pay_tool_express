import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import response from '@/utils/response';
import { getKey } from '@/utils/redis';
import { getPlatformSessionToken, isPlatformPrincipal } from '@/utils/tokenSession';
import { BizError } from '@/utils/error';

const JWT_SECRET = process.env.JWT_SECRET || 'shop_tool_express_secret';

/**
 * JWT Payload 结构 (全系统统一)
 */
export interface JwtPayload {
  principalType: PrincipalType;
  principalId: number;
  storeId: number;
  isOwner: number;
  exp: number;
  iat: number;
}

export type PrincipalType =
  | 'SUPER_ADMIN'
  | 'SALESPERSON'
  | 'MERCHANT_ADMIN'
  | 'APP_USER';

/** 扩展 Request, 携带鉴权信息 */
export interface AuthRequest extends Request {
  user?: JwtPayload;
}

/**
 * 通用鉴权中间件
 * 校验 JWT 签名 + Token 黑名单, 解码后挂载到 req.user
 * 不做角色校验, 角色校验由 requireRole 完成
 */
export const authenticate = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return response.unauthorized(res, '未登录或Token格式错误');
    }

    const token = authHeader.split(' ')[1];

    // 检查 Token 是否在黑名单
    const blacklisted = await getKey(`token:blacklist:${token}`);
    if (blacklisted) {
      return response.unauthorized(res, 'Token已失效, 请重新登录');
    }

    const decoded = jwt.verify(token, JWT_SECRET) as JwtPayload;

    if (!decoded.principalType || !decoded.principalId) {
      return response.unauthorized(res, 'Token无效');
    }

    // 平台账号单点登录: 仅最新签发的 Token 有效, 旧 Token 已被新登录挤出
    if (isPlatformPrincipal(decoded.principalType)) {
      const activeToken = await getPlatformSessionToken(decoded.principalId);
      if (activeToken && activeToken !== token) {
        return response.unauthorized(res, '账号已在其他设备登录, 请重新登录');
      }
    }

    req.user = decoded;
    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      return response.unauthorized(res, 'Token已过期');
    }
    return response.unauthorized(res, 'Token无效或已过期');
  }
};

/**
 * 可选 C 端鉴权
 * 携带合法 APP_USER token 时挂载 req.user, 否则按游客放行
 */
export const optionalUserAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      const blacklisted = await getKey(`token:blacklist:${token}`);
      if (!blacklisted) {
        const decoded = jwt.verify(token, JWT_SECRET) as JwtPayload;
        if (decoded.principalType === 'APP_USER') req.user = decoded;
      }
    }
  } catch {
    // token 无效时按游客处理
  }
  next();
};

/**
 * 角色白名单校验
 * 必须用显式枚举, 禁止用否定条件 (role !== 'xxx')
 *
 * 使用: requireRole('MERCHANT_OWNER', 'MERCHANT_SUB_ADMIN')
 */
export const requireRole = (...roles: PrincipalType[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return response.unauthorized(res, '未登录');
    }
    if (!roles.includes(req.user.principalType)) {
      return response.forbidden(res, '无权限访问');
    }
    next();
  };
};

/**
 * 平台后台鉴权
 * 仅允许: SUPER_ADMIN / SALESPERSON
 * 门店账号(MERCHANT_ADMIN)与 C 端用户一律拒绝, 平台侧与门店侧接口严格隔离
 */
export const adminAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  await authenticate(req, res, (err?: any) => {
    if (err) return next(err);
    const pt = req.user?.principalType;
    if (pt !== 'SUPER_ADMIN' && pt !== 'SALESPERSON') {
      return response.forbidden(res, '无权访问平台后台');
    }
    next();
  });
};

/**
 * C 端用户鉴权
 * 允许: APP_USER
 */
export const userAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  await authenticate(req, res, (err?: any) => {
    if (err) return next(err);
    if (req.user?.principalType !== 'APP_USER') {
      return response.forbidden(res, '无权访问用户端');
    }
    next();
  });
};

/**
 * 门店管理员专属 (门店老板/门店员工)
 * 允许: MERCHANT_ADMIN
 */
export const merchantAdminAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  await authenticate(req, res, (err?: any) => {
    if (err) return next(err);
    if (req.user?.principalType !== 'MERCHANT_ADMIN') {
      return response.forbidden(res, '无权访问门店后台');
    }
    next();
  });
};

/**
 * 平台与门店共用 (OSS 上传等公共能力)
 * 允许: SUPER_ADMIN / SALESPERSON / MERCHANT_ADMIN
 */
export const sharedAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  await authenticate(req, res, (err?: any) => {
    if (err) return next(err);
    const pt = req.user?.principalType;
    if (pt !== 'SUPER_ADMIN' && pt !== 'SALESPERSON' && pt !== 'MERCHANT_ADMIN') {
      return response.forbidden(res, '无权访问公共接口');
    }
    next();
  });
};

/**
 * 仅超级管理员
 */
export const superAdminAuth = requireRole('SUPER_ADMIN');

/**
 * 从 token 中解析角色编码 (细粒度, 供 Service 层判断)
 * 单店模型: MERCHANT_ADMIN 下 isOwner=1 为门店老板, =0 为门店员工
 */
export function resolveRole(user: JwtPayload): string {
  switch (user.principalType) {
    case 'SUPER_ADMIN':
      return 'SUPER_ADMIN';
    case 'SALESPERSON':
      return 'SALESPERSON';
    case 'APP_USER':
      return 'APP_USER';
    case 'MERCHANT_ADMIN':
      return user.isOwner === 1 ? 'STORE_OWNER' : 'STORE_STAFF';
    default:
      return 'UNKNOWN';
  }
}

/**
 * 抛出 403 业务错误
 */
export function deny(message = '无权限操作该数据'): never {
  throw new BizError(403, message, 403);
}
