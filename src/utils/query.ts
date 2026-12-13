import querystring from 'node:querystring';

/** 前端序列化可能产生的字面量空值 */
const EMPTY_LITERALS = new Set(['undefined', 'null']);

const isEmptyLiteral = (value: string) => EMPTY_LITERALS.has(value.trim().toLowerCase());

/**
 * 统一 Query 解析器
 * 与 Express 默认的 querystring.parse 行为一致, 仅额外剔除字面量 undefined / null,
 * 避免前端传 `?keyword=undefined` 被当成真实筛选条件
 */
export const parseQuery = (search: string): Record<string, any> => {
  const parsed = querystring.parse(search) as Record<string, any>;
  const result: Record<string, any> = {};

  Object.keys(parsed).forEach((key) => {
    const value = parsed[key];
    if (typeof value === 'string') {
      if (!isEmptyLiteral(value)) result[key] = value;
      return;
    }
    if (Array.isArray(value)) {
      const kept = value.filter((item) => typeof item !== 'string' || !isEmptyLiteral(item));
      if (kept.length) result[key] = kept;
      return;
    }
    result[key] = value;
  });

  return result;
};
