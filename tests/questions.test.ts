import { describe, expect, it } from 'vitest';
import { QuestionDeck } from '../src/core/questions/questions';
import { mulberry32 } from '../src/core/rng';
import type { WordEntry } from '../src/core/types';

const WORDS: WordEntry[] = [
  { en: 'cat', zh: '猫' },
  { en: 'dog', zh: '狗' },
  { en: 'bird', zh: '鸟' },
  { en: 'fish', zh: '鱼' },
  { en: 'horse', zh: '马' },
  { en: 'sheep', zh: '羊' },
  { en: 'cow', zh: '牛' },
  { en: 'pig', zh: '猪' },
];

describe('QuestionDeck', () => {
  it('builds 4 unique options with the answer at answerIndex', () => {
    const deck = new QuestionDeck(WORDS, 'en2zh', mulberry32(1));
    const q = deck.next(undefined, 1);
    expect(q.options).toHaveLength(4);
    expect(new Set(q.options).size).toBe(4);
    expect(q.options[q.answerIndex]).toBe(q.word.zh);
    expect(q.prompt).toBe(q.word.en);
    expect(q.mode).toBe('en2zh');
    expect(q.id).toBe(1);
  });

  it('uses chinese prompt for zh2en', () => {
    const deck = new QuestionDeck(WORDS, 'zh2en', mulberry32(2));
    const q = deck.next(undefined, 7);
    expect(q.mode).toBe('zh2en');
    expect(q.prompt).toBe(q.word.zh);
    expect(/[\u4e00-\u9fff]/.test(q.prompt)).toBe(true);
    expect(q.options[q.answerIndex].toLowerCase()).toBe(q.word.en.toLowerCase());
    expect(new Set(q.options.map((o) => o.toLowerCase())).size).toBe(4);
  });

  it('does not repeat a word within one round', () => {
    const deck = new QuestionDeck(WORDS, 'en2zh', mulberry32(3));
    const ens: string[] = [];
    for (let i = 0; i < WORDS.length; i++) {
      ens.push(deck.next(undefined, i + 1).word.en);
    }
    expect(new Set(ens).size).toBe(WORDS.length);
  });

  it('avoids the opponent word when others exist', () => {
    const deck = new QuestionDeck(WORDS, 'en2zh', mulberry32(4));
    for (let i = 0; i < 20; i++) {
      const q = deck.next('cat', i + 1);
      expect(q.word.en).not.toBe('cat');
    }
  });

  it('throws when the list is too small', () => {
    expect(() => new QuestionDeck(WORDS.slice(0, 3), 'en2zh', mulberry32(1))).toThrow(
      '至少要有 4 个不同英文和 4 个不同中文意思，才能出四选一',
    );
  });

  it('reshuffle first card differs from last of previous round', () => {
    const deck = new QuestionDeck(WORDS, 'en2zh', mulberry32(9));
    let last = '';
    for (let i = 0; i < WORDS.length; i++) {
      last = deck.next(undefined, i + 1).word.en;
    }
    const firstNext = deck.next(undefined, 99).word.en;
    expect(firstNext).not.toBe(last);
  });
});

it('reviews one specified missed word using four options from the battle pool', () => {
  const deck = new QuestionDeck(WORDS, 'mixed', mulberry32(8));
  for (let id = 0; id < 12; id++) {
    const q = deck.forWord(WORDS[2], id);
    expect(q.word).toEqual(WORDS[2]);
    expect(new Set(q.options).size).toBe(4);
    expect(q.options[q.answerIndex]).toBe(q.mode === 'en2zh' ? WORDS[2].zh : WORDS[2].en);
  }
});

it('re-surfaces a marked missed word after 2 intervening questions without back-to-back repeat', () => {
  const deck = new QuestionDeck(WORDS, 'en2zh', mulberry32(42));
  const first = deck.next(undefined, 1);
  deck.markMissed(first.word);
  const q2 = deck.next(undefined, 2);
  const q3 = deck.next(undefined, 3);
  const q4 = deck.next(undefined, 4);
  expect(q2.word.en).not.toBe(first.word.en);
  expect(q3.word.en).not.toBe(first.word.en);
  expect(q4.word.en).toBe(first.word.en);
});

it('prefers similar-length and same-suffix distractors over unrelated random options', () => {
  const mixed = [
    { en: 'red', zh: '红色' },
    { en: 'blue', zh: '蓝色' },
    { en: 'green', zh: '绿色' },
    { en: 'yellow', zh: '黄色' },
    { en: 'black', zh: '黑色' },
    { en: 'white', zh: '白色' },
    { en: 'one', zh: '一' },
    { en: 'two', zh: '二' },
    { en: 'three', zh: '三' },
    { en: 'four', zh: '四' },
    { en: 'five', zh: '五' },
  ];
  const deck = new QuestionDeck(mixed, 'en2zh', mulberry32(99));
  const q = deck.forWord(mixed[0], 1);
  // All 4 options for 'red' (红色) should be color words ending with '色'
  expect(q.options.every((opt) => opt.endsWith('色'))).toBe(true);
});
