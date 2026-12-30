import {POETS,speechText} from '../../src/poets/catalog';
import {BOOK_ORDER} from '../../src/core/progression/guardians';
import {CHARACTER_IDS} from '../../src/characters';
import {createTalent,HERO_TRAITS,BEAST_TALENTS} from '../../src/core/battle/heroes';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
assert.deepEqual(BOOK_ORDER.slice(-8),POETS);
assert.equal(new Set(CHARACTER_IDS).size,64);
const rows=POETS.map(p=>{
 const stats={wins:0,seconds:0,n:0};
 assert.equal(createTalent(p.id).hero,p.talent);
 return {number:p.number,id:p.id,name:p.name,score:p.score,talent:p.talent,
  weeks:[100,250,500].map(points=>Math.ceil(p.score/points)),
  clips:['name','end'].map(kind=>({kind,text:speechText(p,kind),reading:kind==='name'?'wǒ shì '+p.pinyin:p.reading})),stats};
});
const words=["one","two","three","four","five","six"].map((en,i)=>({en,zh:String(i)}));
const ids=CHARACTER_IDS;
const rotation=Object.keys({...HERO_TRAITS,...BEAST_TALENTS});
assert.equal(rotation.length,24);
for(const row of rows)row.groups=[20,24].map(size=>({size,wins:0,n:0,seconds:0}));
let games=0;
for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
 const seats=[i,j].map(k=>rows.find(row=>row.id===ids[k]));
 if(!seats.some(Boolean))continue;
 for(let n=1;n<=20;n++)for(const swap of [0,1]){
   const pair=swap?[j,i]:[i,j];
   const r=simulate(ids[pair[0]],ids[pair[1]],n+100*(i*ids.length+j));
   const winner=r.winner==='p1'?swap:1-swap;
   seats.forEach((seat,k)=>{
     if(!seat)return;
     seat.stats.n++;seat.stats.seconds+=r.seconds;
     if(k===winner)seat.stats.wins++;
     for(const g of seat.groups)if(rotation.slice(0,g.size).includes(ids[k?i:j])){
       g.n++;g.seconds+=r.seconds;if(k===winner)g.wins++;
     }
   });
   games++;
 }
}
for(const {name,groups,stats:s} of rows){
 for(const g of groups){
   assert.equal(g.n,40*g.size);
   g.rate=+(100*g.wins/g.n).toFixed(2);
   g.meanSeconds=+(g.seconds/g.n).toFixed(2);
   g.pass=g.wins*100>=45*g.n && g.wins*100<=55*g.n;
   delete g.seconds;
 }
 console.log(name,groups.map(g=>g.rate));
 assert.equal(s.n,2520);
 s.rate=+(100*s.wins/s.n).toFixed(2);
 s.meanSeconds=+(s.seconds/s.n).toFixed(2);
 s.pass=s.wins*100>=45*s.n&&s.wins*100<=55*s.n;
 delete s.seconds;
}
console.table(rows.map(p=>({name:p.name,...p.stats})));
writeFileSync('dist-poets/results.json',JSON.stringify({games,weeklyAssumptions:[100,250,500],rows},null,2));

import { createBattle } from '../../src/core/battle/engine';
import { createAiPlayer } from '../../src/core/battle/ai';
import { mulberry32 } from '../../src/core/rng';
import { DEFAULT_CONFIG, PLAYERS } from '../../src/core/types';


// 每对英雄交换左右，同一席位复用相同种子的标准 AI，消除先手与运气差异。
function simulate(p1,p2,seed) {
  const e = createBattle(words, { ...DEFAULT_CONFIG, heroes: {p1, p2} }, mulberry32(seed));
  const state = e.state;
  const ai = {p1:createAiPlayer('normal',mulberry32(seed*2)),p2:createAiPlayer('normal',mulberry32(seed*2+1))};
  e.start(0);
  for (let t=100;t<=180000 && state.status==='fighting';t+=100) {
    e.update(t);
    for (const id of PLAYERS) {
      const a = ai[id].step(id==='p2' ? state : {
        ...state, players:{p1:state.players.p2,p2:state.players.p1},
      },t);
      if (a?.type==='answer') e.answer(id,a.index,t);
      if (a?.type==='super') e.releaseSuper(id,t);
      if (a?.type==='guard') e.releaseGuard(id,t);
      if (a?.type==='boost') e.releaseBoost(id,t);
    }
  }
  if (!state.winner) throw Error('超时 ' + p1 + ' / ' + p2);
  return {winner:state.winner,seconds:state.endedAt/1000};
}

assert.equal(games,19040);
for(const row of rows)assert.ok(row.stats.pass && row.groups.every(g=>g.pass),row.name+' 未通过 D10');
