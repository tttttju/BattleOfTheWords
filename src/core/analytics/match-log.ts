// 对局明细 MatchLog：战斗中在内存攒数据，结算时写入 IndexedDB（滚动保存最近 500 局）。
import { choiceKey, isDue, wordKey } from '../learning/mastery';
import { hashString, pidForName } from './install';
import type {
  AiDifficulty,
  BattleParams,
  BattleQuestion,
  BattleSummary,
  CoopSummary,
  PlayerId,
  QuestionMode,
} from '../types';
import type { BattleEvent } from '../types';
import type { CoopEvent } from '../battle/coop';

export const MATCH_LOG_DB = 'wordarena-log';
export const MATCH_LOG_STORE = 'matches';
export const MAX_MATCH_LOGS = 500;
const HP_SAMPLE_SEC = 5;
const MAX_HP_SAMPLES = 240;

export type MatchMode = 'duel' | 'coop' | 'dragon' | 'forest' | 'daily' | 'review';
export type MatchEndReason = 'ko' | 'time' | 'cleared' | 'defeated' | 'quit' | 'playtime-lock';

export interface MatchPlayerRef {
  pid: string;
  guest: boolean;
  age?: number;
}

export interface MatchCfg {
  mode: MatchMode;
  subject: 'english' | 'math' | 'chinese' | 'science';
  qmode: QuestionMode;
  secPerQ: number;
  duration: string;
  packs: string[];
  ai: AiDifficulty | null;
  solo: boolean;
  quick: boolean;
  trial: boolean;
  heroes: [string, string];
  advanced: boolean;
}

export interface MatchEnd {
  reason: MatchEndReason;
  winner: 0 | 1 | null;
  ms: number;
  pausedMs: number;
  pauses: number;
  sudden: boolean;
  comeback: boolean;
}

export interface SideStats {
  correct: number;
  wrong: number;
  timeout: number;
  skip: number;
  maxCombo: number;
  damage: number;
  super: number;
  boost: number;
  guard: number;
  assist: number;
}

/** 紧凑数组：答错时带误选文本；兼容省略 distractor 的 10 元组。 */
export type AnswerRowFull = [number, 0 | 1, string, number, number, 0 | 1 | 2 | 3, number, string, number, 0 | 1, number];
export type AnswerRowSlim = [number, 0 | 1, string, number, number, 0 | 1 | 2 | 3, number, number, 0 | 1, number];
export type AnswerRow = AnswerRowFull | AnswerRowSlim;

export interface MatchLog {
  id: string;
  at: number;
  schema: 1;
  cfg: MatchCfg;
  players: [MatchPlayerRef, MatchPlayerRef];
  end: MatchEnd;
  stats: [SideStats, SideStats];
  answers: AnswerRow[];
  hp?: [number, number, number][];
}

export interface AnswerContext {
  startedAt?: number;
  box?: number;
  due?: number | boolean;
}

export interface RecorderActions {
  burst: number;
  boost: number;
  ward: number;
  assist: number;
}

export interface FlushOptions {
  reason?: MatchEndReason;
  winner?: 0 | 1 | null;
  actions?: Record<PlayerId, RecorderActions>;
}

export const Q_MODE_CODE: Record<string, number> = {
  en2zh: 0,
  zh2en: 1,
  listen: 2,
  pic2en: 3,
  choice: 4,
  fill: 5, tiles: 6, spell: 7, number: 8,
};

function codeForQuestion(q: BattleQuestion, cfgMode: QuestionMode): number {
  if (q.mode === 'choice') return Q_MODE_CODE.choice;
  if (cfgMode === 'listen') return Q_MODE_CODE.listen;
  return Q_MODE_CODE[q.mode] !== undefined ? Q_MODE_CODE[q.mode] : 0;
}

function keyForQuestion(q: BattleQuestion): string {
  return q.mode === 'choice' ? choiceKey(q.entry.id) : wordKey(q.word.en);
}

function durationTier(maxHp: number): string {
  if (maxHp === 3000) return 'short';
  if (maxHp === 5000) return 'standard';
  if (maxHp === 10000) return 'long';
  return 'hp-' + maxHp;
}

function isBuiltinId(id: string): boolean {
  return id.indexOf('builtin-') === 0;
}

export function packIdFor(id: string): string {
  if (!id) return '';
  return isBuiltinId(id) ? id : 'h:' + hashString(id);
}

function packsFor(params: BattleParams): string[] {
  if (params.choicePack) return [packIdFor(params.choicePack.id)];
  if (params.listId) return [packIdFor(params.listId)];
  return [];
}

export function matchModeFor(params: BattleParams): MatchMode {
  if (params.config.dragon) return 'dragon';
  if (params.config.forest !== undefined) return 'forest';
  if (params.playMode === 'coop') return 'coop';
  if (params.review) return 'review';
  return 'duel';
}

function playerRef(name: string, guestHint: boolean): MatchPlayerRef {
  const trimmed = (name || '').trim();
  const guest = guestHint || !trimmed || trimmed === '游客' || trimmed === '甲' || trimmed === '乙' || trimmed === '1号' || trimmed === '2号';
  return { pid: pidForName(trimmed), guest };
}

function emptyStats(): SideStats {
  return { correct: 0, wrong: 0, timeout: 0, skip: 0, maxCombo: 0, damage: 0, super: 0, boost: 0, guard: 0, assist: 0 };
}

interface PendingQuestion {
  question: BattleQuestion;
  key: string;
  qm: number;
  at: number;
  replay: number;
}

export class MatchRecorder {
  readonly cfg: MatchCfg;
  private readonly players: [MatchPlayerRef, MatchPlayerRef];
  private readonly maxHp: number;
  private readonly trial: boolean;
  private readonly listNames: Record<PlayerId, string>;
  private startedAt: number | null = null;
  private pausedAt: number | null = null;
  private pausedMs = 0;
  private pauses = 0;
  private sudden = false;
  private flushed = false;
  private answers: AnswerRow[] = [];
  private hpSamples: [number, number, number][] = [];
  private nextSampleSec = HP_SAMPLE_SEC;
  private hp: Record<PlayerId, number>;
  private maxDeficit: Record<PlayerId, number> = { p1: 0, p2: 0 };
  private skips: Record<PlayerId, number> = { p1: 0, p2: 0 };
  private current: Partial<Record<PlayerId, PendingQuestion>> = {};
  private hpEvents: Record<PlayerId, number> = { p1: 0, p2: 0 };

  constructor(params: BattleParams) {
    this.trial = Boolean(params.trial);
    this.cfg = {
      mode: matchModeFor(params),
      subject: params.choicePack ? params.choicePack.subject : 'english',
      qmode: params.config.mode,
      secPerQ: params.config.timePerQuestion,
      duration: durationTier(params.config.maxHp),
      packs: packsFor(params),
      ai: params.ai ?? null,
      solo: Boolean(params.config.solo),
      quick: Boolean(params.quick),
      trial: this.trial,
      heroes: [params.chars.p1, params.chars.p2],
      advanced: Boolean(params.config.heroes),
    };
    const aiGuest = Boolean(params.ai);
    this.players = [
      playerRef(params.names.p1 || '', false),
      playerRef(params.names.p2 || '', aiGuest),
    ];
    this.listNames = { p1: params.names.p1 || '', p2: params.names.p2 || '' };
    this.maxHp = params.config.maxHp || 5000;
    this.hp = { p1: this.maxHp, p2: this.maxHp };
  }

  get hasStarted(): boolean {
    return this.startedAt !== null;
  }

  get isFlushed(): boolean {
    return this.flushed;
  }

  get enteredSudden(): boolean {
    return this.sudden;
  }

  get playerRefs(): [MatchPlayerRef, MatchPlayerRef] {
    return this.players;
  }

  noteReplay(player: PlayerId): void {
    const cur = this.current[player];
    if (cur) cur.replay += 1;
  }

  /** UI 在帧循环里调用，每 5 秒记一次血量采样（扣除暂停时长）。 */
  sampleHp(now: number, p1Hp: number, p2Hp: number): void {
    if (this.startedAt === null || this.pausedAt !== null) return;
    const elapsed = Math.max(0, (now - this.startedAt - this.pausedMs) / 1000);
    if (elapsed < this.nextSampleSec) return;
    if (this.hpSamples.length >= MAX_HP_SAMPLES) return;
    this.hpSamples.push([Math.round(elapsed), Math.round(p1Hp), Math.round(p2Hp)]);
    this.nextSampleSec = Math.floor(elapsed / HP_SAMPLE_SEC + 1) * HP_SAMPLE_SEC;
    if (this.nextSampleSec <= elapsed) this.nextSampleSec = elapsed + HP_SAMPLE_SEC;
  }

  feed(e: BattleEvent | CoopEvent, now: number, ctx?: AnswerContext): void {
    if (this.flushed) return;
    const ev = e as any;
    switch (ev.type) {
      case 'start':
        this.startedAt = now;
        this.nextSampleSec = HP_SAMPLE_SEC;
        break;
      case 'question': {
        if (!ev.question) break;
        const pid = ev.player as PlayerId;
        this.current[pid] = {
          question: ev.question,
          key: keyForQuestion(ev.question),
          qm: codeForQuestion(ev.question, this.cfg.qmode),
          at: now,
          replay: 0,
        };
        break;
      }
      case 'correct':
        this.recordAnswer(ev.player, 0, ev.chosen, now, ctx);
        break;
      case 'wrong':
        this.recordAnswer(ev.player, 1, ev.chosen, now, ctx);
        break;
      case 'timeout':
        this.recordAnswer(ev.player, 2, -1, now, ctx);
        break;
      case 'skip':
        this.recordAnswer(ev.player, 3, -1, now, ctx);
        break;
      case 'pause':
        if (this.pausedAt === null) {
          this.pausedAt = now;
          this.pauses += 1;
        }
        break;
      case 'resume':
        if (this.pausedAt !== null) {
          this.pausedMs += Math.max(0, now - this.pausedAt);
          this.pausedAt = null;
        }
        break;
      case 'sudden':
        this.sudden = true;
        break;
      case 'attack':
      case 'super':
        if (ev.to && typeof ev.hpAfter === 'number') this.updateHp(ev.to, ev.hpAfter);
        break;
      case 'guard':
      case 'heal':
        if (ev.player && typeof ev.hpAfter === 'number') this.updateHp(ev.player, ev.hpAfter);
        break;
      case 'assist':
        if (ev.target && typeof ev.hpAfter === 'number') this.updateHp(ev.target, ev.hpAfter);
        break;
      case 'demonAttack':
      case 'ambush':
        if (ev.target && typeof ev.hpAfter === 'number') this.updateHp(ev.target, ev.hpAfter);
        break;
      default:
        break;
    }
  }

  /** 对战跳题不产生 skip 事件，由界面显式补记。 */
  recordSkip(player: PlayerId, now: number, ctx?: AnswerContext): void {
    this.recordAnswer(player, 3, -1, now, ctx);
  }

  private updateHp(player: PlayerId, value: number): void {
    this.hp[player] = value;
    this.hpEvents[player] += 1;
    const other: PlayerId = player === 'p1' ? 'p2' : 'p1';
    const deficit = this.hp[other] - this.hp[player];
    if (deficit > this.maxDeficit[player]) this.maxDeficit[player] = deficit;
  }

  private recordAnswer(player: PlayerId, res: 0 | 1 | 2 | 3, pick: number, now: number, ctx?: AnswerContext): void {
    if (this.flushed) return;
    const cur = this.current[player];
    if (!cur) return;
    const start = this.startedAt === null ? now : this.startedAt;
    const activePaused = this.pausedMs + (this.pausedAt !== null ? Math.max(0, now - this.pausedAt) : 0);
    const t = Math.max(0, Math.round(now - start - activePaused));
    const qStarted = ctx && typeof ctx.startedAt === 'number' && Number.isFinite(ctx.startedAt) ? ctx.startedAt : cur.at;
    const rt = Math.max(0, Math.round(now - qStarted));
    let distractor = '';
    if (res === 1 && pick >= 0) {
      const q = cur.question;
      if (q.options && q.options[pick] !== undefined) distractor = String(q.options[pick]);
    }
    const box = ctx && typeof ctx.box === 'number' && Number.isFinite(ctx.box) ? Math.max(0, Math.round(ctx.box)) : 0;
    const due = ctx && ctx.due ? 1 : 0;
    const side: 0 | 1 = player === 'p1' ? 0 : 1;
    const row: AnswerRowFull = [t, side, cur.key, cur.qm, rt, res, pick, distractor, box, due as 0 | 1, cur.replay];
    this.answers.push(row);
    if (res === 3) this.skips[player] += 1;
    // 题目作答完即清空，防止重复登记；下一题会由 question 事件重新写入。
    this.current[player] = undefined;
  }

  flush(summary: BattleSummary | CoopSummary, opts: FlushOptions = {}): MatchLog {
    if (this.flushed) {
      return this.snapshot(summary, opts);
    }
    this.flushed = true;
    const log = this.snapshot(summary, opts);
    void saveMatchLog(log).catch(() => false);
    return log;
  }

  private snapshot(summary: BattleSummary | CoopSummary, opts: FlushOptions): MatchLog {
    const now = Date.now();
    const duel = summary as BattleSummary;
    let winner: 0 | 1 | null = opts.winner !== undefined ? opts.winner : null;
    if (opts.winner === undefined && 'winner' in duel) {
      winner = duel.winner === 'p1' ? 0 : duel.winner === 'p2' ? 1 : null;
    }
    let reason: MatchEndReason = opts.reason || 'ko';
    if (!opts.reason && 'outcome' in summary) {
      reason = (summary as CoopSummary).outcome === 'cleared' ? 'cleared' : 'defeated';
    }
    const winnerSide = winner === 0 ? 'p1' : winner === 1 ? 'p2' : null;
    const comeback = winnerSide !== null && this.maxDeficit[winnerSide] >= this.maxHp * 0.4;
    const stats: [SideStats, SideStats] = [emptyStats(), emptyStats()];
    const pids: PlayerId[] = ['p1', 'p2'];
    for (let i = 0; i < 2; i++) {
      const id = pids[i];
      const p = (summary.players as any)[id] || {};
      const act = opts.actions ? opts.actions[id] : undefined;
      stats[i] = {
        correct: num(p.correct),
        wrong: num(p.wrong),
        timeout: num(p.timeouts),
        skip: this.skips[id],
        maxCombo: num(p.maxCombo),
        damage: num(p.damageDealt),
        super: act ? num(act.burst) : 0,
        boost: act ? num(act.boost) : 0,
        guard: act ? num(act.ward) : 0,
        assist: act ? num(act.assist) : 0,
      };
    }
    const id = 'm-' + now.toString(36) + '-' + Math.random().toString(36).slice(2, 6);
    return {
      id,
      at: now,
      schema: 1,
      cfg: this.cfg,
      players: this.players,
      end: {
        reason,
        winner,
        ms: Math.max(0, Math.round(num(summary.durationMs))),
        pausedMs: Math.round(this.pausedMs),
        pauses: this.pauses,
        sudden: this.sudden,
        comeback,
      },
      stats,
      answers: this.answers.slice(),
      ...(this.hpSamples.length ? { hp: this.hpSamples.slice() } : {}),
    };
  }
}

function num(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

// ---------------------------------------------------------------------
// IndexedDB 持久层：不可用时静默降级，不影响结算。
// ---------------------------------------------------------------------

function getIDB(): IDBFactory | null {
  try {
    const g = globalThis as any;
    return g && g.indexedDB ? (g.indexedDB as IDBFactory) : null;
  } catch {
    return null;
  }
}

function openLogDb(): Promise<IDBDatabase | null> {
  return new Promise(resolve => {
    let done = false;
    const finish = (db: IDBDatabase | null) => {
      if (done) return;
      done = true;
      resolve(db);
    };
    const idb = getIDB();
    if (!idb) return finish(null);
    try {
      const req = idb.open(MATCH_LOG_DB, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(MATCH_LOG_STORE)) {
          const store = db.createObjectStore(MATCH_LOG_STORE, { keyPath: 'id' });
          store.createIndex('at', 'at');
        }
      };
      req.onsuccess = () => finish(req.result);
      req.onerror = () => finish(null);
      req.onblocked = () => finish(null);
    } catch {
      finish(null);
    }
  });
}

/** 校验损坏记录；不合法返回 null，由读取方跳过。 */
export function sanitizeMatchLog(raw: unknown): MatchLog | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, any>;
  if (typeof o.id !== 'string' || !o.id) return null;
  if (typeof o.at !== 'number' || !Number.isFinite(o.at)) return null;
  if (o.schema !== 1) return null;
  if (!o.cfg || typeof o.cfg !== 'object' || typeof o.cfg.mode !== 'string') return null;
  if (!Array.isArray(o.players) || o.players.length !== 2) return null;
  for (let i = 0; i < 2; i++) {
    if (!o.players[i] || typeof o.players[i].pid !== 'string') return null;
  }
  if (!o.end || typeof o.end !== 'object' || typeof o.end.reason !== 'string') return null;
  if (!Array.isArray(o.stats) || o.stats.length !== 2) return null;
  if (!Array.isArray(o.answers)) return null;
  for (let i = 0; i < o.answers.length; i++) {
    if (!Array.isArray(o.answers[i]) || o.answers[i].length < 10) return null;
  }
  if (o.hp !== undefined && !Array.isArray(o.hp)) return null;
  return o as MatchLog;
}

/** 按时间保留最新 max 条（测试用的纯函数，实际写入由 IndexedDB 游标同样执行）。 */
export function trimMatchLogs(records: MatchLog[], max = MAX_MATCH_LOGS): MatchLog[] {
  if (records.length <= max) return records.slice();
  const sorted = records.slice().sort((a, b) => a.at - b.at);
  return sorted.slice(sorted.length - max);
}

export async function saveMatchLog(log: MatchLog): Promise<boolean> {
  const db = await openLogDb();
  if (!db) return false;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(MATCH_LOG_STORE, 'readwrite');
      const store = tx.objectStore(MATCH_LOG_STORE);
      store.put(log);
      tx.oncomplete = () => {
        // 写入成功后检查总数，滚动淘汰最旧的记录。
        try {
          const tx2 = db.transaction(MATCH_LOG_STORE, 'readwrite');
          const store2 = tx2.objectStore(MATCH_LOG_STORE);
          const countReq = store2.count();
          countReq.onsuccess = () => {
            const excess = countReq.result - MAX_MATCH_LOGS;
            if (excess <= 0) {
              db.close();
              resolve(true);
              return;
            }
            let deleted = 0;
            const index = store2.index('at');
            const cursorReq = index.openCursor();
            cursorReq.onsuccess = () => {
              const cursor = cursorReq.result;
              if (cursor && deleted < excess) {
                cursor.delete();
                deleted += 1;
                cursor.continue();
              }
            };
            tx2.oncomplete = () => { db.close(); resolve(true); };
          };
          countReq.onerror = () => { db.close(); resolve(true); };
          tx2.onerror = () => { db.close(); resolve(true); };
        } catch {
          db.close();
          resolve(true);
        }
      };
      tx.onerror = () => { db.close(); resolve(false); };
      tx.onabort = () => { db.close(); resolve(false); };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function loadMatchLogs(): Promise<MatchLog[]> {
  const db = await openLogDb();
  if (!db) return [];
  return new Promise(resolve => {
    const out: MatchLog[] = [];
    try {
      const tx = db.transaction(MATCH_LOG_STORE, 'readonly');
      const store = tx.objectStore(MATCH_LOG_STORE);
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        const valid = sanitizeMatchLog(cursor.value);
        if (valid) out.push(valid);
        cursor.continue();
      };
      tx.oncomplete = () => {
        db.close();
        out.sort((a, b) => a.at - b.at);
        resolve(out);
      };
      tx.onerror = () => { db.close(); resolve([]); };
      tx.onabort = () => { db.close(); resolve([]); };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export async function clearMatchLogs(): Promise<void> {
  const db = await openLogDb();
  if (!db) return;
  await new Promise<void>(resolve => {
    try {
      const tx = db.transaction(MATCH_LOG_STORE, 'readwrite');
      tx.objectStore(MATCH_LOG_STORE).clear();
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); resolve(); };
      tx.onabort = () => { db.close(); resolve(); };
    } catch {
      db.close();
      resolve();
    }
  });
}
