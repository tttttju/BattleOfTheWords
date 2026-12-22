import { characterFor } from '../../characters';
import type { DuelResultParams, PlayerId, WordEntry } from '../types';

export interface MissedWordStat {
  en: string;
  zh: string;
  /** 累计出错次数（同局双方都错记 2 次） */
  times: number;
  /** 累计出错局数（每局去重记 1 局） */
  matches: number;
  lastMissedAt: number;
}

export interface MatchRecord {
  id: string;
  at: number;
  listName: string;
  p1Name: string;
  p2Name: string;
  winner: PlayerId | null;
  durationMs: number;
  p1Accuracy: number;
  p2Accuracy: number;
  missedCount: number;
}

const KEY_MISSED = 'wordarena.missed.v1';
const KEY_MATCHES = 'wordarena.matches.v1';
const MAX_MATCHES = 30;
const memStore: Record<string, string> = {};

function readKey(key: string): string | null {
  try {
    const ls = (globalThis as any).localStorage;
    if (ls && typeof ls.getItem === 'function') return ls.getItem(key);
  } catch {
    return Object.prototype.hasOwnProperty.call(memStore, key) ? memStore[key] : null;
  }
  return Object.prototype.hasOwnProperty.call(memStore, key) ? memStore[key] : null;
}

function writeKey(key: string, value: string): void {
  memStore[key] = value;
  try {
    const ls = (globalThis as any).localStorage;
    if (ls && typeof ls.setItem === 'function') ls.setItem(key, value);
  } catch {
    // 隐私模式或只读环境回退内存
  }
}

function removeKey(key: string): void {
  delete memStore[key];
  try {
    const ls = (globalThis as any).localStorage;
    if (ls && typeof ls.removeItem === 'function') ls.removeItem(key);
  } catch {
    // ignore
  }
}

function displayPlayer(id: PlayerId, data: DuelResultParams): string {
  const n = (data.battle.names[id] || '').trim();
  if (n) return n;
  return characterFor(data.battle.chars[id]).nameZh;
}

export function loadMissedStats(): MissedWordStat[] {
  const raw = readKey(KEY_MISSED);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: MissedWordStat[] = [];
    for (let i = 0; i < parsed.length; i++) {
      const r = parsed[i];
      if (!r || typeof r.en !== 'string' || typeof r.zh !== 'string') continue;
      out.push({
        en: r.en,
        zh: r.zh,
        times: typeof r.times === 'number' && r.times > 0 ? r.times : 1,
        matches: typeof r.matches === 'number' && r.matches > 0 ? r.matches : 1,
        lastMissedAt: typeof r.lastMissedAt === 'number' ? r.lastMissedAt : 0,
      });
    }
    out.sort(function (a, b) {
      if (b.times !== a.times) return b.times - a.times;
      if (b.matches !== a.matches) return b.matches - a.matches;
      return b.lastMissedAt - a.lastMissedAt;
    });
    return out;
  } catch {
    return [];
  }
}

export function loadMatchHistory(): MatchRecord[] {
  const raw = readKey(KEY_MATCHES);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: MatchRecord[] = [];
    for (let i = 0; i < parsed.length; i++) {
      const r = parsed[i];
      if (!r || typeof r.id !== 'string' || typeof r.listName !== 'string') continue;
      out.push({
        id: r.id,
        at: typeof r.at === 'number' ? r.at : 0,
        listName: r.listName,
        p1Name: typeof r.p1Name === 'string' ? r.p1Name : 'P1',
        p2Name: typeof r.p2Name === 'string' ? r.p2Name : 'P2',
        winner: r.winner === 'p1' || r.winner === 'p2' ? r.winner : null,
        durationMs: typeof r.durationMs === 'number' ? r.durationMs : 0,
        p1Accuracy: typeof r.p1Accuracy === 'number' ? r.p1Accuracy : 0,
        p2Accuracy: typeof r.p2Accuracy === 'number' ? r.p2Accuracy : 0,
        missedCount: typeof r.missedCount === 'number' ? r.missedCount : 0,
      });
    }
    return out;
  } catch {
    return [];
  }
}

/** 登记一场已结束对战的错词频次（区分出错次数与出错局数）与战绩摘要。合作局不入对战胜负记录。 */
export function recordBattleHistory(data: DuelResultParams, now = Date.now()): void {
  const stats = loadMissedStats();
  const byKey: Record<string, MissedWordStat> = {};
  for (let i = 0; i < stats.length; i++) {
    byKey[stats[i].en.toLowerCase()] = stats[i];
  }

  const p1Missed: WordEntry[] = data.summary.players.p1.missedWords || [];
  const p2Missed: WordEntry[] = data.summary.players.p2.missedWords || [];
  const allMissed = p1Missed.concat(p2Missed);
  const seenInMatch: Record<string, boolean> = {};

  for (let i = 0; i < allMissed.length; i++) {
    const w = allMissed[i];
    const key = w.en.toLowerCase();
    let entry = byKey[key];
    if (!entry) {
      entry = { en: w.en, zh: w.zh, times: 0, matches: 0, lastMissedAt: now };
      byKey[key] = entry;
      stats.push(entry);
    }
    entry.times += 1;
    entry.lastMissedAt = now;
    if (!seenInMatch[key]) {
      seenInMatch[key] = true;
      entry.matches += 1;
    }
  }
  writeKey(KEY_MISSED, JSON.stringify(stats));

  const matches = loadMatchHistory();
  const rec: MatchRecord = {
    id: 'm-' + now.toString(36) + '-' + Math.random().toString(36).slice(2, 6),
    at: now,
    listName: data.battle.listName || '未命名词表',
    p1Name: displayPlayer('p1', data),
    p2Name: displayPlayer('p2', data),
    winner: data.summary.winner,
    durationMs: data.summary.durationMs,
    p1Accuracy: data.summary.players.p1.accuracy,
    p2Accuracy: data.summary.players.p2.accuracy,
    missedCount: Object.keys(seenInMatch).length,
  };
  matches.unshift(rec);
  if (matches.length > MAX_MATCHES) matches.length = MAX_MATCHES;
  writeKey(KEY_MATCHES, JSON.stringify(matches));
}

export function clearBattleHistory(): void {
  removeKey(KEY_MISSED);
  removeKey(KEY_MATCHES);
}
