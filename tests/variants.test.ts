import { reviewGroups } from '../src/core/learning/review-groups';
import { describe, expect, it } from 'vitest';
import {
  buildPostBattleVariants,
  diagnoseErrorCause,
  generateMathVariant,
  recordVariantRepair,
} from '../src/core/learning/variants';
import { applyAnswer, choiceKey, defaultMasteryStore, ensureProfile, wordKey } from '../src/core/learning/mastery';
import { DEFAULT_CONFIG, type BattleParams, type ChoiceEntry, type ChoicePack } from '../src/core/types';
import { MATH_PACK } from '../src/data/math';
import { SCIENCE_LIFE_PACK } from '../src/data/science-packs';
import { CLOCK_PACK, buildClockVariant } from '../src/data/clock-questions';
import { formatClockTime } from '../src/core/questions/clock';
import { diagnoseClockCause } from '../src/core/learning/variants';

function baseBattle(overrides: Partial<BattleParams> = {}): BattleParams {
  return {
    listId: 'builtin-animals',
    listName: '动物',
    words: [
      { en: 'apple', zh: '苹果' },
      { en: 'banana', zh: '香蕉' },
      { en: 'cat', zh: '猫' },
      { en: 'dog', zh: '狗' },
    ],
    config: { ...DEFAULT_CONFIG, mode: 'en2zh' },
    chars: { p1: 'blaze', p2: 'frost' },
    names: { p1: '小明', p2: '小红' },
    ...overrides,
  };
}

describe('战后错因诊断与 1～2 题变式修复（N07）', () => {
  it('英语错词切换到不同考法作为变式，最多给出 2 题并带具体错因', () => {
    const items = buildPostBattleVariants({
      battle: baseBattle({ config: { ...DEFAULT_CONFIG, mode: 'en2zh' } }),
      missedWords: [
        { en: 'apple', zh: '苹果' },
        { en: 'cat', zh: '猫' },
        { en: 'dog', zh: '狗' },
      ],
      missedChoices: [],
      seed: 42,
    });
    expect(items).toHaveLength(2);
    expect(items[0].isVariant).toBe(true);
    expect(items[0].cause.tag).toBe('词义混淆');
    // 原战是 en2zh，变式切换为 zh2en（看中文选英文）
    expect(items[0].question.mode).toBe('zh2en');
    expect(items[0].question.prompt).toBe('苹果');
    expect(items[0].question.options[items[0].question.answerIndex]).toBe('apple');
  });

  it('数学错题生成同技能新数字变式（非原题），并正确诊断具体计算错因', () => {
    const orig = MATH_PACK.questions[0]; // 52 − 18 = ?
    const variant = generateMathVariant(orig, 5);
    expect(variant).not.toBeNull();
    expect(variant!.prompt).not.toBe(orig.prompt);
    expect(variant!.prompt).toContain('−');
    // 验证变式答案数值正确
    const m = variant!.prompt.match(/^(\d+)\s*−\s*(\d+)\s*=\s*\?$/);
    expect(m).not.toBeNull();
    expect(Number(variant!.answer)).toBe(Number(m![1]) - Number(m![2]));

    const items = buildPostBattleVariants({
      battle: baseBattle({ words: [], choicePack: MATH_PACK, listId: MATH_PACK.id, listName: MATH_PACK.name }),
      missedWords: [],
      missedChoices: [orig],
      seed: 7,
    });
    expect(items).toHaveLength(1);
    expect(items[0].isVariant).toBe(true);
    expect(items[0].cause.tag).toBe('退位计算步骤');
    expect(items[0].question.prompt).not.toBe(orig.prompt);
  });

  it('钟表错题按 skill 换新时间变式并保留错因码；文字题换同 skill 另一题；错因归为钟面认读或时间单位', () => {
    const visual = CLOCK_PACK.questions.find(entry => entry.clock?.skill === 'read-five')!;
    const variant = buildClockVariant(visual, 123);
    expect(variant).not.toBeNull();
    expect(variant!.id).toBe(visual.id + '-v');
    expect(variant!.clock!.faces[0]).not.toEqual(visual.clock!.faces[0]);
    expect(variant!.clock!.kinds).toEqual(visual.clock!.kinds);
    expect(variant!.answer).toBe(formatClockTime(variant!.clock!.faces[0].hour, variant!.clock!.faces[0].minute));

    const elapsed = CLOCK_PACK.questions.find(entry => entry.clock?.skill === 'elapsed')!;
    const elapsedVariant = buildClockVariant(elapsed, 7)!;
    expect(elapsedVariant.clock!.faces[0].caption).toBe('出发');
    expect(elapsedVariant.clock!.faces[1].caption).toBe('到达');
    expect(elapsedVariant.clock!.faces[0].minute).not.toBe(elapsed.clock!.faces[0].minute);
    const start = elapsedVariant.clock!.faces[0].hour * 60 + elapsedVariant.clock!.faces[0].minute;
    const end = elapsedVariant.clock!.faces[1].hour * 60 + elapsedVariant.clock!.faces[1].minute;
    expect(elapsedVariant.answer).toBe(`${end - start}分钟`);

    const text = CLOCK_PACK.questions.find(entry => entry.clock?.skill === 'minute-second')!;
    const textVariant = buildClockVariant(text, 5)!;
    expect(textVariant.prompt).not.toBe(text.prompt);
    expect(textVariant.clock!.skill).toBe('minute-second');

    const pick = CLOCK_PACK.questions.find(entry => entry.clock?.skill === 'pick-clock')!;
    const pickVariant = buildClockVariant(pick, 19)!;
    expect(pickVariant.clock!.skill).toBe('pick-clock');
    expect(pickVariant.answer).not.toBe(pick.answer);
    expect(Object.keys(pickVariant.clock!.optionFaces || {})).toHaveLength(4);
    expect(diagnoseClockCause(pick)).toMatchObject({ tag: '钟面认读' });

    const items = buildPostBattleVariants({
      battle: baseBattle({ words: [], choicePack: CLOCK_PACK, listId: CLOCK_PACK.id, listName: CLOCK_PACK.name }),
      missedWords: [],
      missedChoices: [visual, elapsed, text],
      seed: 11,
    });
    expect(items).toHaveLength(2);
    expect(items[0].isVariant).toBe(true);
    expect(items[0].cause.tag).toBe('钟面认读');
    expect(items[1].cause.tag).toBe('时间单位与经过时间');
    expect(items[0].variantNote).toContain('换个时间');
    expect(diagnoseClockCause(visual)).toMatchObject({ tag: '钟面认读' });
    expect(diagnoseClockCause(CLOCK_PACK.questions.find(entry => entry.clock?.skill === 'ampm')!).tag).toBe('时间单位与经过时间');
  });

  it('科学/语文错题抽取同题包不同题干作为变式；单题包重复原题标记 isVariant=false 且不计修复', () => {
    const orig = SCIENCE_LIFE_PACK.questions[0];
    const items = buildPostBattleVariants({
      battle: baseBattle({ words: [], choicePack: SCIENCE_LIFE_PACK, listId: SCIENCE_LIFE_PACK.id, listName: SCIENCE_LIFE_PACK.name }),
      missedWords: [],
      missedChoices: [orig],
      seed: 9,
    });
    expect(items).toHaveLength(1);
    expect(items[0].isVariant).toBe(true);
    expect(items[0].question.prompt).not.toBe(orig.prompt);
    expect(diagnoseErrorCause('chinese', { prompt: '「bā」的声母是哪个？' }).tag).toBe('字音规则');
    expect(diagnoseErrorCause('science', { prompt: '研究光对绿豆芽的影响，两组实验条件应怎么放？' }).tag).toBe('实验条件与推理');

    // 极端单题包：无法构造非原题变式 -> isVariant=false，答对也不计为修复
    const singlePack: ChoicePack = {
      id: 'single', subject: 'science', name: '单题', grade: '小学', builtin: false,
      questions: [orig],
    };
    const fallbackItems = buildPostBattleVariants({
      battle: baseBattle({ words: [], choicePack: singlePack }),
      missedWords: [],
      missedChoices: [orig],
      seed: 9,
    });
    expect(fallbackItems[0].isVariant).toBe(false);

    const store = defaultMasteryStore();
    const prof = ensureProfile(store, '小明', 1000);
    const q = { id: 1, mode: 'choice' as const, prompt: orig.prompt, options: [orig.answer, ...orig.distractors], answerIndex: 0, entry: orig };
    applyAnswer(prof, q, false, 1000, singlePack.id);
    const sameRes = recordVariantRepair(store, '小明', choiceKey(orig.id), '科学原理与现象', false, true, 2000, false);
    expect(sameRes).toEqual({ repaired: false, reason: 'same-question' });
    expect(prof.items[choiceKey(orig.id)].vr).toBeUndefined();

    // 真正变式答对 -> 计入修复，设置 fl 并在 5～9 天后可做 L7 复验
    const okRes = recordVariantRepair(store, '小明', choiceKey(orig.id), '科学原理与现象', true, true, 2000, false);
    expect(okRes).toEqual({ repaired: true, reason: 'ok' });
    expect(prof.items[choiceKey(orig.id)].vr).toEqual({ at: 2000, cause: '科学原理与现象' });
    expect(prof.items[choiceKey(orig.id)].fl).toBe(2000);
    // 第 7 天独立答对 -> 命中 L7 窗口
    const day7 = 2000 + 7 * 86400000;
    applyAnswer(prof, q, true, day7, singlePack.id);
    expect(prof.items[choiceKey(orig.id)].l7).toEqual({ at: day7, ok: true, days: 7 });
  });

  it('英语错词变式修复写入 wordKey 档案条目', () => {
    const store = defaultMasteryStore();
    const prof = ensureProfile(store, '小明', 1000);
    const q = { id: 1, mode: 'en2zh' as const, prompt: 'apple', options: ['苹果', '香蕉', '猫', '狗'], answerIndex: 0, word: { en: 'apple', zh: '苹果' } };
    applyAnswer(prof, q, false, 1000, 'builtin-animals');
    const before = JSON.stringify(store);
    const assisted = recordVariantRepair(store, '小明', wordKey('apple'), '词义混淆', true, 'assisted', 2000, false);
    expect(assisted).toEqual({ repaired: false, reason: 'assisted' });
    expect(JSON.stringify(store)).toBe(before);
    const res = recordVariantRepair(store, '小明', wordKey('apple'), '词义混淆', true, true, 2000, false);
    expect(res.repaired).toBe(true);
    expect(prof.items[wordKey('apple')].vr?.cause).toBe('词义混淆');
  });
});

describe('双人战后错题归属', () => {
  const apple = { en: 'apple', zh: '苹果' };
  const dog = { en: 'dog', zh: '狗' };
  it.each(['duel', 'coop'] as const)('%s 右侧独自答错，只修复右侧档案', playMode => {
    const battle = baseBattle({ playMode });
    const groups = reviewGroups(battle, { p1: {}, p2: { missedWords: [apple] } });
    expect(groups).toHaveLength(1);
    const [g] = groups;
    expect(g.owner).toBe('小红');
    const store = defaultMasteryStore();
    const [v] = buildPostBattleVariants({ battle, missedWords: g.missed, missedChoices: [] });
    for (const name of Object.values(battle.names)) {
      applyAnswer(ensureProfile(store, name), v.question, name === '小明', 1000);
    }
    const before = JSON.stringify(store.players['小明']);
    recordVariantRepair(store, g.owner!, v.originalKey, v.cause.tag, v.isVariant, true, 2000, false);
    expect(store.players['小红'].items[v.originalKey].vr).toBeDefined();
    expect(JSON.stringify(store.players['小明'])).toBe(before);
  });

  it('双方清单分别去重，只有交集进入不署名的共同练习', () => {
    const groups = reviewGroups(baseBattle(), {
      p1: { missedWords: [dog, dog, apple] },
      p2: { missedWords: [{ ...apple, en: 'Apple' }] },
    });
    expect(groups.map(g => [g.owner, g.missed.length])).toEqual([['小明', 2], ['小红', 1], [null, 1]]);
    expect(groups[2].missed).toEqual([apple]);
  });

  it('AI 不出题，试玩不记档案', () => {
    const players = { p1: {}, p2: { missedWords: [dog] } };
    expect(reviewGroups(baseBattle({ ai: 'normal' }), players)).toEqual([]);
    expect(reviewGroups(baseBattle({ trial: { started: 1, step: 1 } }), players)[0].owner).toBeNull();
  });

  it('题包按玩家原档案中的同题键修复', () => {
    const battle = baseBattle({ choicePack: MATH_PACK });
    const orig = MATH_PACK.questions[0];
    const [g] = reviewGroups(battle, { p1: {}, p2: { missedChoices: [orig] } });
    const profile = ensureProfile(defaultMasteryStore(), g.owner!);
    const key = choiceKey('old-id');
    profile.items[key] = { b: 0, d: 0, r: 0, w: 1, l: 1, e: { ...orig, id: 'old-id' } };
    const [v] = buildPostBattleVariants({ battle, profile, missedWords: [], missedChoices: g.missedChoices });
    expect(v.originalKey).toBe(key);
  });
});
