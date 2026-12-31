import { describe, expect, it } from 'vitest';
import { createChoiceBattle } from '../src/core/battle/engine';
import { adaptiveAiFromProfile, buildTodayPlan, resolveTodayPlanLaunch } from '../src/core/learning/today-plan';
import { DAILY_GOAL, choiceKey, dayKey, defaultMasteryStore, type MasteryProfile } from '../src/core/learning/mastery';
import { loadSettings } from '../src/core/platform/storage';
import type { ChoiceEntry, Settings, Subject } from '../src/core/types';
import { CHINESE_PACK } from '../src/data/chinese';
import { MATH_PACK } from '../src/data/math';
import { SCIENCE_PACK } from '../src/data/science';
import { buildChoiceReviewBattle } from '../src/ui/common/review';

function makeSettings(name = '小明', subject: Subject = 'english'): Settings {
  return {
    ...loadSettings(),
    subject,
    names: { p1: name, p2: '小红' },
  };
}

function seedChoiceItems(entries: readonly ChoiceEntry[], past: number) {
  const items: MasteryProfile['items'] = {};
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    items[choiceKey(e.id)] = { b: 1, d: past, r: 1, w: i === 0 ? 2 : 0, l: past, e };
  }
  return items;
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

  it('有足够到期英语词且今日未复习时，优先安排英语到期复习局并标明学科', () => {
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
    expect(plan.subject).toBe('english');
    expect(plan.subtitle).toContain('英语词');
    expect(plan.dueCount).toBe(4);
    expect(plan.dueWords).toHaveLength(4);
    const launch = resolveTodayPlanLaunch(plan, makeSettings('小明'));
    expect(launch.kind).toBe('review');
  });

  it('当前学科为数学/语文/科学且有到期选择题时，优先安排本学科复习局而不拉进英语', () => {
    const past = now - 86400000;
    const cases: Array<{ subject: 'math' | 'chinese' | 'science'; label: string; entries: readonly ChoiceEntry[] }> = [
      { subject: 'math', label: '数学', entries: MATH_PACK.questions.slice(0, 6) },
      { subject: 'chinese', label: '语文', entries: CHINESE_PACK.questions.slice(0, 5) },
      { subject: 'science', label: '科学', entries: SCIENCE_PACK.questions.slice(0, 4) },
    ];
    for (const c of cases) {
      const store = defaultMasteryStore();
      store.players['小明'] = {
        items: {
          // 同时存在 4 个到期英语词，验证不会被强拉进英语复习
          'w:apple': { b: 1, d: past, r: 1, w: 1, l: past, en: 'apple', zh: '苹果' },
          'w:banana': { b: 1, d: past, r: 1, w: 0, l: past, en: 'banana', zh: '香蕉' },
          'w:cat': { b: 0, d: past, r: 0, w: 2, l: past, en: 'cat', zh: '猫' },
          'w:dog': { b: 2, d: past, r: 2, w: 1, l: past, en: 'dog', zh: '狗' },
          ...seedChoiceItems(c.entries, past),
        },
        days: [dayKey(past)],
        reviewDoneDay: null,
        updatedAt: past,
      };
      const settings = makeSettings('小明', c.subject);
      const plan = buildTodayPlan(settings, store, now);
      expect(plan.stage).toBe('review');
      expect(plan.subject).toBe(c.subject);
      expect(plan.subtitle).toContain(`道${c.label}题`);
      expect(plan.subtitle).not.toContain('英语');
      expect(plan.dueChoices).toHaveLength(c.entries.length);

      const launch = resolveTodayPlanLaunch(plan, settings);
      expect(launch.kind).toBe('choice-review');
      if (launch.kind !== 'choice-review') throw new Error('expected choice-review');
      expect(launch.subject).toBe(c.subject);

      const battle = buildChoiceReviewBattle(settings, launch.subject, launch.dueChoices);
      expect(battle.review).toBe(true);
      expect(battle.choicePack?.subject).toBe(c.subject);
      expect(battle.choicePack?.questions.length).toBe(c.entries.length);
      // 引擎可直接离线开局并发出完整四选一题
      const engine = createChoiceBattle(battle.choicePack!.questions, battle.config, () => 0.2);
      const events = engine.start(now);
      const qEv = events.find((ev) => ev.type === 'question');
      expect(qEv).toBeTruthy();
      if (qEv && qEv.type === 'question') {
        expect(qEv.question.options).toHaveLength(4);
        expect(new Set(qEv.question.options).size).toBe(4);
      }
    }
  });

  it('数学学科无足够到期题时，即使有到期英语词也不强拉英语，而是走数学修炼或实战', () => {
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
    const settings = makeSettings('小明', 'math');
    const dailyPlan = buildTodayPlan(settings, store, now);
    expect(dailyPlan.stage).toBe('daily');
    expect(dailyPlan.subtitle).toContain('数学');
    expect(resolveTodayPlanLaunch(dailyPlan, settings)).toEqual({ kind: 'daily' });

    // 星章已点亮后进入数学实战推荐，而非英语
    store.players['小明'].stamps = [today];
    store.players['小明'].daily = { day: today, keys: ['c:1', 'c:2', 'c:3'] };
    store.players['小明'].agg = { [today]: [4, 4, 0] };
    const battlePlan = buildTodayPlan(settings, store, now);
    expect(battlePlan.stage).toBe('battle');
    expect(battlePlan.subtitle).toContain('数学');
    const launch = resolveTodayPlanLaunch(battlePlan, settings);
    expect(launch.kind).toBe('battle');
    if (launch.kind === 'battle') {
      expect(launch.params.choicePack?.subject).toBe('math');
    }
  });

  it('buildChoiceReviewBattle 传入不足 4 题时自动从当前学科补足四选一题包不报错', () => {
    const settings = makeSettings('小明', 'science');
    const battle = buildChoiceReviewBattle(settings, 'science', SCIENCE_PACK.questions.slice(0, 1));
    expect(battle.review).toBe(true);
    expect(battle.choicePack?.subject).toBe('science');
    expect(battle.choicePack?.questions.length).toBeGreaterThanOrEqual(4);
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
