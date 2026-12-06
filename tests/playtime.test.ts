import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createParentChallenge,
  extendPlaytimeToday,
  formatPlaytime,
  formatRemainingBadge,
  getPlaytimeStatus,
  recordPlaytime,
  resetPlaytimeToday,
  setDailyLimit,
  todayKey,
  unlockPlaytimeToday,
} from '../src/core/playtime';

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

  it('默认关闭限制，开启后按已玩时长准确锁定', () => {
    const day = new Date(2026, 11, 6, 9, 0, 0);
    expect(todayKey(day)).toBe('2026-12-06');

    const initial = getPlaytimeStatus(day);
    expect(initial.enabled).toBe(false);
    expect(initial.locked).toBe(false);
    expect(formatRemainingBadge(initial)).toBe('护眼');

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
});
