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
} from '../src/core/metrics';
import { saveRoster } from '../src/core/storage';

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
});
