import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readKey, removeKey } from '../src/core/platform/kv';
import { USER_KEY, loadCurrentUser, saveCurrentUser, userLabel, userProfileName } from '../src/core/platform/user';

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    getItem(key: string) {
      return m.has(key) ? m.get(key)! : null;
    },
    setItem(key: string, value: string) {
      m.set(String(key), String(value));
    },
    removeItem(key: string) {
      m.delete(key);
    },
    clear() {
      m.clear();
    },
    key(i: number) {
      return Array.from(m.keys())[i] || null;
    },
    get length() {
      return m.size;
    },
  } as Storage;
}

describe('启动玩家选择', () => {
  beforeEach(() => {
    (globalThis as any).localStorage = memoryStorage();
    removeKey(USER_KEY);
  });

  afterEach(() => {
    delete (globalThis as any).localStorage;
  });

  it('未选择或存档损坏时需要重新选择', () => {
    expect(loadCurrentUser()).toBeNull();
    (globalThis as any).localStorage.setItem(USER_KEY, '{broken');
    expect(loadCurrentUser()).toBeNull();
    (globalThis as any).localStorage.setItem(USER_KEY, JSON.stringify({ name: '   ', guest: false, at: 1 }));
    expect(loadCurrentUser()).toBeNull();
    (globalThis as any).localStorage.setItem(USER_KEY, JSON.stringify({ name: '小明', guest: 'yes', at: 1 }));
    expect(loadCurrentUser()).toBeNull();
  });

  it('保存名字时清理空白并限制 8 字，重新读取一致', () => {
    const saved = saveCurrentUser('  一二三四五六七八九十  ', false, 1234);
    expect(saved).toEqual({ name: '一二三四五六七八', guest: false, at: 1234 });
    if (!saved) return;
    expect(loadCurrentUser()).toEqual(saved);
    expect(userLabel(saved)).toBe('一二三四五六七八');
    expect(userProfileName(saved)).toBe('一二三四五六七八');
    expect(JSON.parse(readKey(USER_KEY)!)).toEqual(saved);
  });

  it('游客允许直接开始，沿用匿名共用档案', () => {
    const guest = saveCurrentUser('', true, 5678);
    expect(guest).toEqual({ name: '', guest: true, at: 5678 });
    if (!guest) return;
    expect(loadCurrentUser()).toEqual(guest);
    expect(userLabel(guest)).toBe('游客');
    expect(userProfileName(guest)).toBe('');
    expect(saveCurrentUser('   ', false)).toBeNull();
  });
});
