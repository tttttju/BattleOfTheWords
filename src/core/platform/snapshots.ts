// 自动存档：把白名单数据滚动快照进 IndexedDB，按天/周保留，内容不变不重复写。
// 不写「上次存档」时间、不打点，避免和用户主动导出混在一起。
import {
  applyBackup,
  buildPayload,
  hasLearningProgress,
  type BackupFile,
} from './backup';
import { readKey, writeKey } from './kv';

const DB_NAME = 'wordarena.snapshots.v1';
const STORE_NAME = 'items';
/** 自动存档开关：'0' 关闭，其余开启。 */
export const SNAPSHOT_AUTO_KEY = 'wordarena.snapshot-auto.v1';
/** 上次尝试自动存档的时间，用于节流（不属于正式档案）。 */
export const SNAPSHOT_MARK_KEY = 'wordarena.snapshot-mark.v1';

/** 两次自动存档之间至少间隔 5 分钟；内容没变时不会真的写入。 */
export const SNAPSHOT_MIN_GAP_MS = 5 * 60 * 1000;
export const SNAPSHOT_KEEP_DAYS = 7;
export const SNAPSHOT_KEEP_WEEKS = 8;
export const SNAPSHOT_MAX = 24;

export interface SnapshotRecord {
  id: string;
  at: number;
  hash: string;
  /** 数据区字符数，用于界面上估算体积。 */
  bytes: number;
  auto: boolean;
  keys: Record<string, string>;
}

export type SnapshotMeta = Pick<SnapshotRecord, 'id' | 'at' | 'hash' | 'bytes' | 'auto'>;

export interface SnapshotDriver {
  all(): Promise<SnapshotRecord[]>;
  get(id: string): Promise<SnapshotRecord | null>;
  put(record: SnapshotRecord): Promise<void>;
  remove(id: string): Promise<void>;
}

export type SaveSnapshotResult =
  | { status: 'saved'; id: string; pruned: number; bytes: number }
  | { status: 'unchanged'; id: string }
  | { status: 'throttled' }
  | { status: 'failed' };

export type AutoSnapshotResult =
  | SaveSnapshotResult
  | { status: 'off' }
  | { status: 'empty' };

function pad2(n: number): string {
  return n < 10 ? '0' + n : String(n);
}

function dayKey(ts: number): string {
  const d = new Date(ts);
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

/** 以周一为起点归周，避免跨年周数计算。 */
function weekKey(ts: number): string {
  const d = new Date(ts);
  const offset = (d.getDay() + 6) % 7;
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset);
  return monday.getFullYear() + '-' + pad2(monday.getMonth() + 1) + '-' + pad2(monday.getDate());
}

/** 稳定哈希：键排序后做 FNV-1a，用来跳过内容完全相同的快照。 */
export function snapshotHash(keys: Record<string, string>): string {
  const names = Object.keys(keys).sort();
  let h = 0x811c9dc5;
  for (let i = 0; i < names.length; i++) {
    const text = names[i] + '\u0000' + keys[names[i]] + '\u0001';
    for (let j = 0; j < text.length; j++) {
      h ^= text.charCodeAt(j);
      h = Math.imul(h, 16777619) >>> 0;
    }
  }
  return ('0000000' + h.toString(16)).slice(-8);
}

function payloadBytes(keys: Record<string, string>): number {
  try {
    return JSON.stringify(keys).length;
  } catch {
    return 0;
  }
}

/** 保留策略：最近 7 个有快照的日期各留最新一份，再往前每个自然周留最新一份。 */
export function choosePruneIds(metas: SnapshotMeta[]): string[] {
  const sorted = metas.slice().sort((a, b) => b.at - a.at);
  if (!sorted.length) return [];
  const keep: Record<string, boolean> = {};
  const days: Record<string, boolean> = {};
  let dayCount = 0;
  for (let i = 0; i < sorted.length; i++) {
    const key = dayKey(sorted[i].at);
    if (days[key]) continue;
    if (dayCount >= SNAPSHOT_KEEP_DAYS) break;
    days[key] = true;
    dayCount++;
    keep[sorted[i].id] = true;
  }
  const weeks: Record<string, boolean> = {};
  let weekCount = 0;
  for (let i = 0; i < sorted.length; i++) {
    const row = sorted[i];
    if (keep[row.id]) continue;
    // 7 天窗口内同一天更早的副本不必再按周留一份。
    if (days[dayKey(row.at)]) continue;
    const key = weekKey(row.at);
    if (weeks[key]) continue;
    if (weekCount >= SNAPSHOT_KEEP_WEEKS) break;
    weeks[key] = true;
    weekCount++;
    keep[row.id] = true;
  }
  const doomed: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    if (!keep[sorted[i].id]) doomed.push(sorted[i].id);
  }
  // 兜底：即使保留策略异常，也不超过硬上限。
  const keptCount = sorted.length - doomed.length;
  if (keptCount > SNAPSHOT_MAX) {
    const extra = keptCount - SNAPSHOT_MAX;
    for (let i = 0; i < extra; i++) {
      const id = sorted[sorted.length - 1 - i].id;
      if (keep[id]) {
        delete keep[id];
        doomed.push(id);
      }
    }
  }
  return doomed;
}

// ---------------- 驱动：IndexedDB 优先，不可用时退回内存（仅本次会话） ----------------

export function createMemoryDriver(): SnapshotDriver {
  const map: Record<string, SnapshotRecord> = {};
  return {
    all() {
      const out: SnapshotRecord[] = [];
      const names = Object.keys(map);
      for (let i = 0; i < names.length; i++) out.push(map[names[i]]);
      return Promise.resolve(out);
    },
    get(id: string) {
      return Promise.resolve(map[id] || null);
    },
    put(record: SnapshotRecord) {
      map[record.id] = record;
      return Promise.resolve();
    },
    remove(id: string) {
      delete map[id];
      return Promise.resolve();
    },
  };
}

function openDb(): Promise<IDBDatabase | null> {
  const g = globalThis as any;
  if (!g || !g.indexedDB || typeof g.indexedDB.open !== 'function') {
    return Promise.resolve(null);
  }
  return new Promise(function (resolve) {
    let settled = false;
    const done = (db: IDBDatabase | null) => {
      if (settled) return;
      settled = true;
      resolve(db);
    };
    try {
      const req = g.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = function () {
        done(req.result);
      };
      req.onerror = function () {
        done(null);
      };
      req.onblocked = function () {
        done(null);
      };
    } catch {
      done(null);
    }
  });
}

function normalize(raw: any): SnapshotRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.id !== 'string' || typeof raw.at !== 'number') return null;
  if (!raw.keys || typeof raw.keys !== 'object' || Array.isArray(raw.keys)) return null;
  return {
    id: raw.id,
    at: raw.at,
    hash: typeof raw.hash === 'string' ? raw.hash : '',
    bytes: typeof raw.bytes === 'number' ? raw.bytes : 0,
    auto: raw.auto !== false,
    keys: raw.keys as Record<string, string>,
  };
}

function createIdbDriver(db: IDBDatabase): SnapshotDriver {
  return {
    all() {
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const req = tx.objectStore(STORE_NAME).getAll();
          req.onsuccess = function () {
            const rows = Array.isArray(req.result) ? req.result : [];
            const out: SnapshotRecord[] = [];
            for (let i = 0; i < rows.length; i++) {
              const rec = normalize(rows[i]);
              if (rec) out.push(rec);
            }
            resolve(out);
          };
          req.onerror = function () {
            resolve([]);
          };
        } catch {
          resolve([]);
        }
      });
    },
    get(id: string) {
      return new Promise(function (resolve) {
        try {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const req = tx.objectStore(STORE_NAME).get(id);
          req.onsuccess = function () {
            resolve(normalize(req.result));
          };
          req.onerror = function () {
            resolve(null);
          };
        } catch {
          resolve(null);
        }
      });
    },
    put(record: SnapshotRecord) {
      return new Promise<void>(function (resolve) {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put(record);
          tx.oncomplete = function () {
            resolve();
          };
          tx.onerror = function () {
            resolve();
          };
          tx.onabort = function () {
            resolve();
          };
        } catch {
          resolve();
        }
      });
    },
    remove(id: string) {
      return new Promise<void>(function (resolve) {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).delete(id);
          tx.oncomplete = function () {
            resolve();
          };
          tx.onerror = function () {
            resolve();
          };
          tx.onabort = function () {
            resolve();
          };
        } catch {
          resolve();
        }
      });
    },
  };
}

let driver: SnapshotDriver | null = null;
let driverPromise: Promise<SnapshotDriver> | null = null;
let persistent = false;

async function getDriver(): Promise<SnapshotDriver> {
  if (driver) return driver;
  if (!driverPromise) {
    driverPromise = openDb().then(function (db) {
      driver = db ? createIdbDriver(db) : createMemoryDriver();
      persistent = Boolean(db);
      return driver;
    });
  }
  return driverPromise;
}

/** 测试或特殊环境注入驱动；传 null 恢复自动探测。 */
export function useSnapshotDriver(next: SnapshotDriver | null): void {
  driver = next;
  driverPromise = next ? Promise.resolve(next) : null;
  persistent = next ? true : false;
}

/** 快照是否写入 IndexedDB（false 表示只在本次会话内存里，刷新即失）。 */
export function isSnapshotPersistent(): boolean {
  return persistent;
}

// ---------------- 开关与节流标记 ----------------

export function autoSnapshotEnabled(): boolean {
  return readKey(SNAPSHOT_AUTO_KEY) !== '0';
}

export function setAutoSnapshotEnabled(on: boolean): void {
  writeKey(SNAPSHOT_AUTO_KEY, on ? '1' : '0');
}

function markAt(): number {
  const raw = readKey(SNAPSHOT_MARK_KEY);
  if (!raw) return 0;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function writeMark(now: number): void {
  writeKey(SNAPSHOT_MARK_KEY, String(now));
}

// ---------------- 对外接口 ----------------

export async function listSnapshotMetas(): Promise<SnapshotMeta[]> {
  try {
    const rows = await (await getDriver()).all();
    const metas: SnapshotMeta[] = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      metas.push({ id: row.id, at: row.at, hash: row.hash, bytes: row.bytes, auto: row.auto });
    }
    metas.sort((a, b) => b.at - a.at);
    return metas;
  } catch {
    return [];
  }
}

let saveChain: Promise<void> = Promise.resolve();

/** 串行执行，避免启动与家长中心同时触发时重复落盘（Hash 去重需要看到前一次结果）。 */
export function saveSnapshot(options: { auto?: boolean; now?: number; force?: boolean } = {}): Promise<SaveSnapshotResult> {
  const run = () => writeSnapshot(options);
  const next = saveChain.then(run, run);
  saveChain = next.then(function () {}, function () {});
  return next;
}

async function writeSnapshot(options: { auto?: boolean; now?: number; force?: boolean }): Promise<SaveSnapshotResult> {
  const now = typeof options.now === 'number' ? options.now : Date.now();
  const auto = options.auto !== false;
  const force = Boolean(options.force);
  try {
    const store = await getDriver();
    const before = await store.all();
    const sorted = before.slice().sort((a, b) => b.at - a.at);
    const latest = sorted.length ? sorted[0] : null;

    if (auto && !force) {
      const last = markAt();
      if (last && now - last >= 0 && now - last < SNAPSHOT_MIN_GAP_MS) {
        return { status: 'throttled' };
      }
    }

    const payload: BackupFile = buildPayload(now);
    const hash = snapshotHash(payload.keys);
    const bytes = payloadBytes(payload.keys);

    if (auto && !force && latest && latest.hash === hash) {
      writeMark(now);
      return { status: 'unchanged', id: latest.id };
    }

    const record: SnapshotRecord = {
      id: 's-' + now.toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      at: now,
      hash,
      bytes,
      auto,
      keys: payload.keys,
    };
    await store.put(record);

    const metas: SnapshotMeta[] = [];
    for (let i = 0; i < sorted.length; i++) {
      metas.push({ id: sorted[i].id, at: sorted[i].at, hash: sorted[i].hash, bytes: sorted[i].bytes, auto: sorted[i].auto });
    }
    metas.push({ id: record.id, at: record.at, hash: record.hash, bytes: record.bytes, auto: record.auto });
    const doomed = choosePruneIds(metas);
    for (let i = 0; i < doomed.length; i++) {
      if (doomed[i] !== record.id) await store.remove(doomed[i]);
    }

    writeMark(now);
    return { status: 'saved', id: record.id, pruned: doomed.length, bytes };
  } catch {
    return { status: 'failed' };
  }
}

/** 自动存档入口：关闭、没进度、过于频繁时都安静跳过。 */
export async function maybeAutoSnapshot(): Promise<AutoSnapshotResult> {
  if (!autoSnapshotEnabled()) return { status: 'off' };
  if (!hasLearningProgress()) return { status: 'empty' };
  return saveSnapshot({ auto: true });
}

export async function getSnapshot(id: string): Promise<SnapshotRecord | null> {
  try {
    return await (await getDriver()).get(id);
  } catch {
    return null;
  }
}

export async function removeSnapshot(id: string): Promise<void> {
  try {
    await (await getDriver()).remove(id);
  } catch {
    // 清理失败不影响使用，交由下次保留策略重试
  }
}

export async function restoreSnapshot(id: string): Promise<{ written: number; failed: string[] } | null> {
  const rec = await getSnapshot(id);
  if (!rec) return null;
  const file: BackupFile = {
    app: 'word-arena',
    kind: 'backup',
    v: 1,
    exportedAt: rec.at,
    keys: rec.keys,
  };
  return applyBackup(file);
}

export function formatSnapshotSize(bytes: number): string {
  if (!bytes || bytes < 0) return '—';
  if (bytes < 1024) return bytes + ' 字';
  return Math.max(1, Math.round(bytes / 1024)) + ' KB';
}