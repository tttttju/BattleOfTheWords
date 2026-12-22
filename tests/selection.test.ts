import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/core/rng';
import {
  UNKNOWN_CHOICE_ACCURACY,
  UNKNOWN_WORD_ACCURACY,
  averageLevel,
  boxAccuracy,
  defaultAccuracy,
  fairTargets,
  pickByTarget,
  predictItem,
  type SelectableItem,
} from '../src/core/questions/selection';
import type { ItemSelector } from '../src/core/types';

function selector(values: Record<string, number>, target?: number): ItemSelector {
  return {
    predict(key: string) {
      return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : undefined;
    },
    isDue() {
      return false;
    },
    ...(target !== undefined ? { target } : {}),
  };
}

function drawMany(
  items: SelectableItem[],
  sel: ItemSelector,
  count: number,
  seed: number,
): { avg: number; keys: string[] } {
  const rng = mulberry32(seed);
  const asked = new Map<string, number>();
  const keys: string[] = [];
  for (let i = 0; i < count; i++) {
    const picked = pickByTarget(items, sel, sel.target!, rng, asked, item => item.key, item => item);
    if (!picked) break;
    keys.push(picked.key);
    asked.set(picked.key, (asked.get(picked.key) || 0) + 1);
  }
  const avg = keys.reduce((sum, key) => sum + predictItem(sel, items.find(item => item.key === key)!), 0) / Math.max(1, keys.length);
  return { avg, keys };
}

describe('公平出题计算', () => {
  it('没记录时使用初始预计答对概率', () => {
    expect(defaultAccuracy({ key: 'w:a', kind: 'word' })).toBe(UNKNOWN_WORD_ACCURACY);
    expect(defaultAccuracy({ key: 'c:a', kind: 'choice', difficulty: 'basic' })).toBe(UNKNOWN_CHOICE_ACCURACY.basic);
    expect(defaultAccuracy({ key: 'c:b', kind: 'choice', difficulty: 'intermediate' })).toBe(UNKNOWN_CHOICE_ACCURACY.intermediate);
    expect(defaultAccuracy({ key: 'c:c', kind: 'choice', difficulty: 'challenge' })).toBe(UNKNOWN_CHOICE_ACCURACY.challenge);
    expect(boxAccuracy(0)).toBe(0.6);
    expect(boxAccuracy(5)).toBe(0.96);
  });

  it('有档案时按档位预测，水平取平均', () => {
    const sel = selector({ 'w:a': 0.9, 'w:b': 0.7 });
    const items: SelectableItem[] = [{ key: 'w:a', kind: 'word' }, { key: 'w:b', kind: 'word' }, { key: 'w:c', kind: 'word' }];
    expect(predictItem(sel, items[0])).toBe(0.9);
    expect(predictItem(sel, items[1])).toBe(0.7);
    expect(predictItem(sel, items[2])).toBe(UNKNOWN_WORD_ACCURACY);
    expect(averageLevel(items, sel)).toBeCloseTo((0.9 + 0.7 + 0.6) / 3, 6);
  });

  it('水平差达到 0.05 才启用，目标限制在 0.55～0.95', () => {
    expect(fairTargets(0.7, 0.72)).toBeNull();
    const normal = fairTargets(0.6, 0.8)!;
    expect(normal.weak).toBe('p1');
    expect(normal.p1).toBeCloseTo(0.85, 6);
    expect(normal.p2).toBeCloseTo(0.75, 6);
    const extreme = fairTargets(0.1, 1)!;
    expect(extreme.p1).toBe(0.95);
    expect(extreme.p2).toBeCloseTo(0.575, 6);
  });

  it('较弱一方抽到的题预测正确率更高，且 20 题都能被问到', () => {
    const items: SelectableItem[] = [];
    for (let i = 0; i < 10; i++) items.push({ key: 'low-' + i, kind: 'word' });
    for (let i = 0; i < 10; i++) items.push({ key: 'high-' + i, kind: 'word' });
    const values: Record<string, number> = {};
    items.forEach(item => { values[item.key] = item.key.indexOf('low-') === 0 ? 0.65 : 0.9; });
    const strong = selector(values, 0.75);
    const weak = selector(values, 0.85);
    const strongDraw = drawMany(items, strong, 300, 12345);
    const weakDraw = drawMany(items, weak, 300, 67890);
    expect(weakDraw.avg - strongDraw.avg).toBeGreaterThan(0.1);
    expect(new Set(strongDraw.keys).size).toBe(20);
    expect(new Set(weakDraw.keys).size).toBe(20);
  });

  it('20% 分支从本局问得最少的题里挑，保证覆盖', () => {
    const items: SelectableItem[] = Array.from({ length: 20 }, (_, i) => ({ key: 'w-' + i, kind: 'word' as const }));
    const sel = selector({}, 0.8);
    const asks = new Map<string, number>();
    asks.set('w-0', 5);
    const rng = () => 0.01; // 必定走 20% 分支
    const picked = pickByTarget(items, sel, 0.8, rng, asks, item => item.key, item => item)!;
    expect(picked.key).not.toBe('w-0');
    expect(asks.get(picked.key) || 0).toBe(0);
  });

  it('没有落在目标窗口时取最接近的题', () => {
    const items: SelectableItem[] = [
      { key: 'a', kind: 'word' },
      { key: 'b', kind: 'word' },
    ];
    const sel = selector({ a: 0.5, b: 0.95 }, 0.8);
    const rng = () => 0.5; // 不走 20% 分支
    const picked = pickByTarget(items, sel, 0.8, rng, new Map(), item => item.key, item => item)!;
    expect(picked.key).toBe('b'); // 0.95 比 0.5 更接近 0.8
  });
});
