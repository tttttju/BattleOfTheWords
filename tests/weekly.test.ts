import { describe, expect, it } from 'vitest';
import {
  MASTERED_BOX,
  applyAnswer,
  defaultMasteryStore,
  ensureProfile,
  type MasteryProfile,
} from '../src/core/learning/mastery';
import type { BattleQuestion } from '../src/core/types';
import { startOfWeek, weeklyReport } from '../src/core/learning/weekly';

function wordQ(en: string, zh: string): BattleQuestion {
  return {
    id: 1,
    mode: 'en2zh',
    prompt: en,
    options: [zh, 'b', 'c', 'd'],
    answerIndex: 0,
    word: { en, zh },
  };
}

describe('本周战报（F05）', () => {
  it('跨周边界（周日到周一）与跨年归属准确', () => {
    // 2026-12-28 是周一，2027-01-03 是周日（跨年同一周）
    const sunNewYear = new Date(2027, 0, 3, 18, 0, 0).getTime();
    const mon = new Date(startOfWeek(sunNewYear));
    expect(mon.getFullYear()).toBe(2026);
    expect(mon.getMonth()).toBe(11);
    expect(mon.getDate()).toBe(28);

    const store = defaultMasteryStore();
    const p = ensureProfile(store, '小明', sunNewYear);
    // 上周日（2026-12-27）答 1 题
    const prevSun = new Date(2026, 11, 27, 20, 0, 0).getTime();
    applyAnswer(p, wordQ('apple', '苹果'), true, prevSun);
    // 本周一（2026-12-28）与本周五（2027-01-01）各答 1 题
    const thisMon = new Date(2026, 11, 28, 9, 0, 0).getTime();
    const newYearDay = new Date(2027, 0, 1, 10, 0, 0).getTime();
    applyAnswer(p, wordQ('cat', '猫'), true, thisMon);
    applyAnswer(p, wordQ('dog', '狗'), false, newYearDay);

    const r = weeklyReport(p, sunNewYear);
    expect(r.weekStartDay).toBe('2026-12-28');
    expect(r.weekEndDay).toBe('2027-01-03');
    expect(r.lastWeek.days).toBe(1);
    expect(r.lastWeek.answered).toBe(1);
    expect(r.thisWeek.days).toBe(2);
    expect(r.thisWeek.answered).toBe(2);
    expect(r.thisWeek.right).toBe(1);
    expect(r.thisWeek.accuracy).toBeCloseTo(0.5);
    expect(r.delta.days).toBe(1);
    expect(r.delta.answered).toBe(1);
    expect(r.delta.accuracyPt).toBe(-50);
    expect(r.topMissed[0].label).toBe('dog');
  });

  it('旧档案缺少 agg 字段时不报错，仍可统计天数与待复习', () => {
    const now = new Date(2026, 11, 14, 10, 0, 0).getTime(); // 周一
    const legacy: MasteryProfile = {
      items: {
        'w:apple': { b: MASTERED_BOX, d: now + 86400000, r: 5, w: 0, l: now - 1000, en: 'apple', zh: '苹果' },
        'w:bird': { b: 1, d: now - 1000, r: 1, w: 3, l: now - 1000, en: 'bird', zh: '鸟' },
      },
      days: ['2026-12-14'],
      reviewDoneDay: null,
      updatedAt: now,
    };
    const r = weeklyReport(legacy, now);
    expect(r.thisWeek.days).toBe(1);
    expect(r.thisWeek.answered).toBe(0);
    expect(r.thisWeek.accuracy).toBeNull();
    expect(r.masteredTotal).toBe(1);
    expect(r.dueNow).toBe(1);
    expect(r.topMissed[0].label).toBe('bird');
  });

  it('同一题当天反复作答，不会重复计入新掌握数', () => {
    const now = new Date(2026, 11, 14, 10, 0, 0).getTime();
    const store = defaultMasteryStore();
    const p = ensureProfile(store, '小红', now);
    // 预设一个差一档就满档且已到期的词
    p.items['w:sun'] = { b: MASTERED_BOX - 1, d: now - 1000, r: 4, w: 0, l: now - 86400000, en: 'sun', zh: '太阳' };
    const q = wordQ('sun', '太阳');
    applyAnswer(p, q, true, now);
    applyAnswer(p, q, true, now + 5000);
    applyAnswer(p, q, true, now + 10000);
    const r = weeklyReport(p, now + 20000);
    expect(r.thisWeek.answered).toBe(3);
    expect(r.thisWeek.right).toBe(3);
    expect(r.thisWeek.newlyMastered).toBe(1);
  });

  it('输出三条行动建议，每条都能回到具体玩家、知识与技能（N08）', () => {
    const now = new Date(2026, 11, 18, 19, 0, 0).getTime();
    const store = defaultMasteryStore();
    const p = ensureProfile(store, '小明', now);
    p.items['w:apple'] = {
      b: MASTERED_BOX,
      d: now + 7 * 86400000,
      r: 6,
      w: 0,
      l: now - 1000,
      fl: now - 7 * 86400000,
      l7: { at: now - 1000, ok: true, days: 7 },
      en: 'apple',
      zh: '苹果',
      src: 'builtin-food',
    };
    p.items['w:weather'] = {
      b: 1,
      d: now - 1000,
      r: 1,
      w: 3,
      l: now - 500,
      en: 'weather',
      zh: '天气',
      src: 'builtin-nature',
    };

    const r = weeklyReport(p, now, '小明');
    expect(r.playerName).toBe('小明');
    expect(r.actionAdvice).toHaveLength(3);
    const [solid, confused, tomorrow] = r.actionAdvice;

    expect(solid.kind).toBe('solid');
    expect(solid.title).toBe('已经稳固');
    expect(solid.player).toBe('小明');
    expect(solid.items).toContain('apple');
    expect(solid.skills).toContain('水果和食物');
    expect(solid.text).toContain('小明');
    expect(solid.text).toContain('apple');

    expect(confused.kind).toBe('confused');
    expect(confused.title).toBe('正在混淆');
    expect(confused.player).toBe('小明');
    expect(confused.items).toContain('weather');
    expect(confused.skills[0]).toContain('自然和天气');
    expect(confused.text).toContain('weather');

    expect(tomorrow.kind).toBe('tomorrow');
    expect(tomorrow.title).toBe('明天做什么');
    expect(tomorrow.player).toBe('小明');
    expect(tomorrow.items).toContain('weather');
    expect(tomorrow.skills).toContain('自然和天气');
    expect(tomorrow.text).toContain('继续今日修炼');
  });
});
