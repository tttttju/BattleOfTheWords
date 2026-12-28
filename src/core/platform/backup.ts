import { rosterNames } from '../battle/roster';
import { listKeys, readKey, writeKey } from './kv';
import { track } from '../analytics/metrics';
import { parseSettings } from './storage';
import { USER_KEY } from './user';

export const BACKUP_AT_KEY = 'wordarena.backup-at.v1';
export const BACKUP_REMIND_DAYS = 14;
const MAX_BACKUP_BYTES = 4_500_000;

export const BACKUP_WHITELIST: readonly string[] = [
  'wordarena.settings.v1',
  'wordarena.lists.v1',
  'wordarena.choicepacks.v1',
  'wordarena.mastery.v1',
  'wordarena.matches.v1',
  'wordarena.missed.v1',
  'wordarena.collection.v1',
  'wordarena.unlocks.v1',
  'wordarena.forest.v1',
  'wordarena.guide.v1',
  'wordarena.roster.v1',
  'wordarena.playtime.v1',
  'wordarena.daily.v1',
  'wordarena.audio.v1',
  'wordarena.last-game.v1',
  'wordarena.sparkrun.v1',
  USER_KEY,
];

const PRESET_PREFIX = 'wordarena.preset.';
// 裁剪掉探索玩法的版本也要能原样转存，不依赖关卡代码。
const CAMP_PREFIX = 'wordarena.forestcamp.';
const CAMP_KEY = /^wordarena\.forestcamp\.(?:(?:keepsake\.)?v[12]|history\.v1)\.[^\r\n]{1,64}$/;
const WHITELIST_SET = new Set<string>(BACKUP_WHITELIST);
const FORBIDDEN_KEYS = new Set<string>(['__proto__', 'constructor', 'prototype']);

export interface BackupFile {
  app: 'word-arena';
  kind: 'backup';
  v: 1;
  exportedAt: number;
  keys: Record<string, string>;
}

export type BackupValidation =
  | { ok: true; file: BackupFile }
  | { ok: false; reason: string };

export function isAllowedBackupKey(key: string): boolean {
  if (FORBIDDEN_KEYS.has(key)) return false;
  if (WHITELIST_SET.has(key) || CAMP_KEY.test(key)) return true;
  if (key.indexOf(PRESET_PREFIX) === 0 && key.length > PRESET_PREFIX.length && key.length <= 64) {
    return /^[a-z0-9._-]+$/i.test(key.slice(PRESET_PREFIX.length));
  }
  return false;
}

/** 只收集白名单数据，不写「上次存档」时间、不打点；自动快照与手动导出共用。 */
export function buildPayload(now = Date.now()): BackupFile {
  const keys: Record<string, string> = {};
  for (let i = 0; i < BACKUP_WHITELIST.length; i++) {
    const k = BACKUP_WHITELIST[i];
    const val = readKey(k);
    if (val !== null) keys[k] = val;
  }
  for (const k of [...listKeys(PRESET_PREFIX), ...listKeys(CAMP_PREFIX)]) {
    if (!isAllowedBackupKey(k)) continue;
    const val = readKey(k);
    if (val !== null) keys[k] = val;
  }
  return {
    app: 'word-arena',
    kind: 'backup',
    v: 1,
    exportedAt: now,
    keys,
  };
}

/** 用户主动导出：生成存档并记录「上次存档」时间。 */
export function buildBackup(now = Date.now()): BackupFile {
  const file = buildPayload(now);
  writeKey(BACKUP_AT_KEY, String(now));
  track({ e: 'backup', dir: 'out' }, now);
  return file;
}

export function validateBackup(raw: string): BackupValidation {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { ok: false, reason: '存档内容为空' };
  }
  if (raw.length > MAX_BACKUP_BYTES) {
    return { ok: false, reason: '存档体积超过本机存储上限' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, reason: '不是有效的 JSON 存档文件' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: '存档格式不正确' };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.app !== 'word-arena' || obj.kind !== 'backup' || obj.v !== 1) {
    return { ok: false, reason: '不是星火学院支持的存档版本' };
  }
  if (typeof obj.exportedAt !== 'number' || !Number.isFinite(obj.exportedAt)) {
    return { ok: false, reason: '缺少有效的导出时间' };
  }
  const rawKeys = obj.keys;
  if (!rawKeys || typeof rawKeys !== 'object' || Array.isArray(rawKeys)) {
    return { ok: false, reason: '存档缺少数据区' };
  }
  // 防止 JSON 中显式出现 __proto__
  if (/"__proto__"\s*:/.test(raw)) {
    return { ok: false, reason: '存档包含非法键名' };
  }

  const cleanKeys: Record<string, string> = {};
  const entries = Object.keys(rawKeys as Record<string, unknown>);
  let totalChars = 0;
  for (let i = 0; i < entries.length; i++) {
    const k = entries[i];
    if (!isAllowedBackupKey(k)) {
      return { ok: false, reason: '存档包含不支持的字段：' + k };
    }
    const v = (rawKeys as Record<string, unknown>)[k];
    if (typeof v !== 'string') {
      return { ok: false, reason: '字段内容损坏：' + k };
    }
    totalChars += k.length + v.length;
    if (k.indexOf(PRESET_PREFIX) === 0) {
      if (v.length > 64 || /[\r\n]/.test(v)) {
        return { ok: false, reason: '预设字段格式有误：' + k };
      }
    } else if (k === 'wordarena.roster.v1') {
      // saveRoster 按行保存纯文本，空名单也是有效存档。
      if (rosterNames(v).join('\n') !== v) return { ok: false, reason: '玩家名单格式有误' };
    } else {
      try {
        JSON.parse(v);
      } catch {
        return { ok: false, reason: '字段 JSON 损坏：' + k };
      }
      if (k === 'wordarena.settings.v1') {
        try {
          parseSettings(v);
        } catch {
          return { ok: false, reason: '设置数据无法解析' };
        }
      }
    }
    cleanKeys[k] = v;
  }

  if (totalChars > MAX_BACKUP_BYTES) {
    return { ok: false, reason: '存档数据过大，无法写入本机浏览器' };
  }

  return {
    ok: true,
    file: {
      app: 'word-arena',
      kind: 'backup',
      v: 1,
      exportedAt: obj.exportedAt,
      keys: cleanKeys,
    },
  };
}

export function applyBackup(file: BackupFile, now = Date.now()): { written: number; failed: string[] } {
  const keys = Object.keys(file.keys);
  let written = 0;
  const failed: string[] = [];
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (!isAllowedBackupKey(k)) {
      failed.push(k);
      continue;
    }
    const ok = writeKey(k, file.keys[k]);
    if (ok) written++;
    else failed.push(k);
  }
  if (!failed.length) {
    writeKey(BACKUP_AT_KEY, String(now));
    track({ e: 'backup', dir: 'in' }, now);
  }
  return { written, failed };
}

export function lastBackupAt(): number | null {
  const raw = readKey(BACKUP_AT_KEY);
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function hasLearningProgress(): boolean {
  return Boolean(
    readKey('wordarena.mastery.v1') ||
    readKey('wordarena.collection.v1') ||
    readKey('wordarena.forest.v1') ||
    readKey('wordarena.lists.v1'),
  );
}

export function needsBackupReminder(now = Date.now()): boolean {
  if (!hasLearningProgress()) return false;
  const last = lastBackupAt();
  if (!last) return true;
  return now - last >= BACKUP_REMIND_DAYS * 86400000;
}

export type PersistState = 'granted' | 'denied' | 'unsupported';

export async function requestPersist(): Promise<PersistState> {
  try {
    const nav = (globalThis as any).navigator;
    if (!nav || !nav.storage || typeof nav.storage.persist !== 'function') {
      return 'unsupported';
    }
    const ok = await nav.storage.persist();
    return ok ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}

export async function checkPersisted(): Promise<PersistState> {
  try {
    const nav = (globalThis as any).navigator;
    if (!nav || !nav.storage || typeof nav.storage.persisted !== 'function') {
      return 'unsupported';
    }
    const ok = await nav.storage.persisted();
    return ok ? 'granted' : 'denied';
  } catch {
    return 'unsupported';
  }
}

export function backupFileName(now = Date.now()): string {
  const d = new Date(now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `星火学院-存档-${y}${m}${day}.json`;
}
