import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createParentChallenge,
  DEFAULT_DAILY_LIMIT_MIN,
  DEFAULT_WARN_BEFORE_MIN,
  extendPlaytimeToday,
  formatLiveRemaining,
  formatPlaytime,
  formatRemainingBadge,
  getPlaytimeStatus,
  MAX_DAILY_LIMIT_MIN,
  recordPlaytime,
  resetPlaytimeToday,
  setDailyLimit,
  setParentGateEnabled,
  setWarnBeforeMin,
  todayKey,
  unlockPlaytimeToday,
} from '../src/core/learning/playtime';
import { createBattle } from '../src/core/battle/engine';
import { createCoopBattle } from '../src/core/battle/coop';
import { DEFAULT_CONFIG } from '../src/core/types';

describe('亲子护眼游玩时长限制', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('默认限制 20 分钟，设置后按已玩时长准确锁定', () => {
    const day = new Date(2026, 11, 6, 9, 0, 0);
    expect(todayKey(day)).toBe('2026-12-06');

    const initial = getPlaytimeStatus(day);
    expect(initial.enabled).toBe(true);
    expect(initial.dailyLimitMin).toBe(DEFAULT_DAILY_LIMIT_MIN);
    expect(initial.dailyLimitMin).toBe(20);
    expect(initial.locked).toBe(false);
    expect(initial.remainingMs).toBe(20 * 60000);
    expect(formatRemainingBadge(initial)).toBe('余 20 分');

    // 设为 0 表示不限时
    const unlimited = setDailyLimit(0, day);
    expect(unlimited.enabled).toBe(false);
    expect(unlimited.locked).toBe(false);
    expect(formatRemainingBadge(unlimited)).toBe('护眼');

    setDailyLimit(15, day);
    const s1 = recordPlaytime(6 * 60000, day);
    expect(s1.enabled).toBe(true);
    expect(s1.locked).toBe(false);
    expect(s1.remainingMs).toBe(9 * 60000);
    expect(formatRemainingBadge(s1)).toBe('余 9 分');

    // 本局超出上限后锁定
    const s2 = recordPlaytime(10 * 60000, day);
    expect(s2.usedMs).toBe(16 * 60000);
    expect(s2.remainingMs).toBe(0);
    expect(s2.locked).toBe(true);
    expect(formatRemainingBadge(s2)).toBe('已到点');
  });

  it('家长延长时长会从当前已用时长起补足完整延长时间，且支持今日临时不限', () => {
    const day = new Date(2026, 11, 6, 10, 0, 0);
    setDailyLimit(10, day);
    recordPlaytime(13 * 60000, day); // 超出 3 分钟打完本局
    expect(getPlaytimeStatus(day).locked).toBe(true);

    const ext = extendPlaytimeToday(10, day);
    expect(ext.locked).toBe(false);
    expect(ext.remainingMs).toBe(10 * 60000);

    recordPlaytime(10 * 60000, day);
    expect(getPlaytimeStatus(day).locked).toBe(true);

    const unlocked = unlockPlaytimeToday(day);
    expect(unlocked.locked).toBe(false);
    expect(formatRemainingBadge(unlocked)).toBe('今日不限');
  });

  it('跨天后自动清零已用时长与临时解锁，并保留每日上限设定', () => {
    const day1 = new Date(2026, 11, 6, 20, 0, 0);
    const day2 = new Date(2026, 11, 7, 8, 0, 0);
    setDailyLimit(20, day1);
    recordPlaytime(21 * 60000, day1);
    unlockPlaytimeToday(day1);
    expect(getPlaytimeStatus(day1).unlockedToday).toBe(true);

    const nextDay = getPlaytimeStatus(day2);
    expect(nextDay.date).toBe('2026-12-07');
    expect(nextDay.dailyLimitMin).toBe(20);
    expect(nextDay.usedMs).toBe(0);
    expect(nextDay.bonusMin).toBe(0);
    expect(nextDay.unlockedToday).toBe(false);
    expect(nextDay.locked).toBe(false);
  });

  it('重置今日计时与时长格式化输出正确', () => {
    const day = new Date(2026, 11, 6, 12, 0, 0);
    setDailyLimit(15, day);
    recordPlaytime(95000, day);
    expect(formatPlaytime(95000)).toBe('1 分 35 秒');
    expect(formatPlaytime(12 * 60000)).toBe('12 分钟');
    expect(formatPlaytime(45000)).toBe('45 秒');

    const cleared = resetPlaytimeToday(day);
    expect(cleared.usedMs).toBe(0);
    expect(cleared.locked).toBe(false);
  });

  it('家长口算验证题生成 4 个互不相同选项且包含正确答案', () => {
    const ch = createParentChallenge(() => 0.42);
    expect(ch.options).toHaveLength(4);
    expect(new Set(ch.options).size).toBe(4);
    expect(ch.options).toContain(ch.answer);
    expect(ch.prompt).toContain('=');
  });

  it('支持自定义每日上限分钟数与边界钳制', () => {
    const day = new Date(2026, 11, 6, 14, 0, 0);
    expect(setDailyLimit(25, day).dailyLimitMin).toBe(25);
    expect(setDailyLimit(25.6, day).dailyLimitMin).toBe(26);
    expect(setDailyLimit(999, day).dailyLimitMin).toBe(MAX_DAILY_LIMIT_MIN);
    expect(setDailyLimit(-5, day).dailyLimitMin).toBe(0);
    expect(setDailyLimit(Number.NaN, day).dailyLimitMin).toBe(0);
  });

  it('家长验证开关与余量提醒阈值持久化并跨天保留', () => {
    const day1 = new Date(2026, 11, 6, 16, 0, 0);
    const day2 = new Date(2026, 11, 7, 9, 0, 0);

    const init = getPlaytimeStatus(day1);
    expect(init.parentGateEnabled).toBe(true);
    expect(init.warnBeforeMin).toBe(DEFAULT_WARN_BEFORE_MIN);
    expect(init.lowRemaining).toBe(false);

    setDailyLimit(20, day1);
    setParentGateEnabled(false, day1);
    setWarnBeforeMin(5, day1);

    // 剩余 10 分钟不触发提前提醒
    expect(recordPlaytime(10 * 60000, day1).lowRemaining).toBe(false);
    // 剩余 4 分钟触发提前提醒
    const low = recordPlaytime(6 * 60000, day1);
    expect(low.lowRemaining).toBe(true);
    expect(low.locked).toBe(false);

    // 关闭提前提醒
    expect(setWarnBeforeMin(0, day1).lowRemaining).toBe(false);
    setWarnBeforeMin(10, day1);
    expect(getPlaytimeStatus(day1).lowRemaining).toBe(true);

    // 跨天后保留开关与阈值，且已用清零后不触发提醒
    const next = getPlaytimeStatus(day2);
    expect(next.parentGateEnabled).toBe(false);
    expect(next.warnBeforeMin).toBe(10);
    expect(next.lowRemaining).toBe(false);
  });

  it('兼容旧版存储数据（缺少新字段时使用默认值）', () => {
    const day = new Date(2026, 11, 6, 18, 0, 0);
    localStorage.setItem(
      'wordarena.playtime.v1',
      JSON.stringify({ dailyLimitMin: 15, date: '2026-12-06', usedMs: 0, bonusMin: 0, unlockedToday: false }),
    );
    const st = getPlaytimeStatus(day);
    expect(st.dailyLimitMin).toBe(15);
    expect(st.parentGateEnabled).toBe(true);
    expect(st.warnBeforeMin).toBe(DEFAULT_WARN_BEFORE_MIN);

    // 缺少每日上限字段时使用新的默认值 20 分钟
    localStorage.setItem(
      'wordarena.playtime.v1',
      JSON.stringify({ date: '2026-12-06', usedMs: 0 }),
    );
    expect(getPlaytimeStatus(day).dailyLimitMin).toBe(DEFAULT_DAILY_LIMIT_MIN);
  });

  it('formatLiveRemaining 能结合本局进行时长实时扣减并在不足 1 分钟时显示秒数', () => {
    const day = new Date(2026, 11, 6, 19, 0, 0);
    const st = setDailyLimit(10, day);
    expect(formatLiveRemaining(st, 0)).toEqual({ text: '余 10 分', locked: false, warn: false });
    // 进入 5 分钟预警区
    expect(formatLiveRemaining(st, 6 * 60000)).toEqual({ text: '余 4 分', locked: false, warn: true });
    // 不足 1 分钟精确到秒
    expect(formatLiveRemaining(st, 9 * 60000 + 15000)).toEqual({ text: '余 45 秒', locked: false, warn: true });
    // 到点后显示已到点
    expect(formatLiveRemaining(st, 10 * 60000 + 2000)).toEqual({ text: '已到点', locked: true, warn: false });
    // 今日不限与关闭限时
    expect(formatLiveRemaining(unlockPlaytimeToday(day), 5 * 60000)).toEqual({ text: '今日不限', locked: false, warn: false });
    expect(formatLiveRemaining(setDailyLimit(0, day), 5 * 60000)).toEqual({ text: '护眼', locked: false, warn: false });
  });

  it('对战与合作引擎未开局或暂停挂机期间不把暂停时间计入 durationMs', () => {
    const words = [
      { en: 'apple', zh: '苹果' },
      { en: 'banana', zh: '香蕉' },
      { en: 'cat', zh: '猫' },
      { en: 'dog', zh: '狗' },
    ];
    const duel = createBattle(words, { ...DEFAULT_CONFIG, timePerQuestion: 0 });
    duel.update(5000);
    expect(duel.summary().durationMs).toBe(0);
    duel.start(10000);
    duel.update(22000);
    duel.pause(25000);
    // 模拟暂停期间持续渲染帧推进
    duel.update(625000);
    expect(duel.summary().durationMs).toBe(15000);

    const coop = createCoopBattle(words, { ...DEFAULT_CONFIG, timePerQuestion: 0 });
    coop.update(4000);
    expect(coop.summary().durationMs).toBe(0);
    coop.start(10000);
    coop.update(18000);
    coop.pause(20000);
    coop.update(320000);
    expect(coop.summary().durationMs).toBe(10000);
  });
});
