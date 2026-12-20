import { REWARDS, type Reward } from './collection';
import { TANG_REWARDS, tangSuit } from './tang-growth';
import type { CharacterId } from './types';

export type HeroGrowthKind = 'suit' | 'palette' | 'aurora';

/** 视觉画风分类：用于对尚未完成木偶重绘的 2D 描边批次做温和光影收敛，并供美术巡检对齐。 */
export const CEL_STYLE_HEROES: readonly CharacterId[] = [
  'pixiu', 'qilin', 'baize', 'jiuwei', 'suanni', 'xiezhi', 'diting', 'yinglong',
  'otter', 'pearl', 'penguin', 'crab',
];

const CEL_SET = new Set<string>(CEL_STYLE_HEROES);

/** 逐级局部分区换色英雄清单（可声明式扩展，供 2D/图鉴/结算统一复用）。 */
export const PALETTE_GROWTH_HEROES: readonly CharacterId[] = ['pixiu'];
const PALETTE_SET = new Set<string>(PALETTE_GROWTH_HEROES);

export function isCelStyleHero(id: string): boolean {
  return CEL_SET.has(id);
}

export function heroGrowthKind(id: string, tangCat = false): HeroGrowthKind {
  if (tangCat) return 'suit';
  if (PALETTE_SET.has(id)) return 'palette';
  return 'aurora';
}

export function activeLookRewards(level: number): readonly Reward[] {
  return REWARDS.filter(r => r.level <= level && r.id !== 'base');
}

export function lookFeatureFlags(level: number) {
  return {
    smile: level >= REWARDS[1].level,
    jump: level >= REWARDS[2].level,
    trail: level >= REWARDS[3].level,
    tint: level >= REWARDS[4].level,
    entry: level >= REWARDS[5].level,
    royal: level >= REWARDS[6].level,
  };
}

export function suitForHero(level: number, tangCat = false): string | undefined {
  return tangCat ? tangSuit(level) : undefined;
}

export function rewardTitleFor(item: Reward, tangCat = false): string {
  return tangCat ? TANG_REWARDS[item.id] : item.name;
}
