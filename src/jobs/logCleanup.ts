import { Op } from 'sequelize';
import Log from '@/models/log';
import logger from '@/utils/logger';
import { CST_OFFSET_MS, makeCstDate } from '@/utils/datetime';

/**
 * 数据库日志定时清理
 * ------------------------------------------------------------------
 * - 保留天数: 环境变量 LOG_RETENTION_DAYS, 默认 30 天, 最小值 1 天
 * - 执行时间: 每日 03:00 (UTC+8); 进程启动 60 秒后补跑一次, 避免频繁重启导致任务长期不执行
 * - 删除策略: 分批删除 (每批 1000 条), 避免一次性大事务长时间锁表
 * ------------------------------------------------------------------
 */

const DEFAULT_RETENTION_DAYS = 30;
const BATCH_SIZE = 1000;
const MAX_BATCHES = 100;
const RUN_AT_HOUR = 3;

/** 读取保留天数, 非法值回落默认 30 天 */
function getRetentionDays(): number {
  const raw = Number(process.env.LOG_RETENTION_DAYS);
  if (!Number.isFinite(raw) || raw < 1) return DEFAULT_RETENTION_DAYS;
  return Math.floor(raw);
}

/** 距下一次 03:00 (UTC+8) 的毫秒数 */
function msUntilNextRun(): number {
  const nowCst = new Date(Date.now() + CST_OFFSET_MS);
  const isAfterRunTime = nowCst.getUTCHours() >= RUN_AT_HOUR;
  const next = makeCstDate(
    nowCst.getUTCFullYear(),
    nowCst.getUTCMonth(),
    nowCst.getUTCDate() + (isAfterRunTime ? 1 : 0),
    RUN_AT_HOUR,
    0,
    0
  );
  return Math.max(next.getTime() - Date.now(), 1000);
}

/**
 * 执行一次清理, 返回删除条数
 */
export async function cleanupLogsOnce(): Promise<number> {
  const retentionDays = getRetentionDays();
  const cutoff = new Date(Date.now() - retentionDays * 24 * 3600 * 1000);

  let total = 0;
  for (let batch = 0; batch < MAX_BATCHES; batch += 1) {
    const deleted = await Log.destroy({
      where: { timestamp: { [Op.lt]: cutoff } },
      limit: BATCH_SIZE,
    });
    total += deleted;
    if (deleted < BATCH_SIZE) break;
  }
  return total;
}

/**
 * 启动日志清理任务 (随应用进程启动)
 */
export function startLogCleanupJob(): void {
  const retentionDays = getRetentionDays();

  const run = async () => {
    try {
      const deleted = await cleanupLogsOnce();
      logger.info('[LogCleanup] 日志清理完成', { retentionDays, deleted });
    } catch (error: any) {
      logger.error('[LogCleanup] 日志清理失败', { retentionDays, error: error?.message || error });
    } finally {
      setTimeout(run, msUntilNextRun());
    }
  };

  // 启动 60 秒后补跑一次, 之后按每日 03:00 循环
  setTimeout(run, 60 * 1000);
  logger.info('[LogCleanup] 日志清理任务已启动', { retentionDays, runAt: '03:00 (UTC+8)' });
}

export default { cleanupLogsOnce, startLogCleanupJob };
