import { beforeEach, describe, expect, it } from 'vitest';
import {
  MAX_METRIC_EVENTS,
  clearEvents,
  exportMetrics,
  formatSummaryText,
  loadEvents,
  summarize,
  track,
  type MetricEvent,
} from '../src/core/analytics/metrics';
import { saveRoster } from '../src/core/platform/storage';

describe('本机匿名度量（F01）', () => {
  beforeEach(() => {
    clearEvents();
  });

  it('超过 600 条后丢弃最早的事件', () => {
    for (let i = 0; i < MAX_METRIC_EVENTS + 25; i++) {
      track({ e: 'home' }, 1_700_000_000_000 + i * 1000);
    }
    const events = loadEvents();
    expect(events).toHaveLength(MAX_METRIC_EVENTS);
    expect(events[0].t).toBe(1_700_000_000_000 + 25 * 1000);
  });

  it('无数据时各项比率与耗时返回 null 而非 0', () => {
    const s = summarize([], Date.now());
    expect(s.startSecMedian).toBeNull();
    expect(s.rematchRate).toBeNull();
    expect(s.reviewRate).toBeNull();
    expect(s.gamesPerDay).toBeNull();
    expect(s.avgGameSec).toBeNull();
    expect(s.activeDays7).toBe(0);
    expect(formatSummaryText(s)).toContain('—');
  });

  it('准确计算开局耗时中位数、再战率、复习率与跨日活跃天数', () => {
    const day0 = new Date(2026, 11, 14, 10, 0, 0).getTime();
    const day1 = new Date(2026, 11, 13, 19, 0, 0).getTime();
    const day2 = new Date(2026, 11, 10, 18, 0, 0).getTime();
    const events: MetricEvent[] = [
      // 第 1 局（4 天前）：耗时 4 秒，完赛有错题，点再战
      { t: day2, e: 'home' },
      { t: day2 + 4000, e: 'first-q' },
      { t: day2 + 64000, e: 'end', mode: 'duel', ms: 60000, done: true, acc: [0.8, 0.7], missed: 2 },
      { t: day2 + 67000, e: 'after', act: 'rematch' },
      // 第 2 局（昨天）：耗时 8 秒，完赛有错题，点复习
      { t: day1, e: 'home' },
      { t: day1 + 8000, e: 'first-q' },
      { t: day1 + 98000, e: 'end', mode: 'duel', ms: 90000, done: true, acc: [0.6, 0.9], missed: 3 },
      { t: day1 + 101000, e: 'after', act: 'review' },
      // 第 3 局（今天）：耗时 6 秒，完赛无错题，点回大厅（不计入复习分母）
      { t: day0, e: 'home' },
      { t: day0 + 6000, e: 'first-q' },
      { t: day0 + 126000, e: 'end', mode: 'duel', ms: 120000, done: true, acc: [1, 1], missed: 0 },
      { t: day0 + 128000, e: 'after', act: 'home' },
      // 中途退出不计入再战与复习分母
      { t: day0 + 200000, e: 'end', mode: 'duel', ms: 10000, done: false, acc: [0, 0], missed: 1 },
      { t: day0 + 201000, e: 'after', act: 'home' },
      { t: day0 + 202000, e: 'daily-stamp' },
    ];
    const s = summarize(events, day0 + 300000);
    expect(s.startSamples).toBe(3);
    expect(s.startSecMedian).toBe(6);
    expect(s.rematchNum).toBe(1);
    expect(s.rematchDen).toBe(3);
    expect(s.rematchRate).toBeCloseTo(1 / 3);
    expect(s.reviewNum).toBe(1);
    expect(s.reviewDen).toBe(2);
    expect(s.reviewRate).toBeCloseTo(0.5);
    expect(s.activeDays7).toBe(3);
    expect(s.activeDays14).toBe(3);
    expect(s.gamesTotal).toBe(3);
    expect(s.avgGameSec).toBe(90);
    expect(s.dailyStamps).toBe(1);
  });

  it('导出 JSON 不包含任何玩家名字', () => {
    saveRoster('小明\n小红\n豆豆');
    track({ e: 'open' }, 1000);
    track({ e: 'home' }, 1500);
    track({ e: 'start', mode: 'duel', subject: 'english', ai: true, quick: true }, 2000);
    track({ e: 'first-q' }, 4500);
    const json = exportMetrics(5000);
    expect(json).not.toContain('小明');
    expect(json).not.toContain('小红');
    expect(json).not.toContain('豆豆');
    const parsed = JSON.parse(json);
    expect(parsed.kind).toBe('metrics');
    expect(parsed.summary.startSecMedian).toBe(3);
  });

  it('区分首局后主动再战与全部完赛后再战，且补齐分子分母与首局完成率（N01）', () => {
    const day0 = new Date(2026, 11, 14, 10, 0, 0).getTime();
    const events: MetricEvent[] = [
      // 会话 1（上午 10:00）：第 1 局完赛 -> 点再战；第 2 局完赛 -> 点回大厅
      { t: day0, e: 'open', pid: 'pA' },
      { t: day0 + 2000, e: 'start', mode: 'duel', subject: 'english', ai: true, quick: true, pid: 'pA' },
      { t: day0 + 5000, e: 'first-q', pid: 'pA' },
      { t: day0 + 65000, e: 'end', mode: 'duel', ms: 60000, done: true, acc: [0.8, 0.7], missed: 1, pid: 'pA' },
      { t: day0 + 67000, e: 'after', act: 'rematch', pid: 'pA' },
      { t: day0 + 70000, e: 'start', mode: 'duel', subject: 'english', ai: true, quick: false, pid: 'pA' },
      { t: day0 + 130000, e: 'end', mode: 'duel', ms: 60000, done: true, acc: [0.9, 0.8], missed: 0, pid: 'pA' },
      { t: day0 + 132000, e: 'after', act: 'home', pid: 'pA' },
      // 会话 2（间隔 40 分钟，新会话）：第 1 局中途退出（未完赛）；第 2 局完赛 -> 点再战
      { t: day0 + 45 * 60 * 1000, e: 'home', pid: 'pA' },
      { t: day0 + 45 * 60 * 1000 + 1000, e: 'start', mode: 'duel', subject: 'math', ai: true, quick: true, pid: 'pA' },
      { t: day0 + 45 * 60 * 1000 + 10000, e: 'end', mode: 'duel', ms: 9000, done: false, acc: [0, 0], missed: 0, pid: 'pA' },
      { t: day0 + 45 * 60 * 1000 + 20000, e: 'start', mode: 'duel', subject: 'math', ai: true, quick: true, pid: 'pA' },
      { t: day0 + 45 * 60 * 1000 + 80000, e: 'end', mode: 'duel', ms: 60000, done: true, acc: [0.7, 0.6], missed: 2, pid: 'pA' },
      { t: day0 + 45 * 60 * 1000 + 82000, e: 'after', act: 'rematch', pid: 'pA' },
      // 会话 3（重新打开）：第 1 局完赛 -> 回大厅；随后再打一局 -> 再战
      { t: day0 + 50 * 60 * 1000, e: 'open', pid: 'pA' },
      { t: day0 + 50 * 60 * 1000 + 1000, e: 'start', mode: 'duel', subject: 'math', ai: true, quick: true, pid: 'pA' },
      { t: day0 + 50 * 60 * 1000 + 50000, e: 'end', mode: 'duel', ms: 49000, done: true, acc: [1, 0.8], missed: 0, pid: 'pA' },
      { t: day0 + 50 * 60 * 1000 + 52000, e: 'after', act: 'home', pid: 'pA' },
      { t: day0 + 51 * 60 * 1000, e: 'start', mode: 'duel', subject: 'math', ai: true, quick: true, pid: 'pA' },
      { t: day0 + 52 * 60 * 1000, e: 'end', mode: 'duel', ms: 60000, done: true, acc: [0.8, 0.8], missed: 1, pid: 'pA' },
      { t: day0 + 52 * 60 * 1000 + 2000, e: 'after', act: 'rematch', pid: 'pA' },
    ];
    const s = summarize(events, day0 + 60 * 60 * 1000);
    // 3 次会话：会话 1、3 首局完赛，会话 2 首局中途退出 -> 2/3
    expect(s.firstSessionCompletionNum).toBe(2);
    expect(s.firstSessionCompletionDen).toBe(3);
    expect(s.firstSessionCompletionRate).toBeCloseTo(2 / 3);
    // 3 次会话各自的首场完赛后动作：会话 1 rematch、会话 2 rematch、会话 3 home -> 2/3
    expect(s.firstSessionRematchNum).toBe(2);
    expect(s.firstSessionRematchDen).toBe(3);
    expect(s.firstSessionRematchRate).toBeCloseTo(2 / 3);
    // 全部 5 场完赛后动作：rematch, home, rematch, home, rematch -> 3/5
    expect(s.allMatchRematchNum).toBe(3);
    expect(s.allMatchRematchDen).toBe(5);
    expect(s.allMatchRematchRate).toBeCloseTo(3 / 5);
    expect(s.rematchRate).toBe(s.allMatchRematchRate);
    // 文案中同时包含首局再战与全部完赛后再战且口径一致
    const text = formatSummaryText(s);
    expect(text).toContain('首局后主动再战：67%（2/3）');
    expect(text).toContain('全部完赛后再战：60%（3/5）');
    expect(text).toContain('首局完成率：67%（2/3）');
  });

  it('活跃天数按匿名玩家 ID 拆分，并区分打开、有效学习、完成复习（N01）', () => {
    const d0 = new Date(2026, 11, 14, 10, 0, 0).getTime();
    const d1 = new Date(2026, 11, 13, 10, 0, 0).getTime();
    const d2 = new Date(2026, 11, 12, 10, 0, 0).getTime();
    const d3 = new Date(2026, 11, 11, 10, 0, 0).getTime();
    const events: MetricEvent[] = [
      // d3：只有设置变更与报错，不算打开、不算有效学习、不算复习
      { t: d3, e: 'setting', key: 'theme', from: 'night', to: 'academy', pid: 'pChild1' },
      { t: d3 + 1000, e: 'err', where: 'window', msg: 'oops', pid: 'pChild1' },
      // d2：孩子 1 仅打开应用但未完赛 -> 打开 +1，学习 0，复习 0
      { t: d2, e: 'open', pid: 'pChild1' },
      { t: d2 + 1000, e: 'end', mode: 'duel', ms: 5000, done: false, acc: [0, 0], missed: 0, pid: 'pChild1' },
      // d1：孩子 1 打开并完成一局普通对战 -> 打开 +1，学习 +1，复习 0
      { t: d1, e: 'open', pid: 'pChild1' },
      { t: d1 + 60000, e: 'end', mode: 'duel', ms: 60000, done: true, acc: [0.8, 0.7], missed: 0, pid: 'pChild1' },
      // d0：孩子 1 完成复习局 -> 打开 +1，学习 +1，复习 +1；孩子 2 仅拿到每日星章 -> 学习 +1，复习 +1
      { t: d0, e: 'open', pid: 'pChild1' },
      { t: d0 + 60000, e: 'end', mode: 'review', ms: 50000, done: true, acc: [0.9, 0.9], missed: 0, pid: 'pChild1' },
      { t: d0 + 120000, e: 'daily-stamp', pid: 'pChild2' },
    ];
    const s = summarize(events, d0 + 300000);
    // 全局去重日期：open=d2,d1,d0(3天)，study=d1,d0(2天)，review=d0(1天)
    expect(s.openDays7).toBe(3);
    expect(s.studyDays7).toBe(2);
    expect(s.reviewDays7).toBe(1);
    expect(s.activeDays7).toBe(2);
    // 玩家维度独立统计
    expect(s.byPlayer['pChild1'].openDays7).toBe(3);
    expect(s.byPlayer['pChild1'].studyDays7).toBe(2);
    expect(s.byPlayer['pChild1'].reviewDays7).toBe(1);
    expect(s.byPlayer['pChild2'].openDays7).toBe(0);
    expect(s.byPlayer['pChild2'].studyDays7).toBe(1);
    expect(s.byPlayer['pChild2'].reviewDays7).toBe(1);
    // 无样本玩家/空数据一律返回 null 与“暂无”
    expect(s.byPlayer['pChild2'].firstSessionRematch).toEqual({ rate: null, num: 0, den: 0 });
    expect(formatSummaryText(summarize([], d0))).toContain('暂无');
  });

  it('统计 5 分钟内连续再玩率（覆盖换题包、回主页与错题复习后的连玩）', () => {
    const t0 = new Date(2026, 11, 20, 19, 0, 0).getTime();
    const events: MetricEvent[] = [
      // 第 1 局完赛 -> 点 setup，30 秒后开第 2 局（计入连续再玩）
      { t: t0, e: 'open', pid: 'pA' },
      { t: t0 + 1000, e: 'start', mode: 'coop', subject: 'math', ai: false, quick: false, pid: 'pA' },
      { t: t0 + 40000, e: 'end', mode: 'coop', ms: 39000, done: true, acc: [1, 1], missed: 0, pid: 'pA' },
      { t: t0 + 42000, e: 'after', act: 'setup', pid: 'pA' },
      // 第 2 局完赛 -> 点 home，20 秒后回大厅并开第 3 局（计入连续再玩）
      { t: t0 + 72000, e: 'start', mode: 'dragon', subject: 'chinese', ai: false, quick: false, pid: 'pA' },
      { t: t0 + 120000, e: 'end', mode: 'dragon', ms: 48000, done: true, acc: [0.9, 1], missed: 1, pid: 'pA' },
      { t: t0 + 122000, e: 'after', act: 'home', pid: 'pA' },
      { t: t0 + 125000, e: 'home', pid: 'pA' },
      // 第 3 局完赛 -> 点 review，6 分钟后才开第 4 局（超出 5 分钟，不计入连续再玩）
      { t: t0 + 142000, e: 'start', mode: 'duel', subject: 'english', ai: false, quick: false, pid: 'pA' },
      { t: t0 + 200000, e: 'end', mode: 'duel', ms: 58000, done: true, acc: [0.8, 0.9], missed: 2, pid: 'pA' },
      { t: t0 + 202000, e: 'after', act: 'review', pid: 'pA' },
      { t: t0 + 570000, e: 'start', mode: 'duel', subject: 'math', ai: false, quick: false, pid: 'pA' },
      { t: t0 + 620000, e: 'end', mode: 'duel', ms: 50000, done: true, acc: [1, 1], missed: 0, pid: 'pA' },
      { t: t0 + 622000, e: 'after', act: 'home', pid: 'pA' },
    ];
    const s = summarize(events, t0 + 700000);
    expect(s.allMatchRematchNum).toBe(0);
    expect(s.allMatchRematchDen).toBe(4);
    expect(s.continuePlayNum).toBe(2);
    expect(s.continuePlayDen).toBe(4);
    expect(s.continuePlayRate).toBeCloseTo(0.5);
    expect(s.byPlayer['pA'].continuePlay).toEqual({ rate: 0.5, num: 2, den: 4 });
    expect(formatSummaryText(s)).toContain('5 分钟内连续再玩：50%（2/4）');
  });

  it('支持 V2.1 扩展字段与 feature 事件，并向后兼容旧版日志', () => {
    const t0 = new Date(2026, 11, 22, 19, 0, 0).getTime();
    track({ e: 'open' }, t0);
    track({ e: 'open', ver: 'abc1234' }, t0 + 500);
    track({ e: 'start', mode: 'coop', subject: 'math', ai: false, quick: true, pack: 'math-add-10', src: 'today-plan' }, t0 + 1000);
    track({ e: 'end', mode: 'coop', ms: 42000, done: true, acc: [0.95, 0], missed: 1, answered: [20, 0], aiTakeover: true }, t0 + 43000);
    track({ e: 'after', act: 'swap-hero' }, t0 + 45000);
    track({ e: 'feature', name: 'ai-takeover', act: 'accept', detail: 'coop-p2-idle' }, t0 + 46000);
    track({ e: 'start', mode: 'duel', subject: 'math', ai: true, quick: false, pack: 'math-add-20', src: 'setup' }, t0 + 60000);
    track({ e: 'end', mode: 'duel', ms: 50000, done: true, acc: [0.9, 0.7], missed: 1, answered: [10, 8] }, t0 + 110000);
    track({ e: 'after', act: 'next-pack' }, t0 + 112000);

    const events = loadEvents();
    expect(events).toHaveLength(9);
    const openAuto = events[0] as Extract<MetricEvent, { e: 'open' }>;
    const openExplicit = events[1] as Extract<MetricEvent, { e: 'open' }>;
    expect(typeof openAuto.ver).toBe('string');
    expect(openAuto.ver!.length).toBeGreaterThan(0);
    expect(openExplicit.ver).toBe('abc1234');

    const startEv = events[2] as Extract<MetricEvent, { e: 'start' }>;
    expect(startEv.pack).toBe('math-add-10');
    expect(startEv.src).toBe('today-plan');

    const endEv = events[3] as Extract<MetricEvent, { e: 'end' }>;
    expect(endEv.answered).toEqual([20, 0]);
    expect(endEv.aiTakeover).toBe(true);

    const featEv = events[5] as Extract<MetricEvent, { e: 'feature' }>;
    expect(featEv.name).toBe('ai-takeover');
    expect(featEv.act).toBe('accept');
    expect(featEv.detail).toBe('coop-p2-idle');

    // swap-hero 后 15 秒内再开下一局计入 5 分钟内连续再玩
    const s = summarize(events, t0 + 200000);
    expect(s.gamesTotal).toBe(2);
    expect(s.continuePlayNum).toBe(1);
    expect(s.continuePlayDen).toBe(2);
  });
});
