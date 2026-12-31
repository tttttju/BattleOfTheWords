import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BACKUP_AT_KEY } from '../src/core/platform/backup';
import { readKey, removeKey, writeKey } from '../src/core/platform/kv';
import {
  SNAPSHOT_AUTO_KEY,
  SNAPSHOT_MARK_KEY,
  SNAPSHOT_MIN_GAP_MS,
  choosePruneIds,
  createMemoryDriver,
  formatSnapshotSize,
  getSnapshot,
  listSnapshotMetas,
  maybeAutoSnapshot,
  restoreSnapshot,
  saveSnapshot,
  setAutoSnapshotEnabled,
  snapshotHash,
  useSnapshotDriver,
  type SnapshotMeta,
} from '../src/core/platform/snapshots';

describe('自动存档快照', () => {
  const originalLs = (globalThis as any).localStorage;

  function installMockStorage() {
    const data = new Map<string, string>();
    (globalThis as any).localStorage = {
      get length() { return data.size; },
      key(i: number) { return Array.from(data.keys())[i] ?? null; },
      getItem(k: string) { return data.has(k) ? data.get(k)! : null; },
      setItem(k: string, v: string) { data.set(k, String(v)); },
      removeItem(k: string) { data.delete(k); },
    };
    return data;
  }

  beforeEach(() => {
    installMockStorage();
    useSnapshotDriver(createMemoryDriver());
    removeKey(SNAPSHOT_AUTO_KEY);
    removeKey(SNAPSHOT_MARK_KEY);
    removeKey(BACKUP_AT_KEY);
    removeKey('wordarena.mastery.v1');
    removeKey('wordarena.forest.v1');
    removeKey('wordarena.lists.v1');
    removeKey('wordarena.collection.v1');
  });

  afterEach(() => {
    useSnapshotDriver(null);
    (globalThis as any).localStorage = originalLs;
  });

  it('内容哈希与键顺序无关，内容变化才变', () => {
    const a = snapshotHash({ 'wordarena.mastery.v1': '{"v":1}', 'wordarena.forest.v1': '{"s":1}' });
    expect(snapshotHash({ 'wordarena.forest.v1': '{"s":1}', 'wordarena.mastery.v1': '{"v":1}' })).toBe(a);
    expect(snapshotHash({ 'wordarena.mastery.v1': '{"v":2}', 'wordarena.forest.v1': '{"s":1}' })).not.toBe(a);
  });

  it('保留最近 7 天各一份，再往前每周一份', () => {
    const day = 86400000;
    const base = new Date(2026, 11, 15, 20, 0, 0).getTime();
    const metas: SnapshotMeta[] = [];
    for (let d = 0; d < 10; d++) {
      for (let i = 0; i < 2; i++) {
        metas.push({
          id: 'd' + d + 'h' + (i === 0 ? 9 : 20),
          at: base - d * day - (1 - i) * 3600000,
          hash: '',
          bytes: 10,
          auto: true,
        });
      }
    }
    const doomed = choosePruneIds(metas);
    const kept = metas.filter((m) => doomed.indexOf(m.id) < 0);

    // 最近 7 天各留最新一份：共 7 份
    expect(kept.length).toBe(9);
    expect(doomed).not.toContain('d0h20');
    expect(doomed).toContain('d0h9');
    expect(doomed).not.toContain('d6h20');
    // 更早的只按周留：同一周内更早的副本被清掉
    expect(doomed).toContain('d7h9');
    expect(doomed).not.toContain('d7h20');
    expect(doomed).toContain('d8h9');
    expect(doomed).toContain('d8h20');
    expect(doomed).not.toContain('d9h20');
  });

  it('节流、去重与变化后新增，都不写「上次存档」时间', async () => {
    writeKey('wordarena.mastery.v1', '{"v":1}');
    const t0 = 1_700_000_000_000;

    const first = await saveSnapshot({ auto: true, now: t0 });
    expect(first.status).toBe('saved');
    expect(readKey(BACKUP_AT_KEY)).toBe(null);
    expect((await listSnapshotMetas()).length).toBe(1);

    expect((await saveSnapshot({ auto: true, now: t0 + 60_000 })).status).toBe('throttled');

    const same = await saveSnapshot({ auto: true, now: t0 + SNAPSHOT_MIN_GAP_MS });
    expect(same.status).toBe('unchanged');
    expect((await listSnapshotMetas()).length).toBe(1);

    writeKey('wordarena.mastery.v1', '{"v":2}');
    expect((await saveSnapshot({ auto: true, now: t0 + 86400000 })).status).toBe('saved');
    expect((await listSnapshotMetas()).length).toBe(2);
  });

  it('启动与家长中心同时触发也只落一份', async () => {
    writeKey('wordarena.mastery.v1', '{"v":1}');
    const t0 = 1_700_000_000_000;
    await Promise.all([
      saveSnapshot({ auto: true, now: t0 }),
      saveSnapshot({ auto: true, now: t0 }),
    ]);
    expect((await listSnapshotMetas()).length).toBe(1);
  });

  it('快照只含白名单数据，恢复后回到存档时的进度', async () => {
    writeKey('wordarena.mastery.v1', '{"v":1}');
    writeKey('wordarena.metrics.v1', '[{"e":"open"}]');
    const saved = await saveSnapshot({ auto: false, force: true, now: 1_700_000_000_000 });
    expect(saved.status).toBe('saved');
    if (saved.status !== 'saved') return;

    const rec = await getSnapshot(saved.id);
    expect(rec).toBeTruthy();
    expect(rec!.keys['wordarena.mastery.v1']).toBe('{"v":1}');
    expect(rec!.keys['wordarena.metrics.v1']).toBeUndefined();

    writeKey('wordarena.mastery.v1', '{"v":9}');
    const res = await restoreSnapshot(saved.id);
    expect(res).toBeTruthy();
    expect(res!.failed).toEqual([]);
    expect(res!.written).toBeGreaterThan(0);
    expect(readKey('wordarena.mastery.v1')).toBe('{"v":1}');
  });

  it('没有进度不存档，关闭开关后不存档', async () => {
    expect((await maybeAutoSnapshot()).status).toBe('empty');

    writeKey('wordarena.mastery.v1', '{"v":1}');
    setAutoSnapshotEnabled(false);
    expect((await maybeAutoSnapshot()).status).toBe('off');
    expect((await listSnapshotMetas()).length).toBe(0);

    setAutoSnapshotEnabled(true);
    expect((await maybeAutoSnapshot()).status).toBe('saved');
    expect((await listSnapshotMetas()).length).toBe(1);
  });

  it('存档体积按字符数给出可读单位', () => {
    expect(formatSnapshotSize(0)).toBe('—');
    expect(formatSnapshotSize(120)).toBe('不足 1 KB');
    expect(formatSnapshotSize(4096)).toBe('4 KB');
  });
});