// 匿名分析包：把 metrics v2、对局明细、每日汇总和掌握度聚合打成一个可合并的 JSON。
// 包内不能出现任何真实姓名：掌握度按 pid 哈希归组，单词只保留 key/统计。
import { loadDailySummary, localDayKey, type DailySummaryStore } from '../learning/daily-summary';
import { ensureInstall, pidForName, type InstallInfo } from './install';
import { loadMatchLogs, packIdFor, type MatchLog } from './match-log';
import { loadEvents, summarize, formatSummaryText, type MetricEvent, type MetricSummary } from './metrics';
import { loadMastery, type L7Check, type MasteryStore } from '../learning/mastery';
import { EDITION } from '../platform/features';
import { utf8Bytes } from '../platform/zip';

export const ANALYSIS_SCHEMA = 2;
export const APP_VERSION = '0.1.0';

function currentBuildHash(): string {
  return typeof __BUILD_HASH__ === 'undefined' ? 'dev' : __BUILD_HASH__;
}

export interface AnalysisUnitSummary {
  k: string;
  sk?: string;
  fl?: number;
  b: number;
  r: number;
  w: number;
  l7?: L7Check;
}

export interface AnalysisProfileAgg {
  agg: Record<string, [number, number, number]>;
  items: { total: number; boxes: number[]; due: number };
  units?: AnalysisUnitSummary[];
  days: number;
  stamps: number;
  updatedAt: number;
}

export interface AnalysisPackage {
  app: 'word-arena';
  kind: 'analysis';
  schema: number;
  appVersion: string;
  build: 'full' | 'lite';
  buildHash?: string;
  edition?: string;
  exportedAt: number;
  days: number;
  install: { id: string };
  summary?: MetricSummary;
  summaryText: string;
  metrics: MetricEvent[];
  matches: MatchLog[];
  daily: DailySummaryStore;
  mastery: { calib: number[][]; profiles: Record<string, AnalysisProfileAgg> };
  device: { ua: string; dpr: number; w: number; h: number; tzOffset: number };
}

export interface BuildInput {
  now: number;
  days: number;
  includeAnswers: boolean;
  build: 'full' | 'lite';
  buildHash?: string;
  edition?: string;
  install: InstallInfo;
  events: readonly MetricEvent[];
  matches: readonly MatchLog[];
  daily: DailySummaryStore;
  mastery: MasteryStore;
  device?: { ua: string; dpr: number; w: number; h: number; tzOffset: number };
}

function cutoffMs(now: number, days: number): number | null {
  if (!days || days < 1) return null;
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - (days - 1));
  return d.getTime();
}

function defaultDevice(): { ua: string; dpr: number; w: number; h: number; tzOffset: number } {
  const g = globalThis as any;
  const nav = g.navigator || {};
  const win = g.window || g;
  return {
    ua: typeof nav.userAgent === 'string' ? nav.userAgent.slice(0, 120) : '',
    dpr: typeof win.devicePixelRatio === 'number' ? win.devicePixelRatio : 1,
    w: typeof win.innerWidth === 'number' ? win.innerWidth : 0,
    h: typeof win.innerHeight === 'number' ? win.innerHeight : 0,
    tzOffset: new Date().getTimezoneOffset(),
  };
}

function aggregateMastery(store: MasteryStore, cutoffDay: string | null, install: InstallInfo, now: number): { calib: number[][]; profiles: Record<string, AnalysisProfileAgg> } {
  const profiles: Record<string, AnalysisProfileAgg> = {};
  const names = Object.keys(store.players);
  for (let i = 0; i < names.length; i++) {
    const name = names[i];
    const profile = store.players[name];
    if (!profile) continue;
    const pid = pidForName(name, install);
    const agg: Record<string, [number, number, number]> = {};
    const rawAgg = profile.agg || {};
    const aggKeys = Object.keys(rawAgg);
    for (let j = 0; j < aggKeys.length; j++) {
      const day = aggKeys[j];
      if (cutoffDay && day < cutoffDay) continue;
      const row = rawAgg[day];
      if (!Array.isArray(row)) continue;
      agg[day] = [Number(row[0]) || 0, Number(row[1]) || 0, Number(row[2]) || 0];
    }
    const boxes = [0, 0, 0, 0, 0, 0];
    let due = 0;
    const units: AnalysisUnitSummary[] = [];
    const keys = Object.keys(profile.items).sort();
    for (let j = 0; j < keys.length; j++) {
      const k = keys[j];
      const item = profile.items[k];
      if (!item) continue;
      const b = Math.max(0, Math.min(boxes.length - 1, Math.floor(item.b)));
      boxes[b] += 1;
      if (item.d <= now) due += 1;
      const unit: AnalysisUnitSummary = { k, b, r: item.r, w: item.w };
      if (item.src) unit.sk = packIdFor(item.src);
      if (typeof item.fl === 'number' && Number.isFinite(item.fl)) unit.fl = item.fl;
      if (item.l7) unit.l7 = { at: item.l7.at, ok: item.l7.ok, days: item.l7.days };
      units.push(unit);
    }
    profiles[pid] = {
      agg,
      items: { total: keys.length, boxes, due },
      units,
      days: (profile.days || []).length,
      stamps: (profile.stamps || []).length,
      updatedAt: profile.updatedAt || 0,
    };
  }
  const calib = Array.isArray(store.calib) ? store.calib.map(row => row.slice()) : [];
  return { calib, profiles };
}

export function buildAnalysisPackageData(input: BuildInput): AnalysisPackage {
  const cutMs = cutoffMs(input.now, input.days);
  const cutDay = cutMs === null ? null : localDayKey(cutMs);
  const events = input.events.filter(ev => cutMs === null || ev.t >= cutMs);
  const matches = input.matches
    .filter(m => cutMs === null || m.at >= cutMs)
    .map(m => {
      if (input.includeAnswers) return m;
      const copy: MatchLog = { ...m };
      delete (copy as any).answers;
      return copy;
    });
  const daily: DailySummaryStore = {};
  const dayKeys = Object.keys(input.daily);
  for (let i = 0; i < dayKeys.length; i++) {
    const k = dayKeys[i];
    if (cutDay && k < cutDay) continue;
    daily[k] = input.daily[k];
  }
  const summary = summarize(events as MetricEvent[], input.now);
  const lines = [
    formatSummaryText(summary),
    `导出对局明细：${matches.length} 局｜每日汇总：${Object.keys(daily).length} 天｜时间范围：${input.days > 0 ? '最近 ' + input.days + ' 天' : '全部'}`,
  ];
  const mastery = aggregateMastery(input.mastery, cutDay, input.install, input.now);
  return {
    app: 'word-arena',
    kind: 'analysis',
    schema: ANALYSIS_SCHEMA,
    appVersion: APP_VERSION,
    build: input.build,
    buildHash: input.buildHash || currentBuildHash(),
    edition: input.edition || EDITION,
    exportedAt: input.now,
    days: input.days > 0 ? input.days : 0,
    install: { id: input.install.id },
    summary,
    summaryText: lines.join('\n'),
    metrics: events,
    matches,
    daily,
    mastery,
    device: input.device || defaultDevice(),
  };
}

export interface AnalysisExportResult {
  filename: string;
  slimFilename: string;
  json: string;
  slimJson: string;
  pkg: AnalysisPackage;
  slimPkg: AnalysisPackage;
  bytes: number;
  slimBytes: number;
  matchCount: number;
  eventCount: number;
}

function dateLabel(now: number): string {
  return localDayKey(now);
}

export async function exportAnalysisPackage(opts: {
  days?: number;
  includeAnswers?: boolean;
  now?: number;
  build?: 'full' | 'lite';
} = {}): Promise<AnalysisExportResult> {
  const now = opts.now ?? Date.now();
  const days = opts.days === undefined ? 30 : opts.days;
  const build = opts.build || 'full';
  const install = ensureInstall(now);
  const matches = await loadMatchLogs();
  const events = loadEvents();
  const daily = loadDailySummary();
  const mastery = loadMastery();
  const full = buildAnalysisPackageData({
    now, days, includeAnswers: opts.includeAnswers !== false, build, install, events, matches, daily, mastery,
  });
  const slim = buildAnalysisPackageData({
    now, days, includeAnswers: false, build, install, events, matches, daily, mastery,
  });
  const json = JSON.stringify(full);
  const slimJson = JSON.stringify(slim);
  const date = dateLabel(now);
  const filename = `星火学院-分析-${install.id}-${date}.json`;
  const slimFilename = `星火学院-分析-${install.id}-${date}-精简.json`;
  return {
    filename,
    slimFilename,
    json,
    slimJson,
    pkg: full,
    slimPkg: slim,
    bytes: utf8Bytes(json).length,
    slimBytes: utf8Bytes(slimJson).length,
    matchCount: full.matches.length,
    eventCount: full.metrics.length,
  };
}
