import { expect, it } from 'vitest';
import { MAX_LEVEL } from '../src/core/collection';
import { nextPracticeLevel } from '../src/core/guide-practice';
import { BOOK_ORDER } from '../src/core/guardians';
import { PALETTE } from '../src/ui/common/pixiu';
import { BEAST_TALENTS, createTalent } from '../src/core/heroes';

it('貔貅每级不同色，试穿满级后循环', () => {
  expect(new Set(PALETTE.map(p => p[1])).size).toBe(MAX_LEVEL);
  expect(PALETTE.map(p => p[0]).slice(0,5)).toEqual(['金黄','翡翠绿','冰蓝','紫晶','赤金']);
  expect(nextPracticeLevel(1)).toBe(2);
  expect(nextPracticeLevel(MAX_LEVEL)).toBe(1);
});

it('每页四位同系列，八位瑞兽均有独立的内嵌音频与进阶天赋', () => {
  const clips = import.meta.glob<string>('../src/assets/beast-voice/*.mp3',{eager:true,import:'default'});
  for (let i=0; i<BOOK_ORDER.length; i+=4) {
    expect(new Set(BOOK_ORDER.slice(i,i+4).map(g => g.series)).size).toBe(1);
  }
  for (const g of BOOK_ORDER) if ('pinyin' in g) {
    expect(clips['../src/assets/beast-voice/'+g.id+'.mp3']).toBeTruthy();
    expect(createTalent(g.id).hero).toBe(BEAST_TALENTS[g.id]);
  }
});
