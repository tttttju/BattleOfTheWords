import type { CharacterDef } from '../../characters';
import type { BattleParams } from '../../core/types';

export function isStarDuel(params: BattleParams): boolean {
  if (params.config.heroes && params.playMode !== 'coop') return true;
  const pair = [params.chars.p1, params.chars.p2];
  return params.playMode !== 'coop' && !params.ai && (params.config.boostMultiplier ?? 1) <= 1
    && pair.includes('blaze') && pair.includes('frost');
}

export function moveName(params: BattleParams, char: CharacterDef): string {
  if (!isStarDuel(params)) return char.superZh;
  const moves: Record<string, string> = {
    blaze: '烈阳狮吼', frost: '极光冰川', volt: '万雷奔腾', titan: '蒸汽轰鸣',
    sprout: '万物复苏', nova: '星河坠落', tide: '深海巨浪', breeze: '天空旋舞',
    dune: '流沙之境', ink: '墨龙出世', chime: '音浪盛典', luna: '月华降临',
  };
  return moves[char.id] || char.superZh;
}
