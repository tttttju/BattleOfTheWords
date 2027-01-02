import { describe, expect, it } from 'vitest';
import {
  NEXT_PACK_MIN_ACCURACY,
  NEXT_PACK_MIN_ANSWERED,
  buildNextPackBattleParams,
  nextPackForResult,
  recommendNextChoicePack,
  shouldRecommendNextPack,
} from '../src/core/learning/next-pack';
import { CHINESE_STUDY_GRADES } from '../src/data/chinese-grade-packs';
import { MATH_STUDY_GRADES } from '../src/data/math-grade-packs';
import { SCIENCE_EXTRA_PACKS } from '../src/data/science-packs';
import { DEFAULT_CONFIG, type BattleParams, type ChoicePack } from '../src/core/types';

describe('recommendNextChoicePack', () => {
  it('一年级数学上册按知识点顺序推进（10以内加法 → 10以内减法 → 20以内加法 → 认识钟表）', () => {
    const r1 = recommendNextChoicePack('builtin-math-grade-1-upper-add-to-10');
    expect(r1?.packId).toBe('builtin-math-grade-1-upper-subtract-to-10');
    expect(r1?.subject).toBe('math');

    const r2 = recommendNextChoicePack('builtin-math-grade-1-upper-subtract-to-10');
    expect(r2?.packId).toBe('builtin-math-grade-1-upper-add-to-20');

    const r3 = recommendNextChoicePack('builtin-math-grade-1-upper-add-to-20');
    expect(r3?.packId).toBe('builtin-math-grade-1-upper-clock-reading');
    expect(r3?.name).toContain('认识钟表');
  });

  it('同年级上册最后一个知识点顺延到同年级下册首知识点，下册末尾不再跨年级强推', () => {
    const acrossTerm = recommendNextChoicePack('builtin-math-grade-1-upper-clock-reading');
    expect(acrossTerm?.packId).toBe('builtin-math-grade-1-lower-subtract-to-20');

    const lastLower = MATH_STUDY_GRADES[0].terms[1].topics[MATH_STUDY_GRADES[0].terms[1].topics.length - 1];
    expect(recommendNextChoicePack(lastLower.pack.id)).toBeNull();
  });

  it('整册与整年级题包按同级顺延，末尾返回 null', () => {
    expect(recommendNextChoicePack('builtin-math-grade-1-upper')?.packId).toBe('builtin-math-grade-1-lower');
    expect(recommendNextChoicePack('builtin-math-grade-1-lower')).toBeNull();

    expect(recommendNextChoicePack('builtin-math-grade-1')?.packId).toBe('builtin-math-grade-2');
    expect(recommendNextChoicePack('builtin-math-grade-6')).toBeNull();
  });

  it('数学与科学专题包按内置专题顺序推荐，末尾返回 null', () => {
    expect(recommendNextChoicePack('builtin-math-subtraction')?.packId).toBe('builtin-math-add-subtract');
    expect(recommendNextChoicePack('builtin-math-add-subtract')?.packId).toBe('builtin-math-multiply-divide');
    expect(recommendNextChoicePack('builtin-math-multiply-divide')?.packId).toBe('builtin-math-clock');
    expect(recommendNextChoicePack('builtin-math-clock')?.packId).toBe('builtin-math-number-line');
    expect(recommendNextChoicePack('builtin-math-number-line')?.packId).toBe('builtin-math-fraction-grid');
    expect(recommendNextChoicePack('builtin-math-fraction-grid')?.packId).toBe('builtin-math-life-chart');
    expect(recommendNextChoicePack('builtin-math-life-chart')).toBeNull();

    expect(recommendNextChoicePack('builtin-science-state-changes')?.packId).toBe(SCIENCE_EXTRA_PACKS[0].id);
    const lastScience = SCIENCE_EXTRA_PACKS[SCIENCE_EXTRA_PACKS.length - 1];
    expect(recommendNextChoicePack(lastScience.id)).toBeNull();
  });

  it('语文年级知识点顺延且单专题末尾返回 null', () => {
    const g1Upper = CHINESE_STUDY_GRADES[0].terms[0].topics;
    expect(recommendNextChoicePack(g1Upper[0].pack.id)?.packId).toBe(g1Upper[1].pack.id);

    const g1Lower = CHINESE_STUDY_GRADES[0].terms[1].topics;
    expect(recommendNextChoicePack(g1Lower[g1Lower.length - 1].pack.id)).toBeNull();
    expect(recommendNextChoicePack('builtin-chinese-language')).toBeNull();
  });

  it('非内置包、英语词表与未知 ID 返回 null', () => {
    expect(recommendNextChoicePack('')).toBeNull();
    expect(recommendNextChoicePack('custom-pack-1')).toBeNull();
    expect(recommendNextChoicePack('builtin-english-grade-1')).toBeNull();
    expect(recommendNextChoicePack('builtin-math-does-not-exist')).toBeNull();
  });
});

describe('shouldRecommendNextPack / nextPackForResult', () => {
  const addTo10 = MATH_STUDY_GRADES[0].terms[0].topics[0].pack;

  it('仅在内置四选一完赛且作答 ≥ 8、正确率 ≥ 95% 时推荐', () => {
    expect(NEXT_PACK_MIN_ACCURACY).toBe(0.95);
    expect(NEXT_PACK_MIN_ANSWERED).toBe(8);

    // 刚好达标：8 题全对 & 20 题 95%
    expect(shouldRecommendNextPack({
      completed: true,
      pack: addTo10,
      humanStats: [{ answered: 8, accuracy: 1 }],
    })).toBe(true);
    expect(shouldRecommendNextPack({
      completed: true,
      pack: addTo10,
      humanStats: [{ answered: 20, accuracy: 0.95 }],
    })).toBe(true);

    // 作答不足 8 题
    expect(shouldRecommendNextPack({
      completed: true,
      pack: addTo10,
      humanStats: [{ answered: 7, accuracy: 1 }],
    })).toBe(false);

    // 正确率低于 95%
    expect(shouldRecommendNextPack({
      completed: true,
      pack: addTo10,
      humanStats: [{ answered: 10, accuracy: 0.9 }],
    })).toBe(false);

    // 失败 / 未完赛
    expect(shouldRecommendNextPack({
      completed: false,
      pack: addTo10,
      humanStats: [{ answered: 12, accuracy: 1 }],
    })).toBe(false);

    // 试玩或森林闯关不触发
    expect(shouldRecommendNextPack({
      completed: true,
      pack: addTo10,
      humanStats: [{ answered: 12, accuracy: 1 }],
      isTrial: true,
    })).toBe(false);
    expect(shouldRecommendNextPack({
      completed: true,
      pack: addTo10,
      humanStats: [{ answered: 12, accuracy: 1 }],
      isForest: true,
    })).toBe(false);
  });

  it('自建四选一题包不触发推荐，双人对战任一真人达标可推荐', () => {
    const customPack: ChoicePack = {
      id: 'custom-math-1',
      subject: 'math',
      name: '家长自建',
      grade: '小学',
      builtin: false,
      questions: addTo10.questions,
    };
    expect(nextPackForResult({
      completed: true,
      pack: customPack,
      humanStats: [{ answered: 12, accuracy: 1 }],
    })).toBeNull();

    const rec = nextPackForResult({
      completed: true,
      pack: addTo10,
      humanStats: [
        { answered: 10, accuracy: 0.7 },
        { answered: 10, accuracy: 1 },
      ],
    });
    expect(rec?.packId).toBe('builtin-math-grade-1-upper-subtract-to-10');
  });
});

describe('buildNextPackBattleParams', () => {
  it('保留角色、姓名与玩法配置，切换为新题包并清空旧进度', () => {
    const addTo10 = MATH_STUDY_GRADES[0].terms[0].topics[0].pack;
    const rec = recommendNextChoicePack(addTo10.id)!;
    const prev: BattleParams = {
      listId: addTo10.id,
      listName: addTo10.name,
      words: [],
      choicePack: addTo10,
      config: { ...DEFAULT_CONFIG, maxHp: 3000 },
      chars: { p1: 'wukong', p2: 'frost' },
      names: { p1: '豆豆', p2: 'AI 陪练' },
      ai: 'easy',
      defender: { side: 'p1', wins: 2 },
      progress: {
        p1: { fresh: 8, review: 2, answered: 10 },
        p2: { fresh: 0, review: 0, answered: 0 },
      },
    };

    const next = buildNextPackBattleParams(prev, rec);
    expect(next.listId).toBe('builtin-math-grade-1-upper-subtract-to-10');
    expect(next.choicePack?.id).toBe('builtin-math-grade-1-upper-subtract-to-10');
    expect(next.choiceDifficulty).toBeUndefined();
    expect(next.chars).toEqual(prev.chars);
    expect(next.names).toEqual(prev.names);
    expect(next.ai).toBe('easy');
    expect(next.config.maxHp).toBe(3000);
    expect(next.defender).toBeUndefined();
    expect(next.progress).toBeUndefined();
  });

  it('专题包切换时按当前难度筛选题目并保留 difficulty 字段', () => {
    const rec = recommendNextChoicePack('builtin-math-add-subtract')!;
    const prev: BattleParams = {
      listId: 'builtin-math-add-subtract',
      listName: '加减法综合',
      words: [],
      choiceDifficulty: 'basic',
      config: { ...DEFAULT_CONFIG },
      chars: { p1: 'blaze', p2: 'frost' },
      names: { p1: '小明', p2: '小红' },
    };

    const next = buildNextPackBattleParams(prev, rec, 'intermediate');
    expect(next.choicePack?.id).toBe('builtin-math-multiply-divide');
    expect(next.choiceDifficulty).toBe('basic');
    expect(next.choicePack!.questions.every(q => q.difficulty === 'basic')).toBe(true);
  });
});
