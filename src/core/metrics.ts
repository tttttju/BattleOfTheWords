import { readKey, removeKey, writeKey } from './kv';
import { dayKey } from './mastery';

export const METRICS_KEY = 'wordarena.metrics.v1';
export const MAX_METRIC_EVENTS = 2000;
const MAX_START_SEC = 300; // 超过 5 分钟视为挂机，不计入开局耗时
const MAX_ERR_MSG = 120;

export type MetricAfterAction = 'rematch' | 'review' | 'setup' | 'home' | 'next';

export type MetricEvent =
  | { t: number; e: 'open' }
  | { t: number; e: 'home' }
  | { t: number; e: 'screen'; name: string; from: string | null }
  | { t: number; e: 'entry'; btn: string }
  | { t: number; e: 'start'; mode: string; subject: string; ai: boolean; quick: boolean }
  | { t: number; e: 'first-q' }
  | {
      t: number; e: 'end'; mode: string; ms: number; done: boolean; acc: [number, number]; missed: number;
      reason?: string; winner?: 0 | 1 | null; heroes?: [string, string]; dur?: string; sec?: number;
      ai?: string | null; sudden?: boolean;
    }
  | { t: number; e: 'after'; act: MetricAfterAction }
  | { t: number; e: 'daily-stamp' }
  | { t: number; e: 'backup'; dir: 'out' | 'in' | 'export'; kind?: string }
  | { t: number; e: 'guide'; step: string; act: 'show' | 'done' | 'skip' }
  | { t: number; e: 'setting'; key: string; from: string | number | boolean | null; to: string | number | boolean | null }
  | { t: number; e: 'lock'; kind: 'playtime' | 'parent-gate'; act: string }
  | {
      t: number; e: 'perf'; bootMs: number; firstPaintMs: number; fpsP10: number; dpr: number; w: number; h: number;
      build: 'full' | 'lite';
    }
  | { t: number; e: 'err'; where: string; msg: string }
  | { t: number; e: 'audio'; speech: 'ok' | 'none'; clip: 'hit' | 'miss' };

export type MetricEventInput =
  | { e: 'open' }
  | { e: 'home' }
  | { e: 'screen'; name: string; from: string | null }
  | { e: 'entry'; btn: string }
  | { e: 'start'; mode: string; subject: string; ai: boolean; quick: boolean }
  | { e: 'first-q' }
  | {
      e: 'end'; mode: string; ms: number; done: boolean; acc: [number, number]; missed: number;
      reason?: string; winner?: 0 | 1 | null; heroes?: [string, string]; dur?: string; sec?: number;
      ai?: string | null; sudden?: boolean;
    }
  | { e: 'after'; act: MetricAfterAction }
  | { e: 'daily-stamp' }
  | { e: 'backup'; dir: 'out' | 'in' | 'export'; kind?: string }
  | { e: 'guide'; step: string; act: 'show' | 'done' | 'skip' }
  | { e: 'setting'; key: string; from: string | number | boolean | null; to: string | number | boolean | null }
  | { e: 'lock'; kind: 'playtime' | 'parent-gate'; act: string }
  | {
      e: 'perf'; bootMs: number; firstPaintMs: number; fpsP10: number; dpr: number; w: number; h: number;
      build: 'full' | 'lite';
    }
  | { e: 'err'; where: string; msg: string }
  | { e: 'audio'; speech: 'ok' | 'none'; clip: 'hit' | 'miss' };

export interface MetricSummary {
  totalEvents: number;
  startSecMedian: number | null;
  startSamples: number;
  rematchRate: number | null;
  rematchNum: number;
  rematchDen: number;
  reviewRate: number | null;
  reviewNum: number;
  reviewDen: number;
  activeDays7: number;
  activeDays14: number;
  gamesTotal: number;
  gamesPerDay: number | null;
  avgGameSec: number | null;
  dailyStamps: number;
}

const VALID_EVENTS = new Set([
  'open',
  'home',
  'screen',
  'entry',
  'start',
  'first-q',
  'end',
  'after',
  'daily-stamp',
  'backup',
  'guide',
  'setting',
  'lock',
  'perf',
  'err',
  'audio',
]);

function isMetricEvent(x: unknown): x is MetricEvent {
  if (!x || typeof x !== 'object') return false;
  const o = x as Record<string, unknown>;
  return typeof o.t === 'number' && Number.isFinite(o.t) && typeof o.e === 'string' && VALID_EVENTS.has(o.e);
}

let cacheEvents: MetricEvent[] | null = null;
let cacheStorage: unknown = undefined;
let pendingWrite = false;
let flushTimer: any = null;

function currentStorage(): unknown {
  try {
    return (globalThis as any).localStorage || null;
  } catch {
    return null;
  }
}

function parseEvents(raw: string | null): MetricEvent[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    const out: MetricEvent[] = [];
    for (let i = 0; i < arr.length; i++) {
      if (isMetricEvent(arr[i])) out.push(arr[i]);
    }
    return out;
  } catch {
    return [];
  }
}

function currentEvents(): MetricEvent[] {
  const storage = currentStorage();
  if (cacheEvents && cacheStorage === storage) return cacheEvents;
  cacheEvents = parseEvents(readKey(METRICS_KEY));
  cacheStorage = storage;
  pendingWrite = false;
  return cacheEvents;
}

export function flushMetrics(): void {
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (!pendingWrite || !cacheEvents) return;
  pendingWrite = false;
  try {
    writeKey(METRICS_KEY, JSON.stringify(cacheEvents));
  } catch {
    // 写入失败静默
  }
}

function scheduleFlush(): void {
  if (flushTimer !== null) return;
  if (typeof setTimeout !== 'function') {
    flushMetrics();
    return;
  }
  flushTimer = setTimeout(flushMetrics, 200);
  if (flushTimer && typeof flushTimer.unref === 'function') flushTimer.unref();
}

export function loadEvents(): MetricEvent[] {
  return currentEvents().slice();
}

export function clearEvents(): void {
  if (flushTimer !== null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  cacheEvents = [];
  cacheStorage = currentStorage();
  pendingWrite = false;
  removeKey(METRICS_KEY);
}

export function track(ev: MetricEventInput, now = Date.now()): void {
  try {
    const events = currentEvents();
    const copy: Record<string, unknown> = { ...ev };
    if (copy.e === 'err' && typeof copy.msg === 'string' && copy.msg.length > MAX_ERR_MSG) {
      copy.msg = copy.msg.slice(0, MAX_ERR_MSG);
    }
    const item = { ...copy, t: now } as MetricEvent;
    events.push(item);
    if (events.length > MAX_METRIC_EVENTS) {
      events.splice(0, events.length - MAX_METRIC_EVENTS);
    }
    pendingWrite = true;
    scheduleFlush();
  } catch {
    // 写入失败静默，不能影响正常游戏
  }
}

function median(nums: number[]): number | null {
  if (!nums.length) return null;
  const sorted = nums.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function summarize(events: readonly MetricEvent[], now = Date.now()): MetricSummary {
  const startSecs: number[] = [];
  let anchorTime: number | null = null;

  let rematchNum = 0;
  let rematchDen = 0;
  let reviewNum = 0;
  let reviewDen = 0;
  let pendingEnd: { missed: number } | null = null;

  let gamesTotal = 0;
  let gameMsSum = 0;
  let dailyStamps = 0;

  const allDays = new Set<string>();
  const days7 = new Set<string>();
  const days14 = new Set<string>();

  const DAY_MS = 86400000;
  const d7Start = now - 6 * DAY_MS;
  const d14Start = now - 13 * DAY_MS;
  const minDay7 = dayKey(d7Start);
  const minDay14 = dayKey(d14Start);
  const maxDay = dayKey(now);

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    const dk = dayKey(ev.t);
    allDays.add(dk);
    if (dk >= minDay7 && dk <= maxDay) days7.add(dk);
    if (dk >= minDay14 && dk <= maxDay) days14.add(dk);

    if (ev.e === 'open' || ev.e === 'home') {
      anchorTime = ev.t;
      pendingEnd = null;
    } else if (ev.e === 'first-q') {
      if (anchorTime !== null && ev.t >= anchorTime) {
        const sec = (ev.t - anchorTime) / 1000;
        if (sec <= MAX_START_SEC) startSecs.push(sec);
      }
      anchorTime = null;
    } else if (ev.e === 'end') {
      if (ev.done) {
        gamesTotal++;
        if (ev.ms > 0) gameMsSum += ev.ms;
        pendingEnd = { missed: ev.missed };
      } else {
        pendingEnd = null;
      }
    } else if (ev.e === 'after') {
      if (pendingEnd) {
        rematchDen++;
        if (ev.act === 'rematch') rematchNum++;
        if (pendingEnd.missed > 0) {
          reviewDen++;
          if (ev.act === 'review') reviewNum++;
        }
        pendingEnd = null;
      }
    } else if (ev.e === 'daily-stamp') {
      dailyStamps++;
    }
  }

  const startMed = median(startSecs);
  const rematchRate = rematchDen > 0 ? rematchNum / rematchDen : null;
  const reviewRate = reviewDen > 0 ? reviewNum / reviewDen : null;
  const gamesPerDay = allDays.size > 0 && gamesTotal > 0 ? round1(gamesTotal / allDays.size) : null;
  const avgGameSec = gamesTotal > 0 ? round1(gameMsSum / gamesTotal / 1000) : null;

  return {
    totalEvents: events.length,
    startSecMedian: startMed !== null ? round1(startMed) : null,
    startSamples: startSecs.length,
    rematchRate,
    rematchNum,
    rematchDen,
    reviewRate,
    reviewNum,
    reviewDen,
    activeDays7: days7.size,
    activeDays14: days14.size,
    gamesTotal,
    gamesPerDay,
    avgGameSec,
    dailyStamps,
  };
}

function pct(rate: number | null, num: number, den: number): string {
  if (rate === null || den === 0) return '—（暂无样本）';
  return `${Math.round(rate * 100)}%（${num}/${den}）`;
}

export function formatSummaryText(s: MetricSummary): string {
  const lines = [
    '【单词擂台 · 本机匿名试玩汇总】',
    `开局耗时中位数：${s.startSecMedian !== null ? s.startSecMedian + ' 秒（' + s.startSamples + ' 局）' : '—'}`,
    `首局后主动再战：${pct(s.rematchRate, s.rematchNum, s.rematchDen)}`,
    `有错题主动复习：${pct(s.reviewRate, s.reviewNum, s.reviewDen)}`,
    `近 7 天活跃天数：${s.activeDays7} 天｜近 14 天：${s.activeDays14} 天`,
    `完赛总局数：${s.gamesTotal} 局｜场均时长：${s.avgGameSec !== null ? s.avgGameSec + ' 秒' : '—'}｜每日星章：${s.dailyStamps} 枚`,
  ];
  return lines.join('\n');
}

export function exportMetrics(now = Date.now()): string {
  const events = loadEvents();
  const summary = summarize(events, now);
  return JSON.stringify(
    {
      app: 'word-arena',
      kind: 'metrics',
      v: 2,
      exportedAt: now,
      summary,
      summaryText: formatSummaryText(summary),
      events,
    },
    null,
    2,
  );
}
