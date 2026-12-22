import { describe, expect, it } from 'vitest';
import { createBattle } from '../src/core/battle/engine';
import { createCoopBattle } from '../src/core/battle/coop';
import { pickPlayerBadge } from '../src/core/battle/badges';
import { mulberry32 } from '../src/core/rng';
import { DEFAULT_CONFIG, type BattleConfig, type BattleEvent, type PlayerSummary, type WordEntry } from '../src/core/types';

const WORDS: WordEntry[] = [
  { en: 'cat', zh: '猫' },
  { en: 'dog', zh: '狗' },
  { en: 'bird', zh: '鸟' },
  { en: 'fish', zh: '鱼' },
  { en: 'horse', zh: '马' },
  { en: 'sheep', zh: '羊' },
  { en: 'cow', zh: '牛' },
  { en: 'pig', zh: '猪' },
];

function cfg(patch: Partial<BattleConfig> = {}): BattleConfig {
  return {
    maxHp: 2000,
    timePerQuestion: 0,
    damageLadder: (patch.damageLadder || DEFAULT_CONFIG.damageLadder).slice(),
    wrongHeal: DEFAULT_CONFIG.wrongHeal,
    superCharge: DEFAULT_CONFIG.superCharge,
    superDamage: DEFAULT_CONFIG.superDamage,
    shields: 0,
    feedbackMs: 0,
    mode: DEFAULT_CONFIG.mode,
    // 这里单测受击攒气、红血与强化等底层规则，保留手动释放；自动释放由 auto-super.test.ts 覆盖。
    autoSuper: false,
    ...patch,
  };
}

type Engine = ReturnType<typeof createBattle>;

function battle(patch: Partial<BattleConfig> = {}, seed = 1): Engine {
  return createBattle(WORDS, cfg(patch), mulberry32(seed));
}

/** 答对并立刻发下一题（feedbackMs 为 0，update 用同一时刻即可）。 */
function correct(e: Engine, player: 'p1' | 'p2', now: number): BattleEvent[] {
  const q = e.state.players[player].question!;
  const ev = e.answer(player, q.answerIndex, now);
  e.update(now);
  return ev;
}

function typesOf(events: BattleEvent[]): string[] {
  return events.map((e) => e.type);
}

function charges(events: BattleEvent[]): BattleEvent[] {
  return events.filter((e) => e.type === 'charge');
}

describe('受击攒气', () => {
  it('每挨 2 下攒 1 珠，只攒到满为止', () => {
    const e = battle({ victimChargeEvery: 2, superCharge: 3 });
    e.start(0);
    correct(e, 'p2', 1); // p1 挨 1 下，不够
    expect(e.state.players.p1.charge).toBe(0);
    e.update(1);
    const ev = correct(e, 'p2', 2); // p1 挨第 2 下
    expect(e.state.players.p1.charge).toBe(1);
    expect(charges(ev).some((c) => c.type === 'charge' && c.player === 'p1')).toBe(true);

    correct(e, 'p2', 3);
    correct(e, 'p2', 4);
    expect(e.state.players.p1.charge).toBe(2);
    // 攒满之后再挨打不再给珠
    for (let i = 5; i < 12; i++) correct(e, 'p2', i);
    expect(e.state.players.p1.charge).toBe(3);
  });

  it('护盾挡下致命一击也算一次受击', () => {
    const e = battle({ maxHp: 100, shields: 1, damageLadder: [100], victimChargeEvery: 1, superCharge: 1 });
    e.start(0);
    const ev = correct(e, 'p2', 1);
    expect(e.state.players.p1.hp).toBe(1);
    expect(e.state.players.p1.shields).toBe(0);
    expect(e.state.players.p1.charge).toBe(1);
    expect(typesOf(ev)).toContain('guard');
  });

  it('大招命中同样算受击', () => {
    const e = battle({ superCharge: 1, victimChargeEvery: 1, damageLadder: [0] });
    e.start(0);
    correct(e, 'p1', 1); // p1 攒满，同时已经打中 p2 一下
    expect(e.state.players.p1.superReady).toBe(true);
    e.state.players.p2.charge = 0;
    e.state.players.p2.superReady = false;
    e.releaseSuper('p1', 2);
    expect(e.state.players.p2.charge).toBe(1);
  });

  it('关掉（缺省）时不攒珠', () => {
    const e = battle({ superCharge: 2 });
    e.start(0);
    for (let i = 1; i < 6; i++) correct(e, 'p2', i);
    expect(e.state.players.p1.charge).toBe(0);
    expect(e.state.players.p1.hitsTaken).toBe(5);
  });
});

describe('红血超必杀', () => {
  it('血量到 1/4 时大招 400，超过时仍是 300', () => {
    const low = battle({ redHpRatio: 0.25, redSuperDamage: 400, superDamage: 300, damageLadder: [0], superCharge: 1 });
    low.start(0);
    low.state.players.p1.hp = 500; // 2000 的 1/4
    correct(low, 'p1', 1);
    const ev = low.releaseSuper('p1', 2);
    expect(low.state.players.p2.hp).toBe(1600);
    expect(ev.find((e) => e.type === 'super')).toMatchObject({ damage: 400, enhanced: true });

    const high = battle({ redHpRatio: 0.25, redSuperDamage: 400, superDamage: 300, damageLadder: [0], superCharge: 1 });
    high.start(0);
    high.state.players.p1.hp = 501;
    correct(high, 'p1', 1);
    const ev2 = high.releaseSuper('p1', 2);
    expect(high.state.players.p2.hp).toBe(1700);
    expect(ev2.find((e) => e.type === 'super')).toMatchObject({ damage: 300, enhanced: false });
  });

  it('同一局只能用一次红血增强', () => {
    const e = battle({ redHpRatio: 0.25, redSuperDamage: 400, superDamage: 300, damageLadder: [0], superCharge: 1 });
    e.start(0);
    e.state.players.p1.hp = 500;
    correct(e, 'p1', 1);
    e.releaseSuper('p1', 2);
    expect(e.state.players.p1.redSuperUsed).toBe(true);

    correct(e, 'p1', 3);
    e.state.players.p1.hp = 400; // 仍是红血
    const ev = e.releaseSuper('p1', 4);
    expect(ev.find((x) => x.type === 'super')).toMatchObject({ damage: 300, enhanced: false });
  });

  it('缺省红血字段时不增强', () => {
    const e = battle({ superDamage: 300, damageLadder: [0], superCharge: 1 });
    e.start(0);
    e.state.players.p1.hp = 100;
    correct(e, 'p1', 1);
    e.releaseSuper('p1', 2);
    expect(e.state.players.p2.hp).toBe(1700);
  });
});

describe('进阶规则：强化', () => {
  it('消耗全部珠子，接下来 3 次答对按倍率放大，并且期间不攒珠', () => {
    const e = battle({ boostMultiplier: 1.5, boostQuestions: 3, damageLadder: [100, 150, 220] });
    e.start(0);
    e.state.players.p1.superReady = true;
    const ev = e.releaseBoost('p1', 1);
    expect(typesOf(ev)).toEqual(['boost']);
    expect(e.state.players.p1.boostLeft).toBe(3);

    const hits: number[] = [];
    for (let i = 1; i <= 3; i++) {
      const before = e.state.players.p2.hp;
      const answer = correct(e, 'p1', 1 + i);
      hits.push(before - e.state.players.p2.hp);
      expect(typesOf(answer)).toEqual(['correct', 'boost', 'attack']);
    }
    expect(hits).toEqual([150, 225, 330]);
    expect(e.state.players.p1.boostLeft).toBe(0);
    expect(e.state.players.p1.charge).toBe(0);

    // 用完之后恢复原伤害，并重新开始攒珠
    const before = e.state.players.p2.hp;
    const last = correct(e, 'p1', 6);
    expect(before - e.state.players.p2.hp).toBe(220);
    expect(typesOf(last)).toEqual(['correct', 'attack', 'charge']);
  });

  it('倍率关闭时不能强化', () => {
    const e = battle({ boostMultiplier: 1, boostQuestions: 3 });
    e.start(0);
    e.state.players.p1.superReady = true;
    expect(e.releaseBoost('p1', 1)).toEqual([]);
    expect(e.state.players.p1.boostLeft).toBe(0);
  });

  it('没攒满气时不能强化', () => {
    const e = battle({ boostMultiplier: 1.5, boostQuestions: 3 });
    e.start(0);
    expect(e.releaseBoost('p1', 1)).toEqual([]);
    expect(e.state.players.p1.boostLeft).toBe(0);
  });

  it('强化与大招互斥：强化后珠子清零', () => {
    const e = battle({ boostMultiplier: 1.5, boostQuestions: 3, superCharge: 1 });
    e.start(0);
    correct(e, 'p1', 1);
    expect(e.state.players.p1.superReady).toBe(true);
    e.releaseBoost('p1', 2);
    expect(e.state.players.p1.charge).toBe(0);
    expect(e.state.players.p1.superReady).toBe(false);
    expect(e.releaseSuper('p1', 3)).toEqual([]);
  });
});

describe('完美胜利称号', () => {
  function sum(patch: Partial<PlayerSummary> = {}): PlayerSummary {
    return {
      correct: 3, wrong: 0, timeouts: 0, answered: 3, accuracy: 1, maxCombo: 3,
      damageDealt: 300, hpLeft: 2000, missedWords: [], ...patch,
    };
  }

  it('满血获胜给「完美胜利」', () => {
    const clean = sum({ answered: 4, correct: 3, wrong: 1, accuracy: 0.75, maxCombo: 2 });
    expect(pickPlayerBadge(clean, true, false, 2000).title).toBe('完美胜利');
  });

  it('掉过血不算', () => {
    expect(pickPlayerBadge(sum({ hpLeft: 1999 }), true, false, 2000).title).not.toBe('完美胜利');
  });

  it('零失误优先，输家不拿这个称号', () => {
    expect(pickPlayerBadge(sum(), true, false, 2000).title).toBe('零失误大师');
    expect(pickPlayerBadge(sum({ answered: 10, correct: 4, wrong: 6, hpLeft: 1500 }), false, false, 2000).title).not.toBe('完美胜利');
  });
});

describe('合作局不受影响', () => {
  it('合作局不会因为受击攒气产生额外充能', () => {
    const coop = createCoopBattle(WORDS, cfg({ victimChargeEvery: 2 }), mulberry32(1));
    coop.start(0);
    const q = coop.state.players.p1.question!;
    const ev = coop.answer('p1', q.answerIndex, 1) as Array<{ type: string }>;
    expect(ev.some((e) => e.type === 'charge')).toBe(false);
  });
});
