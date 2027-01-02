import { readKey, writeKey } from '../platform/kv';
import { track } from '../analytics/metrics';
import { TIER_BASE_POINTS, scoreMultiplierFor, tierForRecordedQuestion, type QuestionTier } from './tier';
import { resolveLegacyBareChoiceId } from './legacy-choice-ids';
import type {
  BattleQuestion,
  ChoiceEntry,
  PlayerId,
  SessionLog,
  WordEntry,
} from '../types';

export const MASTERY_KEY = 'wordarena.mastery.v1';
export const MASTERY_BOX_ACCURACY = [0.6, 0.75, 0.82, 0.88, 0.92, 0.96] as const;
export const DAILY_GOAL = 3;
export const MASTERED_BOX = MASTERY_BOX_ACCURACY.length - 1;
const MAX_ITEMS = 1000;
const MAX_PROFILES = 8;
const MAX_DAYS = 60;
const MAX_SESSIONS = 200;

export interface L7Check {
  at: number; // 第 5～9 天首次独立验证时间
  ok: boolean; // 是否独立答对
  days: number; // 距离首次学会的日历天数（5～9）
}

export interface VariantRepairRecord {
  at: number; // 变式修复通过时间
  cause: string; // 错因标签
}

export interface MasteryItem {
  b: number; // 档位 0～5
  d: number; // 到期时间（本地 0 点）
  r: number; // 累计答对
  w: number; // 累计答错、超时、跳过
  l: number; // 最近一次作答时间
  fl?: number; // 首次学会时间（首次答对）
  l7?: L7Check; // 第 5～9 天首次独立验证结果
  vr?: VariantRepairRecord; // 战后错因变式修复记录（同题背答案不写此字段）
  repaired?: string; // 每日修炼同题只奖励一次
  en?: string;
  zh?: string;
  src?: string;
  e?: ChoiceEntry;
}

export interface MasteryProfile {
  items: Record<string, MasteryItem>;
  days: string[];
  daily?: { day: string; keys: string[] };
  stamps?: string[];
  /** 按本地日期 YYYY-MM-DD 聚合：[答题数, 答对数, 新掌握数]（最多保留 MAX_DAYS 天） */
  agg?: Record<string, [number, number, number]>;
  reviewDoneDay: string | null;
  updatedAt: number;
}

export interface MasteryStore {
  v: 1;
  players: Record<string, MasteryProfile>;
  calib: number[][];
  sessions: SessionLog[];
}

export interface MasteryStats {
  mastered: number;
  learning: number;
  due: number;
  days: number;
}

export interface MasterySaveOptions {
  fair: boolean;
  weak: PlayerId | null;
  winner: PlayerId | null;
  review?: boolean;
}

export interface MasteryRecordable {
  p1: boolean;
  p2: boolean;
}

export function wordKey(en: string): string {
  return 'w:' + en.trim().toLowerCase();
}

export function choiceKey(id: string): string {
  return 'c:' + id;
}

export function startOfDay(now = Date.now()): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function dayKey(now = Date.now()): string {
  const d = new Date(now);
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
}

const BOX_DAYS = [0, 1, 2, 4, 7, 30];

function addDays(ts: number, days: number): number {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days).getTime();
}

/** 答对后按新档位安排下次到期日（本地 0 点）。 */
export function dueAfterCorrect(box: number, now = Date.now()): number {
  const b = Math.max(0, Math.min(MASTERED_BOX, Math.floor(box)));
  return addDays(startOfDay(now), BOX_DAYS[b]);
}

export function isDue(item: MasteryItem | undefined, now = Date.now()): boolean {
  return !!item && item.d <= now;
}

export function defaultMasteryStore(): MasteryStore {
  return {
    v: 1,
    players: Object.create(null),
    calib: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]],
    sessions: [],
  };
}

function asFiniteNumber(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function validChoiceEntry(v: any): v is ChoiceEntry {
  if (!v || typeof v !== 'object') return false;
  if (typeof v.id !== 'string' || typeof v.prompt !== 'string' || typeof v.answer !== 'string') return false;
  if (v.difficulty !== 'basic' && v.difficulty !== 'intermediate' && v.difficulty !== 'challenge') return false;
  if (!Array.isArray(v.distractors) || v.distractors.length !== 3) return false;
  for (let i = 0; i < 3; i++) if (typeof v.distractors[i] !== 'string') return false;
  if (v.explanation !== undefined && typeof v.explanation !== 'string') return false;
  return true;
}

function cloneEntry(entry: ChoiceEntry): ChoiceEntry {
  return {
    ...entry,
    distractors: [entry.distractors[0], entry.distractors[1], entry.distractors[2]],
  };
}

function validL7Check(v: any): v is L7Check {
  return Boolean(
    v &&
    typeof v === 'object' &&
    typeof v.at === 'number' && Number.isFinite(v.at) && v.at >= 0 &&
    typeof v.ok === 'boolean' &&
    typeof v.days === 'number' && Number.isInteger(v.days) && v.days >= 5 && v.days <= 9,
  );
}

export function calendarDayDiff(dayA: string, dayB: string): number {
  const a = Date.parse(dayA + 'T00:00:00Z');
  const b = Date.parse(dayB + 'T00:00:00Z');
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86400000);
}

function validItem(key: string, value: any): value is MasteryItem {
  if (!value || typeof value !== 'object') return false;
  if (typeof value.b !== 'number' || !Number.isInteger(value.b) || value.b < 0 || value.b > MASTERED_BOX) return false;
  if (typeof value.d !== 'number' || !Number.isFinite(value.d)) return false;
  if (typeof value.r !== 'number' || !Number.isFinite(value.r) || value.r < 0) return false;
  if (typeof value.w !== 'number' || !Number.isFinite(value.w) || value.w < 0) return false;
  if (typeof value.l !== 'number' || !Number.isFinite(value.l) || value.l < 0) return false;
  if (value.src !== undefined && typeof value.src !== 'string') return false;
  if (key.indexOf('w:') === 0) {
    return typeof value.en === 'string' && value.en.trim() !== '' && typeof value.zh === 'string' && value.zh.trim() !== '';
  }
  if (key.indexOf('c:') === 0) return validChoiceEntry(value.e);
  return false;
}

function trimItems(profile: MasteryProfile): void {
  const keys = Object.keys(profile.items);
  if (keys.length <= MAX_ITEMS) return;
  keys.sort((a, b) => {
    const ia = profile.items[a];
    const ib = profile.items[b];
    const ma = ia.b === MASTERED_BOX ? 0 : 1;
    const mb = ib.b === MASTERED_BOX ? 0 : 1;
    if (ma !== mb) return ma - mb;
    return ia.l - ib.l;
  });
  let excess = keys.length - MAX_ITEMS;
  for (let i = 0; i < keys.length && excess > 0; i++) {
    delete profile.items[keys[i]];
    excess -= 1;
  }
}

function trimStore(store: MasteryStore): void {
  const names = Object.keys(store.players);
  if (names.length > MAX_PROFILES) {
    names.sort((a, b) => store.players[a].updatedAt - store.players[b].updatedAt);
    let excess = names.length - MAX_PROFILES;
    for (let i = 0; i < names.length && excess > 0; i++) {
      delete store.players[names[i]];
      excess -= 1;
    }
  }
  const kept = Object.keys(store.players);
  for (let i = 0; i < kept.length; i++) trimItems(store.players[kept[i]]);
  if (store.sessions.length > MAX_SESSIONS) store.sessions.length = MAX_SESSIONS;
}

function mergeMasteryItems(existing: MasteryItem, incoming: MasteryItem): MasteryItem {
  const pickExistingDue = existing.b > incoming.b || (existing.b === incoming.b && existing.d >= incoming.d);
  const flCandidates = [existing.fl, incoming.fl].filter((v): v is number => typeof v === 'number');
  const fl = flCandidates.length ? Math.min(...flCandidates) : undefined;
  return {
    ...existing,
    ...incoming,
    b: Math.max(existing.b, incoming.b),
    d: pickExistingDue ? existing.d : incoming.d,
    r: existing.r + incoming.r,
    w: existing.w + incoming.w,
    l: Math.max(existing.l, incoming.l),
    ...(fl !== undefined ? { fl } : {}),
    ...(existing.l7 && !incoming.l7 ? { l7: existing.l7 } : {}),
    ...(existing.vr && !incoming.vr ? { vr: existing.vr } : {}),
    ...(existing.repaired && !incoming.repaired ? { repaired: existing.repaired } : {}),
    ...(existing.e ? { e: cloneEntry(existing.e) } : incoming.e ? { e: cloneEntry(incoming.e) } : {}),
  };
}

export function loadMastery(): MasteryStore {
  const raw = readKey(MASTERY_KEY);
  if (!raw) return defaultMasteryStore();
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || parsed.v !== 1) return defaultMasteryStore();
    const store = defaultMasteryStore();
    const players = parsed.players;
    if (players && typeof players === 'object') {
      const names = Object.keys(players);
      for (let i = 0; i < names.length; i++) {
        const p = players[names[i]];
        if (!p || typeof p !== 'object') continue;
        const profile: MasteryProfile = {
          items: {},
          days: [],
          reviewDoneDay: typeof p.reviewDoneDay === 'string' ? p.reviewDoneDay : null,
          updatedAt: asFiniteNumber(p.updatedAt),
        };
        const migratedKeyMap: Record<string, string> = {};
        if (p.items && typeof p.items === 'object') {
          const keys = Object.keys(p.items);
          for (let j = 0; j < keys.length; j++) {
            const key = keys[j];
            if (!validItem(key, p.items[key])) continue;
            const item = p.items[key];
            const mappedId = resolveLegacyBareChoiceId(key, item.src, item.e?.prompt);
            const targetKey = mappedId ? choiceKey(mappedId) : key;
            if (mappedId) migratedKeyMap[key] = targetKey;
            const clonedEntry = item.e
              ? cloneEntry(mappedId ? { ...item.e, id: mappedId } : item.e)
              : undefined;
            const normalized: MasteryItem = {
              b: item.b,
              d: item.d,
              r: item.r,
              w: item.w,
              l: item.l,
              ...(typeof item.fl === 'number' && Number.isFinite(item.fl) && item.fl >= 0 ? { fl: item.fl } : {}),
              ...(validL7Check(item.l7) ? { l7: { at: item.l7.at, ok: item.l7.ok, days: item.l7.days } } : {}),
              ...(item.vr && typeof item.vr === 'object' && typeof item.vr.at === 'number' && typeof item.vr.cause === 'string'
                ? { vr: { at: item.vr.at, cause: item.vr.cause } }
                : {}),
              ...(typeof item.repaired === 'string' ? { repaired: item.repaired } : {}),
              ...(item.en !== undefined ? { en: item.en } : {}),
              ...(item.zh !== undefined ? { zh: item.zh } : {}),
              ...(item.src !== undefined ? { src: item.src } : {}),
              ...(clonedEntry !== undefined ? { e: clonedEntry } : {}),
            };
            profile.items[targetKey] = profile.items[targetKey]
              ? mergeMasteryItems(profile.items[targetKey], normalized)
              : normalized;
          }
        }
        if (Array.isArray(p.days)) {
          profile.days = p.days.filter((d: unknown) => typeof d === 'string').slice(-MAX_DAYS);
        }
        if (Array.isArray(p.stamps)) {
          profile.stamps = Array.from(new Set<string>(p.stamps.filter((d: unknown) =>
            typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))));
        }
        if (typeof p.daily?.day === 'string' && Array.isArray(p.daily.keys)) {
          const keys = new Set<string>(
            p.daily.keys
              .filter((k: unknown): k is string => typeof k === 'string' && /^(w|c):./.test(k))
              .map((k: string) => migratedKeyMap[k] || k),
          );
          profile.daily = { day: p.daily.day, keys: Array.from(keys).slice(0, DAILY_GOAL) };
        }
        if (p.agg && typeof p.agg === 'object' && !Array.isArray(p.agg)) {
          const aggKeys = Object.keys(p.agg)
            .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k))
            .sort()
            .slice(-MAX_DAYS);
          const agg: Record<string, [number, number, number]> = {};
          for (let j = 0; j < aggKeys.length; j++) {
            const row = p.agg[aggKeys[j]];
            if (
              Array.isArray(row) &&
              row.length >= 3 &&
              typeof row[0] === 'number' &&
              typeof row[1] === 'number' &&
              typeof row[2] === 'number'
            ) {
              agg[aggKeys[j]] = [
                Math.max(0, Math.floor(row[0])),
                Math.max(0, Math.floor(row[1])),
                Math.max(0, Math.floor(row[2])),
              ];
            }
          }
          if (Object.keys(agg).length) profile.agg = agg;
        }
        store.players[names[i]] = profile;
      }
    }
    if (Array.isArray(parsed.calib)) {
      for (let i = 0; i < 6; i++) {
        const row = parsed.calib[i];
        if (Array.isArray(row) && typeof row[0] === 'number' && typeof row[1] === 'number') {
          store.calib[i] = [Math.max(0, row[0]), Math.max(0, row[1])];
        }
      }
    }
    if (Array.isArray(parsed.sessions)) {
      for (let i = 0; i < parsed.sessions.length; i++) {
        const s = parsed.sessions[i];
        if (!s || typeof s !== 'object' || !Array.isArray(s.names) || s.names.length !== 2) continue;
        store.sessions.push({
          at: asFiniteNumber(s.at),
          names: [typeof s.names[0] === 'string' ? s.names[0] : '', typeof s.names[1] === 'string' ? s.names[1] : ''],
          fair: s.fair === true,
          weak: s.weak === 'p1' || s.weak === 'p2' ? s.weak : null,
          winner: s.winner === 'p1' || s.winner === 'p2' ? s.winner : null,
          answered: Array.isArray(s.answered) ? [asFiniteNumber(s.answered[0]), asFiniteNumber(s.answered[1])] : [0, 0],
          dueAsked: Array.isArray(s.dueAsked) ? [asFiniteNumber(s.dueAsked[0]), asFiniteNumber(s.dueAsked[1])] : [0, 0],
          dueRight: Array.isArray(s.dueRight) ? [asFiniteNumber(s.dueRight[0]), asFiniteNumber(s.dueRight[1])] : [0, 0],
        });
      }
    }
    trimStore(store);
    return store;
  } catch {
    return defaultMasteryStore();
  }
}

export function saveMastery(store: MasteryStore): void {
  trimStore(store);
  const complete = JSON.stringify(store);
  if (writeKey(MASTERY_KEY, complete)) return;
  // 容量不足时按「最久没练」逐条删已掌握条目，删一条试写一次；
  // 全部删完仍写不下才退回内存副本，尽量不一次丢掉几个月的学习成果。
  const mastered: { profile: MasteryProfile; key: string; item: MasteryItem }[] = [];
  const names = Object.keys(store.players);
  for (let i = 0; i < names.length; i++) {
    const profile = store.players[names[i]];
    const keys = Object.keys(profile.items);
    for (let j = 0; j < keys.length; j++) {
      const item = profile.items[keys[j]];
      if (item.b === MASTERED_BOX) mastered.push({ profile, key: keys[j], item });
    }
  }
  mastered.sort((a, b) => a.item.l - b.item.l);
  for (let i = 0; i < mastered.length; i++) {
    delete mastered[i].profile.items[mastered[i].key];
    if (writeKey(MASTERY_KEY, JSON.stringify(store))) return;
  }
  // 所有尝试都失败时，恢复完整星图，避免把删减后的副本当成内存档案。
  if (mastered.length) {
    for (const { profile, key, item } of mastered) profile.items[key] = item;
    writeKey(MASTERY_KEY, complete);
  }
}

export function profileFor(store: MasteryStore, name: string): MasteryProfile | undefined {
  return store.players[name];
}

export function ensureProfile(store: MasteryStore, name: string, now = Date.now()): MasteryProfile {
  let profile = store.players[name];
  if (!profile) {
    profile = { items: {}, days: [], reviewDoneDay: null, updatedAt: now };
    store.players[name] = profile;
  }
  return profile;
}

export function masteryStats(profile: MasteryProfile | undefined, now = Date.now()): MasteryStats {
  const stats: MasteryStats = { mastered: 0, learning: 0, due: 0, days: profile ? profile.days.length : 0 };
  if (!profile) return stats;
  const keys = Object.keys(profile.items);
  for (let i = 0; i < keys.length; i++) {
    const item = profile.items[keys[i]];
    if (item.b >= MASTERED_BOX) stats.mastered += 1;
    else if (item.b > 0) stats.learning += 1;
    if (item.d <= now) stats.due += 1;
  }
  return stats;
}

/** 两位玩家（同名去重）的到期单词，按英文合并去重。 */
export function dueWordEntries(store: MasteryStore, names: [string, string], now = Date.now()): WordEntry[] {
  const seen = new Set<string>();
  const out: WordEntry[] = [];
  const uniqueNames = names[0] === names[1] ? [names[0]] : [names[0], names[1]];
  for (let i = 0; i < uniqueNames.length; i++) {
    const profile = store.players[uniqueNames[i]];
    if (!profile) continue;
    const keys = Object.keys(profile.items);
    for (let j = 0; j < keys.length; j++) {
      const item = profile.items[keys[j]];
      if (!item.en || !item.zh || item.d > now) continue;
      const key = item.en.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ en: item.en, zh: item.zh, ...(item.src ? { src: item.src } : {}) });
    }
  }
  return out;
}

export function reviewDoneToday(store: MasteryStore, names: [string, string], now = Date.now()): boolean {
  const day = dayKey(now);
  const uniqueNames = names[0] === names[1] ? [names[0]] : [names[0], names[1]];
  for (let i = 0; i < uniqueNames.length; i++) {
    const profile = store.players[uniqueNames[i]];
    if (!profile || profile.reviewDoneDay !== day) return false;
  }
  return true;
}

export function dailyProgress(profile?: MasteryProfile, now = Date.now()) {
  const day = dayKey(now);
  const earned = profile?.stamps?.includes(day) ?? false;
  const count = earned ? DAILY_GOAL : profile?.daily?.day === day ? profile.daily.keys.length : 0;
  return { count, earned, total: profile?.stamps?.length ?? 0 };
}

/** 旧档案也能判断上次失误。只有答错才会排到作答当天或更早。 */
export function starState(item: MasteryItem): 'dim' | 'warm' | 'lit' {
  if (item.b === 0 || (item.b < MASTERED_BOX && item.w > 0 && item.d <= item.l)) return 'dim';
  return item.b >= MASTERED_BOX ? 'lit' : 'warm';
}

const PURE_ARITH_RE = /^(\d+(?:\.\d+)?)\s*([+\-−×*÷/])\s*(\d+(?:\.\d+)?)\s*=\s*\??$/;

/** Q07 同算式规范化指纹：统一不同写法（如 `52 − 18 = ?` 与 `52-18=?`），便于专项与年级共享掌握度。 */
export function canonicalMathFingerprint(prompt: string): string | null {
  const m = PURE_ARITH_RE.exec(prompt.trim());
  if (!m) return null;
  const op = m[2] === '−' ? '-' : m[2] === '×' ? '*' : m[2] === '÷' ? '/' : m[2];
  return `math-expr:${m[1]}${op}${m[3]}`;
}

// 自建题包常从 q1 重新编号。保留旧键，同题换包或同纯四则算式沿用记录，重号异题另存。
export function choiceArchiveKeys(profile?: MasteryProfile) {
  const byText = new Map<string, string>();
  const byCanonical = new Map<string, string>();
  const identity = (e: ChoiceEntry) => JSON.stringify([e.prompt.trim(), e.answer.trim()]);
  if (profile) for (const key of Object.keys(profile.items)) {
    const e = profile.items[key].e;
    if (!e) continue;
    byText.set(identity(e), key);
    if (!e.clock && !e.visual) {
      const fp = canonicalMathFingerprint(e.prompt);
      if (fp && !byCanonical.has(fp)) byCanonical.set(fp, key);
    }
  }
  return (entry: ChoiceEntry) => {
    const key = choiceKey(entry.id);
    const text = identity(entry);
    const exact = byText.get(text);
    if (exact) return exact;
    if (!entry.clock && !entry.visual) {
      const fp = canonicalMathFingerprint(entry.prompt);
      if (fp) {
        const shared = byCanonical.get(fp);
        if (shared) return shared;
      }
    }
    return profile?.items[key] ? choiceKey(text) : key;
  };
}

function keyFor(profile: MasteryProfile | undefined, q: BattleQuestion) {
  return q.mode === 'choice' ? choiceArchiveKeys(profile)(q.entry) : wordKey(q.word.en);
}

/** 正式局与单人修炼共用排程。练习不产生虚构的对局或公平出题校准样本。 */
export function applyAnswer(profile: MasteryProfile, q: BattleQuestion, correct: boolean, now: number, src?: string) {
  let stamped = false;
  const key = keyFor(profile, q);
  let item = profile.items[key];
  if (!item) {
    item = { b: 0, d: 0, r: 0, w: 0, l: now,
      ...(q.mode === 'choice' ? { e: cloneEntry(q.entry) }
        : { en: q.word.en, zh: q.word.zh, src: q.word.src || src }) };
    profile.items[key] = item;
  }
  const box = item.b;
  const reviewed = correct && item.w > 0 && isDue(item, now);
  const day = dayKey(now);
  if (item.fl !== undefined && item.l7 === undefined) {
    const diff = calendarDayDiff(dayKey(item.fl), day);
    if (diff >= 5 && diff <= 9) {
      item.l7 = { at: now, ok: correct, days: diff };
    }
  }
  if (correct) {
    if (item.fl === undefined) item.fl = now;
    item.r++;
    if (isDue(item, now)) {
      item.b = Math.min(MASTERED_BOX, box + 1);
      item.d = dueAfterCorrect(item.b, now);
      if (profile.daily?.day !== day) profile.daily = { day, keys: [] };
      const keys = profile.daily.keys;
      if (keys.length < DAILY_GOAL && !keys.includes(key)) keys.push(key);
      if (keys.length === DAILY_GOAL && !profile.stamps?.includes(day)) {
        if (!profile.stamps) profile.stamps = [];
        profile.stamps.push(day);
        track({ e: 'daily-stamp' }, now);
        stamped = true;
      }
    }
  } else {
    item.b = Math.max(0, box - 2);
    item.d = startOfDay(now);
    item.w++;
  }
  item.l = now;
  const newlyMastered = correct && box < MASTERED_BOX && item.b === MASTERED_BOX;
  if (!profile.agg) profile.agg = {};
  const row = profile.agg[day] || [0, 0, 0];
  row[0] += 1;
  if (correct) row[1] += 1;
  if (newlyMastered) row[2] += 1;
  profile.agg[day] = row;
  const aggKeys = Object.keys(profile.agg);
  if (aggKeys.length > MAX_DAYS) {
    aggKeys.sort();
    for (let i = 0; i < aggKeys.length - MAX_DAYS; i++) {
      delete profile.agg[aggKeys[i]];
    }
  }
  if (!profile.days.includes(day)) profile.days.push(day);
  if (profile.days.length > MAX_DAYS) profile.days = profile.days.slice(-MAX_DAYS);
  profile.updatedAt = now;
  return { box, item, key, stamped, reviewed };
}

interface Attempt {
  player: PlayerId;
  name: string;
  question: BattleQuestion;
  correct: boolean;
  at: number;
  src?: string;
  due: boolean;
  tier: QuestionTier;
}

/**
 * 一局的登记器：只记录首次作答的题目，结束时一次性写入档案。
 * 界面只负责在 correct/wrong/timeout/skip 时调用 record()。
 */
export class MasterySession {
  private readonly attempts = new Map<string, Attempt>();
  private readonly answered: Record<PlayerId, number> = { p1: 0, p2: 0 };
  private readonly dueAsked: Record<PlayerId, number> = { p1: 0, p2: 0 };
  private readonly dueRight: Record<PlayerId, number> = { p1: 0, p2: 0 };
  private readonly fresh: Record<PlayerId, number> = { p1: 0, p2: 0 };
  readonly participation: Record<PlayerId, import('../progression/glory').Participation> = {
    p1: { skips: 0, reviewed: 0, scoredPoints: 0, effectiveCorrect: 0, masteredRepeats: 0, newPoints: 0, practicePoints: 0, duePoints: 0, practiceCorrect: 0 },
    p2: { skips: 0, reviewed: 0, scoredPoints: 0, effectiveCorrect: 0, masteredRepeats: 0, newPoints: 0, practicePoints: 0, duePoints: 0, practiceCorrect: 0 },
  };
  private saved = false;

  constructor(
    private readonly store: MasteryStore,
    private readonly names: Record<PlayerId, string>,
    private readonly recordable: MasteryRecordable,
    private readonly now: () => number = Date.now,
  ) {}

  get answeredCount(): number {
    return this.answered.p1 + this.answered.p2;
  }

  record(player: PlayerId, question: BattleQuestion, correct: boolean, due: boolean, src?: string, tier?: QuestionTier): void {
    if (!this.recordable[player]) return;
    const now = this.now();
    const name = this.names[player] || '';
    const key = keyFor(this.store.players[name], question);
    this.answered[player] += 1;
    if (due) {
      this.dueAsked[player] += 1;
      if (correct) this.dueRight[player] += 1;
    }
    const attemptId = player + '\u0000' + key;
    if (this.attempts.has(attemptId)) return;
    this.attempts.set(attemptId, { player, name, question, correct, at: now, src, due, tier: tier ?? tierForRecordedQuestion(question, src) });
    if (correct && !this.store.players[name]?.items[key]) this.fresh[player] += 1;
  }

  save(options: MasterySaveOptions): Record<PlayerId, { fresh: number; review: number; answered: number }> {
    if (this.saved) {
      return {
        p1: { fresh: this.fresh.p1, review: this.dueAsked.p1, answered: this.answered.p1 },
        p2: { fresh: this.fresh.p2, review: this.dueAsked.p2, answered: this.answered.p2 },
      };
    }
    this.saved = true;
    const now = this.now();
    const calib = this.store.calib;
    const attempts = Array.from(this.attempts.values());
    for (let i = 0; i < attempts.length; i++) {
      const a = attempts[i];
      const profile = ensureProfile(this.store, a.name, now);
      const play = this.participation[a.player];
      const resolvedKey = keyFor(profile, a.question);
      const beforeItem = profile.items[resolvedKey];
      const boxBefore = beforeItem ? beforeItem.b : 0;
      const dueBefore = !!beforeItem && beforeItem.d <= a.at;
      const { box, stamped, reviewed } = applyAnswer(profile, a.question, a.correct, a.at, a.src);
      if (reviewed) play.reviewed++;
      if (stamped) play.stamp = dayKey(a.at);
      if (a.correct) {
        const rule = scoreMultiplierFor(boxBefore, dueBefore);
        const raw = TIER_BASE_POINTS[a.tier] * rule.multiplier;
        play.scoredPoints = (play.scoredPoints || 0) + raw;
        if (rule.countsChest) {
          play.effectiveCorrect = (play.effectiveCorrect || 0) + 1;
          if (rule.kind === 'review') {
            play.duePoints = (play.duePoints || 0) + raw;
            play.newPoints = (play.newPoints || 0) + raw;
          } else if (rule.kind === 'new') {
            play.newPoints = (play.newPoints || 0) + raw;
          } else {
            play.practicePoints = (play.practicePoints || 0) + raw;
            play.practiceCorrect = (play.practiceCorrect || 0) + 1;
          }
        }
        if (rule.kind === 'mastered') {
          play.masteredRepeats = (play.masteredRepeats || 0) + 1;
        }
      }
      calib[box][1] += 1;
      if (a.correct) calib[box][0] += 1;
    }
    if (options.review) {
      const names = this.names.p1 === this.names.p2
        ? [this.names.p1]
        : [this.names.p1, this.names.p2];
      for (let i = 0; i < names.length; i++) {
        const profile = ensureProfile(this.store, names[i] || '', now);
        profile.reviewDoneDay = dayKey(now);
        profile.updatedAt = now;
      }
    }
    const session: SessionLog = {
      at: now,
      names: [this.names.p1 || '', this.names.p2 || ''],
      fair: options.fair,
      weak: options.weak,
      winner: options.winner,
      answered: [this.answered.p1, this.answered.p2],
      dueAsked: [this.dueAsked.p1, this.dueAsked.p2],
      dueRight: [this.dueRight.p1, this.dueRight.p2],
    };
    this.store.sessions.unshift(session);
    if (this.store.sessions.length > MAX_SESSIONS) this.store.sessions.length = MAX_SESSIONS;
    saveMastery(this.store);
    return {
      p1: { fresh: this.fresh.p1, review: this.dueAsked.p1, answered: this.answered.p1 },
      p2: { fresh: this.fresh.p2, review: this.dueAsked.p2, answered: this.answered.p2 },
    };
  }

  get progress(): Record<PlayerId, { fresh: number; review: number; answered: number }> {
    return {
      p1: { fresh: this.fresh.p1, review: this.dueAsked.p1, answered: this.answered.p1 },
      p2: { fresh: this.fresh.p2, review: this.dueAsked.p2, answered: this.answered.p2 },
    };
  }
}
