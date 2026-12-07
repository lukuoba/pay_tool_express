/**
 * 业务单号生成器
 * 格式: 前缀 + yyyyMMdd + 雪花ID后8位
 * 例: RO2026110600012345
 */

const EPOCH = 1704067200000; // 2024-01-01 00:00:00 UTC
const SEQUENCE_BITS = 12;
const SEQUENCE_MASK = (1 << SEQUENCE_BITS) - 1;
const WORKER_ID = Number(process.env.WORKER_ID || 1) & 0x1f; // 0~31

let lastTimestamp = -1;
let sequence = 0;

/**
 * 生成雪花 ID (64位整数)
 * 1位符号 + 41位时间戳(ms) + 5位workerId + 12位序列号
 */
function snowflake(): bigint {
  let now = Date.now();
  if (now < lastTimestamp) {
    // 时钟回拨, 等待追上
    now = lastTimestamp;
  }
  if (now === lastTimestamp) {
    sequence = (sequence + 1) & SEQUENCE_MASK;
    if (sequence === 0) {
      // 序列号耗尽, 等下一毫秒
      now = waitNextMillis(lastTimestamp);
    }
  } else {
    sequence = 0;
  }
  lastTimestamp = now;
  return (
    (BigInt(now - EPOCH) << 22n) |
    (BigInt(WORKER_ID) << 17n) |
    BigInt(sequence)
  );
}

function waitNextMillis(last: number): number {
  let now = Date.now();
  while (now <= last) {
    now = Date.now();
  }
  return now;
}

/**
 * 格式化日期为 yyyyMMdd
 */
function formatDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

/**
 * 取雪花 ID 的后 8 位数字 (00000000~99999999)
 */
function snowflakeTail8(): string {
  const id = snowflake();
  // 取低 27 位 (约 1.3 亿), 模 1 亿 取 8 位
  const tail = Number(id % 100000000n);
  return String(tail).padStart(8, '0');
}

/**
 * 生成业务单号
 * @param prefix 业务前缀, 如 'RO'
 */
export function genNo(prefix: string): string {
  return `${prefix}${formatDate()}${snowflakeTail8()}`;
}

/** 通用前缀常量 */
export const NO_PREFIX = {
  MERCHANT: 'M',
  STORE: 'S',
  ADMIN: 'A',
  PRODUCT: 'P',
  TIMES_CARD: 'TC',
  COUPON: 'CP',
  USER_COUPON: 'UC',
  ACCOUNT: 'MA',
  BUCKET: 'BB',
  FLOW: 'MF',
  RECHARGE_ACTIVITY: 'RA',
  RECHARGE_ORDER: 'RO',
  VERIFY_CODE: 'VC',
  PAY_ORDER: 'PO',
  ADJUST: 'ADJ',
} as const;

export default genNo;
