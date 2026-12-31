import { pidForName } from './install';
import { readKey, removeKey, writeKey } from '../platform/kv';
import { dayKey } from '../learning/mastery';
import { loadCurrentUser, userProfileName } from '../platform/user';

export const METRICS_KEY = 'wordarena.metrics.v1';
export const MAX_METRIC_EVENTS = 2000;
export const SESSION_GAP_MS = 30 * 60 * 1000; // 超过 30 分钟无操作视为新一次使用会话
export const CONTINUE_PLAY_WINDOW_MS = 5 * 60 * 1000; // 结算后 5 分钟内再开下一局计入连续再玩
const MAX_START_SEC = 300; // 超过 5 分钟视为挂机，不计入开局耗时
const MAX_ERR_MSG = 120;
const UNASSIGNED_PID = 'unassigned';

export type MetricAfterAction = 'rematch' | 'review' | 'setup' | 'home' | 'next' | 'swap-hero' | 'next-pack';

type MetricEventBody =
  | { e: 'open'; ver?: string }
  | { e: 'home' }
  | { e: 'screen'; name: string; from: string | null }
  | { e: 'entry'; btn: string }
  | { e: 'start'; mode: string; subject: string; ai: boolean; quick: boolean; pack?: string; src?: string }
  | { e: 'first-q' }
  | {
      e: 'end'; mode: string; ms: number; done: boolean; acc: [number, number]; missed: number;
      reason?: string; winner?: 0 | 1 | null; heroes?: [string, string]; dur?: string; sec?: number;
      ai?: string | null; sudden?: boolean;
      answered?: [number, number]; aiTakeover?: boolean;
      /** M01 机制观测字段：跳过与连跳、护盾/红血翻盘、合作倒地旁观时长、匿名/公平与双人作答数差 */
      skips?: number; maxSkipStreak?: number; comeback?: boolean; downWaitMs?: number;
      anon?: boolean; fair?: boolean; ansGap?: number;
    }
  | { e: 'after'; act: MetricAfterAction }
  | { e: 'feature'; name: string; act: string; detail?: string }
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
  | { e: 'audio'; speech: 'ok' | 'none'; clip: 'hit' | 'miss' }
  | { e: 'spark_run_start'; solo: boolean; subject: string; climate: string; boss: number }
  | { e: 'spark_run_stage'; stage: 1 | 2 | 3; outcome: 'cleared' | 'defeated'; fork?: 'camp' | 'chest'; blessings: string[]; fixed: number }
  | { e: 'spark_run_end'; outcome: 'cleared' | 'defeated'; stage: 1 | 2 | 3; blessings: string[]; fixed: number; chests: number; stamp: boolean };

export type MetricEvent = MetricEventBody & { t: number; pid?: string };
export type MetricEventInput = MetricEventBody & { pid?: string };

export interface RatioStat {
  rate: number | null;
  num: number;
  den: number;
}

export interface PlayerMetricSummary {
  pid: string;
  openDays7: number;
  openDays14: number;
  studyDays7: number;
  studyDays14: number;
  reviewDays7: number;
  reviewDays14: number;
  firstSessionCompletion: RatioStat;
  firstSessionRematch: RatioStat;
  allMatchRematch: RatioStat;
  continuePlay: RatioStat;
  reviewAfterMiss: RatioStat;
  gamesTotal: number;
  dailyStamps: number;
}

export interface MetricSummary {
  totalEvents: number;
  startSecMedian: number | null;
  startSamples: number;
  /** 首局完成率（每次会话第一局的完赛比例，含分子/分母） */
  firstSessionCompletionRate: number | null;
  firstSessionCompletionNum: number;
  firstSessionCompletionDen: number;
  /** 首局后主动再战率（仅统计每次会话的第一局完赛后动作） */
  firstSessionRematchRate: number | null;
  firstSessionRematchNum: number;
  firstSessionRematchDen: number;
  /** 全部完赛局后再战率（统计所有完赛局后的再战比例） */
  allMatchRematchRate: number | null;
  allMatchRematchNum: number;
  allMatchRematchDen: number;
  /** 完赛后 5 分钟内连续再玩率（含直接再战，也含换题包/回主页/错题复习后 5 分钟内再开局） */
  continuePlayRate: number | null;
  continuePlayNum: number;
  continuePlayDen: number;
  /** 向后兼容别名：等同于 allMatchRematchRate/Num/Den */
  rematchRate: number | null;
  rematchNum: number;
  rematchDen: number;
  reviewRate: number | null;
  reviewNum: number;
  reviewDen: number;
  /** 按活动类型区分：打开 / 有效学习（完赛或获得每日星章）/ 完成复习（复习局或每日修炼达标） */
  openDays7: number;
  openDays14: number;
  studyDays7: number;
  studyDays14: number;
  reviewDays7: number;
  reviewDays14: number;
  /** 向后兼容字段：口径修正为有效学习活跃天数（studyDays7/14），不再把设置/报错等杂项计入活跃 */
  activeDays7: number;
  activeDays14: number;
  gamesTotal: number;
  gamesPerDay: number | null;
  avgGameSec: number | null;
  dailyStamps: number;
  /** 按匿名玩家 ID 拆分的活跃与局后指标（旧无 pid 事件归入 unassigned） */
  byPlayer: Record<string, PlayerMetricSummary>;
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
  'feature',
  'daily-stamp',
  'backup',
  'guide',
  'setting',
  'lock',
  'perf',
  'err',
  'audio',
  'spark_run_start',
  'spark_run_stage',
  'spark_run_end',
]);

function isMetricEvent(x: unknown): x is MetricEvent {
  if (!x || typeof x !== 'object') return false;
  const o = x as Record<string, unknown>;
  if (o.pid !== undefined && typeof o.pid !== 'string') return false;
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

function currentBuildHash(): string {
  return typeof __BUILD_HASH__ === 'undefined' ? 'dev' : __BUILD_HASH__;
}

export function track(ev: MetricEventInput, now = Date.now()): void {
  try {
    const events = currentEvents();
    const copy: Record<string, unknown> = { ...ev };
    if (copy.pid === undefined) {
      const cur = loadCurrentUser();
      if (cur) copy.pid = pidForName(userProfileName(cur));
    }
    if (copy.e === 'open' && copy.ver === undefined) {
      copy.ver = currentBuildHash();
    }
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

function ratio(num: number, den: number): RatioStat {
  return { rate: den > 0 ? num / den : null, num, den };
}

interface PlayerState {
  pid: string;
  lastTs: number | null;
  sessionDay: string | null;
  sessionFirstStarted: boolean;
  sessionFirstResolved: boolean;
  sessionFirstEndDone: boolean;
  anchorTime: number | null;
  pendingEnd: { missed: number; isFirstInSession: boolean } | null;
  pendingContinueTs: number | null;
  firstCompNum: number;
  firstCompDen: number;
  firstRematchNum: number;
  firstRematchDen: number;
  allRematchNum: number;
  allRematchDen: number;
  continuePlayNum: number;
  continuePlayDen: number;
  reviewNum: number;
  reviewDen: number;
  gamesTotal: number;
  dailyStamps: number;
  openDays7: Set<string>;
  openDays14: Set<string>;
  studyDays7: Set<string>;
  studyDays14: Set<string>;
  reviewDays7: Set<string>;
  reviewDays14: Set<string>;
}

function newPlayerState(pid: string): PlayerState {
  return {
    pid,
    lastTs: null,
    sessionDay: null,
    sessionFirstStarted: false,
    sessionFirstResolved: false,
    sessionFirstEndDone: false,
    anchorTime: null,
    pendingEnd: null,
    pendingContinueTs: null,
    firstCompNum: 0,
    firstCompDen: 0,
    firstRematchNum: 0,
    firstRematchDen: 0,
    allRematchNum: 0,
    allRematchDen: 0,
    continuePlayNum: 0,
    continuePlayDen: 0,
    reviewNum: 0,
    reviewDen: 0,
    gamesTotal: 0,
    dailyStamps: 0,
    openDays7: new Set<string>(),
    openDays14: new Set<string>(),
    studyDays7: new Set<string>(),
    studyDays14: new Set<string>(),
    reviewDays7: new Set<string>(),
    reviewDays14: new Set<string>(),
  };
}

export function summarize(events: readonly MetricEvent[], now = Date.now()): MetricSummary {
  const startSecs: number[] = [];

  let firstCompNum = 0;
  let firstCompDen = 0;
  let firstRematchNum = 0;
  let firstRematchDen = 0;
  let allRematchNum = 0;
  let allRematchDen = 0;
  let continuePlayNum = 0;
  let continuePlayDen = 0;
  let reviewNum = 0;
  let reviewDen = 0;

  let gamesTotal = 0;
  let gameMsSum = 0;
  let dailyStamps = 0;

  const studyDaysAll = new Set<string>();
  const openDays7 = new Set<string>();
  const openDays14 = new Set<string>();
  const studyDays7 = new Set<string>();
  const studyDays14 = new Set<string>();
  const reviewDays7 = new Set<string>();
  const reviewDays14 = new Set<string>();

  const DAY_MS = 86400000;
  const d7Start = now - 6 * DAY_MS;
  const d14Start = now - 13 * DAY_MS;
  const minDay7 = dayKey(d7Start);
  const minDay14 = dayKey(d14Start);
  const maxDay = dayKey(now);

  const in7 = (dk: string) => dk >= minDay7 && dk <= maxDay;
  const in14 = (dk: string) => dk >= minDay14 && dk <= maxDay;

  const playerStates: Record<string, PlayerState> = Object.create(null);
  const getState = (pid: string): PlayerState => {
    let st = playerStates[pid];
    if (!st) {
      st = newPlayerState(pid);
      playerStates[pid] = st;
    }
    return st;
  };

  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    const dk = dayKey(ev.t);
    const pid = typeof ev.pid === 'string' && ev.pid.trim() ? ev.pid.trim() : UNASSIGNED_PID;
    const st = getState(pid);

    const newSession =
      ev.e === 'open' ||
      st.sessionDay === null ||
      st.sessionDay !== dk ||
      (st.lastTs !== null && ev.t - st.lastTs >= SESSION_GAP_MS);
    if (newSession) {
      st.sessionDay = dk;
      st.sessionFirstStarted = false;
      st.sessionFirstResolved = false;
      st.sessionFirstEndDone = false;
      st.pendingEnd = null;
      st.pendingContinueTs = null;
    }
    st.lastTs = ev.t;

    const resolveContinue = (ts: number) => {
      if (st.pendingContinueTs === null) return;
      if (ts >= st.pendingContinueTs && ts - st.pendingContinueTs <= CONTINUE_PLAY_WINDOW_MS) {
        continuePlayNum++;
        st.continuePlayNum++;
      }
      st.pendingContinueTs = null;
    };

    if (ev.e === 'open' || ev.e === 'home') {
      st.anchorTime = ev.t;
      st.pendingEnd = null;
      if (in7(dk)) {
        openDays7.add(dk);
        st.openDays7.add(dk);
      }
      if (in14(dk)) {
        openDays14.add(dk);
        st.openDays14.add(dk);
      }
    } else if (ev.e === 'start') {
      resolveContinue(ev.t);
      if (!st.sessionFirstStarted) {
        st.sessionFirstStarted = true;
        firstCompDen++;
        st.firstCompDen++;
      }
    } else if (ev.e === 'first-q') {
      resolveContinue(ev.t);
      if (!st.sessionFirstStarted) {
        st.sessionFirstStarted = true;
        firstCompDen++;
        st.firstCompDen++;
      }
      if (st.anchorTime !== null && ev.t >= st.anchorTime) {
        const sec = (ev.t - st.anchorTime) / 1000;
        if (sec <= MAX_START_SEC) startSecs.push(sec);
      }
      st.anchorTime = null;
    } else if (ev.e === 'end') {
      resolveContinue(ev.t);
      if (!st.sessionFirstStarted) {
        st.sessionFirstStarted = true;
        firstCompDen++;
        st.firstCompDen++;
      }
      if (ev.done) {
        gamesTotal++;
        st.gamesTotal++;
        if (ev.ms > 0) gameMsSum += ev.ms;
        studyDaysAll.add(dk);
        if (in7(dk)) {
          studyDays7.add(dk);
          st.studyDays7.add(dk);
        }
        if (in14(dk)) {
          studyDays14.add(dk);
          st.studyDays14.add(dk);
        }
        if (ev.mode === 'review' || ev.mode === 'daily') {
          if (in7(dk)) {
            reviewDays7.add(dk);
            st.reviewDays7.add(dk);
          }
          if (in14(dk)) {
            reviewDays14.add(dk);
            st.reviewDays14.add(dk);
          }
        }
        if (!st.sessionFirstResolved) {
          st.sessionFirstResolved = true;
          firstCompNum++;
          st.firstCompNum++;
        }
        const isFirstInSession = !st.sessionFirstEndDone;
        st.sessionFirstEndDone = true;
        st.pendingEnd = { missed: ev.missed, isFirstInSession };
      } else {
        if (!st.sessionFirstResolved) {
          st.sessionFirstResolved = true;
        }
        st.pendingEnd = null;
      }
    } else if (ev.e === 'after') {
      if (st.pendingEnd) {
        allRematchDen++;
        st.allRematchDen++;
        continuePlayDen++;
        st.continuePlayDen++;
        if (ev.act === 'rematch') {
          allRematchNum++;
          st.allRematchNum++;
          continuePlayNum++;
          st.continuePlayNum++;
          st.pendingContinueTs = null;
        } else {
          st.pendingContinueTs = ev.t;
        }
        if (st.pendingEnd.isFirstInSession) {
          firstRematchDen++;
          st.firstRematchDen++;
          if (ev.act === 'rematch') {
            firstRematchNum++;
            st.firstRematchNum++;
          }
        }
        if (st.pendingEnd.missed > 0) {
          reviewDen++;
          st.reviewDen++;
          if (ev.act === 'review') {
            reviewNum++;
            st.reviewNum++;
          }
        }
        st.pendingEnd = null;
      }
    } else if (ev.e === 'daily-stamp') {
      dailyStamps++;
      st.dailyStamps++;
      studyDaysAll.add(dk);
      if (in7(dk)) {
        studyDays7.add(dk);
        st.studyDays7.add(dk);
        reviewDays7.add(dk);
        st.reviewDays7.add(dk);
      }
      if (in14(dk)) {
        studyDays14.add(dk);
        st.studyDays14.add(dk);
        reviewDays14.add(dk);
        st.reviewDays14.add(dk);
      }
    }
  }

  const byPlayer: Record<string, PlayerMetricSummary> = {};
  const pids = Object.keys(playerStates).sort();
  for (let i = 0; i < pids.length; i++) {
    const st = playerStates[pids[i]];
    byPlayer[st.pid] = {
      pid: st.pid,
      openDays7: st.openDays7.size,
      openDays14: st.openDays14.size,
      studyDays7: st.studyDays7.size,
      studyDays14: st.studyDays14.size,
      reviewDays7: st.reviewDays7.size,
      reviewDays14: st.reviewDays14.size,
      firstSessionCompletion: ratio(st.firstCompNum, st.firstCompDen),
      firstSessionRematch: ratio(st.firstRematchNum, st.firstRematchDen),
      allMatchRematch: ratio(st.allRematchNum, st.allRematchDen),
      continuePlay: ratio(st.continuePlayNum, st.continuePlayDen),
      reviewAfterMiss: ratio(st.reviewNum, st.reviewDen),
      gamesTotal: st.gamesTotal,
      dailyStamps: st.dailyStamps,
    };
  }

  const startMed = median(startSecs);
  const firstSessionCompletionRate = firstCompDen > 0 ? firstCompNum / firstCompDen : null;
  const firstSessionRematchRate = firstRematchDen > 0 ? firstRematchNum / firstRematchDen : null;
  const allMatchRematchRate = allRematchDen > 0 ? allRematchNum / allRematchDen : null;
  const continuePlayRate = continuePlayDen > 0 ? continuePlayNum / continuePlayDen : null;
  const reviewRate = reviewDen > 0 ? reviewNum / reviewDen : null;
  const gamesPerDay = studyDaysAll.size > 0 && gamesTotal > 0 ? round1(gamesTotal / studyDaysAll.size) : null;
  const avgGameSec = gamesTotal > 0 ? round1(gameMsSum / gamesTotal / 1000) : null;

  return {
    totalEvents: events.length,
    startSecMedian: startMed !== null ? round1(startMed) : null,
    startSamples: startSecs.length,
    firstSessionCompletionRate,
    firstSessionCompletionNum: firstCompNum,
    firstSessionCompletionDen: firstCompDen,
    firstSessionRematchRate,
    firstSessionRematchNum: firstRematchNum,
    firstSessionRematchDen: firstRematchDen,
    allMatchRematchRate,
    allMatchRematchNum: allRematchNum,
    allMatchRematchDen: allRematchDen,
    continuePlayRate,
    continuePlayNum,
    continuePlayDen,
    rematchRate: allMatchRematchRate,
    rematchNum: allRematchNum,
    rematchDen: allRematchDen,
    reviewRate,
    reviewNum,
    reviewDen,
    openDays7: openDays7.size,
    openDays14: openDays14.size,
    studyDays7: studyDays7.size,
    studyDays14: studyDays14.size,
    reviewDays7: reviewDays7.size,
    reviewDays14: reviewDays14.size,
    activeDays7: studyDays7.size,
    activeDays14: studyDays14.size,
    gamesTotal,
    gamesPerDay,
    avgGameSec,
    dailyStamps,
    byPlayer,
  };
}

function pct(rate: number | null, num: number, den: number): string {
  if (rate === null || den === 0) return '—（暂无，0/0）';
  return `${Math.round(rate * 100)}%（${num}/${den}）`;
}

export function formatSummaryText(s: MetricSummary): string {
  const lines = [
    '【星火学院 · 本机匿名试玩汇总】',
    `开局耗时中位数：${s.startSecMedian !== null ? s.startSecMedian + ' 秒（' + s.startSamples + ' 局）' : '—（暂无）'}`,
    `首局完成率：${pct(s.firstSessionCompletionRate, s.firstSessionCompletionNum, s.firstSessionCompletionDen)}`,
    `首局后主动再战：${pct(s.firstSessionRematchRate, s.firstSessionRematchNum, s.firstSessionRematchDen)}`,
    `全部完赛后再战：${pct(s.allMatchRematchRate, s.allMatchRematchNum, s.allMatchRematchDen)}`,
    `5 分钟内连续再玩：${pct(s.continuePlayRate, s.continuePlayNum, s.continuePlayDen)}`,
    `有错题主动复习：${pct(s.reviewRate, s.reviewNum, s.reviewDen)}`,
    `近 7 天活跃：打开 ${s.openDays7} 天｜有效学习 ${s.studyDays7} 天｜完成复习 ${s.reviewDays7} 天`,
    `近 14 天活跃：打开 ${s.openDays14} 天｜有效学习 ${s.studyDays14} 天｜完成复习 ${s.reviewDays14} 天`,
    `完赛总局数：${s.gamesTotal} 局｜场均时长：${s.avgGameSec !== null ? s.avgGameSec + ' 秒' : '—（暂无）'}｜每日星章：${s.dailyStamps} 枚`,
  ];
  const playerIds = Object.keys(s.byPlayer).filter((id) => id !== UNASSIGNED_PID);
  for (let i = 0; i < playerIds.length; i++) {
    const p = s.byPlayer[playerIds[i]];
    lines.push(
      `玩家 ${p.pid}：近7天 打开${p.openDays7}/学习${p.studyDays7}/复习${p.reviewDays7}天｜首局再战 ${pct(p.firstSessionRematch.rate, p.firstSessionRematch.num, p.firstSessionRematch.den)}｜完赛 ${p.gamesTotal} 局`,
    );
  }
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
