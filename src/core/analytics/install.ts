// 装机标识与匿名玩家 ID：只存在本机，用于合并多份导出时去重和区分家庭。
import { readKey, writeKey } from '../platform/kv';

export const INSTALL_KEY = 'wordarena.install.v1';

export interface InstallInfo {
  id: string; // 8 位随机串，与玩家名字无关
  salt: string; // 本机加盐，用于把档案名哈希成 pid
  at: number;
}

function randChars(len: number): string {
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789';
  let out = '';
  const cryptoObj = (globalThis as any).crypto;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const buf = new Uint8Array(len);
    cryptoObj.getRandomValues(buf);
    for (let i = 0; i < len; i++) out += alphabet[buf[i] % alphabet.length];
    return out;
  }
  for (let i = 0; i < len; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

function validInfo(raw: unknown): InstallInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== 'string' || !o.id) return null;
  if (typeof o.salt !== 'string' || !o.salt) return null;
  return {
    id: o.id.slice(0, 8),
    salt: o.salt,
    at: typeof o.at === 'number' && Number.isFinite(o.at) ? o.at : 0,
  };
}

export function ensureInstall(now = Date.now()): InstallInfo {
  const raw = readKey(INSTALL_KEY);
  if (raw) {
    try {
      const parsed = validInfo(JSON.parse(raw));
      if (parsed) return parsed;
    } catch {
      // 损坏后重新生成
    }
  }
  const info: InstallInfo = { id: randChars(8), salt: randChars(16), at: now };
  try {
    writeKey(INSTALL_KEY, JSON.stringify(info));
  } catch {
    // 写入失败静默，内存里仍可继续使用
  }
  return info;
}

function fnv1a(text: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** 稳定短哈希：用于自建词表/题包 id 去标识化，跨设备结果一致。 */
export function hashString(text: string): string {
  const a = fnv1a(text, 0x811c9dc5).toString(16);
  const b = fnv1a(text + '#2', 0x9e3779b9).toString(16);
  return (a + b).slice(0, 12);
}

/** 匿名玩家 ID：本机加盐后不可逆，同名同机稳定，跨机器不同。 */
export function pidForName(name: string, install: InstallInfo = ensureInstall()): string {
  const norm = name.trim().toLowerCase();
  return 'p' + hashString(install.salt + '\u0000' + norm);
}
