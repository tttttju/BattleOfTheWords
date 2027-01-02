import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  MASTERY_KEY,
  MasterySession,
  applyAnswer,
  canonicalMathFingerprint,
  dayKey,
  defaultMasteryStore,
  dueAfterCorrect,
  dueWordEntries,
  loadMastery,
  reviewDoneToday,
  saveMastery,
  startOfDay,
  wordKey,
} from '../src/core/learning/mastery';
import type { BattleQuestion, ChoiceEntry, ChoiceQuestion, PlayerId } from '../src/core/types';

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

const NOW = new Date(2026, 11, 10, 21, 0, 0).getTime();

function wordQuestion(en: string, zh: string, src?: string): BattleQuestion {
  return {
    id: 1,
    mode: 'en2zh',
    prompt: en,
    options: [zh, '一', '二', '三'],
    answerIndex: 0,
    word: { en, zh, ...(src ? { src } : {}) },
  };
}

function choiceEntry(id: string): ChoiceEntry {
  return {
    id,
    difficulty: 'basic',
    prompt: '题干',
    answer: '正确',
    distractors: ['甲', '乙', '丙'],
  };
}

function choiceQuestion(id: string): ChoiceQuestion {
  return {
    id: 1,
    mode: 'choice',
    prompt: '题干',
    options: ['正确', '甲', '乙', '丙'],
    answerIndex: 0,
    entry: choiceEntry(id),
  };
}

describe('掌握度档案', () => {
  beforeEach(() => {
    (globalThis as any).localStorage = memoryStorage();
  });

  afterEach(() => {
    delete (globalThis as any).localStorage;
  });

  it('新词答对升到 1 档，次日 0 点到期并记录来源', () => {
    const store = defaultMasteryStore();
    const session = new MasterySession(store, { p1: '小明', p2: '' }, { p1: true, p2: true }, () => NOW);
    session.record('p1', wordQuestion('Apple', '苹果', 'list-a'), true, false);
    const progress = session.save({ fair: false, weak: null, winner: 'p1' });
    const item = store.players['小明'].items[wordKey('apple')];
    expect(item.b).toBe(1);
    expect(item.r).toBe(1);
    expect(item.w).toBe(0);
    expect(item.d).toBe(dueAfterCorrect(1, NOW));
    expect(item.src).toBe('list-a');
    expect(item.en).toBe('Apple');
    expect(progress.p1).toEqual({ fresh: 1, review: 0, answered: 1 });
    expect(store.calib[0]).toEqual([1, 1]);
    expect(loadMastery().players['小明'].items[wordKey('apple')].b).toBe(1);
  });

  it('1 档答错降到 0 档并立即到期；4 档答错降到 2 档', () => {
    const store = defaultMasteryStore();
    store.players['小明'] = {
      items: {
        [wordKey('one')]: { b: 1, d: 0, r: 1, w: 0, l: 1, en: 'one', zh: '一' },
        [wordKey('four')]: { b: 4, d: 0, r: 4, w: 0, l: 1, en: 'four', zh: '四' },
      },
      days: [],
      reviewDoneDay: null,
      updatedAt: 1,
    };
    const session = new MasterySession(store, { p1: '小明', p2: '' }, { p1: true, p2: true }, () => NOW);
    session.record('p1', wordQuestion('one', '一'), false, false);
    session.record('p1', wordQuestion('four', '四'), false, false);
    session.save({ fair: false, weak: null, winner: null });
    expect(store.players['小明'].items[wordKey('one')].b).toBe(0);
    expect(store.players['小明'].items[wordKey('four')].b).toBe(2);
    expect(store.players['小明'].items[wordKey('four')].d).toBe(startOfDay(NOW));
  });

  it('5 档答对仍是 5 档，30 天后到期', () => {
    const store = defaultMasteryStore();
    store.players['小明'] = {
      items: { [wordKey('mastered')]: { b: 5, d: 0, r: 9, w: 0, l: 1, en: 'mastered', zh: '已掌握' } },
      days: [],
      reviewDoneDay: null,
      updatedAt: 1,
    };
    const session = new MasterySession(store, { p1: '小明', p2: '' }, { p1: true, p2: true }, () => NOW);
    session.record('p1', wordQuestion('mastered', '已掌握'), true, false);
    session.save({ fair: false, weak: null, winner: null });
    const item = store.players['小明'].items[wordKey('mastered')];
    expect(item.b).toBe(5);
    expect(item.d).toBe(dueAfterCorrect(5, NOW));
  });

  it('同一局先错后对只算一次错，不升档', () => {
    const store = defaultMasteryStore();
    const session = new MasterySession(store, { p1: '小明', p2: '' }, { p1: true, p2: true }, () => NOW);
    session.record('p1', wordQuestion('apple', '苹果'), false, false);
    session.record('p1', wordQuestion('apple', '苹果'), true, false);
    session.save({ fair: false, weak: null, winner: null });
    const item = store.players['小明'].items[wordKey('apple')];
    expect(item.b).toBe(0);
    expect(item.w).toBe(1);
    expect(item.r).toBe(0);
  });

  it('两个玩家都答错同一词，共用档案时记两次错', () => {
    const store = defaultMasteryStore();
    const session = new MasterySession(store, { p1: '', p2: '' }, { p1: true, p2: true }, () => NOW);
    session.record('p1', wordQuestion('apple', '苹果'), false, false);
    session.record('p2', wordQuestion('apple', '苹果'), false, false);
    session.save({ fair: false, weak: null, winner: null });
    const item = store.players[''].items[wordKey('apple')];
    expect(item.w).toBe(2);
    expect(store.sessions[0].answered).toEqual([1, 1]);
  });

  it('AI 的作答不写入档案；同一局保存两次不会重复累计', () => {
    const store = defaultMasteryStore();
    const session = new MasterySession(store, { p1: '小明', p2: 'AI 学霸' }, { p1: true, p2: false }, () => NOW);
    session.record('p1', wordQuestion('apple', '苹果'), true, false);
    session.record('p2', wordQuestion('banana', '香蕉'), true, false);
    const first = session.save({ fair: false, weak: null, winner: 'p1' });
    const second = session.save({ fair: false, weak: null, winner: 'p1' });
    expect(store.players['AI 学霸']).toBeUndefined();
    expect(store.players['小明'].items[wordKey('apple')].r).toBe(1);
    expect(first).toEqual(second);
    expect(store.sessions).toHaveLength(1);
  });

  it('选择题保存完整题目，题包删除后仍可复习', () => {
    const store = defaultMasteryStore();
    const session = new MasterySession(store, { p1: '小明', p2: '' }, { p1: true, p2: true }, () => NOW);
    session.record('p1', choiceQuestion('q-1'), false, false);
    session.save({ fair: false, weak: null, winner: null });
    const item = store.players['小明'].items['c:q-1'];
    expect(item.e?.id).toBe('q-1');
    expect(item.e?.distractors).toHaveLength(3);
  });

  it('坏数据被丢弃，其余条目可用', () => {
    ls().setItem(
      MASTERY_KEY,
      JSON.stringify({
        v: 1,
        players: {
          '小明': {
            items: {
              [wordKey('good')]: { b: 1, d: 0, r: 1, w: 0, l: 1, en: 'good', zh: '好' },
              [wordKey('bad-box')]: { b: 9, d: 0, r: 1, w: 0, l: 1, en: 'bad', zh: '坏' },
              'c:bad-choice': { b: 0, d: 0, r: 0, w: 0, l: 0 },
            },
            days: ['2026-12-10', 7],
            reviewDoneDay: null,
            updatedAt: 1,
          },
        },
        calib: [[1, 2]],
        sessions: [{ at: 1, names: ['小明', ''], fair: true, weak: null, winner: 'p1', answered: [1, 0], dueAsked: [0, 0], dueRight: [0, 0] }],
      }),
    );
    const store = loadMastery();
    expect(store.players['小明'].items[wordKey('good')].b).toBe(1);
    expect(store.players['小明'].items[wordKey('bad-box')]).toBeUndefined();
    expect(store.players['小明'].items['c:bad-choice']).toBeUndefined();
    expect(store.players['小明'].days).toEqual(['2026-12-10']);
  });

  it('到期单词按名字合并去重，并判断今日复习是否完成', () => {
    const store = defaultMasteryStore();
    store.players['小明'] = {
      items: {
        [wordKey('a')]: { b: 1, d: NOW - 1, r: 1, w: 0, l: 1, en: 'a', zh: '甲', src: 's1' },
        [wordKey('b')]: { b: 1, d: NOW + 10000, r: 1, w: 0, l: 1, en: 'b', zh: '乙' },
      },
      days: [dayKey(NOW)],
      reviewDoneDay: dayKey(NOW),
      updatedAt: NOW,
    };
    store.players['小红'] = {
      items: {
        [wordKey('a')]: { b: 2, d: NOW - 1, r: 2, w: 0, l: 1, en: 'a', zh: '甲' },
        [wordKey('c')]: { b: 1, d: NOW - 1, r: 1, w: 0, l: 1, en: 'c', zh: '丙' },
      },
      days: [dayKey(NOW)],
      reviewDoneDay: dayKey(NOW),
      updatedAt: NOW,
    };
    const due = dueWordEntries(store, ['小明', '小红'], NOW);
    expect(due.map(w => w.en).sort()).toEqual(['a', 'c']);
    expect(due.find(w => w.en === 'a')?.src).toBe('s1');
    expect(reviewDoneToday(store, ['小明', '小红'], NOW)).toBe(true);
  });

  it('单词超过 1000 条时先删最久没练的已掌握条目', () => {
    const store = defaultMasteryStore();
    const items: Record<string, any> = {};
    for (let i = 0; i < 5; i++) {
      items[wordKey('mastered-' + i)] = { b: 5, d: 0, r: 5, w: 0, l: i, en: 'mastered-' + i, zh: '掌握' };
    }
    for (let i = 0; i < 1000; i++) {
      items[wordKey('learning-' + i)] = { b: 1, d: 0, r: 1, w: 0, l: 100 + i, en: 'learning-' + i, zh: '学习' };
    }
    store.players['小明'] = { items, days: [], reviewDoneDay: null, updatedAt: 1 };
    saveMastery(store);
    const loaded = loadMastery().players['小明'].items;
    expect(Object.keys(loaded)).toHaveLength(1000);
    expect(loaded[wordKey('mastered-0')]).toBeUndefined();
    expect(loaded[wordKey('learning-0')]).toBeDefined();
  });

  it('容量不足时只逐条删最久没练的已掌握条目，不会一次清空', () => {
    const storage = memoryStorage();
    (globalThis as any).localStorage = storage;
    let failures = 2;
    const originalSet = storage.setItem.bind(storage);
    (storage as any).setItem = (key: string, value: string) => {
      if (failures > 0) {
        failures -= 1;
        throw new Error('quota');
      }
      originalSet(key, value);
    };
    const store = defaultMasteryStore();
    store.players['小明'] = {
      items: {
        [wordKey('oldest')]: { b: 5, d: 0, r: 5, w: 0, l: 1, en: 'oldest', zh: '最旧' },
        [wordKey('middle')]: { b: 5, d: 0, r: 5, w: 0, l: 2, en: 'middle', zh: '中间' },
        [wordKey('newest')]: { b: 5, d: 0, r: 5, w: 0, l: 3, en: 'newest', zh: '最新' },
      },
      days: [],
      reviewDoneDay: null,
      updatedAt: 1,
    };
    saveMastery(store);
    const loaded = loadMastery().players['小明'].items;
    expect(loaded[wordKey('oldest')]).toBeUndefined();
    expect(loaded[wordKey('middle')]).toBeUndefined();
    expect(loaded[wordKey('newest')]).toBeDefined();
  });

  it('玩家超过 8 位时删除最久没练的一位', () => {
    const store = defaultMasteryStore();
    for (let i = 0; i < 9; i++) {
      store.players['p' + i] = { items: {}, days: [], reviewDoneDay: null, updatedAt: i };
    }
    saveMastery(store);
    const loaded = loadMastery();
    expect(Object.keys(loaded.players)).toHaveLength(8);
    expect(loaded.players.p0).toBeUndefined();
    expect(loaded.players.p8).toBeDefined();
  });

  it('Q02 旧档裸数字键按 src / prompt 幂等迁移且与新键冲突时合并高档位与次数', () => {
    const legacy = {
      v: 1,
      players: {
        小明: {
          items: {
            'c:1': {
              b: 3, d: 200, r: 4, w: 1, l: 100, fl: 50,
              src: 'builtin-math-subtraction',
              e: { id: '1', difficulty: 'intermediate', prompt: '52 − 18 = ?', answer: '34', distractors: ['44', '36', '46'] },
            },
            'c:math-sub-1': {
              b: 2, d: 150, r: 2, w: 0, l: 120, fl: 80,
              src: 'builtin-math-subtraction',
              e: { id: 'math-sub-1', difficulty: 'intermediate', prompt: '52 − 18 = ?', answer: '34', distractors: ['44', '36', '46'] },
            },
            'c:2': {
              b: 2, d: 300, r: 3, w: 0, l: 110,
              e: { id: '2', difficulty: 'basic', prompt: '「他重新读了一遍」中，「重」读什么？', answer: 'chóng', distractors: ['zhòng', 'chǒng', 'zhǒng'] },
            },
            'c:3': {
              b: 1, d: 100, r: 1, w: 1, l: 90,
              src: 'builtin-science-state-changes',
              e: { id: '3', difficulty: 'basic', prompt: '湿毛巾晾干时，水主要发生了什么变化？', answer: '蒸发', distractors: ['凝固', '液化', '熔化'] },
            },
            'c:99': {
              b: 1, d: 100, r: 1, w: 0, l: 80,
              e: { id: '99', difficulty: 'basic', prompt: '未知旧题干', answer: 'A', distractors: ['B', 'C', 'D'] },
            },
          },
          days: ['2026-12-20'],
          daily: { day: '2026-12-20', keys: ['c:1', 'c:2', 'c:99'] },
          reviewDoneDay: null,
          updatedAt: 120,
        },
      },
      calib: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]],
      sessions: [],
    };
    ls().setItem(MASTERY_KEY, JSON.stringify(legacy));

    const loaded = loadMastery();
    const p = loaded.players['小明'];
    expect(p.items['c:1']).toBeUndefined();
    expect(p.items['c:2']).toBeUndefined();
    expect(p.items['c:3']).toBeUndefined();

    // 冲突合并：保留高档位 3、累加 r(4+2=6) / w(1+0=1)、取更早 fl(50) 与更晚 l(120)
    expect(p.items['c:math-sub-1']).toMatchObject({ b: 3, d: 200, r: 6, w: 1, l: 120, fl: 50 });
    expect(p.items['c:math-sub-1'].e?.id).toBe('math-sub-1');

    // 无 src 时按 prompt 精准迁移语文题
    expect(p.items['c:zh-lang-2']).toBeDefined();
    expect(p.items['c:zh-lang-2'].e?.id).toBe('zh-lang-2');

    // 科学题按 src 迁移
    expect(p.items['c:sci-state-3']).toBeDefined();
    expect(p.items['c:sci-state-3'].e?.id).toBe('sci-state-3');

    // 无法定位的未知裸数字旧键保留只读不丢失
    expect(p.items['c:99']).toBeDefined();

    // daily.keys 同步迁移
    expect(p.daily?.keys).toEqual(['c:math-sub-1', 'c:zh-lang-2', 'c:99']);

    // 保存后再次加载保持幂等
    saveMastery(loaded);
    const reloaded = loadMastery();
    expect(reloaded.players['小明'].items['c:math-sub-1']).toEqual(p.items['c:math-sub-1']);
    expect(reloaded.players['小明'].items['c:zh-lang-2']).toEqual(p.items['c:zh-lang-2']);
  });

  it('Q07 同算式规范化指纹在专项与年级包间共享掌握度', () => {
    expect(canonicalMathFingerprint('52 − 18 = ?')).toBe('math-expr:52-18');
    expect(canonicalMathFingerprint('52-18=?')).toBe('math-expr:52-18');
    expect(canonicalMathFingerprint('6 × 7 = ?')).toBe('math-expr:6*7');
    expect(canonicalMathFingerprint('钟面上是几时？')).toBeNull();

    const store = defaultMasteryStore();
    store.players['小明'] = { items: {}, days: [], reviewDoneDay: null, updatedAt: NOW };
    const q1: ChoiceQuestion = {
      id: 1, mode: 'choice', prompt: '52 − 18 = ?', options: ['34', '44', '36', '46'], answerIndex: 0,
      entry: { id: 'math-sub-1', difficulty: 'intermediate', prompt: '52 − 18 = ?', answer: '34', distractors: ['44', '36', '46'] },
    };
    const q2: ChoiceQuestion = {
      id: 2, mode: 'choice', prompt: '52 - 18 = ?', options: ['34', '24', '36', '46'], answerIndex: 0,
      entry: { id: 'math-grade2-sub-99', difficulty: 'intermediate', prompt: '52 - 18 = ?', answer: '34', distractors: ['24', '36', '46'] },
    };
    const r1 = applyAnswer(store.players['小明'], q1, true, NOW);
    const r2 = applyAnswer(store.players['小明'], q2, true, NOW + 86400000 * 2);
    expect(r2.key).toBe(r1.key);
    expect(store.players['小明'].items[r1.key].r).toBe(2);
    expect(Object.keys(store.players['小明'].items)).toHaveLength(1);
  });
});
