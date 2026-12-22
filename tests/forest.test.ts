import { beforeEach, describe, expect, it } from 'vitest';
import { createCoopBattle, createCoopChoiceBattle } from '../src/core/battle/coop';
import { expedition, FOREST, forestProgress, forestResult, unlocked } from '../src/core/modes/forest';
import { removeKey, writeKey } from '../src/core/platform/kv';
import { DEFAULT_CONFIG, type BattleParams, type ChoiceEntry, type PlayerId } from '../src/core/types';

const key = 'wordarena.forest.v1';
const words = ['dog','cat','cow','fish'].map((en,i) => ({ en, zh: String(i) }));
const custom: ChoiceEntry[] = words.map((w,i) => ({
  id: w.en, prompt: i + ' + 1', difficulty: 'basic', answer: String(i+1), distractors: ['7','8','9'],
}));
const base: BattleParams = {
  listId: 'example', listName: '测试', words, chars: { p1: 'blaze', p2: 'frost' }, names: {p1:'',p2:''},
  config: { ...DEFAULT_CONFIG, timePerQuestion: 0, feedbackMs: 0 },
};
function open(level: number, time = 0) {
  writeKey(key, JSON.stringify(FOREST.slice(0,level).map(() => [true,false,false])));
  const p = expedition(base,level);
  const e = createCoopBattle(words, {...p.config, timePerQuestion: time}, Math.random, p.coopTargetHits);
  e.start(0);
  return e;
}
function play(e: ReturnType<typeof open> | ReturnType<typeof createCoopChoiceBattle>, sequence: string) {
  for (const n of sequence) {
    const id: PlayerId = n === '2' ? 'p2' : 'p1';
    const q = e.state.players[id].question!;
    e.answer(id, (q.answerIndex + (n === 'x' ? 1 : 0)) % 4, 10);
    e.update(10);
  }
}

describe('森林学院', () => {
  beforeEach(() => removeKey(key));
  it('存档损坏或越关时只允许从有效进度出发', () => {
    writeKey(key, '{');
    expect(unlocked(0)).toBe(true);
    expect(() => expedition(base, 1)).toThrow();
    writeKey(key,'[[true,1,false],null,[true,true,true]]');
    expect(forestProgress()[0]).toEqual([true,false,false]);
    expect(unlocked(1)).toBe(true);
    for (const n of [-1, 0.1, 2, 3, 5, NaN]) expect(unlocked(n)).toBe(false);
    expect(forestProgress()[2][0]).toBe(false);
  });
  it('换成自建数学题包后仍能从首关一路三星通关，普通配置不变', () => {
    for (const [index,sequence] of ['1212','121212','1212121','121212','1121212121212'].entries()) {
      const p = expedition(base,index);
      const e = createCoopChoiceBattle(custom, p.config, Math.random, p.coopTargetHits);
      e.start(0);
      play(e,sequence);
      if (index === 2) {
        e.smash('p1',10);
        play(e,'21');
      }
      expect(forestResult(index,e.summary())?.stars).toEqual([true,true,true]);
    }
    for (let index = 5; index < FOREST.length; index++) {
      const stage = FOREST[index];
      expect(stage.world?.prize).toBeTruthy();
      const p = expedition(base, index);
      const e = createCoopChoiceBattle(custom, p.config, Math.random, p.coopTargetHits);
      e.start(0);
      play(e, '12'.repeat(Math.floor(stage.target / 3)) + '1'.repeat(stage.target % 3));
      expect(forestResult(index, e.summary())?.stars).toEqual([true,true,true]);
    }
    expect(base.config.forest).toBeUndefined();
    expect(forestProgress().every(row => row.every(Boolean))).toBe(true);
  });
  it('两项挑战可分次补齐，80% 按全队总题数，重复结算不丢星', () => {
    const e = open(0);
    play(e,'xx1212');
    expect(forestResult(0,e.summary())?.stars).toEqual([true,false,true]);
    const p = expedition(base,0);
    const again = createCoopBattle(words,p.config,Math.random,p.coopTargetHits);
    again.start(0);
    play(again,'111111');
    expect(forestResult(0,again.summary())?.stars).toEqual([true,true,false]);
    forestResult(0,e.summary());
    expect(forestProgress()[0]).toEqual([true,true,true]);
    const threshold = open(0);
    play(threshold,'x1212');
    expect(forestResult(0,threshold.summary())?.stars[1]).toBe(true);
  });
  it('每三连对加一击，失误后重新累积', () => {
    const e = open(1);
    play(e,'11x11');
    expect(e.state.hitsLanded).toBe(4);
    play(e,'1');
    expect(e.state.hitsLanded).toBe(6);
  });
  it('宝箱无反击，第十题仍可合击过关', () => {
    const e = open(3);
    play(e,'xxxx121212');
    expect(e.state.ambushAt).toBe(0);
    expect(e.state.enraged).toBe(false);
    expect(e.state.players.p1.hp).toBe(2000);
    expect(e.state.chestLeft).toBe(0);
    expect(forestResult(3,e.summary())?.stars).toEqual([true,false,false]);
  });
  it('双方共用题数，跳过和超时都消耗，耗尽时不会多扣或解锁首领', () => {
    const e = open(3,1);
    e.skip('p1',0);
    e.update(450);
    play(e,'xxxxxxxx');
    e.update(2000);
    expect(e.state.chestLeft).toBe(0);
    expect(e.summary().outcome).toBe('defeated');
    expect(forestResult(3,e.summary())?.answered).toBe(10);
    expect(unlocked(4)).toBe(false);
  });

  it('单人闯关可一路三星通关十二关，并与双人共用星级存档', () => {
    for (let index = 0; index < FOREST.length; index++) {
      const p = expedition(base, index, true);
      expect(p.config.solo).toBe(true);
      expect(p.ai).toBeNull();
      const e = createCoopChoiceBattle(custom, p.config, Math.random, p.coopTargetHits);
      e.start(0);
      expect(e.state.players.p2.phase).toBe('done');
      expect(e.answer('p2', 0, 10)).toEqual([]);
      expect(e.skip('p2', 10)).toEqual([]);
      expect(e.smash('p2', 10)).toEqual([]);
      while (e.state.status === 'fighting') {
        if (!e.state.dragon && e.state.players.p1.rage >= 4) {
          e.smash('p1', 10);
        }
        if (e.state.status !== 'fighting') break;
        const q = e.state.players.p1.question!;
        e.answer('p1', q.answerIndex, 10);
        e.update(10);
      }
      expect(e.summary().players.p2.answered).toBe(0);
      expect(forestResult(index, e.summary(), true)?.stars).toEqual([true, true, true]);
    }
    expect(forestProgress().every(row => row.every(Boolean))).toBe(true);
  });

  it('单人宝箱限制 8 题，单人倒地立即结束挑战', () => {
    writeKey(key, JSON.stringify(FOREST.slice(0, 3).map(() => [true, false, false])));
    const chestParams = expedition(base, 3, true);
    const chestEngine = createCoopBattle(words, chestParams.config, Math.random, chestParams.coopTargetHits);
    chestEngine.start(0);
    expect(chestEngine.state.chestLeft).toBe(8);
    play(chestEngine, 'xxxxxxxx');
    expect(chestEngine.state.chestLeft).toBe(0);
    expect(chestEngine.summary().outcome).toBe('defeated');

    const soloParams = expedition(base, 2, true);
    const soloEngine = createCoopBattle(words, { ...soloParams.config, shields: 0, maxHp: 280 }, Math.random, soloParams.coopTargetHits);
    soloEngine.start(0);
    play(soloEngine, 'x');
    expect(soloEngine.state.players.p1.phase).toBe('down');
    expect(soloEngine.summary().outcome).toBe('defeated');
  });
});
