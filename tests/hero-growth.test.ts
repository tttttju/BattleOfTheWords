import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CEL_STYLE_HEROES,
  PALETTE_GROWTH_HEROES,
  activeLookRewards,
  heroGrowthKind,
  isCelStyleHero,
  lookFeatureFlags,
  rewardTitleFor,
  suitForHero,
} from '../src/core/hero-growth';
import { REWARDS } from '../src/core/collection';

describe('角色成长外观架构与 3D 同步（P2）', () => {
  it('区分三类成长策略：糖糖换装、貔貅分区换色、通用极光星耀', () => {
    expect(heroGrowthKind('pet-p1', true)).toBe('suit');
    expect(heroGrowthKind('pixiu', false)).toBe('palette');
    expect(heroGrowthKind('blaze', false)).toBe('aurora');
    expect(PALETTE_GROWTH_HEROES).toContain('pixiu');
    expect(suitForHero(1, true)).toBe('tang-cat');
    expect(suitForHero(5, true)).toBe('tang-pilot');
    expect(suitForHero(15, true)).toBe('tang-knight');
    expect(suitForHero(20, false)).toBeUndefined();
    expect(rewardTitleFor(REWARDS[6], true)).toBe('十二星盘');
    expect(rewardTitleFor(REWARDS[6], false)).toBe('星耀桂冠');
  });

  it('按收藏室等级准确映射 2D 与 3D 共用的外观解锁开关', () => {
    expect(activeLookRewards(1)).toHaveLength(0);
    expect(lookFeatureFlags(1)).toEqual({
      smile: false, jump: false, trail: false, tint: false, entry: false, royal: false,
    });
    expect(lookFeatureFlags(10)).toEqual({
      smile: true, jump: true, trail: true, tint: true, entry: false, royal: false,
    });
    expect(lookFeatureFlags(20)).toEqual({
      smile: true, jump: true, trail: true, tint: true, entry: true, royal: true,
    });
  });

  it('精确登记剩余 6 位 2D 描边待重绘角色，深海奇兵 4 位与貔貅/麒麟已转定格木偶', () => {
    expect(CEL_STYLE_HEROES).toHaveLength(6);
    expect(isCelStyleHero('baize')).toBe(true);
    expect(isCelStyleHero('yinglong')).toBe(true);
    expect(isCelStyleHero('pixiu')).toBe(false);
    expect(isCelStyleHero('qilin')).toBe(false);
    expect(isCelStyleHero('otter')).toBe(false);
    expect(isCelStyleHero('crab')).toBe(false);
    expect(isCelStyleHero('blaze')).toBe(false);
    expect(isCelStyleHero('tuantuan')).toBe(false);
    const css = readFileSync(resolve('src/styles/guardians.css'), 'utf8');
    expect(css).toContain('[data-art-style="cel"]');
  });

  it('3D 舞台将收藏室 lookLevel 接入 ThreeActor 并完整清理材质资源', () => {
    const webgl = readFileSync(resolve('src/ui/battle/stage/webgl-stage.ts'), 'utf8');
    const actor = readFileSync(resolve('src/ui/battle/stage/three-actor.ts'), 'utf8');
    expect(webgl).toContain('lookLevel: setup.lookLevel');
    expect(actor).toContain('lookFeatureFlags');
    expect(actor).toContain('buildLookUpgrades');
    expect(actor).toContain('this.extraMaterials');
  });
});
