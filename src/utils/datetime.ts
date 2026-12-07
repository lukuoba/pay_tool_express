/**
 * 时间统一规范
 * ------------------------------------------------------------------
 * 1. 存储: MySQL DATETIME, Sequelize timezone 固定 '+08:00', 即时区 UTC+8
 * 2. 入参: 前端统一传 ISO 8601 (UTC+8), 兼容 'YYYY-MM-DD' / 'YYYY-MM-DD HH:mm:ss'
 * 3. 出参: 日期 YYYY-MM-DD; 需要时分秒时 YYYY-MM-DD HH:mm:ss
 * ------------------------------------------------------------------
 */

import { BizError } from './error';

/** UTC+8 相对 UTC 的毫秒偏移 */
export const CST_OFFSET_MS = 8 * 3600 * 1000;

/** 以 UTC+8 的墙上时间构造 Date */
export function makeCstDate(
  year: number,
  month: number, // 0-11
  day: number,
  hour = 0,
  minute = 0,
  second = 0
): Date {
  return new Date(Date.UTC(year, month, day, hour, minute, second) - CST_OFFSET_MS);
}

const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME_NO_TZ_RE = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/;

/**
 * 解析前端时间入参 (ISO 8601, UTC+8)
 * - 'YYYY-MM-DD'                 → 当日 00:00:00 (UTC+8)
 * - 'YYYY-MM-DD HH:mm:ss' / 'YYYY-MM-DDTHH:mm:ss' (无时区) → 按 UTC+8 解释
 * - '2026-12-01T00:00:00+08:00' / '...Z'                  → 按显式时区解析
 * 空值返回 null; 非法格式抛 BizError(10002)
 */
export function parseDateTime(input: unknown): Date | null {
  if (input === null || input === undefined || input === '') return null;
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : new Date(input.getTime());
  }
  if (typeof input === 'number') {
    const d = new Date(input);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const s = String(input).trim();
  if (!s) return null;

  const dateOnly = DATE_ONLY_RE.exec(s);
  if (dateOnly) {
    return makeCstDate(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
  }

  const noTz = DATE_TIME_NO_TZ_RE.exec(s);
  if (noTz) {
    return makeCstDate(
      Number(noTz[1]),
      Number(noTz[2]) - 1,
      Number(noTz[3]),
      Number(noTz[4]),
      Number(noTz[5]),
      Number(noTz[6] || 0)
    );
  }

  const d = new Date(s);
  if (Number.isNaN(d.getTime())) {
    throw new BizError(10002, `时间格式不合法: ${s}`);
  }
  return d;
}

/** 解析可空时间入参, 有值但非法时报错 */
export function parseRequiredDateTime(input: unknown, fieldLabel: string): Date {
  const d = parseDateTime(input);
  if (!d) {
    throw new BizError(10002, `${fieldLabel}不能为空`);
  }
  return d;
}

function toDate(value: unknown): Date | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const d = new Date(value as any);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** 格式化为 YYYY-MM-DD (UTC+8) */
export function formatDate(value: unknown): string | null {
  const d = toDate(value);
  if (!d) return null;
  const cst = new Date(d.getTime() + CST_OFFSET_MS);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${cst.getUTCFullYear()}-${pad(cst.getUTCMonth() + 1)}-${pad(cst.getUTCDate())}`;
}

/** 格式化为 YYYY-MM-DD HH:mm:ss (UTC+8) */
export function formatDateTime(value: unknown): string | null {
  const d = toDate(value);
  if (!d) return null;
  const cst = new Date(d.getTime() + CST_OFFSET_MS);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${cst.getUTCFullYear()}-${pad(cst.getUTCMonth() + 1)}-${pad(cst.getUTCDate())}` +
    ` ${pad(cst.getUTCHours())}:${pad(cst.getUTCMinutes())}:${pad(cst.getUTCSeconds())}`
  );
}

/**
 * 响应体时间归一化: 递归把 Date 转为 'YYYY-MM-DD HH:mm:ss' (UTC+8)
 * - DATEONLY 字段本身已是 'YYYY-MM-DD' 字符串, 原样返回
 * - Sequelize 实例先 toJSON 再递归
 */
export function normalizeDates<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return formatDateTime(value) as any;
  if (Array.isArray(value)) return value.map((item) => normalizeDates(item)) as any;

  if (typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      const toJSON = (value as any).toJSON;
      if (typeof toJSON === 'function') return normalizeDates(toJSON.call(value));
      return value;
    }
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value as Record<string, any>)) {
      out[k] = normalizeDates(v);
    }
    return out as any;
  }

  return value;
}

export default { parseDateTime, parseRequiredDateTime, formatDate, formatDateTime, normalizeDates, makeCstDate, CST_OFFSET_MS };
