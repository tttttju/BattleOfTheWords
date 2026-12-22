import { describe, expect, it } from 'vitest';
import { ChoiceDeck } from '../src/core/questions/choice-questions';
import { wordKey } from '../src/core/learning/mastery';
import { QuestionDeck } from '../src/core/questions/questions';
import { mulberry32 } from '../src/core/rng';
import { predictItem } from '../src/core/questions/selection';
import type { ChoiceEntry, ItemSelector, WordEntry } from '../src/core/types';

function words(n: number): WordEntry[] {
  const out: WordEntry[] = [];
  for (let i = 0; i < n; i++) out.push({ en: 'word' + i, zh: '词' + i });
  return out;
}

function selector(values: Record<string, number>, due: Set<string>, target?: number): ItemSelector {
  return {
    predict(key: string) {
      return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : undefined;
    },
    isDue(key: string) {
      return due.has(key);
    },
    ...(target !== undefined ? { target } : {}),
  };
}

function choiceEntries(n: number): ChoiceEntry[] {
  const out: ChoiceEntry[] = [];
  for (let i = 0; i < n; i++) {
    out.push({
      id: 'q-' + i,
      difficulty: i % 3 === 0 ? 'basic' : i % 3 === 1 ? 'intermediate' : 'challenge',
      prompt: '题' + i,
      answer: '对',
      distractors: ['甲', '乙', '丙'],
    });
  }
  return out;
}

describe('跨局到期与公平出题牌堆', () => {
  it('固定种子下，到期词在开局前 3 题中优先出现', () => {
    const list = words(20);
    const due = new Set([wordKey('word0')]);
    const sel = selector({}, due);
    let seen = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const rng = mulberry32(seed);
      const p1 = new QuestionDeck(list, 'en2zh', rng, sel);
      const q1 = p1.next(undefined, 1);
      const q2 = p1.next(undefined, 2);
      const q3 = p1.next(undefined, 3);
      if ([q1, q2, q3].some(q => q.word.en === 'word0')) seen += 1;
      const p2 = new QuestionDeck(list, 'en2zh', rng, sel);
      const a1 = p2.next(q1.word.en, 4);
      const a2 = p2.next(a1.word.en, 5);
      const a3 = p2.next(a2.word.en, 6);
      if ([a1, a2, a3].some(q => q.word.en === 'word0')) seen += 1;
    }
    expect(seen).toBeGreaterThanOrEqual(55);
  });

  it('数学选择题的到期题同样优先出现', () => {
    const entries = choiceEntries(20);
    const due = new Set(['c:q-3']);
    const sel = selector({}, due);
    let seen = 0;
    for (let seed = 1; seed <= 100; seed++) {
      const deck = new ChoiceDeck(entries, mulberry32(seed), sel);
      const q1 = deck.next(undefined, 1);
      const q2 = deck.next(q1.entry.id, 2);
      const q3 = deck.next(q2.entry.id, 3);
      if ([q1, q2, q3].some(q => q.entry.id === 'q-3')) seen += 1;
    }
    expect(seen).toBeGreaterThanOrEqual(55);
  });

  it('公平目标让较弱一方拿到更高预计正确率的题', () => {
    const list = words(20);
    const values: Record<string, number> = {};
    list.forEach((w, i) => { values[wordKey(w.en)] = i < 10 ? 0.65 : 0.9; });
    const strong = selector(values, new Set(), 0.75);
    const weak = selector(values, new Set(), 0.85);
    const strongRng = mulberry32(2468);
    const weakRng = mulberry32(1357);
    const strongDeck = new QuestionDeck(list, 'en2zh', strongRng, strong);
    const weakDeck = new QuestionDeck(list, 'en2zh', weakRng, weak);
    let strongSum = 0;
    let weakSum = 0;
    for (let i = 0; i < 300; i++) {
      const sq = strongDeck.next(undefined, i);
      const wq = weakDeck.next(undefined, i);
      strongSum += predictItem(strong, { key: wordKey(sq.word.en), kind: 'word' });
      weakSum += predictItem(weak, { key: wordKey(wq.word.en), kind: 'word' });
    }
    expect(weakSum / 300 - strongSum / 300).toBeGreaterThan(0.1);
  });

  it('公平层不会提前重问正在等局内回炉的词', () => {
    const list = words(8);
    const deck = new QuestionDeck(list, 'en2zh', mulberry32(77), selector({}, new Set(), 0.8));
    const first = deck.next(undefined, 1);
    deck.markMissed(first.word);
    const second = deck.next(undefined, 2);
    const third = deck.next(undefined, 3);
    expect(second.word.en).not.toBe(first.word.en);
    expect(third.word.en).not.toBe(first.word.en);
  });

  it('公平出题连抽 100 题时 20 个词都会出现', () => {
    const list = words(20);
    const deck = new QuestionDeck(list, 'en2zh', mulberry32(999), selector({}, new Set(), 0.8));
    const seen = new Set<string>();
    for (let i = 0; i < 100; i++) seen.add(deck.next(undefined, i).word.en);
    expect(seen.size).toBe(20);
  });

  it('不传选择器时保持原来的洗牌与局内回炉行为', () => {
    const deck = new QuestionDeck(words(8), 'en2zh', mulberry32(1));
    const first = deck.next(undefined, 1);
    deck.markMissed(first.word);
    const next = [deck.next(undefined, 2).word.en, deck.next(undefined, 3).word.en, deck.next(undefined, 4).word.en];
    expect(next).toContain(first.word.en);
  });

  it('附加干扰词只参与选项，不会被提问', () => {
    const base = words(4);
    const extra: WordEntry[] = [];
    for (let i = 0; i < 30; i++) extra.push({ en: 'extra' + i, zh: '额外' + i });
    const deck = new QuestionDeck(base, 'en2zh', mulberry32(5), undefined, extra);
    const extraTexts = new Set(extra.map(w => w.zh));
    let sawExtra = false;
    for (let i = 0; i < 100; i++) {
      const q = deck.next(undefined, i);
      expect(base.some(w => w.en === q.word.en)).toBe(true);
      if (q.options.some(text => extraTexts.has(text))) sawExtra = true;
    }
    expect(sawExtra).toBe(true);
  });
});
