import jwt from 'jsonwebtoken';
import { setKey, getKey, delKey } from './redis';

/**
 * 平台账号单点登录会话
 * ------------------------------------------------------------------
 * 每个平台账号(超管/代理商)在 Redis 仅保留最新签发的 Token,
 * 同账号在其他端重新登录后, 旧 Token 在下一次请求时被判定失效。
 * Key: sys:session:token:{sys_user.id}, Value: 当前活跃 Token
 * TTL: 与 JWT 剩余有效期一致
 * ------------------------------------------------------------------
 */

const SESSION_KEY_PREFIX = 'sys:session:token:';

/** 需要单点登录的平台账号类型 */
const PLATFORM_PRINCIPAL_TYPES = ['SUPER_ADMIN', 'SALESPERSON'];

const sessionKey = (principalId: number) => `${SESSION_KEY_PREFIX}${principalId}`;

/** 是否平台账号(超管/代理商) */
export const isPlatformPrincipal = (principalType: string): boolean =>
  PLATFORM_PRINCIPAL_TYPES.includes(principalType);

/** 登录成功后绑定会话: 覆写该账号的活跃 Token, 使旧 Token 失效 */
export const bindPlatformSession = async (principalId: number, token: string): Promise<void> => {
  const decoded = jwt.decode(token) as { exp?: number } | null;
  const ttl = decoded?.exp ? decoded.exp - Math.floor(Date.now() / 1000) : 0;
  if (ttl <= 0) return;
  await setKey(sessionKey(principalId), token, ttl);
};

/** 读取账号当前活跃 Token, 无记录返回 null */
export const getPlatformSessionToken = async (principalId: number): Promise<string | null> =>
  getKey<string>(sessionKey(principalId));

/** 登出: 仅当会话记录与当前 Token 一致时清除, 避免被挤出后误清新会话 */
export const releasePlatformSession = async (principalId: number, token: string): Promise<void> => {
  const active = await getKey<string>(sessionKey(principalId));
  if (active === token) {
    await delKey(sessionKey(principalId));
  }
};

export default {
  isPlatformPrincipal,
  bindPlatformSession,
  getPlatformSessionToken,
  releasePlatformSession,
};
