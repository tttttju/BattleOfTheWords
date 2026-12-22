import { describe, expect, it } from 'vitest';
import { createBattle } from '../src/core/battle/engine';
import { DEFAULT_CONFIG, type BattleConfig, type PlayerId, type WordEntry } from '../src/core/types';

const WORDS: WordEntry[] = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']
  .map((en, i) => ({ en, zh: String(i) }));

function battle(patch: Partial<BattleConfig> = {}) {
  return createBattle(WORDS, {
    ...DEFAULT_CONFIG, maxHp: 5000, timePerQuestion: 0, feedbackMs: 0, ...patch,
  });
}

function answer(e: ReturnType<typeof battle>, player: PlayerId, now: number, correct = true) {
  const q = e.state.players[player].question!;
  e.answer(player, (q.answerIndex + (correct ? 0 : 1)) % 4, now);
}

describe('决胜时刻', () => {
  it('到点后伤害翻倍、答错不再回血，只触发一次', () => {
    const e = battle({ suddenDeathSec: 5 });
    e.start(0);
    answer(e, 'p1', 0);
    e.update(0);
    expect(e.state.players.p2.hp).toBe(4900);

    const events = e.update(5000);
    expect(events.filter(ev => ev.type === 'sudden')).toEqual([
      { type: 'sudden', seconds: 5, multiplier: 2 },
    ]);
    expect(e.state.config.damageLadder).toEqual([200, 300, 440]);
    expect(e.state.config.superDamage).toBe(600);
    expect(e.state.config.redSuperDamage).toBe(800);
    expect(e.state.config.wrongHeal).toBe(0);

    answer(e, 'p1', 5000); // 连对第 2 题：150 × 2
    expect(e.state.players.p2.hp).toBe(4600);

    e.update(5000);
    answer(e, 'p2', 5100, false);
    expect(e.state.players.p2.hp).toBe(4600); // 答错不再给对手回血
    expect(e.state.players.p1.hp).toBe(5000);

    expect(e.update(9000).some(ev => ev.type === 'sudden')).toBe(false);
  });

  it('暂停时长不计入决胜时刻', () => {
    const e = battle({ suddenDeathSec: 5 });
    e.start(0);
    e.pause(1000);
    e.resume(6000); // 暂停 5 秒
    expect(e.update(6000).some(ev => ev.type === 'sudden')).toBe(false);
    expect(e.update(9999).some(ev => ev.type === 'sudden')).toBe(false);
    expect(e.update(10000).some(ev => ev.type === 'sudden')).toBe(true);
  });

  it('suddenDeathSec 为 0 时保持原规则', () => {
    const e = battle({ suddenDeathSec: 0 });
    e.start(0);
    expect(e.update(600000).some(ev => ev.type === 'sudden')).toBe(false);
    expect(e.state.config.damageLadder).toEqual([100, 150, 220]);
    expect(e.state.config.wrongHeal).toBe(100);
  });

  it('决胜时刻与进阶强化叠乘：翻倍后的阶梯再乘强化倍率', () => {
    const e = battle({ suddenDeathSec: 5, superCharge: 1 });
    e.start(0);
    answer(e, 'p1', 0); // 普攻 100，一题攒满大招
    expect(e.state.players.p2.hp).toBe(4900);
    expect(e.releaseBoost('p1', 0).some(ev => ev.type === 'boost')).toBe(true);

    e.update(5000); // 决胜：阶梯变为 200 / 300 / 440
    answer(e, 'p1', 5000); // 连对第 2 题：300 × 1.5 = 450（预期叠乘，收尾更快）
    expect(e.state.players.p2.hp).toBe(4450);
    expect(e.state.players.p1.boostLeft).toBe(2);
  });
});
