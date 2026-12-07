import { Op } from 'sequelize';
import type { JwtPayload } from '@/middlewares/auth';

/**
 * 数据权限: 根据当前登录用户身份, 自动注入行级 WHERE 过滤条件
 * 单店模型: 无 merchant 维度, 所有业务数据按 store_id 归属
 * 门店管理员的 store_id 一律取 token.storeId, 忽略客户端传参
 */

type ScopeOptions = {
  /** 门店级过滤字段名, 默认 store_id */
  storeField?: string;
  /** 用户级过滤字段名, 默认 user_id */
  userField?: string;
  /** 软删除字段, 传入则自动加 IS NULL */
  deletedField?: string;
};

export function withScope<T extends Record<string, any>>(
  where: T,
  user: JwtPayload | undefined,
  options: ScopeOptions = {}
): T & Record<string, any> {
  const result: Record<string, any> = { ...where };
  const { storeField = 'store_id', userField = 'user_id', deletedField } = options;

  if (deletedField) {
    result[deletedField] = { [Op.is]: null };
  }
  if (!user) return result as any;

  switch (user.principalType) {
    case 'SUPER_ADMIN':
      // 全量, 仅加软删除过滤
      break;

    case 'SALESPERSON':
      // 代理商: 按其归属的 store_id 集合过滤, 集合由 Service 层注入
      result[storeField] = result[storeField] ?? { [Op.in]: [] };
      break;

    case 'MERCHANT_ADMIN':
      // 门店管理员: 仅本店
      result[storeField] = user.storeId;
      break;

    case 'APP_USER':
      // C 端用户: 仅自己
      result[userField] = user.principalId;
      break;
  }

  return result as T & Record<string, any>;
}

/**
 * 代理商归属门店集合 (需查库, 异步)
 * 在 Service 层调用, 将结果注入 withScope 的 storeField
 */
export async function getSalespersonStoreIds(): Promise<number[]> {
  return [];
}

/**
 * 门店管理员写入时强制 store_id
 * 忽略客户端传参, 一律取 token.storeId
 */
export function forceStoreId<T extends Record<string, any>>(
  body: T,
  user: JwtPayload
): T {
  if (user.principalType === 'MERCHANT_ADMIN') {
    return { ...body, store_id: user.storeId };
  }
  return body;
}

export default withScope;
