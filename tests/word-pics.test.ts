import { describe, expect, it } from 'vitest';
import { QuestionDeck } from '../src/core/questions/questions';
import { mulberry32 } from '../src/core/rng';
import { loadLists, loadSettings, saveSettings } from '../src/core/platform/storage';
import { CAMBRIDGE_LEVELS, cambridgeTopicToWordList } from '../src/data/cambridge';
import { countWordPics, filterWordsWithPics, hasWordPic, wordPic, wordPicKey } from '../src/data/word-pics';

const SAMPLE_ANIMALS = [
  { en: 'duck', zh: '鸭子' },
  { en: 'rabbit', zh: '兔子' },
  { en: 'monkey', zh: '猴子' },
  { en: 'tiger', zh: '老虎' },
  { en: 'horse', zh: '马' },
  { en: 'sheep', zh: '绵羊' },
  { en: 'cow', zh: '奶牛' },
  { en: 'pig', zh: '猪' },
];

describe('word-pics 看图选英文词图库', () => {
  it('wordPicKey 规范化英文单词与短语为文件名键', () => {
    expect(wordPicKey('Duck')).toBe('duck');
    expect(wordPicKey('  ice cream ')).toBe('ice-cream');
    expect(wordPicKey('T-shirt!')).toBe('t-shirt');
  });

  it('首批 8 张动物词图均已自动加载', () => {
    for (const w of SAMPLE_ANIMALS) {
      expect(hasWordPic(w.en)).toBe(true);
      expect(wordPic(w.en)).toBeTruthy();
    }
    expect(hasWordPic('not-a-real-word-xyz')).toBe(false);
  });

  it('内置「小学 · 动物」与剑桥「Starters · 动物」均有足够配图开战', () => {
    const primaryAnimals = loadLists().find((l) => l.name === '动物' && l.grade === '小学');
    expect(primaryAnimals).toBeTruthy();
    expect(countWordPics(primaryAnimals!.words)).toBeGreaterThanOrEqual(8);

    const starters = CAMBRIDGE_LEVELS.find((l) => l.id === 'starters')!;
    const camAnimals = starters.topics.find((t) => t.name === '动物')!;
    const camList = cambridgeTopicToWordList(starters, camAnimals, false);
    expect(countWordPics(camList.words)).toBeGreaterThanOrEqual(7);
  });

  it('filterWordsWithPics 会过滤无图词条并按英文小写去重', () => {
    const mixed = [
      { en: 'duck', zh: '鸭子' },
      { en: 'Duck', zh: '鸭' },
      { en: 'nonexistent', zh: '不存在' },
      { en: 'rabbit', zh: '兔子' },
    ];
    const filtered = filterWordsWithPics(mixed);
    expect(filtered.map((w) => w.en.toLowerCase())).toEqual(['duck', 'rabbit']);
  });

  it('QuestionDeck 在 pic2en 模式下生成 4 个不重复英文选项且含正确项', () => {
    const deck = new QuestionDeck(SAMPLE_ANIMALS, 'pic2en', mulberry32(42));
    for (let i = 0; i < 8; i++) {
      const q = deck.next(undefined, i);
      expect(q.mode).toBe('pic2en');
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options[q.answerIndex]).toBe(q.word.en);
    }
  });

  it('storage 能正常保存并读取 pic2en 题型', () => {
    const prev = loadSettings();
    saveSettings({ ...prev, config: { ...prev.config, mode: 'pic2en' } });
    expect(loadSettings().config.mode).toBe('pic2en');
    saveSettings(prev);
  });
});
