import { describe, expect, it } from 'vitest';
import { pickPlayerBadge } from '../src/core/battle/badges';
import type { PlayerSummary } from '../src/core/types';

function sum(patch: Partial<PlayerSummary> = {}): PlayerSummary {
  return {
    correct: 0,
    wrong: 0,
    timeouts: 0,
    answered: 0,
    accuracy: 0,
    maxCombo: 0,
    damageDealt: 0,
    hpLeft: 1000,
    missedWords: [],
    ...patch,
  };
}

describe('pickPlayerBadge', () => {
  it('awards flawless master when at least 3 answered with zero mistakes', () => {
    const b = pickPlayerBadge(sum({ correct: 5, answered: 5, accuracy: 1, maxCombo: 5 }), true, false);
    expect(b.title).toBe('零失误大师');
  });

  it('awards comeback badge when winning with low HP left', () => {
    const b = pickPlayerBadge(sum({ correct: 9, wrong: 1, answered: 10, accuracy: 0.9, hpLeft: 1 }), true, false);
    expect(b.title).toBe('绝地翻盘');
  });

  it('awards combo badge for 5+ max combo', () => {
    const b = pickPlayerBadge(sum({ correct: 6, wrong: 2, answered: 8, accuracy: 0.75, maxCombo: 5 }), false, false);
    expect(b.title).toBe('连击小达人');
    expect(b.cheer).toContain('5');
  });

  it('awards specific encouragement to a losing player with solid correct count', () => {
    const b = pickPlayerBadge(sum({ correct: 6, wrong: 4, answered: 10, accuracy: 0.6, maxCombo: 2, hpLeft: 0 }), false, false);
    expect(b.title).toBe('越战越勇');
    expect(b.cheer).toContain('6');
  });

  it('gives draw and default challenger badges gracefully', () => {
    expect(pickPlayerBadge(sum({ correct: 1, wrong: 1, answered: 2 }), false, true).title).toBe('势均力敌');
    expect(pickPlayerBadge(sum({ correct: 2, wrong: 3, answered: 5 }), false, false).title).toBe('勇敢挑战者');
  });
});
