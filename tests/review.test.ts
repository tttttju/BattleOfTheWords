import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { wordKey } from '../src/core/learning/mastery';
import { loadSettings } from '../src/core/platform/storage';
import { buildReviewBattle, reviewOptionWords, reviewStatus, usableReviewWords } from '../src/ui/common/review';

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
      m.delete(String(key));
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

function ls(): Storage {
  return (globalThis as any).localStorage as Storage;
}

function seedDue(words: Array<[string, string, string?]>): void {
  const now = Date.now();
  const items: Record<string, any> = {};
  for (const [en, zh, src] of words) {
    items[wordKey(en)] = { b: 1, d: 0, r: 1, w: 0, l: now, en, zh, ...(src ? { src } : {}) };
  }
  ls().setItem('wordarena.mastery.v1', JSON.stringify({
    v: 1,
    players: {
      '小明': { items, days: [], reviewDoneDay: null, updatedAt: now },
    },
    calib: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]],
    sessions: [],
  }));
  const settings = loadSettings();
  settings.names = { p1: '小明', p2: '' };
  ls().setItem('wordarena.settings.v1', JSON.stringify(settings));
}

describe('今日复习入口', () => {
  beforeEach(() => {
    (globalThis as any).localStorage = memoryStorage();
  });

  afterEach(() => {
    delete (globalThis as any).localStorage;
  });

  it('英文或中文重复的到期词会被过滤，避免四选一构造失败', () => {
    const words = usableReviewWords([
      { en: 'big', zh: '大的' },
      { en: 'large', zh: '大的' },
      { en: 'cat', zh: '猫' },
      { en: 'dog', zh: '狗' },
      { en: 'bird', zh: '鸟' },
    ]);
    expect(words.map(w => w.en)).toEqual(['big', 'cat', 'dog', 'bird']);
  });

  it('到期词不足 4 个不同释义时，主页入口拿到更少的词', () => {
    seedDue([['big', '大的'], ['large', '大的'], ['cat', '猫'], ['dog', '狗']]);
    const status = reviewStatus(loadSettings());
    expect(status.due).toHaveLength(3);
  });

  it('复习干扰词优先取每个词的真实来源词表，而不是第一份词表', () => {
    ls().setItem('wordarena.lists.v1', JSON.stringify([{
      id: 'list-a',
      name: '来源表',
      grade: '小学',
      unit: '',
      words: [
        { en: 'cat', zh: '猫' },
        { en: 'dog', zh: '狗' },
        { en: 'bird', zh: '鸟' },
        { en: 'fish', zh: '鱼' },
      ],
      builtin: false,
      createdAt: 1,
      updatedAt: 1,
    }]));
    const extras = reviewOptionWords([{ en: 'apple', zh: '苹果', src: 'list-a' }]);
    expect(extras.map(w => w.en).sort()).toEqual(['bird', 'cat', 'dog', 'fish']);
    expect(extras.some(w => w.en === 'cat')).toBe(true);
  });

  it('复习局只使用过滤后的到期词，并带上来源干扰词', () => {
    seedDue([['big', '大的'], ['large', '大的'], ['cat', '猫'], ['dog', '狗'], ['bird', '鸟'], ['fish', '鱼']]);
    const settings = loadSettings();
    const due = reviewStatus(settings).due;
    const battle = buildReviewBattle(settings, due);
    expect(battle.words.map(w => w.en).sort()).toEqual(['big', 'bird', 'cat', 'dog', 'fish']);
    expect(battle.config.mode).toBe('mixed');
    expect(battle.optionWords?.length || 0).toBeGreaterThan(0);
    expect(battle.review).toBe(true);
  });
});
