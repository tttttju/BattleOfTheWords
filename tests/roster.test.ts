import { describe, expect, it } from 'vitest';
import { drawPair, nextChallenge, rosterNames, winningStreak } from '../src/core/battle/roster';
import { DEFAULT_CONFIG, type BattleParams } from '../src/core/types';

const battle: BattleParams = {
  listId: 'test', listName: '动物', words: [], config: DEFAULT_CONFIG,
  names: { p1: '阿明', p2: '小李' }, chars: { p1: 'volt', p2: 'blaze' },
};

describe('玩家轮换', () => {
  it('清理 Excel 粘贴内容，随机抽取不同玩家', () => {
    const names = rosterNames(' 小李 \r\n阿明\t小李\n\n小张');
    expect(names).toEqual(['小李', '阿明', '小张']);
    expect(drawPair(names, () => 0)).toEqual(['小李', '阿明']);
    expect(drawPair(['阿明'])).toEqual([]);
  });

  it('赢家留在原侧，换擂主后重新计数', () => {
    const next = nextChallenge(battle, 'p2', '小张');
    expect(next.names).toEqual({ p1: '小张', p2: '小李' });
    expect(next.defender).toEqual({ side: 'p2', wins: 1 });
    expect(winningStreak(next, 'p2')).toBe(2);
    expect(winningStreak(next, 'p1')).toBe(1);
    expect(battle.names.p1).toBe('阿明');
  });
});
