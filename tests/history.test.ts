import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearBattleHistory,
  loadMatchHistory,
  loadMissedStats,
  recordBattleHistory,
} from '../src/core/analytics/history';
import { DEFAULT_CONFIG, type DuelResultParams, type WordEntry } from '../src/core/types';

function makeResult(p1Missed: WordEntry[], p2Missed: WordEntry[], winner: 'p1' | 'p2' | null = 'p1'): DuelResultParams {
  return {
    battle: {
      listId: 'builtin-animals',
      listName: '动物',
      words: [
        { en: 'cat', zh: '猫' },
        { en: 'dog', zh: '狗' },
        { en: 'bear', zh: '熊' },
        { en: 'duck', zh: '鸭' },
      ],
      config: { ...DEFAULT_CONFIG },
      chars: { p1: 'blaze', p2: 'frost' },
      names: { p1: '小明', p2: '小红' },
    },
    summary: {
      winner,
      durationMs: 65000,
      players: {
        p1: { correct: 8, wrong: p1Missed.length, timeouts: 0, answered: 8 + p1Missed.length, accuracy: 0.8, maxCombo: 4, damageDealt: 1200, hpLeft: 600, missedWords: p1Missed },
        p2: { correct: 6, wrong: p2Missed.length, timeouts: 0, answered: 6 + p2Missed.length, accuracy: 0.75, maxCombo: 3, damageDealt: 900, hpLeft: 0, missedWords: p2Missed },
      },
    },
  };
}

describe('battle history & missed word stats', () => {
  beforeEach(() => {
    clearBattleHistory();
  });

  it('distinguishes total miss times from distinct match counts', () => {
    // Match 1: both p1 and p2 miss "bear" -> times=2, matches=1; only p1 misses "duck" -> times=1, matches=1
    recordBattleHistory(
      makeResult([{ en: 'bear', zh: '熊' }, { en: 'duck', zh: '鸭' }], [{ en: 'Bear', zh: '熊' }]),
      1000,
    );
    // Match 2: p2 misses "bear" again -> times=3, matches=2
    recordBattleHistory(makeResult([], [{ en: 'bear', zh: '熊' }]), 2000);

    const stats = loadMissedStats();
    expect(stats[0]).toMatchObject({ en: 'bear', times: 3, matches: 2 });
    expect(stats[1]).toMatchObject({ en: 'duck', times: 1, matches: 1 });

    const matches = loadMatchHistory();
    expect(matches).toHaveLength(2);
    expect(matches[0].at).toBe(2000);
    expect(matches[0].missedCount).toBe(1);
    expect(matches[1].missedCount).toBe(2);
  });

  it('clears all missed stats and match history cleanly', () => {
    recordBattleHistory(makeResult([{ en: 'cat', zh: '猫' }], []), 1000);
    expect(loadMissedStats()).toHaveLength(1);
    clearBattleHistory();
    expect(loadMissedStats()).toEqual([]);
    expect(loadMatchHistory()).toEqual([]);
  });
});
