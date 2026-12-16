// 极简本地键值读写：localStorage 不可用时退回内存，写失败返回 false。
import { reportError } from './error-report';
const memStore: Record<string, string> = {};
const memOnly = new Set<string>();
let reportingWriteError = false;

export function readKey(key: string): string | null {
  if (memOnly.has(key)) return Object.prototype.hasOwnProperty.call(memStore, key) ? memStore[key] : null;
  try {
    const ls = (globalThis as any).localStorage;
    if (ls && typeof ls.getItem === 'function') return ls.getItem(key);
  } catch {
    return Object.prototype.hasOwnProperty.call(memStore, key) ? memStore[key] : null;
  }
  return Object.prototype.hasOwnProperty.call(memStore, key) ? memStore[key] : null;
}

export function writeKey(key: string, value: string): boolean {
  memStore[key] = value;
  try {
    const ls = (globalThis as any).localStorage;
    if (ls && typeof ls.setItem === 'function') {
      ls.setItem(key, value);
      memOnly.delete(key);
      return true;
    }
    memOnly.add(key);
    return false;
  } catch (err) {
    memOnly.add(key);
    if (!reportingWriteError && key !== 'wordarena.metrics.v1') {
      reportingWriteError = true;
      try {
        reportError('storage', '写入失败 ' + key + ': ' + err);
      } finally {
        reportingWriteError = false;
      }
    }
    return false;
  }
}

export function removeKey(key: string): void {
  delete memStore[key];
  memOnly.delete(key);
  try {
    const ls = (globalThis as any).localStorage;
    if (ls && typeof ls.removeItem === 'function') ls.removeItem(key);
  } catch {
    // ignore
  }
}

export function listKeys(prefix: string): string[] {
  const out = new Set<string>();
  const memKeys = Object.keys(memStore);
  for (let i = 0; i < memKeys.length; i++) {
    if (memKeys[i].indexOf(prefix) === 0) out.add(memKeys[i]);
  }
  try {
    const ls = (globalThis as any).localStorage;
    if (ls && typeof ls.length === 'number' && typeof ls.key === 'function') {
      for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i);
        if (typeof k === 'string' && k.indexOf(prefix) === 0) out.add(k);
      }
    }
  } catch {
    // ignore
  }
  return Array.from(out).sort();
}
