import { describe, expect, it } from 'vitest';
import { createBattle } from '../src/core/battle/engine';
import { createCoopBattle } from '../src/core/battle/coop';
import { createAiPlayer, createCoopAiPlayer } from '../src/core/battle/ai';
import { mulberry32 } from '../src/core/rng';
import { HERO_TRAITS } from '../src/core/battle/heroes';
import { DEFAULT_CONFIG, type CharacterId, type PlayerId } from '../src/core/types';

const words = ['one','two','three','four','five','six'].map((en,i) => ({en, zh: String(i)}));
// 测试固定 2000 血，与对局档位（3000 / 5000 / 10000）解耦
const config = { ...DEFAULT_CONFIG, maxHp: 2000, feedbackMs: 0, timePerQuestion: 0 };
const heroes = Object.keys(HERO_TRAITS) as CharacterId[];
function duel(p1: CharacterId, p2: CharacterId = 'sprout') {
  const e = createBattle(words, { ...config, heroes: { p1, p2 } }, mulberry32(4));
  e.start(0);
  return e;
}
function dragon(length: 'short' | 'long' = 'short', demonDamage = 250) {
  const e = createCoopBattle(words, { ...config, dragon: length, demonDamage }, mulberry32(5), 1);
  e.start(0);
  return e;
}
function play(e: ReturnType<typeof duel> | ReturnType<typeof dragon>, id: PlayerId, n: number, correct = true) {
  for (let i = 0; i < n; i++) {
    const q = e.state.players[id].question!;
    e.answer(id, (q.answerIndex + (correct ? 0 : 1)) % 4, 100 + i);
    e.update(100 + i);
  }
}
function ready(p: ReturnType<typeof duel>['state']['players']['p1']) {
  p.charge = 3;
  p.superReady = true;
}
describe('进阶对战', () => {
  it('经典不启用天赋与守护，上传角色沿用通用规则', () => {
    const e = createBattle(words, config);
    e.start(0);
    play(e, 'p1', 3);
    expect(e.releaseGuard('p1', 500)).toEqual([]);
    expect(e.state.players.p1.damageDealt).toBe(470);
    expect(duel('pet-p1').state.players.p1.talent?.hero).toBe('tide');
  });
  it('守护阻挡普攻和爆发，保命盾最后消耗，暂停不消耗守护', () => {
    const e = duel('dune');
    const {p1,p2} = e.state.players;
    ready(p1);
    p1.hp = 20;
    e.releaseGuard('p1', 1);
    expect(e.releaseGuard('p1', 2)).toEqual([]);
    expect(e.releaseBoost('p1', 3)).toEqual([]);
    expect(e.releaseSuper('p1', 4)).toEqual([]);
    ready(p2);
    e.releaseSuper('p2', 10);
    play(e, 'p2', 1);
    expect(p1.talent?.barrier).toBe(20);
    expect(p1.shields).toBe(1);
    play(e, 'p1', 1);
    expect(p1.damageDealt).toBe(220);
    expect(p1.talent?.counter).toBe(false);
    e.pause(200); e.resume(10200);
    expect(p1.talent?.until).toBe(18001);
    e.answer('p2', p2.question!.answerIndex, 18001);
    expect(p1.hp).toBe(1);
    expect(p1.shields).toBe(0);
  });
  it('强化只持续三次普攻，技能不可重复花费', () => {
    const e = duel('tide');
    ready(e.state.players.p1);
    e.releaseBoost('p1', 1);
    expect(e.releaseGuard('p1', 2)).toEqual([]);
    play(e,'p1',4);
    expect(e.state.players.p1.damageDealt).toBe(150+225+330+55+220);
    expect(e.state.players.p1.charge).toBe(1);
  });
  it('焰、潮、墨各自的伤害节奏', () => {
    for (const [id, extra] of [['blaze',65],['tide',55],['ink',110]] as const) {
      const e = duel(id);
      play(e,'p1',4);
      expect(e.state.players.p1.damageDealt).toBe(690 + extra);
    }
  });
  it('霜不叠盾、钢只减伤一次、芽不超量回血', () => {
    const e = duel('frost','titan');
    play(e,'p1',6);
    expect(e.state.players.p1.talent?.ice).toBe(80);
    expect(e.state.players.p1.damageDealt).toBe(100+150+220*4-180);
    play(e,'p2',1);
    expect(e.state.players.p1.hp).toBe(1980);
    const s = duel('sprout');
    s.state.players.p1.hp = 1910;
    play(s,'p1',2);
    expect(s.state.players.p1.hp).toBe(1965);
    play(s,'p1',2);
    expect(s.state.players.p1.hp).toBe(2000);
  });
  it('雷、星、月额外充能有上限，星释放后返还储备', () => {
    const e = duel('volt','luna');
    e.state.players.p2.hp = 1000;
    play(e,'p2',1);
    expect(e.state.players.p2.charge).toBe(2);
    play(e,'p1',4);
    expect(e.state.players.p1.superReady).toBe(true);
    const n = duel('nova');
    play(n,'p1',7);
    expect(n.state.players.p1.talent?.reserve).toBe(2);
    n.releaseSuper('p1',500);
    expect(n.state.players.p1.charge).toBe(2);
    expect(n.state.players.p1.talent?.reserve).toBe(0);
  });
  it('风仅一次保连，音提升爆发', () => {
    const e = duel('breeze','chime');
    play(e,'p1',1);
    play(e,'p1',1,false);
    expect(e.state.players.p1.combo).toBe(1);
    play(e,'p1',1,false);
    expect(e.state.players.p1.combo).toBe(0);
    ready(e.state.players.p2);
    e.releaseSuper('p2',500);
    expect(e.state.players.p2.damageDealt).toBe(350);
  });
  it('十二位英雄新局重置，AI 按战况选技能', () => {
    expect(heroes).toHaveLength(12);
    for (const id of heroes) {
      for (const skill of ['super','guard','boost']) {
        const e = duel('volt',id);
        const {p1,p2} = e.state.players;
        expect(p2.talent).toMatchObject({used:false, reserve:0, barrier:0, ice:0, counter:false});
        ready(p2);
        if (skill === 'guard') { ready(p1); p2.hp = 900; }
        if (skill === 'boost') p2.combo = 3;
        const ai = createAiPlayer('hard',mulberry32(7));
        ai.step(e.state, 1);
        expect(ai.step(e.state, 501)?.type).toBe(skill);
      }
    }
  });
});

describe('云海巨龙', () => {
  it('快方支援不耗目标题，破盾和合击都必须双方参与', () => {
    const e = dragon();
    const d = e.state.dragon!;
    e.state.players.p2.hp = 1800;
    play(e,'p1',3);
    expect(d.left).toBe(17);
    expect(d.assists).toBe(2);
    expect(e.state.players.p2.hp).toBe(2000);
    play(e,'p2',3);
    expect(d.stage).toBe(1);
    play(e,'p1',2);
    expect(d.stage).toBe(2);
    play(e,'p1',5);
    expect(d.stage).toBe(3);
    expect(e.smash('p1',500)).toEqual([]);
    expect(e.state.hitsLanded).toBe(11);
    const {p2} = e.state.players;
    expect(e.answer('p2',p2.question!.answerIndex,600).map(ev=>ev.type)).toEqual(['correct','hit','end']);
    expect(e.answer('p2',p2.question!.answerIndex,600)).toEqual([]);
    expect(e.summary()).toMatchObject({outcome:'cleared', comboStrikes:1, dragon:{left:6,assists:2}});
  });
  it('余题刚好可赢，不足立即结束，长局独立目标，重开不继承', () => {
    const e = dragon('long',0);
    play(e,'p2',8,false);
    expect(e.state.status).toBe('fighting');
    for (let i=0;i<8;i++) { play(e,'p1',1); play(e,'p2',1); }
    expect(e.summary()).toMatchObject({outcome:'cleared',targetHits:16,dragon:{left:0}});
    const f = dragon('short',0);
    play(f,'p1',6,false);
    expect(f.skip('p2',500).map(ev=>ev.type)).toEqual(['skip','end']);
    expect(f.summary().outcome).toBe('defeated');
    expect(dragon().state.dragon).toMatchObject({stage:0,left:18,assists:0});
  });
  it('倒地结束，不等待无法参与的队友', () => {
    const e = dragon('short',3000);
    play(e,'p1',2,false);
    expect(e.summary().outcome).toBe('defeated');
    expect(e.state.status).toBe('ended');
  });
  it('支援每两次加倍，音在破盾后为全队回血', () => {
    const e = createCoopBattle(words, { ...config, dragon: 'short', dragonHarmony: true });
    e.start(0);
    const {p1,p2} = e.state.players;
    p1.hp = p2.hp = 1000;
    play(e,'p1',3);
    expect(p2.hp).toBe(1360);
    play(e,'p2',3);
    play(e,'p1',2);
    expect([p1.hp,p2.hp]).toEqual([1150,1510]);
  });
  it('AI 能与真人配合完成四个阶段', () => {
    const e = dragon();
    const ai = createCoopAiPlayer('normal',()=>0);
    for (let t=100;t<30000 && e.state.status==='fighting';t+=100) {
      e.update(t);
      const a = ai.step(e.state,t);
      if (a?.type==='answer') e.answer('p2',a.index,t);
      if (t%1500===0) e.answer('p1',e.state.players.p1.question!.answerIndex,t);
    }
    expect(e.state.outcome).toBe('cleared');
  });
});

it('獬豸只消耗现有护盾，额外破盾不扣生命', () => {
  const e = duel('xiezhi','frost');
  const f = e.state.players.p2;
  f.talent!.barrier = 400;
  f.talent!.until = 9999;
  const normal = duel('tide','frost');
  normal.state.players.p2.talent!.barrier = 400;
  normal.state.players.p2.talent!.until = 9999;
  play(e,'p1',1);
  play(normal,'p1',1);
  expect(f.hp).toBe(normal.state.players.p2.hp);
  expect(normal.state.players.p2.talent!.barrier-f.talent!.barrier).toBe(80);
});
