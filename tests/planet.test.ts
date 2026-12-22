import { describe, expect, it } from 'vitest';
import { buildPlanet, planetCatalog, PLANET_STEPS, PLANET_SUBJECTS } from '../src/core/learning/planet';
import { applyAnswer, defaultMasteryStore, ensureProfile, wordKey } from '../src/core/learning/mastery';
import { makeChoiceQuestion } from '../src/core/questions/choice-questions';
import { MATH_PACK } from '../src/data/math';
import { SCIENCE_PACK } from '../src/data/science';
import { CHINESE_PACK } from '../src/data/chinese';

const catalog = planetCatalog();
const word = (en: string) => ({
  id: 1, mode: 'en2zh' as const, word: { en, zh: '苹果' }, prompt: en,
  options: ['苹果', '香蕉', '梨', '猫'], answerIndex: 0,
});

describe('知识星球', () => {
  it('空档案和未答对的题不会解锁；错题仍能从对应区域复习', () => {
    expect(buildPlanet(undefined, catalog).english.level).toBe(0);
    const a = ensureProfile(defaultMasteryStore(), '甲');
    applyAnswer(a, word('apple'), false, 100);
    expect(buildPlanet(a, catalog, 101).english).toEqual({ level: 0, count: 0, mastered: 0, due: [wordKey('apple')] });
  });
  it('每题只贡献一次，重复、降档、跨日和换人不改变已有建设', () => {
    const store = defaultMasteryStore();
    const a = ensureProfile(store, '甲');
    const b = ensureProfile(store, '乙');
    for (let n = 1; n <= 12; n++) {
      const q = word('word' + n);
      applyAnswer(a, q, true, 100);
      applyAnswer(a, q, true, 200);
      applyAnswer(a, q, false, 300);
      const world = buildPlanet(a, catalog, 9999999999);
      expect(world.english.level).toBe(PLANET_STEPS.filter(s => n >= s).length);
      expect(world.english.count).toBe(n);
      expect(world.english.mastered).toBe(0);
      expect(buildPlanet(b, catalog).english.count).toBe(0);
    }
  });
  it('同号跨学科题、不带题包来源的旧档案按内容识别，读取不写档', () => {
    const a = ensureProfile(defaultMasteryStore(), '甲');
    for (const pack of [SCIENCE_PACK, CHINESE_PACK, MATH_PACK]) {
      applyAnswer(a, makeChoiceQuestion({ ...pack.questions[0], id: '1' }, 1, Math.random), true, 100);
    }
    applyAnswer(a, word('apple'), true, 100);
    a.items[wordKey('apple')].b = 5;
    const before = JSON.stringify(a);
    const world = buildPlanet(a, catalog);
    expect(PLANET_SUBJECTS.map(s => world[s].count)).toEqual([1, 1, 1, 1]);
    expect(world.english.mastered).toBe(1);
    expect(JSON.stringify(a)).toBe(before);
  });
});
