import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resultFeedback } from '../src/core/battle/result-feedback';
import type { ReviewGroup } from '../src/core/learning/review-groups';
import { collectMissPreviews } from '../src/core/learning/next-pack';

describe('resultFeedback', () => {
  it('零答题不显示全对', () => {
    expect(resultFeedback(0, 0)).toBe('本局还没有答题');
    expect(resultFeedback(0, 5)).toBe('本局还没有答题');
  });

  it('全对显示夸奖', () => {
    expect(resultFeedback(5, 5)).toBe('全对，太强了！');
    expect(resultFeedback(1, 1)).toBe('全对，太强了！');
  });

  it('有错题提示再练', () => {
    expect(resultFeedback(5, 4)).toBe('这些题再练练');
    expect(resultFeedback(9, 0)).toBe('这些题再练练');
  });

  it('负数作答按零处理', () => {
    expect(resultFeedback(-1, 0)).toBe('本局还没有答题');
  });
});

describe('collectMissPreviews', () => {
  it('0 错题返回空集合，不占版面', () => {
    expect(collectMissPreviews([], true)).toEqual({ items: [], total: 0 });
    expect(collectMissPreviews([], false)).toEqual({ items: [], total: 0 });
  });

  it('四选一错题去重并最多展示 3 张预览卡（含题干、正确答案与钟面信息）', () => {
    const q1 = {
      id: 'clock-1',
      difficulty: 'basic' as const,
      prompt: '钟面上是几时？',
      answer: '3时30分',
      distractors: ['4时30分', '3时', '6时30分'] as const,
      clock: {
        skill: 'read-half',
        faces: [{ hour: 3, minute: 30 }],
        kinds: ['hour-round', 'half-swap', 'swap-hands'] as const,
      },
    };
    const q2 = { id: 'tone-2', difficulty: 'basic' as const, prompt: '「小鸟」的「鸟」是第几声？', answer: '第三声', distractors: ['第一声', '第二声', '第四声'] as const };
    const q3 = { id: 'math-3', difficulty: 'basic' as const, prompt: '7 + 6 = ?', answer: '13', distractors: ['12', '14', '15'] as const };
    const q4 = { id: 'math-4', difficulty: 'basic' as const, prompt: '8 + 5 = ?', answer: '13', distractors: ['12', '14', '11'] as const };

    const groups: ReviewGroup[] = [
      { side: 'p1', owner: '小明', missed: [], missedChoices: [q1, q2] },
      { side: 'p2', owner: '小红', missed: [], missedChoices: [q2, q3, q4] },
      { side: null, owner: null, missed: [], missedChoices: [q2] },
    ];

    const res = collectMissPreviews(groups, true, 3);
    expect(res.total).toBe(4);
    expect(res.items).toHaveLength(3);
    expect(res.items[0].prompt).toBe('钟面上是几时？');
    expect(res.items[0].answer).toBe('3时30分');
    expect(res.items[0].clock?.faces[0]).toEqual({ hour: 3, minute: 30 });
    expect(res.items[1].prompt).toBe('「小鸟」的「鸟」是第几声？');
    expect(res.items[1].answer).toBe('第三声');
    expect(res.items[2].prompt).toBe('7 + 6 = ?');
    expect(res.items[2].answer).toBe('13');
  });

  it('英语错词按英文忽略大小写去重并展示中英文', () => {
    const groups: ReviewGroup[] = [
      { side: 'p1', owner: '小明', missed: [{ en: 'Always', zh: '总是' }, { en: 'seldom', zh: '很少' }], missedChoices: [] },
      { side: 'p2', owner: '小红', missed: [{ en: 'always', zh: '总是' }, { en: 'often', zh: '经常' }], missedChoices: [] },
    ];
    const res = collectMissPreviews(groups, false, 3);
    expect(res.total).toBe(3);
    expect(res.items.map(i => `${i.prompt}=${i.answer}`)).toEqual([
      'Always=总是',
      'seldom=很少',
      'often=经常',
    ]);
  });
});

describe('结算页布局与动线守卫', () => {
  it('错题直览条单屏不与奖励带重叠，换英雄·换题与进阶推荐满足触控热区与护眼检查', () => {
    const resultTs = readFileSync(resolve('src/ui/screens/result.ts'), 'utf8');
    const resultCss = readFileSync(resolve('src/styles/result-modals.css'), 'utf8');

    expect(resultTs).toContain('换英雄 · 换题');
    expect(resultTs).toContain('这包很稳啦！');
    expect(resultTs).toContain('试试下一关：');
    expect(resultTs).toContain('sc-miss-preview');
    expect(resultTs).toContain('getPlaytimeStatus().locked');

    const previewTop = Number(resultCss.match(/\.sc-miss-preview\s*\{[^}]*top:\s*(\d+)px/)?.[1] || 0);
    const previewHeight = Number(resultCss.match(/\.sc-miss-preview\s*\{[^}]*height:\s*(\d+)px/)?.[1] || 0);
    expect(previewTop).toBeGreaterThanOrEqual(576);
    expect(previewTop + previewHeight).toBeLessThanOrEqual(732);

    const setupMinH = Number(resultCss.match(/\.sc-result-foot\s+\.sc-result-setup\s*\{[^}]*min-height:\s*(\d+)px/)?.[1] || 0);
    const setupFont = Number(resultCss.match(/\.sc-result-foot\s+\.sc-result-setup\s*\{[^}]*font-size:\s*(\d+)px/)?.[1] || 0);
    expect(setupMinH).toBeGreaterThanOrEqual(90);
    expect(setupFont).toBeGreaterThanOrEqual(36);

    const nextMinH = Number(resultCss.match(/\.sc-next-pack-btn\s*\{[^}]*min-height:\s*(\d+)px/)?.[1] || 0);
    const nextFont = Number(resultCss.match(/\.sc-next-pack-btn\s*\{[^}]*font-size:\s*(\d+)px/)?.[1] || 0);
    expect(nextMinH).toBeGreaterThanOrEqual(90);
    expect(nextFont).toBeGreaterThanOrEqual(36);
  });
});
