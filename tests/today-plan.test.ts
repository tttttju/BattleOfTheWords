import { describe, expect, it } from 'vitest';
import { adaptiveAiFromProfile, buildTodayPlan, resolveTodayPlanLaunch } from '../src/core/learning/today-plan';
import { DAILY_GOAL, dayKey, defaultMasteryStore, type MasteryProfile } from '../src/core/learning/mastery';
import { loadSettings } from '../src/core/platform/storage';
import type { Settings } from '../src/core/types';

function makeSettings(name = '小明'): Settings {
  return {
    ...loadSettings(),
    names: { p1: name, p2: '小红' },
  };
}

describe('今日修炼统一编排（N06）', () => {
  const now = new Date(2026, 11, 18, 19, 0, 0).getTime();
  const today = dayKey(now);

  it('新玩家优先进入每日修炼点亮星章，并给出家长一句行动提示', () => {
    const store = defaultMasteryStore();
    const plan = buildTodayPlan(makeSettings('小明'), store, now);
    expect(plan.stage).toBe('daily');
    expect(plan.title).toBe('继续今日修炼');
    expect(plan.dailyCount).toBe(0);
    expect(plan.dailyGoal).toBe(DAILY_GOAL);
    expect(plan.parentSummary).toContain('小明');
    expect(resolveTodayPlanLaunch(plan, makeSettings('小明'))).toEqual({ kind: 'daily' });
  });

  it('有足够到期英语词且今日未复习时，优先安排到期复习局', () => {
    const store = defaultMasteryStore();
    const past = now - 86400000;
    store.players['小明'] = {
      items: {
        'w:apple': { b: 1, d: past, r: 1, w: 1, l: past, en: 'apple', zh: '苹果' },
        'w:banana': { b: 1, d: past, r: 1, w: 0, l: past, en: 'banana', zh: '香蕉' },
        'w:cat': { b: 0, d: past, r: 0, w: 2, l: past, en: 'cat', zh: '猫' },
        'w:dog': { b: 2, d: past, r: 2, w: 1, l: past, en: 'dog', zh: '狗' },
      },
      days: [dayKey(past)],
      reviewDoneDay: null,
      updatedAt: past,
    };
    const plan = buildTodayPlan(makeSettings('小明'), store, now);
    expect(plan.stage).toBe('review');
    expect(plan.dueCount).toBe(4);
    expect(plan.dueWords).toHaveLength(4);
    const launch = resolveTodayPlanLaunch(plan, makeSettings('小明'));
    expect(launch.kind).toBe('review');
  });

  it('星章已点亮后引导 1 局自适应难度实战，达标后标记今日修炼已达标', () => {
    const store = defaultMasteryStore();
    const profile: MasteryProfile = {
      items: {
        'w:weather': { b: 2, d: now + 86400000, r: 2, w: 2, l: now - 1000, en: 'weather', zh: '天气' },
      },
      days: [today],
      daily: { day: today, keys: ['w:a', 'w:b', 'w:c'] },
      stamps: [today],
      agg: { [today]: [5, 5, 1] },
      reviewDoneDay: today,
      updatedAt: now,
    };
    store.players['小明'] = profile;
    const midPlan = buildTodayPlan(makeSettings('小明'), store, now);
    expect(midPlan.stage).toBe('battle');
    expect(midPlan.parentSummary).toContain('weather');
    const launch = resolveTodayPlanLaunch(midPlan, makeSettings('小明'));
    expect(launch.kind).toBe('battle');

    // 当日答题 >= 8 题且近期正确率 > 88% -> 达标 + 推荐 hard
    profile.agg = { [today]: [10, 9, 2] };
    expect(adaptiveAiFromProfile(profile, now)).toBe('hard');
    const donePlan = buildTodayPlan(makeSettings('小明'), store, now);
    expect(donePlan.stage).toBe('done');
    expect(donePlan.title).toBe('今日修炼已达标');

    // 近期正确率偏低 (< 72%) -> 自动回落 easy 护住 75%～85% 目标区间
    profile.agg = { [today]: [10, 6, 0] };
    expect(adaptiveAiFromProfile(profile, now)).toBe('easy');
  });
});
