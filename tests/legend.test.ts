import { expect, it } from 'vitest';
import { awakened, bossArt } from '../src/ui/common/legend';
import { FOREST } from '../src/core/forest';
import { bossPhase } from '../src/core/awakening';
import { LESSONS } from '../src/core/guide';

it('十二英雄独立觉醒，上传角色保留原图', () => {
  const forms = (['blaze','frost','volt','titan','sprout','nova','tide','breeze','dune','ink','chime','luna'] as const).map(awakened);
  expect(forms.every(Boolean)).toBe(true);
  expect(new Set(forms).size).toBe(12);
  expect(awakened('pet-p1')).toBeUndefined();
});
it('远征图鉴与战场使用相同首领，宝箱与云海巨龙保留专属演出', () => {
  const all = FOREST.map((stage,i) => bossArt(i, stage.world));
  expect(new Set(all.filter(Boolean)).size).toBe(9);
  expect(all[3]).toBeUndefined();
  expect(all[4]).toBeUndefined();
  expect(LESSONS.forest.cards.map(c => bossArt(c.level!,c.world))).toEqual(all);
});
it('奇偶目标都在半程亮环，击败后收起', () => {
  for (const n of [5,6,15,24]) {
    expect(bossPhase(Math.ceil(n/2)-1,n)).toBe('calm');
    expect(bossPhase(Math.ceil(n/2),n)).toBe('rage');
    expect(bossPhase(n,n)).toBe('clear');
  }
});
