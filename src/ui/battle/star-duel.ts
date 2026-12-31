import type { CharacterDef } from '../../characters';
import type { BattleParams } from '../../core/types';

export function isStarDuel(params: BattleParams): boolean {
  if (params.config.heroes && params.playMode !== 'coop') return true;
  const pair = [params.chars.p1, params.chars.p2];
  return params.playMode !== 'coop' && !params.ai && (params.config.boostMultiplier ?? 1) <= 1
    && pair.includes('blaze') && pair.includes('frost');
}

export function moveName(_params: BattleParams, char: CharacterDef): string {
  return char.superZh;
}
