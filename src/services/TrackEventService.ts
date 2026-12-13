import { Op, QueryTypes } from 'sequelize';
import sequelize from '@/db';
import TrackEvent from '@/models/TrackEvent';
import Store from '@/models/Store';
import { BizError } from '@/utils/error';
import { parseDateTime, makeCstDate, formatDate, CST_OFFSET_MS } from '@/utils/datetime';
import { JwtPayload } from '@/middlewares/auth';

/** 事件类型枚举与名称 */
export const EVENT_TYPE_NAME: Record<number, string> = {
  1: '页面浏览',
  2: '商品浏览',
  3: '门店浏览',
  4: '次卡浏览',
  5: '优惠券浏览',
  6: '充值活动浏览',
  7: '领券',
  8: '购买',
  9: '核销',
  10: '分享',
};

/** 单次上报最大条数 */
const MAX_BATCH = 20;
/** extra 序列化后最大字节数 */
const MAX_EXTRA_BYTES = 2048;
/** 统计时间跨度上限(天) */
const MAX_RANGE_DAYS = 90;

export interface TrackEventInput {
  eventType: number;
  storeId?: number;
  targetId?: number;
  pagePath?: string;
  source?: string;
  deviceType?: number;
  occurredAt?: string;
  extra?: Record<string, any>;
}

export interface TrackReportParams {
  userId: number;
  anonymousId?: string;
  events: TrackEventInput[];
}

export interface TrackStatsQuery {
  startDate?: string;
  endDate?: string;
  eventType?: number;
}

interface EventStatRow {
  eventType: number;
  pv: number;
  uv: number;
}

interface TrendRow {
  date: string;
  pv: number;
  uv: number;
}

interface TopStoreRow {
  storeId: number;
  pv: number;
  uv: number;
}

class TrackEventService {
  /** 事件类型中文名 */
  private eventTypeName(type: number): string {
    return EVENT_TYPE_NAME[type] || '未知事件';
  }

  /**
   * 校验并解析日期区间 (UTC+8)
   * 默认近 7 天(含今天), 跨度上限 90 天
   */
  private resolveRange(query: TrackStatsQuery): { startAt: Date; endAt: Date; startDate: string; endDate: string } {
    const now = new Date();
    const endAt = parseDateTime(query.endDate) ?? now;
    // 只传结束日期时, 结束时间取当日 23:59:59
    const endFinal = query.endDate && /^\d{4}-\d{2}-\d{2}$/.test(String(query.endDate).trim())
      ? new Date(parseDateTime(`${String(query.endDate).trim()} 23:59:59`)!.getTime())
      : endAt;
    const startAt = parseDateTime(query.startDate) ?? new Date(endFinal.getTime() - 6 * 86400000);

    if (startAt > endFinal) {
      throw new BizError(10002, '开始时间不能晚于结束时间');
    }
    const days = Math.floor((endFinal.getTime() - startAt.getTime()) / 86400000) + 1;
    if (days > MAX_RANGE_DAYS) {
      throw new BizError(10002, `统计时间跨度不能超过 ${MAX_RANGE_DAYS} 天`);
    }

    return {
      startAt,
      endAt: endFinal,
      startDate: formatDate(startAt) as string,
      endDate: formatDate(endFinal) as string,
    };
  }

  /** 校验事件类型 */
  private assertEventType(eventType?: number) {
    if (eventType === undefined || eventType === null || Number.isNaN(eventType)) return;
    if (!EVENT_TYPE_NAME[eventType]) {
      throw new BizError(10002, 'eventType 不合法, 取值范围 1~10');
    }
  }

  /**
   * C端批量上报
   * 游客未携带 anonymousId 时整批丢弃, 不报错
   */
  public async report(params: TrackReportParams) {
    const { userId, anonymousId = '', events } = params;

    if (!Array.isArray(events) || events.length === 0) {
      throw new BizError(10002, 'events 不能为空');
    }
    if (events.length > MAX_BATCH) {
      throw new BizError(10002, `单次最多上报 ${MAX_BATCH} 条事件`);
    }
    if (anonymousId && anonymousId.length > 64) {
      throw new BizError(10002, 'anonymousId 不能超过 64 字符');
    }
    // 游客必须带 anonymousId, 否则整批丢弃
    if (!userId && !anonymousId) {
      return { accepted: 0, ignored: events.length };
    }

    const now = new Date();
    const maxFuture = now.getTime() + 5 * 60 * 1000;
    const rows: TrackEventCreationRow[] = [];

    events.forEach((item, idx) => {
      const eventType = Number(item.eventType);
      if (!EVENT_TYPE_NAME[eventType]) {
        throw new BizError(10002, `第 ${idx + 1} 条事件 eventType 不合法, 取值范围 1~10`);
      }
      const extraStr = item.extra ? JSON.stringify(item.extra) : '';
      if (extraStr && Buffer.byteLength(extraStr, 'utf8') > MAX_EXTRA_BYTES) {
        throw new BizError(10002, `第 ${idx + 1} 条事件 extra 超过 ${MAX_EXTRA_BYTES} 字节`);
      }

      let occurredAt = parseDateTime(item.occurredAt) ?? now;
      // 前端时间超前 5 分钟以上按服务端时间落库
      if (occurredAt.getTime() > maxFuture) occurredAt = now;

      rows.push({
        eventType,
        storeId: Number(item.storeId) > 0 ? Number(item.storeId) : 0,
        userId: userId || 0,
        anonymousId: userId ? '' : anonymousId,
        targetId: Number(item.targetId) > 0 ? Number(item.targetId) : 0,
        pagePath: (item.pagePath || '').slice(0, 128),
        source: (item.source || '').slice(0, 32),
        deviceType: [0, 1, 2, 3, 4].includes(Number(item.deviceType)) ? Number(item.deviceType) : 0,
        occurredAt,
        extra: item.extra ?? null,
      });
    });

    await TrackEvent.bulkCreate(rows, { validate: false });
    return { accepted: rows.length, ignored: 0 };
  }

  /** 单条写入 (供业务侧自动埋点调用, 失败不影响主流程) */
  public async record(event: TrackEventInput & { userId?: number; anonymousId?: string; storeId?: number }) {
    const userId = event.userId || 0;
    const anonymousId = event.anonymousId || '';
    if (!userId && !anonymousId) return;
    await TrackEvent.create({
      eventType: Number(event.eventType),
      storeId: Number(event.storeId) > 0 ? Number(event.storeId) : 0,
      userId,
      anonymousId: userId ? '' : anonymousId,
      targetId: Number(event.targetId) > 0 ? Number(event.targetId) : 0,
      pagePath: (event.pagePath || '').slice(0, 128),
      source: (event.source || '').slice(0, 32),
      deviceType: Number(event.deviceType) || 0,
      occurredAt: parseDateTime(event.occurredAt) ?? new Date(),
      extra: (event.extra as any) ?? null,
    });
  }

  /**
   * 事件汇总: PV / UV / 按事件类型分布
   * UV 口径: 登录按 u{userId}, 游客按 a{anonymousId}
   */
  public async stats(storeId: number, query: TrackStatsQuery) {
    const eventType = query.eventType === undefined ? undefined : Number(query.eventType);
    this.assertEventType(eventType);
    const { startAt, endAt, startDate, endDate } = this.resolveRange(query);

    const [rows, totals] = await Promise.all([
      this.aggregateByEventType(storeId, startAt, endAt, eventType),
      this.totals(storeId, startAt, endAt, eventType),
    ]);
    const eventStats = rows.map((r) => ({
      eventType: r.eventType,
      eventTypeName: this.eventTypeName(r.eventType),
      pv: r.pv,
      uv: r.uv,
    }));

    return {
      storeId,
      startDate,
      endDate,
      pv: totals.pv,
      uv: totals.uv,
      eventStats,
    };
  }

  /** 按日趋势, 缺失日期补 0 */
  public async trend(storeId: number, query: TrackStatsQuery) {
    const eventType = query.eventType === undefined ? undefined : Number(query.eventType);
    this.assertEventType(eventType);
    const { startAt, endAt, startDate, endDate } = this.resolveRange(query);

    const conditions: string[] = ['occurred_at >= :startAt', 'occurred_at <= :endAt'];
    const replacements: Record<string, any> = { startAt, endAt };
    if (storeId > 0) {
      conditions.push('store_id = :storeId');
      replacements.storeId = storeId;
    }
    if (eventType) {
      conditions.push('event_type = :eventType');
      replacements.eventType = eventType;
    }

    const rows = await sequelize.query(
      `SELECT DATE_FORMAT(occurred_at, '%Y-%m-%d') AS date,
              COUNT(*) AS pv,
              COUNT(DISTINCT CASE WHEN user_id > 0 THEN CONCAT('u', user_id) ELSE CONCAT('a', anonymous_id) END) AS uv
       FROM track_event
       WHERE ${conditions.join(' AND ')}
       GROUP BY DATE_FORMAT(occurred_at, '%Y-%m-%d')
       ORDER BY date ASC`,
      { replacements, type: QueryTypes.SELECT, raw: true }
    ) as unknown as { date: string; pv: number; uv: number }[];

    const map = new Map(rows.map((r) => [r.date, { pv: Number(r.pv), uv: Number(r.uv) }]));

    return {
      storeId,
      startDate,
      endDate,
      list: this.fillDates(startAt, endAt).map((date) => ({
        date,
        pv: map.get(date)?.pv || 0,
        uv: map.get(date)?.uv || 0,
      })),
    };
  }

  /** 平台总览: 全平台或指定门店 */
  public async overview(query: TrackStatsQuery & { storeId?: number }) {
    const eventType = query.eventType === undefined ? undefined : Number(query.eventType);
    this.assertEventType(eventType);
    const { startAt, endAt, startDate, endDate } = this.resolveRange(query);

    const storeId = Number(query.storeId) > 0 ? Number(query.storeId) : 0;
    const [rows, totals] = await Promise.all([
      this.aggregateByEventType(storeId, startAt, endAt, eventType),
      this.totals(storeId, startAt, endAt, eventType),
    ]);

    const conditions: string[] = ['occurred_at >= :startAt', 'occurred_at <= :endAt'];
    const replacements: Record<string, any> = { startAt, endAt };
    if (storeId > 0) {
      conditions.push('store_id = :storeId');
      replacements.storeId = storeId;
    }
    if (eventType) {
      conditions.push('event_type = :eventType');
      replacements.eventType = eventType;
    }

    const [storeRows, topRows] = await Promise.all([
      sequelize.query(
        `SELECT COUNT(DISTINCT store_id) AS cnt FROM track_event
         WHERE ${conditions.join(' AND ')} AND store_id > 0`,
        { replacements, type: QueryTypes.SELECT, raw: true }
      ) as Promise<{ cnt: string }[]>,
      sequelize.query(
        `SELECT store_id AS storeId,
                COUNT(*) AS pv,
                COUNT(DISTINCT CASE WHEN user_id > 0 THEN CONCAT('u', user_id) ELSE CONCAT('a', anonymous_id) END) AS uv
         FROM track_event
         WHERE ${conditions.join(' AND ')} AND store_id > 0
         GROUP BY store_id
         ORDER BY pv DESC
         LIMIT 10`,
        { replacements, type: QueryTypes.SELECT, raw: true }
      ) as Promise<TopStoreRow[]>,
    ]);

    const topStores = await this.withStoreNames(topRows);

    return {
      storeId,
      startDate,
      endDate,
      pv: totals.pv,
      uv: totals.uv,
      storeCount: Number(storeRows[0]?.cnt || 0),
      eventStats: rows.map((r) => ({
        eventType: r.eventType,
        eventTypeName: this.eventTypeName(r.eventType),
        pv: r.pv,
        uv: r.uv,
      })),
      topStores,
    };
  }

  // ---------- 私有方法 ----------

  /** 按事件类型聚合 PV/UV */
  private async aggregateByEventType(
    storeId: number,
    startAt: Date,
    endAt: Date,
    eventType?: number
  ): Promise<EventStatRow[]> {
    const conditions: string[] = ['occurred_at >= :startAt', 'occurred_at <= :endAt'];
    const replacements: Record<string, any> = { startAt, endAt };
    if (storeId > 0) {
      conditions.push('store_id = :storeId');
      replacements.storeId = storeId;
    }
    if (eventType) {
      conditions.push('event_type = :eventType');
      replacements.eventType = eventType;
    }

    const rows = await sequelize.query(
      `SELECT event_type AS eventType,
              COUNT(*) AS pv,
              COUNT(DISTINCT CASE WHEN user_id > 0 THEN CONCAT('u', user_id) ELSE CONCAT('a', anonymous_id) END) AS uv
       FROM track_event
       WHERE ${conditions.join(' AND ')}
       GROUP BY event_type
       ORDER BY pv DESC`,
      { replacements, type: QueryTypes.SELECT, raw: true }
    ) as unknown as { eventType: number; pv: number; uv: number }[];

    return rows.map((r) => ({ eventType: Number(r.eventType), pv: Number(r.pv), uv: Number(r.uv) }));
  }

  /** 整体 PV/UV (跨事件类型精确去重) */
  private async totals(
    storeId: number,
    startAt: Date,
    endAt: Date,
    eventType?: number
  ): Promise<{ pv: number; uv: number }> {
    const conditions: string[] = ['occurred_at >= :startAt', 'occurred_at <= :endAt'];
    const replacements: Record<string, any> = { startAt, endAt };
    if (storeId > 0) {
      conditions.push('store_id = :storeId');
      replacements.storeId = storeId;
    }
    if (eventType) {
      conditions.push('event_type = :eventType');
      replacements.eventType = eventType;
    }

    const rows = await sequelize.query(
      `SELECT COUNT(*) AS pv,
              COUNT(DISTINCT CASE WHEN user_id > 0 THEN CONCAT('u', user_id) ELSE CONCAT('a', anonymous_id) END) AS uv
       FROM track_event
       WHERE ${conditions.join(' AND ')}`,
      { replacements, type: QueryTypes.SELECT, raw: true }
    ) as unknown as { pv: number; uv: number }[];

    return { pv: Number(rows[0]?.pv || 0), uv: Number(rows[0]?.uv || 0) };
  }

  /** 补齐日期序列 (UTC+8) */
  private fillDates(startAt: Date, endAt: Date): string[] {
    const dates: string[] = [];
    const startCst = new Date(startAt.getTime() + CST_OFFSET_MS);
    const start = makeCstDate(
      startCst.getUTCFullYear(),
      startCst.getUTCMonth(),
      startCst.getUTCDate()
    );
    const endCst = new Date(endAt.getTime() + CST_OFFSET_MS);
    const end = makeCstDate(endCst.getUTCFullYear(), endCst.getUTCMonth(), endCst.getUTCDate());

    for (let t = start.getTime(); t <= end.getTime(); t += 86400000) {
      dates.push(formatDate(new Date(t)) as string);
    }
    return dates;
  }

  /** 批量补门店名称 */
  private async withStoreNames(rows: TopStoreRow[]) {
    if (!rows.length) return [];
    const stores = await Store.findAll({
      where: { id: { [Op.in]: rows.map((r) => r.storeId) } },
      attributes: ['id', 'storeName'],
    });
    const map = new Map(stores.map((s) => [s.id, s.storeName]));

    return rows.map((r) => ({
      storeId: r.storeId,
      storeName: map.get(r.storeId) || '',
      pv: Number(r.pv),
      uv: Number(r.uv),
    }));
  }
}

interface TrackEventCreationRow {
  eventType: number;
  storeId: number;
  userId: number;
  anonymousId: string;
  targetId: number;
  pagePath: string;
  source: string;
  deviceType: number;
  occurredAt: Date;
  extra: Record<string, any> | null;
}

export default new TrackEventService();
