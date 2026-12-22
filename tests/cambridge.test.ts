import { describe, expect, it } from 'vitest';
import {
  CAMBRIDGE_LEVELS,
  cambridgeLevelById,
  cambridgeLevelToWordList,
  cambridgeTopicToWordList,
  cambridgeWordsForLevel,
  cambridgeWordsForTopic,
} from '../src/data/cambridge';
import { validateForBattle } from '../src/core/questions/wordlist';

describe('剑桥五级主题词库', () => {
  it('完整收录 5 个等级、52 个主题与 1095 条词条', () => {
    expect(CAMBRIDGE_LEVELS.map((l) => l.id)).toEqual(['starters', 'movers', 'flyers', 'ket', 'pet']);
    const topicCount = CAMBRIDGE_LEVELS.reduce((sum, l) => sum + l.topics.length, 0);
    const wordCount = CAMBRIDGE_LEVELS.reduce(
      (sum, l) => sum + l.topics.reduce((s, t) => s + t.words.length, 0),
      0,
    );
    expect(topicCount).toBe(52);
    expect(wordCount).toBe(1095);
  });

  it('每个主题及整册在「全部」与「仅首次收录新词」模式下均满足开战条件', () => {
    for (const level of CAMBRIDGE_LEVELS) {
      expect(cambridgeLevelById(level.id)).toBe(level);
      for (const newOnly of [false, true]) {
        const fullList = cambridgeLevelToWordList(level, newOnly);
        expect(validateForBattle(fullList.words)).toBeNull();
        for (const topic of level.topics) {
          const topicList = cambridgeTopicToWordList(level, topic, newOnly);
          expect(validateForBattle(topicList.words)).toBeNull();
        }
      }
    }
  });

  it('仅新词筛选能正确过滤跨册复习词', () => {
    const ket = cambridgeLevelById('ket')!;
    const allWords = cambridgeWordsForLevel(ket, false);
    const newWords = cambridgeWordsForLevel(ket, true);
    expect(allWords.length).toBeGreaterThan(newWords.length);
    expect(newWords.length).toBe(187);

    const starters = cambridgeLevelById('starters')!;
    expect(cambridgeWordsForTopic(starters.topics[0], false).length).toBe(
      cambridgeWordsForTopic(starters.topics[0], true).length,
    );
  });
});
