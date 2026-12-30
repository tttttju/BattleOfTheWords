import {expect,it} from 'vitest';
import type {} from '../production/prototypes/voice-trial/trial';
import {WeekTrial,Calibration,reviewMode,interval,liveTargets,trial} from '../scripts/mechanics/policies';
import {MASTERY_BOX_ACCURACY as prior} from '../src/core/learning/mastery';
import {fairTargets} from '../src/core/questions/selection';

const day=(i:number)=>new Date(2026,11,28+i,23).getTime();
it('按玩家跨年累计，同日去重，跨周归零，已领不补发',()=>{
  const claims=new Set<string>(),a=new WeekTrial(claims),b=new WeekTrial();
  for(const player of [a,b,new WeekTrial(claims)]){
    expect(player.record(day(0),false,false).days).toBe(0);
    for(const i of [0,2,4]){
      expect(player.record(day(i),true,false).chest).toBe(false);
      expect(player.record(day(i),true,true).chest).toBe(false);
    }
    expect(player.record(day(6),false,true).chest).toBe(player===a||player===b);
    expect(player.record(day(7),true,false).days).toBe(1);
  }
});
it('高档考法按素材可用性回退',()=>{
  for(let b=0;b<3;b++)expect(reviewMode(b,1,true,true)).toBe('en2zh');
  expect(reviewMode(3,2,true,true)).toBe('pic2en');
  expect(reviewMode(3,2,false,true)).toBe('en2zh');
  for(const b of [4,5]){
    expect(reviewMode(b,1,true,true)).toBe('listen');
    expect(reviewMode(b,1,true,false)).toBe('zh2en');
  }
});
it('按学科和难度隔离，充分采样后收敛，逆序桶合并',()=>{
  const c=new Calibration();
  for(let i=0;i<2000;i++)for(let b=0;b<6;b++)c.add('en:a',b,i<1000+b*150);
  for(const key of ['en:b','math:a'])c.predict(key).forEach((p,i)=>expect(p).toBeCloseTo(prior[i],12));
  c.predict('en:a').forEach((p,i)=>expect(p).toBeCloseTo(.5+i*.075,2));
  for(let i=0;i<100;i++){c.add('en:b',0,true);c.add('en:b',1,false);}
  const ps=c.predict('en:b');
  expect(ps[0]).toBe(ps[1]);
  expect(ps).toEqual(ps.slice().sort((a,b)=>a-b));
});
it('间隔按整数日钳制',()=>{
  for(const [w,days] of [[0,[0,1,2,5,8,36]],[3,[0,1,2,3,5,21]]] as const)
    expect(prior.map((_,b)=>interval(b,4,w,day(0)))).toEqual(days);
});
it('双边热身、同分、换边、旧档优先和极值钳制',()=>{
  const fast=Array(5).fill({ok:true,ms:1000}),slow=Array(5).fill({ok:true,ms:2000});
  expect(liveTargets(true,[0,1],fast,slow.slice(1))).toBeNull();
  expect(liveTargets(false,[.6,.61],fast,slow)?.weak).toBe('p2');
  expect(liveTargets(true,[0,1],slow,fast)?.weak).toBe('p1');
  expect(liveTargets(true,[0,1],slow.concat(fast),fast)).toBeNull();
  expect(liveTargets(false,[0,1],fast,slow)).toEqual(fairTargets(0,1));
  expect(liveTargets(true,[0,1],fast,Array(5).fill({ok:false,ms:1e9}))?.p2).toBe(.95);
});
it('存珠上限与回血严格大于三成',()=>{
  const t={...trial,perOrb:50,half:true};
  const p={hp:400,maxHp:1000};
  expect(t.extra({...p,talent:{hero:'nova',reserve:3}})).toBe(100);
  expect(t.extra({...p,talent:{hero:'ink',reserve:2}})).toBe(0);
  expect(t.heal(50,{...p,hp:700},p)).toBe(50);
  expect(t.heal(50,{...p,hp:701},p)).toBe(25);
});
