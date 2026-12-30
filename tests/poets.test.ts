import {it,expect} from 'vitest';
import {POETS,speechText} from '../src/poets/catalog';
import {STICKERS} from '../src/data/unlock-catalog';
import {BOOK_ORDER,available,GUARDIANS,classroom,progress} from '../src/core/progression/guardians';
import {CHARACTER_IDS,characterFor} from '../src/characters';
import {createTalent} from '../src/core/battle/heroes';
import {readGlory,awardGlory} from '../src/core/progression/glory';
import {DEFAULT_CONFIG} from '../src/core/types';
import {parseSettings} from '../src/core/platform/storage';
import {readFileSync} from 'node:fs';

it('八位诗人编号、出处、配音与贴纸逐项对应',()=>{
  const doc=readFileSync('docs/design/heroes/poet-heroes.md','utf8');
  expect(POETS.map(p=>p.number)).toEqual([101,102,103,104,105,106,107,108]);
  expect(new Set(POETS.map(p=>p.id)).size).toBe(8);
  expect(POETS.map(p=>p.score)).toEqual([260,680,1500,3600,450,1900,2800,5200]);
  POETS.forEach((p,i)=>{
    expect(p.series).toBe(i<4?'唐诗四友':'宋词四友');
    expect(doc).toContain(p.name+' '+p.pinyin);
    expect(doc).toContain('“'+speechText(p,'end')+'”');
    expect(speechText(p,'name')).toBe('我是'+p.name+'！');
    expect(p.reading.split(' ')).toHaveLength(p.quote.length);
    expect(p.pinyin.split(' ')).toHaveLength(p.name.length);
    for(const id of p.stickers)expect(STICKERS.find(s=>s.id===id)?.group).toBe('poetry');
  });
});

{
 it('正式包双边同选、换边、旧档、临时课堂与解锁',()=>{
  expect(CHARACTER_IDS).toHaveLength(64);
  expect(BOOK_ORDER.slice(-8)).toEqual(POETS);
  const chars={p1:'libai',p2:'sushi'};
  for(const pair of [chars,{p1:chars.p2,p2:chars.p1},{...chars,p2:'libai'}])
    expect(parseSettings(JSON.stringify({chars:pair})).chars).toEqual(pair);
  expect(readGlory(undefined,2600,0).total).toBe(5200);
  for(const p of POETS){
    const hero=GUARDIANS.find(g=>String(g.id)===p.id)!;
    expect(characterFor(hero.id).portrait).toBeTruthy();
    expect(createTalent(hero.id).hero).toBe(p.talent);
    expect(available(p.id,p.score-1)).toBe(false);
    expect(available(p.id,p.score)).toBe(true);
    try{classroom.open=true;expect(available(p.id,0)).toBe(true);expect(progress(0).owned).toBe(0);}
    finally{classroom.open=false;}
    expect(available(p.id,0)).toBe(false);
  }
  const player={correct:90,wrong:0,timeouts:0,answered:90,maxCombo:90,hpLeft:500,accuracy:1,damageDealt:3000,missedWords:[]};
  const play={listId:'a',listName:'动物',words:[],config:DEFAULT_CONFIG,names:{p1:'甲',p2:'乙'},chars:{p1:'blaze',p2:'frost'} as const};
  const result={players:{p1:player,p2:player},winner:'p1' as const,durationMs:60000};
  const points=readGlory({v:1,total:259});
  expect(awardGlory(points,{...play,trial:{started:0,step:1}},result,'p1')).toBeUndefined();
  expect(points.total).toBe(259);
  const extra={...BOOK_ORDER[0]}; Object.assign(extra,{score:260});
  GUARDIANS.push(extra);
  try{
    const gain=awardGlory(points,play,result,'p1')!;
    expect(gain.heroes).toContain(extra);
    expect(gain.heroes.map(h=>h.id)).toContain('menghaoran');
    expect(gain.heroes.length).toBeGreaterThan(2);
    expect(awardGlory(points,play,result,'p1')!.heroes).not.toContain(extra);
  }finally{GUARDIANS.pop();}
 });
}

import {poetArt} from '../src/poets/art';
import {awakened} from '../src/ui/common/legend';
it('八位诗人六图均为独立透明 WebP，正式图鉴和对战均使用对应资源',()=>{
  const distinct=new Set<string>();
  for(const p of POETS){
    const hero=GUARDIANS.find(g=>String(g.id)===p.id);
    for(const pose of ['portrait','idle','attack','hit','win','awaken'] as const){
      const src=poetArt(p.id,pose);
      expect(src).toContain(p.id+'-'+pose+'.webp');
      const folder=p.id==='libai'?'first-heroes':'poets';
      const file=readFileSync('production/prototypes/'+folder+'/art/'+p.id+'-'+pose+'.webp');
      expect(file.toString('ascii',8,16)).toBe('WEBPVP8X');
      expect(file.readUInt32LE(20)&16).toBe(16);
      if(p.id!=='libai'){
        const size=pose==='portrait'?416:512;
        for(const offset of [24,27])expect(1+(file.readUInt32LE(offset)&0xffffff)).toBe(size);
      }
      expect(hero).toBeDefined();
      if(hero)expect(pose==='awaken'?awakened(hero.id):characterFor(hero.id)[pose]).toBe(src);
      distinct.add(file.toString('base64'));
    }
  }
  expect(distinct.size).toBe(48);
});
