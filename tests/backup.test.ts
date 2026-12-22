import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  BACKUP_AT_KEY,
  BACKUP_REMIND_DAYS,
  applyBackup,
  buildBackup,
  buildPayload,
  isAllowedBackupKey,
  needsBackupReminder,
  validateBackup,
} from '../src/core/platform/backup';
import { readKey, removeKey, writeKey } from '../src/core/platform/kv';
import { loadRoster, saveRoster } from '../src/core/platform/storage';
import { USER_KEY } from '../src/core/platform/user';

describe('档案备份与迁移（F03）', () => {
  const originalLs = (globalThis as any).localStorage;

  function installMockStorage(failOnKey?: string) {
    const data = new Map<string, string>();
    (globalThis as any).localStorage = {
      get length() { return data.size; },
      key(i: number) { return Array.from(data.keys())[i] ?? null; },
      getItem(k: string) { return data.has(k) ? data.get(k)! : null; },
      setItem(k: string, v: string) {
        if (failOnKey && k === failOnKey) throw new Error('QuotaExceededError');
        data.set(k, String(v));
      },
      removeItem(k: string) { data.delete(k); },
    };
    return data;
  }

  beforeEach(() => {
    installMockStorage();
    removeKey('wordarena.mastery.v1');
    removeKey('wordarena.forest.v1');
    removeKey('wordarena.collection.v1');
    removeKey('wordarena.lists.v1');
    removeKey('wordarena.roster.v1');
    removeKey('wordarena.preset.pet-p1');
    removeKey(USER_KEY);
    removeKey(BACKUP_AT_KEY);
  });

  afterEach(() => {
    (globalThis as any).localStorage = originalLs;
  });

  it('导出再导入后白名单键完整一致，不带出 metrics 或 trial', () => {
    writeKey('wordarena.mastery.v1', JSON.stringify({ v: 1, players: { 小明: { items: {}, days: ['2026-12-14'] } }, calib: [], sessions: [] }));
    writeKey('wordarena.forest.v1', JSON.stringify({ stars: [3, 2] }));
    writeKey('wordarena.preset.pet-p1', 'luna');
    writeKey('wordarena.metrics.v1', JSON.stringify([{ t: 1, e: 'open' }]));
    writeKey('wordarena.trial.v1', JSON.stringify({ step: 1 }));

    const file = buildBackup(1_700_000_000_000);
    expect(file.keys['wordarena.mastery.v1']).toBeTruthy();
    expect(file.keys['wordarena.forest.v1']).toBeTruthy();
    expect(file.keys['wordarena.preset.pet-p1']).toBe('luna');
    expect(file.keys['wordarena.metrics.v1']).toBeUndefined();
    expect(file.keys['wordarena.trial.v1']).toBeUndefined();

    // 换一个空浏览器环境导入
    installMockStorage();
    const checked = validateBackup(JSON.stringify(file));
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    const res = applyBackup(checked.file, 1_700_000_100_000);
    expect(res.failed).toEqual([]);
    expect(res.written).toBe(3);
    expect(readKey('wordarena.forest.v1')).toBe(JSON.stringify({ stars: [3, 2] }));
    expect(readKey('wordarena.preset.pet-p1')).toBe('luna');
  });

  it('全量备份和自动快照保留各玩家的探索新旧进度、学习观察、回信和历史', () => {
    const source = installMockStorage();
    const entries = [
      ['wordarena.forestcamp.v1.小林', '{"located":true}'],
      ['wordarena.forestcamp.v2.小明', '{"observations":{"team":{"pictures":1}}}'],
      ['wordarena.forestcamp.keepsake.v1.小林', '[]'],
      ['wordarena.forestcamp.keepsake.v2.小明', '[{"letter":"回信"}]'],
      ['wordarena.forestcamp.history.v1._guest', '[{"signalCount":3}]'],
    ];
    for (const [key, value] of entries) source.set(key, value);
    const file = buildBackup();
    const snapshot = buildPayload();
    const target = installMockStorage();
    const checked = validateBackup(JSON.stringify(file));
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    expect(applyBackup(checked.file).failed).toEqual([]);
    for (const [key, value] of entries) {
      expect(snapshot.keys[key]).toBe(value);
      expect(target.get(key)).toBe(value);
      removeKey(key);
    }
  });

  it('探索备份拒绝空玩家、未知版本、越界键名和损坏记录', () => {
    for (const suffix of ['v2.', 'v3.小明', 'history.v2.小林', 'metrics.v1.小明', 'v2.' + 'a'.repeat(65)]) {
      expect(isAllowedBackupKey('wordarena.forestcamp.' + suffix)).toBe(false);
    }
    const file = buildBackup();
    file.keys['wordarena.forestcamp.v2.小明'] = '{';
    expect(validateBackup(JSON.stringify(file)).ok).toBe(false);
  });

  it('实名玩家的换行名单可以跨设备导入', () => {
    saveRoster('小明\n小雨');
    const raw = JSON.stringify(buildBackup());
    installMockStorage();
    const checked = validateBackup(raw);
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    expect(applyBackup(checked.file).failed).toEqual([]);
    expect(loadRoster()).toEqual(['小明', '小雨']);
  });

  it('当前玩家随存档备份与恢复', () => {
    writeKey(USER_KEY, JSON.stringify({ name: '小明', guest: false, at: 1 }));
    const file = buildBackup(1_700_000_000_000);
    expect(file.keys[USER_KEY]).toBe('{"name":"小明","guest":false,"at":1}');
    installMockStorage();
    const checked = validateBackup(JSON.stringify(file));
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    const res = applyBackup(checked.file);
    expect(res.failed).toEqual([]);
    expect(readKey(USER_KEY)).toBe('{"name":"小明","guest":false,"at":1}');
  });

  it('拒绝错误版本、白名单外键、损坏 JSON 与 __proto__', () => {
    expect(validateBackup('').ok).toBe(false);
    expect(validateBackup('{not-json').ok).toBe(false);
    expect(validateBackup(JSON.stringify({ app: 'other', kind: 'backup', v: 1, exportedAt: 1, keys: {} })).ok).toBe(false);
    expect(validateBackup(JSON.stringify({ app: 'word-arena', kind: 'backup', v: 2, exportedAt: 1, keys: {} })).ok).toBe(false);
    expect(validateBackup(JSON.stringify({
      app: 'word-arena', kind: 'backup', v: 1, exportedAt: 1,
      keys: { 'wordarena.metrics.v1': '[]' },
    })).ok).toBe(false);
    expect(validateBackup(JSON.stringify({
      app: 'word-arena', kind: 'backup', v: 1, exportedAt: 1,
      keys: { 'wordarena.forest.v1': '{broken' },
    })).ok).toBe(false);
    expect(validateBackup('{"app":"word-arena","kind":"backup","v":1,"exportedAt":1,"keys":{"__proto__":"{}"}}').ok).toBe(false);
  });

  it('写入配额失败时报告失败的键，不误报成功', () => {
    installMockStorage('wordarena.forest.v1');
    const res = applyBackup({
      app: 'word-arena',
      kind: 'backup',
      v: 1,
      exportedAt: 1,
      keys: {
        'wordarena.roster.v1': '["小明"]',
        'wordarena.forest.v1': '{"stars":[3]}',
      },
    });
    expect(res.written).toBe(1);
    expect(res.failed).toEqual(['wordarena.forest.v1']);
  });

  it('有进度且超过 14 天未备份时提示小红点', () => {
    const now = 1_700_000_000_000;
    expect(needsBackupReminder(now)).toBe(false);
    writeKey('wordarena.mastery.v1', '{"v":1}');
    expect(needsBackupReminder(now)).toBe(true);
    writeKey(BACKUP_AT_KEY, String(now));
    expect(needsBackupReminder(now + 1000)).toBe(false);
    expect(needsBackupReminder(now + BACKUP_REMIND_DAYS * 86400000)).toBe(true);
    removeKey('wordarena.mastery.v1');
  });
});
