import { expect, it } from 'vitest';
import { CHARACTER_IDS } from '../src/characters';
import { createBattle } from '../src/core/battle/engine';
import { createAiPlayer } from '../src/core/battle/ai';
import { BEAST_TALENTS, EXTRA_TALENTS, HERO_TRAITS, createTalent, trait } from '../src/core/battle/heroes';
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

// D10 扩容平衡门禁：K04 起新增英雄换边模拟胜率必须落在 45%～55%；
// 既有已发布英雄（初代 12 + 上古瑞兽 8 + 深海奇兵 4）守住 40%～60% 防回归基线（待 D8 专项微调星）。
const NEW_HERO_WINRATE_MIN = 0.45;
const NEW_HERO_WINRATE_MAX = 0.55;
const LEGACY_WINRATE_MIN = 0.40;
const LEGACY_WINRATE_MAX = 0.60;
const LEGACY_BALANCE_IDS = new Set<string>([
  'blaze', 'frost', 'volt', 'sprout', 'nova', 'tide',
  'breeze', 'dune', 'ink', 'chime', 'luna', 'ember',
  'pixiu', 'qilin', 'baize', 'jiuwei', 'suanni', 'xiezhi', 'diting', 'yinglong',
  'otter', 'pearl', 'penguin', 'crab',
]);

it('初始英雄与瑞兽轮换左右，记录标准 AI 胜率并校验 D10 平衡门禁', () => {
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
    const id = ids[i];
    const rate = wins / rounds;
    const isLegacy = LEGACY_BALANCE_IDS.has(id);
    const min = isLegacy ? LEGACY_WINRATE_MIN : NEW_HERO_WINRATE_MIN;
    const max = isLegacy ? LEGACY_WINRATE_MAX : NEW_HERO_WINRATE_MAX;
    expect(rate, `${id} 胜率 ${(rate * 100).toFixed(1)}% 越界 [${min * 100}%, ${max * 100}%]`).toBeGreaterThanOrEqual(min);
    expect(rate, `${id} 胜率 ${(rate * 100).toFixed(1)}% 越界 [${min * 100}%, ${max * 100}%]`).toBeLessThanOrEqual(max);
    console.log(id, wins, (100*rate).toFixed(1)+'%',(seconds/rounds).toFixed(1)+'s');
  });
}, 20000);

it('全部 64 位已发布英雄均有显式进阶天赋配置且文案与内核一致', () => {
  const validArchetypes = new Set<string>([...Object.keys(HERO_TRAITS), 'xiezhi']);
  const explicit = new Set<string>([
    ...Object.keys(HERO_TRAITS),
    ...Object.keys(BEAST_TALENTS),
    ...Object.keys(EXTRA_TALENTS),
  ]);
  expect(CHARACTER_IDS).toHaveLength(64);
  for (const id of CHARACTER_IDS) {
    expect(explicit.has(id), `${id} 缺少显式进阶天赋映射`).toBe(true);
    const resolved = createTalent(id).hero;
    expect(validArchetypes.has(resolved), `${id} 映射的天赋 ${resolved} 无效`).toBe(true);
    expect(trait(id)).toBeTruthy();
  }
  expect(trait('bo')).toContain('破盾');
  expect(createTalent('wukong').hero).toBe('blaze');
  expect(createTalent('vermilion').hero).toBe('luna');
  expect(createTalent('basalt').hero).toBe('frost');
});
