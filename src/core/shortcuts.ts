import type { PlayerId } from './types';

export type BattleShortcut =
  | { player: PlayerId; action: 'answer'; index: number }
  | { player: PlayerId; action: 'super' | 'boost' | 'ward' | 'skip' };

export const ANSWER_KEYS: Record<PlayerId, readonly string[]> = {
  p1: ['A', 'S', 'D', 'F'],
  p2: ['J', 'K', 'L', ';'],
};

/** 每名玩家的技能与跳过键，左右键位互不重叠，方便双人共用一块键盘。 */
export const ACTION_KEYS: Record<PlayerId, { super: string; boost: string; ward: string; skip: string }> = {
  p1: { super: 'W', boost: 'Q', ward: 'E', skip: 'R' },
  p2: { super: 'P', boost: 'O', ward: 'I', skip: 'U' },
};

/** 把一次按键解析成对战动作；右侧由 AI 接管或单人闯关时忽略 P2 键位。 */
export function resolveShortcut(key: string, p2Enabled: boolean): BattleShortcut | null {
  const k = key.toLowerCase();
  for (const player of ['p1', 'p2'] as const) {
    if (player === 'p2' && !p2Enabled) continue;
    const answer = ANSWER_KEYS[player].findIndex((bound) => bound.toLowerCase() === k);
    if (answer >= 0) return { player, action: 'answer', index: answer };
    const keys = ACTION_KEYS[player];
    if (k === keys.super.toLowerCase()) return { player, action: 'super' };
    if (k === keys.boost.toLowerCase()) return { player, action: 'boost' };
    if (k === keys.ward.toLowerCase()) return { player, action: 'ward' };
    if (k === keys.skip.toLowerCase()) return { player, action: 'skip' };
  }
  return null;
}