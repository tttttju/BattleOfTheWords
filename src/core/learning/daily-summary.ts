// 每日汇总 daily.v1：很小的一份趋势数据，可进全量存档，保留最近 60 天。
import { readKey, writeKey } from '../platform/kv';

export const DAILY_SUMMARY_KEY = 'wordarena.daily.v1';
export const DAILY_SUMMARY_KEEP_DAYS = 60;

export interface DailySummaryRow {
  min: number; // 当日累计对战分钟数
  games: number; // 完成对局数
  opens: number; // 打开应用次数
  lockHit: number; // 触发护眼限时的次数
  bonusMin: number; // 当日家长临时延长分钟数
  firstOpenHour: number | null; // 当日首次打开的本地小时
}

export type DailySummaryStore = Record<string, DailySummaryRow>;

export function localDayKey(now: number | Date = Date.now()): string {
  const d = now instanceof Date ? now : new Date(now);
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
}

function emptyRow(): DailySummaryRow {
  return { min: 0, games: 0, opens: 0, lockHit: 0, bonusMin: 0, firstOpenHour: null };
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0;
}

function sanitizeRow(raw: unknown): DailySummaryRow {
  if (!raw || typeof raw !== 'object') return emptyRow();
  const o = raw as Record<string, unknown>;
  const hour = typeof o.firstOpenHour === 'number' && Number.isFinite(o.firstOpenHour)
    ? Math.max(0, Math.min(23, Math.round(o.firstOpenHour)))
    : null;
  return {
    min: num(o.min),
    games: Math.round(num(o.games)),
    opens: Math.round(num(o.opens)),
    lockHit: Math.round(num(o.lockHit)),
    bonusMin: num(o.bonusMin),
    firstOpenHour: hour,
  };
}

export function loadDailySummary(): DailySummaryStore {
  const raw = readKey(DAILY_SUMMARY_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const store: DailySummaryStore = {};
    const keys = Object.keys(parsed).sort();
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) continue;
      store[k] = sanitizeRow((parsed as Record<string, unknown>)[k]);
    }
    return trimDays(store);
  } catch {
    return {};
  }
}

function trimDays(store: DailySummaryStore): DailySummaryStore {
  const keys = Object.keys(store).sort();
  if (keys.length <= DAILY_SUMMARY_KEEP_DAYS) return store;
  const out: DailySummaryStore = {};
  for (let i = keys.length - DAILY_SUMMARY_KEEP_DAYS; i < keys.length; i++) out[keys[i]] = store[keys[i]];
  return out;
}

function saveDailySummary(store: DailySummaryStore): void {
  try {
    writeKey(DAILY_SUMMARY_KEY, JSON.stringify(trimDays(store)));
  } catch {
    // 写入失败静默，不能影响游戏
  }
}

function withToday(now: number | Date, mutate: (row: DailySummaryRow) => void): void {
  const store = loadDailySummary();
  const key = localDayKey(now);
  const row = store[key] || emptyRow();
  mutate(row);
  store[key] = row;
  saveDailySummary(store);
}

export function recordDailyOpen(now = Date.now()): void {
  withToday(now, row => {
    row.opens += 1;
    if (row.firstOpenHour === null) row.firstOpenHour = new Date(now).getHours();
  });
}

export function recordDailyPlaytime(ms: number, now = Date.now()): void {
  if (!(ms > 0)) return;
  withToday(now, row => {
    row.min = Math.round((row.min + ms / 60000) * 10) / 10;
  });
}

export function recordDailyGame(now = Date.now()): void {
  withToday(now, row => {
    row.games += 1;
  });
}

export function recordDailyLockHit(now = Date.now()): void {
  withToday(now, row => {
    row.lockHit += 1;
  });
}

export function recordDailyBonus(minutes: number, now = Date.now()): void {
  if (!(minutes > 0)) return;
  withToday(now, row => {
    row.bonusMin = Math.round((row.bonusMin + minutes) * 10) / 10;
  });
}
