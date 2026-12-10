/**
 * 门店状态枚举
 * ------------------------------------------------------------------
 * 1 营业     : 正常经营, 允许登录与全部业务操作
 * 2 禁用     : 超级管理员手工禁用, 拦截登录与业务
 * 3 待缴费   : 新建门店的初始状态, 缴费后转为营业
 * 4 即将到期 : 距年费到期不足 30 天, 仍可正常经营 (仅提示续费)
 * 5 暂停使用 : 年费已过期, 由定时任务自动流转, 拦截登录与业务
 * ------------------------------------------------------------------
 */
export const STORE_STATUS = {
  OPEN: 1,
  DISABLED: 2,
  PENDING_PAYMENT: 3,
  EXPIRING: 4,
  SUSPENDED: 5,
} as const;

export const STORE_STATUS_NAME: Record<number, string> = {
  1: '营业',
  2: '禁用',
  3: '待缴费',
  4: '即将到期',
  5: '暂停使用',
};

/** 全部合法状态 */
export const STORE_STATUS_LIST = [1, 2, 3, 4, 5];

/** 可正常经营的状态: 营业 / 即将到期 */
export const STORE_ACTIVE_STATUSES = [STORE_STATUS.OPEN, STORE_STATUS.EXPIRING];

/** 任意有效状态下的门店可用判定 (登录、商品、券、核销等业务统一使用) */
export const isStoreActive = (status: number): boolean =>
  status === STORE_STATUS.OPEN || status === STORE_STATUS.EXPIRING;

/** 距离到期不足该天数时标记为「即将到期」 */
export const STORE_EXPIRING_DAYS = 30;

/** 按状态区分拦截提示语 */
export const STORE_STATUS_BLOCK_MESSAGE: Record<number, string> = {
  2: '门店已被禁用, 请联系平台管理员',
  3: '门店尚未缴费, 请先完成年费缴纳',
  5: '门店年费已到期, 服务已暂停, 请续费后使用',
};
