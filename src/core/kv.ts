// 极简本地键值读写：localStorage 不可用时退回内存，写失败返回 false。
const memStore: Record<string, string> = {};
const memOnly = new Set<string>();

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
  } catch {
    memOnly.add(key);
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
