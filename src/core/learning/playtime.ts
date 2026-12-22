// =====================================================================
// 单词擂台 · 亲子护眼游玩时长限制（离线持久化，跨天自动清零）
// =====================================================================
import { recordDailyBonus, recordDailyPlaytime } from './daily-summary';
import { track } from '../analytics/metrics';

const KEY_PLAYTIME = 'wordarena.playtime.v1';

export const DEFAULT_DAILY_LIMIT_MIN = 20;
export const DAILY_LIMIT_OPTIONS: readonly number[] = [0, 10, 15, 20, 30, 45];
export const MAX_DAILY_LIMIT_MIN = 180;
export const WARN_BEFORE_OPTIONS: readonly number[] = [0, 3, 5, 10];
export const DEFAULT_WARN_BEFORE_MIN = 5;

export interface PlaytimeStoreData {
  dailyLimitMin: number; // 0 = 不限制，1..180 分钟（默认 20）
  date: string; // 本机自然日 YYYY-MM-DD
  usedMs: number; // 当日累计对战净时长（毫秒）
  bonusMin: number; // 当日家长临时延长（分钟）
  unlockedToday: boolean; // 当日家长临时解除限制
  parentGateEnabled: boolean; // 修改限制/解锁时是否需要家长口算验证（默认 true）
  warnBeforeMin: number; // 结算页提前提醒阈值（分钟，0 = 关闭，默认 5）
}

export interface PlaytimeStatus {
  enabled: boolean;
  dailyLimitMin: number;
  bonusMin: number;
  unlockedToday: boolean;
  usedMs: number;
  effectiveLimitMs: number;
  remainingMs: number;
  locked: boolean;
  lowRemaining: boolean;
  parentGateEnabled: boolean;
  warnBeforeMin: number;
  date: string;
}

export interface ParentChallenge {
  prompt: string;
  answer: number;
  options: number[];
}

let memFallback: string | null = null;

function readRaw(): string | null {
  try {
    const ls = (globalThis as any).localStorage;
    if (ls && typeof ls.getItem === 'function') {
      return ls.getItem(KEY_PLAYTIME);
    }
  } catch {
    return memFallback;
  }
  return memFallback;
}

function writeRaw(value: string): void {
  memFallback = value;
  try {
    const ls = (globalThis as any).localStorage;
    if (ls && typeof ls.setItem === 'function') {
      ls.setItem(KEY_PLAYTIME, value);
    }
  } catch {
    // 隐私模式或存储受限时回退内存
  }
}

export function todayKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const d = now.getDate();
  return y + '-' + (m < 10 ? '0' : '') + m + '-' + (d < 10 ? '0' : '') + d;
}

function defaultData(date: string): PlaytimeStoreData {
  return {
    dailyLimitMin: DEFAULT_DAILY_LIMIT_MIN,
    date,
    usedMs: 0,
    bonusMin: 0,
    unlockedToday: false,
    parentGateEnabled: true,
    warnBeforeMin: DEFAULT_WARN_BEFORE_MIN,
  };
}

function clampNonNeg(v: unknown): number {
  return typeof v === 'number' && isFinite(v) && v >= 0 ? v : 0;
}

function clampDailyLimit(v: unknown): number {
  return Math.min(MAX_DAILY_LIMIT_MIN, Math.round(clampNonNeg(v)));
}

function clampWarnBefore(v: unknown): number {
  if (typeof v !== 'number' || !isFinite(v)) return DEFAULT_WARN_BEFORE_MIN;
  return Math.min(30, Math.max(0, Math.round(v)));
}

export function loadPlaytimeData(now: Date = new Date()): PlaytimeStoreData {
  const today = todayKey(now);
  const raw = readRaw();
  if (!raw) return defaultData(today);
  try {
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object') return defaultData(today);
    const dailyLimitMin = typeof p.dailyLimitMin === 'number' && isFinite(p.dailyLimitMin)
      ? clampDailyLimit(p.dailyLimitMin)
      : DEFAULT_DAILY_LIMIT_MIN;
    const parentGateEnabled = typeof p.parentGateEnabled === 'boolean' ? p.parentGateEnabled : true;
    const warnBeforeMin = clampWarnBefore(p.warnBeforeMin);
    if (p.date !== today) {
      // 跨天自动重置今日已用时长与临时延长，保留每日上限与偏好设置
      return {
        dailyLimitMin,
        date: today,
        usedMs: 0,
        bonusMin: 0,
        unlockedToday: false,
        parentGateEnabled,
        warnBeforeMin,
      };
    }
    return {
      dailyLimitMin,
      date: today,
      usedMs: Math.round(clampNonNeg(p.usedMs)),
      bonusMin: Math.round(clampNonNeg(p.bonusMin)),
      unlockedToday: Boolean(p.unlockedToday),
      parentGateEnabled,
      warnBeforeMin,
    };
  } catch {
    return defaultData(today);
  }
}

function savePlaytimeData(data: PlaytimeStoreData): void {
  writeRaw(JSON.stringify(data));
}

export function getPlaytimeStatus(now: Date = new Date()): PlaytimeStatus {
  const d = loadPlaytimeData(now);
  const enabled = d.dailyLimitMin > 0;
  const effectiveLimitMs = enabled ? (d.dailyLimitMin + d.bonusMin) * 60000 : 0;
  const remainingMs = !enabled || d.unlockedToday ? Infinity : Math.max(0, effectiveLimitMs - d.usedMs);
  const locked = enabled && !d.unlockedToday && d.usedMs >= effectiveLimitMs;
  const lowRemaining =
    enabled && !d.unlockedToday && !locked && d.warnBeforeMin > 0 && remainingMs <= d.warnBeforeMin * 60000;
  return {
    enabled,
    dailyLimitMin: d.dailyLimitMin,
    bonusMin: d.bonusMin,
    unlockedToday: d.unlockedToday,
    usedMs: d.usedMs,
    effectiveLimitMs,
    remainingMs,
    locked,
    lowRemaining,
    parentGateEnabled: d.parentGateEnabled,
    warnBeforeMin: d.warnBeforeMin,
    date: d.date,
  };
}

export function setDailyLimit(minutes: number, now: Date = new Date()): PlaytimeStatus {
  const d = loadPlaytimeData(now);
  const prevMin = d.dailyLimitMin;
  const nextMin = clampDailyLimit(minutes);
  d.dailyLimitMin = nextMin;
  if (nextMin > 0) {
    d.unlockedToday = false;
  }
  savePlaytimeData(d);
  if (prevMin !== nextMin) track({ e: 'setting', key: 'dailyLimitMin', from: prevMin, to: nextMin }, now.getTime());
  return getPlaytimeStatus(now);
}

export function setParentGateEnabled(enabled: boolean, now: Date = new Date()): PlaytimeStatus {
  const d = loadPlaytimeData(now);
  const prev = d.parentGateEnabled;
  d.parentGateEnabled = Boolean(enabled);
  savePlaytimeData(d);
  if (prev !== d.parentGateEnabled) track({ e: 'setting', key: 'parentGateEnabled', from: prev, to: d.parentGateEnabled }, now.getTime());
  return getPlaytimeStatus(now);
}

export function setWarnBeforeMin(minutes: number, now: Date = new Date()): PlaytimeStatus {
  const d = loadPlaytimeData(now);
  const prev = d.warnBeforeMin;
  d.warnBeforeMin = clampWarnBefore(minutes);
  savePlaytimeData(d);
  if (prev !== d.warnBeforeMin) track({ e: 'setting', key: 'warnBeforeMin', from: prev, to: d.warnBeforeMin }, now.getTime());
  return getPlaytimeStatus(now);
}

export function recordPlaytime(durationMs: number, now: Date = new Date()): PlaytimeStatus {
  const add = Math.round(clampNonNeg(durationMs));
  if (add <= 0) return getPlaytimeStatus(now);
  const d = loadPlaytimeData(now);
  d.usedMs += add;
  savePlaytimeData(d);
  recordDailyPlaytime(add, now.getTime());
  return getPlaytimeStatus(now);
}

export function extendPlaytimeToday(extraMin: number, now: Date = new Date()): PlaytimeStatus {
  const add = Math.max(1, Math.round(clampNonNeg(extraMin)));
  const d = loadPlaytimeData(now);
  const prevBonus = d.bonusMin;
  // 若已超出原上限，先补齐到当前已用时长再额外增加 extraMin，确保立刻获得完整延长时间
  if (d.dailyLimitMin > 0) {
    const currentCapMin = d.dailyLimitMin + d.bonusMin;
    const usedMinCeil = Math.ceil(d.usedMs / 60000);
    const baseMin = Math.max(currentCapMin, usedMinCeil);
    d.bonusMin = baseMin - d.dailyLimitMin + add;
  }
  d.unlockedToday = false;
  savePlaytimeData(d);
  if (d.bonusMin > prevBonus) recordDailyBonus(d.bonusMin - prevBonus, now.getTime());
  return getPlaytimeStatus(now);
}

export function unlockPlaytimeToday(now: Date = new Date()): PlaytimeStatus {
  const d = loadPlaytimeData(now);
  d.unlockedToday = true;
  savePlaytimeData(d);
  return getPlaytimeStatus(now);
}

export function resetPlaytimeToday(now: Date = new Date()): PlaytimeStatus {
  const d = loadPlaytimeData(now);
  d.usedMs = 0;
  d.bonusMin = 0;
  d.unlockedToday = false;
  savePlaytimeData(d);
  return getPlaytimeStatus(now);
}

export function formatPlaytime(ms: number): string {
  if (!isFinite(ms) || ms <= 0) return '0 分钟';
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return totalSec + ' 秒';
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins >= 10 || secs === 0) return mins + ' 分钟';
  return mins + ' 分 ' + secs + ' 秒';
}

export function formatRemainingBadge(status: PlaytimeStatus): string {
  if (!status.enabled) return '护眼';
  if (status.unlockedToday) return '今日不限';
  if (status.locked) return '已到点';
  const mins = Math.max(1, Math.ceil(status.remainingMs / 60000));
  return '余 ' + mins + ' 分';
}

export interface LiveRemainingView {
  text: string;
  locked: boolean;
  warn: boolean;
}

/** 结合本局已进行时长计算实时剩余可玩时间展示（不足 1 分钟精确到秒）。 */
export function formatLiveRemaining(status: PlaytimeStatus, elapsedMs = 0): LiveRemainingView {
  if (!status.enabled) return { text: '护眼', locked: false, warn: false };
  if (status.unlockedToday) return { text: '今日不限', locked: false, warn: false };
  const rem = Math.max(0, status.remainingMs - Math.max(0, elapsedMs));
  if (rem <= 0) return { text: '已到点', locked: true, warn: false };
  const warn = status.warnBeforeMin > 0 && rem <= status.warnBeforeMin * 60000;
  if (rem < 60000) return { text: '余 ' + Math.max(1, Math.ceil(rem / 1000)) + ' 秒', locked: false, warn };
  return { text: '余 ' + Math.ceil(rem / 60000) + ' 分', locked: false, warn };
}

/** 生成家长验证口算题（两步乘加，4 选 1 触屏大按钮，无需弹出软键盘） */
export function createParentChallenge(rand: () => number = Math.random): ParentChallenge {
  const a = 6 + Math.floor(rand() * 4); // 6..9
  const b = 4 + Math.floor(rand() * 6); // 4..9
  const c = 11 + Math.floor(rand() * 18); // 11..28
  const answer = a * b + c;
  const offsets = [-10, -4, -2, 2, 4, 8, 10];
  for (let i = offsets.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = offsets[i];
    offsets[i] = offsets[j];
    offsets[j] = tmp;
  }
  const pool = new Set<number>([answer]);
  for (let i = 0; i < offsets.length && pool.size < 4; i++) {
    const candidate = answer + offsets[i];
    if (candidate > 0) pool.add(candidate);
  }
  const options = Array.from(pool);
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = options[i];
    options[i] = options[j];
    options[j] = tmp;
  }
  return {
    prompt: `${a} × ${b} + ${c} = ?`,
    answer,
    options,
  };
}
