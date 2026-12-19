import { expect, it } from 'vitest';
import { createBattle } from '../src/core/engine';
import { createAiPlayer } from '../src/core/ai';
import { BEAST_TALENTS, HERO_TRAITS } from '../src/core/heroes';
import { mulberry32 } from '../src/core/rng';
import { DEFAULT_CONFIG, PLAYERS, type CharacterId } from '../src/core/types';

const words = ['one','two','three','four','five','six'].map((en,i) => ({en, zh: String(i)}));

// 每对英雄交换左右，同一席位复用相同种子的标准 AI，消除先手与运气差异。
function simulate(p1: CharacterId, p2: CharacterId, seed: number) {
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
  return {winner:state.winner,seconds:state.endedAt!/1000};
}

it('初始英雄与瑞兽轮换左右，记录标准 AI 胜率和平均局长', () => {
  const ids = Object.keys({...HERO_TRAITS,...BEAST_TALENTS}) as CharacterId[];
  const stats = ids.map(() => ({wins:0, seconds:0, rounds:0}));
  for(let i=0;i<ids.length;i++) for(let j=i+1;j<ids.length;j++) {
    for(let seed=1;seed<=20;seed++) for(const [left,right] of [[i,j],[j,i]]) {
      const r = simulate(ids[left],ids[right],seed+100*(i*ids.length+j));
      stats[r.winner==='p1'?left:right].wins++;
      for(const n of [left,right]) { stats[n].seconds+=r.seconds; stats[n].rounds++; }
    }
  }
  stats.forEach(({wins,seconds,rounds},i) => {
    expect(rounds).toBe(40*(ids.length-1));
    console.log(ids[i], wins, (100*wins/rounds).toFixed(1)+'%',(seconds/rounds).toFixed(1)+'s');
  });
}, 20000);
