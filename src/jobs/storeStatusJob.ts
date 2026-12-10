import { Op } from 'sequelize';
import Store from '@/models/Store';
import logger from '@/utils/logger';
import { CST_OFFSET_MS, makeCstDate } from '@/utils/datetime';
import {
  STORE_STATUS,
  STORE_EXPIRING_DAYS,
} from '@/constants/storeStatus';

/**
 * 门店年费状态自动流转
 * ------------------------------------------------------------------
 * 仅处理「营业(1)」「即将到期(4)」的门店, 不触碰 禁用(2)/待缴费(3):
 * - 已过期              → 暂停使用(5)
 * - 距到期 ≤ 30 天       → 即将到期(4)
 * - 距到期 > 30 天       → 营业(1) (续费后的兜底修正)
 * 执行时间: 每日 00:10 (UTC+8); 进程启动 90 秒后补跑一次
 * ------------------------------------------------------------------
 */

const RUN_AT_HOUR = 0;
const RUN_AT_MINUTE = 10;

function msUntilNextRun(): number {
  const nowCst = new Date(Date.now() + CST_OFFSET_MS);
  const minutesNow = nowCst.getUTCHours() * 60 + nowCst.getUTCMinutes();
  const targetMinutes = RUN_AT_HOUR * 60 + RUN_AT_MINUTE;
  const dayOffset = minutesNow >= targetMinutes ? 1 : 0;
  const next = makeCstDate(
    nowCst.getUTCFullYear(),
    nowCst.getUTCMonth(),
    nowCst.getUTCDate() + dayOffset,
    RUN_AT_HOUR,
    RUN_AT_MINUTE,
    0
  );
  return Math.max(next.getTime() - Date.now(), 1000);
}

/**
 * 执行一次状态流转, 返回各状态变更条数
 */
export async function transitionStoreStatusOnce() {
  const now = new Date();
  const expiringDeadline = new Date(now.getTime() + STORE_EXPIRING_DAYS * 24 * 3600 * 1000);
  const manageable = { [Op.in]: [STORE_STATUS.OPEN, STORE_STATUS.EXPIRING] };

  // 1. 已过期 → 暂停使用
  const [suspended] = await Store.update(
    { status: STORE_STATUS.SUSPENDED },
    {
      where: {
        status: manageable,
        expiresAt: { [Op.ne]: null as any, [Op.lte]: now },
      } as any,
    }
  );

  // 2. 30 天内到期 → 即将到期
  const [expiring] = await Store.update(
    { status: STORE_STATUS.EXPIRING },
    {
      where: {
        status: STORE_STATUS.OPEN,
        expiresAt: { [Op.ne]: null as any, [Op.gt]: now, [Op.lte]: expiringDeadline },
      } as any,
    }
  );

  // 3. 距到期超过 30 天(如续费) → 营业
  const [opened] = await Store.update(
    { status: STORE_STATUS.OPEN },
    {
      where: {
        status: STORE_STATUS.EXPIRING,
        expiresAt: { [Op.ne]: null as any, [Op.gt]: expiringDeadline },
      } as any,
    }
  );

  return { suspended, expiring, opened };
}

/**
 * 启动门店状态流转任务 (随应用进程启动)
 */
export function startStoreStatusJob(): void {
  const run = async () => {
    try {
      const result = await transitionStoreStatusOnce();
      logger.info('[StoreStatusJob] 门店状态流转完成', result);
    } catch (error: any) {
      logger.error('[StoreStatusJob] 门店状态流转失败', { error: error?.message || error });
    } finally {
      setTimeout(run, msUntilNextRun());
    }
  };

  setTimeout(run, 90 * 1000);
  logger.info('[StoreStatusJob] 门店状态流转任务已启动', { runAt: '00:10 (UTC+8)' });
}

export default { transitionStoreStatusOnce, startStoreStatusJob };
