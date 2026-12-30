import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { awakened, bossArt } from '../src/ui/common/legend';
import { FOREST } from '../src/core/modes/forest';
import { bossPhase } from '../src/core/battle/awakening';
import { LESSONS } from '../src/core/guide/guide';

it('28 位免费英雄（奇幻、西游、山海）均有独立觉醒，上传角色保留原图', () => {
  const forms = ([
    'blaze','frost','volt','titan','sprout','nova','tide','breeze','dune','ink','chime','luna',
    'wukong','bajie','wujing','bailong','tieshan','bullking','erlang','nezha',
    'jingwei','kui','luwu','bifang','dijiang','bo','huan','luoyu',
  ] as const).map(awakened);
  expect(forms.every(Boolean)).toBe(true);
  expect(new Set(forms).size).toBe(28);
  expect(awakened('pet-p1')).toBeUndefined();
});
it('2D 觉醒态保留出招、施法与受击动态反馈', () => {
  const legendCss = readFileSync(resolve('src/styles/legend.css'), 'utf8');
  expect(legendCss).toContain('.sp-wings-on.bt-attacking .lg-armor');
  expect(legendCss).toContain('.sp-wings-on.bt-hit .lg-armor');
  expect(legendCss).toContain('@keyframes lg-strike');
  expect(legendCss).toContain('@keyframes lg-hit');
});
it('远征图鉴与战场使用相同首领，宝箱与云海巨龙保留专属演出', () => {
  const all = FOREST.map((stage,i) => bossArt(i, stage.world));
  expect(new Set(all.filter(Boolean)).size).toBe(9);
  expect(all[3]).toBeUndefined();
  expect(all[4]).toBeUndefined();
  expect(LESSONS.forest.cards.map(c => bossArt(c.level!,c.world))).toEqual(all);
});
it('星光宝箱与云海巨龙统一为透明立体 WebP 资产且全端同步引用', () => {
  for (const name of ['starlight-chest.webp', 'cloud-dragon.webp']) {
    const buf = readFileSync(resolve('src/assets/coop', name));
    expect(buf.toString('ascii', 0, 4)).toBe('RIFF');
    expect(buf.toString('ascii', 8, 12)).toBe('WEBP');
    const chunk = buf.toString('ascii', 12, 16);
    const hasAlpha = chunk === 'VP8X' ? Boolean(buf.readUInt32LE(20) & 0x10) : chunk === 'VP8L' ? Boolean((buf.readUInt32LE(21) >> 28) & 1) : false;
    expect(hasAlpha).toBe(true);
  }
  for (const file of ['src/ui/screens/forest.ts', 'src/ui/battle/battle.ts', 'src/ui/common/guide.ts', 'src/ui/screens/spark-run.ts']) {
    const src = readFileSync(resolve(file), 'utf8');
    expect(src).toContain('assets/coop/starlight-chest.webp');
    expect(src).toContain('assets/coop/cloud-dragon.webp');
    expect(src).not.toContain('chest.svg');
    expect(src).not.toContain('cloud-dragon.svg');
  }
});
it('奇偶目标都在半程亮环，击败后收起', () => {
  for (const n of [5,6,15,24]) {
    expect(bossPhase(Math.ceil(n/2)-1,n)).toBe('calm');
    expect(bossPhase(Math.ceil(n/2),n)).toBe('rage');
    expect(bossPhase(n,n)).toBe('clear');
  }
});
