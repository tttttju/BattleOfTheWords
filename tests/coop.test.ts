import { describe, expect, it } from 'vitest';
import {
  COOP_ENERGY_CELLS,
  COOP_RAGE_MAX,
  COOP_SMASH_HITS,
  COOP_TARGET_HITS_DEFAULT,
  COOP_TARGET_HITS_MAX,
  CoopEngine,
  coopComboHintVisible,
  coopProgressLabel,
  coopSmashReady,
  createCoopBattle,
  createCoopChoiceBattle,
  normalizeCoopTargetHits,
  type CoopEvent,
} from '../src/core/battle/coop';
import { COOP_MAX_HP, DEFAULT_CONFIG, type BattleConfig, type ChoiceEntry, type PlayerId } from '../src/core/types';

const WORDS = [
  { en: 'apple', zh: '苹果' },
  { en: 'banana', zh: '香蕉' },
  { en: 'desk', zh: '书桌' },
  { en: 'clock', zh: '时钟' },
  { en: 'brother', zh: '哥哥' },
  { en: 'chair', zh: '椅子' },
  { en: 'evidence', zh: '证据' },
  { en: 'hypothesis', zh: '假设' },
  { en: 'garden', zh: '花园' },
  { en: 'window', zh: '窗户' },
  { en: 'pencil', zh: '铅笔' },
  { en: 'kitchen', zh: '厨房' },
  { en: 'mountain', zh: '山' },
  { en: 'library', zh: '图书馆' },
  { en: 'holiday', zh: '假日' },
  { en: 'weather', zh: '天气' },
];

type Engine = CoopEngine<any>;

function makeEngine(target: number = COOP_TARGET_HITS_DEFAULT, overrides: Partial<BattleConfig> = {}): Engine {
  return createCoopBattle(
    WORDS,
    // 合作局固定 2000 血，与双人对战的档位解耦
    { ...DEFAULT_CONFIG, maxHp: COOP_MAX_HP, feedbackMs: 0, timePerQuestion: 0, ...overrides },
    Math.random,
    target,
  ) as Engine;
}

function answerCorrect(engine: Engine, player: PlayerId, now: number): CoopEvent[] {
  const q = engine.state.players[player].question!;
  return engine.answer(player, q.answerIndex, now);
}

function answerWrong(engine: Engine, player: PlayerId, now: number): CoopEvent[] {
  const q = engine.state.players[player].question!;
  return engine.answer(player, (q.answerIndex + 1) % 4, now);
}

function types(list: CoopEvent[]): string[] {
  return list.map(e => e.type);
}

function hits(list: CoopEvent[]): Array<Extract<CoopEvent, { type: 'hit' }>> {
  return list.filter((e): e is Extract<CoopEvent, { type: 'hit' }> => e.type === 'hit');
}

function demonAttacks(list: CoopEvent[]): Array<Extract<CoopEvent, { type: 'demonAttack' }>> {
  return list.filter((e): e is Extract<CoopEvent, { type: 'demonAttack' }> => e.type === 'demonAttack');
}

describe('联手击败恶魔 · 目标击数', () => {
  it('目标校验：缺失/字符串/小数回退 9，整数越界钳制到 1～99', () => {
    expect(normalizeCoopTargetHits(undefined)).toBe(COOP_TARGET_HITS_DEFAULT);
    expect(normalizeCoopTargetHits(null)).toBe(COOP_TARGET_HITS_DEFAULT);
    expect(normalizeCoopTargetHits('7')).toBe(COOP_TARGET_HITS_DEFAULT);
    expect(normalizeCoopTargetHits(3.5)).toBe(COOP_TARGET_HITS_DEFAULT);
    expect(normalizeCoopTargetHits(Number.NaN)).toBe(COOP_TARGET_HITS_DEFAULT);
    expect(normalizeCoopTargetHits(Number.POSITIVE_INFINITY)).toBe(COOP_TARGET_HITS_DEFAULT);
    expect(normalizeCoopTargetHits(0)).toBe(1);
    expect(normalizeCoopTargetHits(-4)).toBe(1);
    expect(normalizeCoopTargetHits(1000)).toBe(COOP_TARGET_HITS_MAX);
    expect(normalizeCoopTargetHits(7)).toBe(7);
    // 旧存档里的 1～18 原样保留
    expect(normalizeCoopTargetHits(18)).toBe(18);
    expect(normalizeCoopTargetHits(99)).toBe(99);
    expect(makeEngine(0).state.targetHits).toBe(1);
    expect(makeEngine(500).state.targetHits).toBe(COOP_TARGET_HITS_MAX);
  });

  it('默认 9 击：双方各答对 3 题，6 次普攻 + 3 次合击恰好通关', () => {
    const engine = makeEngine();
    const all: CoopEvent[] = [];
    all.push(...engine.start(0));
    let now = 0;
    for (const p of ['p1', 'p2', 'p1', 'p2', 'p1', 'p2'] as PlayerId[]) {
      now += 1000;
      all.push(...answerCorrect(engine, p, now));
      all.push(...engine.update(now + 1));
    }
    const summary = engine.summary();
    expect(summary.outcome).toBe('cleared');
    expect(summary.hitsLanded).toBe(9);
    expect(summary.comboStrikes).toBe(3);
    expect(summary.players.p1.correct).toBe(3);
    const hitEvents = hits(all);
    expect(hitEvents).toHaveLength(9);
    expect(hitEvents.filter(e => e.kind === 'combo')).toHaveLength(3);
    expect(hitEvents.map(e => e.hitsLanded)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('目标 1：首个正确答案只产生一次普攻和一次胜利，不追加合击', () => {
    const engine = makeEngine(1);
    engine.start(0);
    const list = answerCorrect(engine, 'p1', 100);
    expect(types(list)).toEqual(['correct', 'hit', 'end']);
    const summary = engine.summary();
    expect(summary.outcome).toBe('cleared');
    expect(summary.hitsLanded).toBe(1);
    expect(summary.comboStrikes).toBe(0);
    expect(engine.state.status).toBe('ended');
    expect(engine.answer('p2', 0, 200)).toEqual([]);
    expect(engine.update(300)).toEqual([]);
  });

  it('目标 3：相同操作由一次合击收尾', () => {
    const engine = makeEngine(3);
    const all: CoopEvent[] = [];
    engine.start(0);
    all.push(...answerCorrect(engine, 'p1', 100));
    engine.update(101);
    all.push(...answerCorrect(engine, 'p2', 200));
    const summary = engine.summary();
    expect(summary.outcome).toBe('cleared');
    expect(summary.hitsLanded).toBe(3);
    expect(summary.comboStrikes).toBe(1);
    expect(hits(all).map(e => e.kind)).toEqual(['normal', 'normal', 'combo']);
  });

  it('题量不封顶：同一人连答 12 题仍在进行，目标未达不会结束', () => {
    const engine = makeEngine(50);
    engine.start(0);
    let now = 0;
    for (let i = 0; i < 12; i++) {
      now += 1000;
      answerCorrect(engine, 'p1', now);
      engine.update(now + 1);
    }
    expect(engine.state.status).toBe('fighting');
    expect(engine.state.players.p1.answered).toBe(12);
    expect(engine.state.players.p1.phase).toBe('answering');
    expect(engine.state.hitsLanded).toBe(12);
    expect(types(answerCorrect(engine, 'p2', now + 1000))).not.toContain('end');
  });

  it('选择题包入口同样传递目标并走同一命中计数', () => {
    const entries: ChoiceEntry[] = Array.from({ length: 8 }, (_, i) => ({
      id: 'q-' + i,
      difficulty: 'basic' as const,
      prompt: '第 ' + (i + 1) + ' 题',
      answer: '正确',
      distractors: ['甲', '乙', '丙'] as const,
    }));
    const engine = createCoopChoiceBattle(
      entries,
      { ...DEFAULT_CONFIG, maxHp: COOP_MAX_HP, feedbackMs: 0, timePerQuestion: 0 },
      Math.random,
      7,
    );
    engine.start(0);
    let now = 0;
    for (const p of ['p1', 'p2', 'p1', 'p2', 'p1'] as PlayerId[]) {
      now += 1000;
      const q = engine.state.players[p].question!;
      engine.answer(p, q.answerIndex, now);
      engine.update(now + 1);
    }
    const summary = engine.summary();
    expect(summary.targetHits).toBe(7);
    expect(summary.outcome).toBe('cleared');
    expect(summary.hitsLanded).toBe(7);
    expect(summary.comboStrikes).toBe(2);
  });
});

describe('联手击败恶魔 · 恶魔反击', () => {
  it('答错会挨 250 点反击，命中数与能量不受影响', () => {
    const engine = makeEngine(9);
    engine.start(0);
    answerCorrect(engine, 'p1', 100);
    engine.update(101);
    const ev = answerWrong(engine, 'p1', 200);
    expect(types(ev)).toEqual(['wrong', 'demonAttack']);
    const strike = demonAttacks(ev)[0];
    expect(strike.target).toBe('p1');
    expect(strike.damage).toBe(250);
    expect(strike.hpAfter).toBe(COOP_MAX_HP - 250);
    expect(strike.shielded).toBe(false);
    expect(engine.state.hitsLanded).toBe(1);
    expect(engine.state.players.p1.energy).toBe(1);
  });

  it('跳过同样会被反击，超时也是', () => {
    const engine = makeEngine(9, { timePerQuestion: 1 });
    engine.start(0);
    const skipEvents = engine.skip('p1', 100);
    expect(types(skipEvents)).toEqual(['skip', 'demonAttack']);
    expect(engine.state.players.p1.hp).toBe(COOP_MAX_HP - 250);
    engine.update(600); // 反馈结束，发下一题
    const timeoutEvents = engine.update(1700);
    expect(types(timeoutEvents)).toContain('timeout');
    expect(demonAttacks(timeoutEvents).filter(e => e.target === 'p1')).toHaveLength(1);
    expect(engine.state.players.p1.hp).toBe(COOP_MAX_HP - 500);
  });

  it('护盾挡下致命反击只留 1 血，护盾消耗一次', () => {
    const engine = makeEngine(9, { maxHp: 200, shields: 1 });
    engine.start(0);
    const ev = answerWrong(engine, 'p1', 100);
    const strike = demonAttacks(ev)[0];
    expect(strike.shielded).toBe(true);
    expect(engine.state.players.p1.hp).toBe(1);
    expect(engine.state.players.p1.shields).toBe(0);
  });

  it('剩余击数进入目标三分之一时进入狂暴，反击变 375，整局只报一次', () => {
    const engine = makeEngine(9);
    const all: CoopEvent[] = [];
    engine.start(0);
    let now = 0;
    for (const p of ['p1', 'p2', 'p1', 'p2'] as PlayerId[]) {
      now += 1000;
      all.push(...answerCorrect(engine, p, now));
      all.push(...engine.update(now + 1));
    }
    // 4 次作答打满 6 击；打到 6 击时剩余 3，正好是目标的三分之一
    expect(engine.state.hitsLanded).toBe(6);
    const enrage = all.filter((e): e is Extract<CoopEvent, { type: 'enrage' }> => e.type === 'enrage');
    expect(enrage).toHaveLength(1);
    expect(enrage[0].remaining).toBe(3);
    expect(engine.state.enraged).toBe(true);

    const ev = answerWrong(engine, 'p1', now + 1000);
    expect(demonAttacks(ev)[0].damage).toBe(375);
    // 再挨一次也不会重复报狂暴
    engine.update(now + 1001);
    expect(types(answerWrong(engine, 'p1', now + 2000)).filter(t => t === 'enrage')).toHaveLength(0);
  });

  it('关闭反击（伤害 0）时答错不扣血', () => {
    const engine = makeEngine(9, { demonDamage: 0 });
    engine.start(0);
    const ev = answerWrong(engine, 'p1', 100);
    expect(types(ev)).toEqual(['wrong']);
    expect(engine.state.players.p1.hp).toBe(COOP_MAX_HP);
  });
});

describe('联手击败恶魔 · 倒地与失败', () => {
  it('单人血尽倒地后不再接题，队友继续独打', () => {
    const engine = makeEngine(9, { maxHp: 500, shields: 0 });
    engine.start(0);
    let now = 0;
    answerWrong(engine, 'p1', (now += 100));
    engine.update(now + 1);
    const down = answerWrong(engine, 'p1', (now += 100));
    expect(types(down)).toContain('playerDown');
    expect(engine.state.players.p1.phase).toBe('down');
    expect(engine.state.players.p1.question).toBeNull();
    expect(engine.state.status).toBe('fighting');
    expect(engine.answer('p1', 0, now + 50)).toEqual([]);
    expect(engine.update(now + 100).some(e => e.type === 'question' && e.player === 'p1')).toBe(false);
    // 队友仍然照常答题推进
    const partner = answerCorrect(engine, 'p2', now + 200);
    expect(hits(partner)).toHaveLength(1);
  });

  it('双方倒地判失败，结算 outcome 为 defeated', () => {
    const engine = makeEngine(9, { maxHp: 500, shields: 0 });
    engine.start(0);
    let now = 0;
    for (const p of ['p1', 'p1', 'p2', 'p2'] as PlayerId[]) {
      answerWrong(engine, p, (now += 100));
      engine.update(now + 1);
    }
    const summary = engine.summary();
    expect(summary.outcome).toBe('defeated');
    expect(summary.players.p1.down).toBe(true);
    expect(summary.players.p2.down).toBe(true);
    expect(summary.hitsLanded).toBe(0);
    expect(engine.state.status).toBe('ended');
  });

  it('倒地者不参与合击，队友的能量原样保留', () => {
    const engine = makeEngine(9, { maxHp: 500, shields: 0 });
    engine.start(0);
    let now = 0;
    answerWrong(engine, 'p1', (now += 100));
    engine.update(now + 1);
    answerWrong(engine, 'p1', (now += 100));
    engine.update(now + 1);
    // 倒地前 p2 攒一颗
    answerCorrect(engine, 'p2', (now += 100));
    engine.update(now + 1);
    const ev = answerCorrect(engine, 'p2', (now += 100));
    expect(hits(ev).map(e => e.kind)).toEqual(['normal']);
    expect(engine.state.players.p2.energy).toBe(2);
  });
});

describe('联手击败恶魔 · 界面对接口径', () => {
  it('同题重复提交只算一次', () => {
    const engine = makeEngine();
    engine.start(0);
    const q = engine.state.players.p1.question!;
    engine.answer('p1', q.answerIndex, 100);
    expect(engine.answer('p1', q.answerIndex, 110)).toEqual([]);
    expect(engine.state.players.p1.answered).toBe(1);
    expect(engine.skip('p1', 120)).toEqual([]);
  });

  it('题号：作答显示当前题，反馈保持刚答完的题，倒地显示状态', () => {
    expect(coopProgressLabel({ phase: 'answering', answered: 0 })).toBe('第 1 题');
    expect(coopProgressLabel({ phase: 'answering', answered: 2 })).toBe('第 3 题');
    expect(coopProgressLabel({ phase: 'feedback', answered: 3 })).toBe('第 3 题');
    expect(coopProgressLabel({ phase: 'down', answered: 5 })).toBe('倒地');
    expect(coopProgressLabel({ phase: 'done', answered: 6 })).toBe('已完成');
  });

  it('合击提示：进行中、自己没倒地、队友有能量才显示', () => {
    const me = { phase: 'answering' as const };
    expect(coopComboHintVisible('fighting', me, { phase: 'answering', energy: 1 })).toBe(true);
    expect(coopComboHintVisible('paused', me, { phase: 'answering', energy: 2 })).toBe(true);
    expect(coopComboHintVisible('fighting', me, { phase: 'answering', energy: 0 })).toBe(false);
    expect(coopComboHintVisible('fighting', { phase: 'down' }, { phase: 'answering', energy: 1 })).toBe(false);
    // 队友倒地后他的能量用不掉，不能再提示合击
    expect(coopComboHintVisible('fighting', me, { phase: 'down', energy: 3 })).toBe(false);
    expect(coopComboHintVisible('ended', me, { phase: 'answering', energy: 1 })).toBe(false);
    expect(coopComboHintVisible('ready', me, { phase: 'answering', energy: 1 })).toBe(false);
  });

  it('主动重击：连对攒满战意，一次打 2 击且战意清零', () => {
    const engine = makeEngine(30);
    const all: CoopEvent[] = [];
    all.push(...engine.start(0));
    let now = 0;
    for (let i = 0; i < COOP_RAGE_MAX; i += 1) {
      now += 1000;
      all.push(...answerCorrect(engine, 'p1', now));
      all.push(...engine.update(now + 1));
    }
    expect(engine.state.players.p1.rage).toBe(COOP_RAGE_MAX);
    expect(coopSmashReady(engine.state.players.p1)).toBe(true);

    const beforeHits = engine.state.hitsLanded;
    const smashEvents = engine.smash('p1', (now += 500));
    expect(types(smashEvents)[0]).toBe('smash');
    expect(hits(smashEvents)).toHaveLength(COOP_SMASH_HITS);
    expect(hits(smashEvents).every(e => e.kind === 'smash' && e.from === 'p1')).toBe(true);
    expect(engine.state.hitsLanded).toBe(beforeHits + COOP_SMASH_HITS);
    expect(engine.state.players.p1.rage).toBe(0);
    expect(engine.summary().smashStrikes).toBe(1);
    // 重击不消耗题目，仍在答同一题
    expect(engine.state.players.p1.phase).toBe('answering');
  });

  it('战意未满不能重击，答错会清空战意', () => {
    const engine = makeEngine(30);
    engine.start(0);
    let now = 0;
    now += 1000; answerCorrect(engine, 'p1', now); engine.update(now + 1);
    now += 1000; answerCorrect(engine, 'p1', now); engine.update(now + 1);
    expect(engine.state.players.p1.rage).toBe(2);
    expect(engine.smash('p1', (now += 100))).toHaveLength(0);
    now += 1000; answerWrong(engine, 'p1', now); engine.update(now + 1);
    expect(engine.state.players.p1.rage).toBe(0);
  });

  it('重击打到达标立刻通关，不超出目标', () => {
    const engine = makeEngine(3);
    engine.start(0);
    let now = 0;
    // 先攒 4 格战意（目标 3，但重击前的普攻会先达标，所以这里换目标更高的局）
    expect(engine.state.targetHits).toBe(3);
    const wide = makeEngine(30);
    wide.start(0);
    now = 0;
    for (let i = 0; i < COOP_RAGE_MAX; i += 1) {
      now += 1000; answerCorrect(wide, 'p1', now); wide.update(now + 1);
    }
    wide.state.hitsLanded = 29; // 只差 1 击
    const list = wide.smash('p1', (now += 500));
    expect(wide.state.status).toBe('ended');
    expect(wide.summary().outcome).toBe('cleared');
    expect(wide.state.hitsLanded).toBe(30);
    expect(types(list)).toContain('end');
    expect(hits(list)).toHaveLength(1);
  });

  it('倒地的玩家不能再重击', () => {
    const engine = makeEngine(30, { shields: 0, maxHp: 250 });
    engine.start(0);
    let now = 0;
    now += 1000; answerWrong(engine, 'p1', now); engine.update(now + 1);
    expect(engine.state.players.p1.phase).toBe('down');
    engine.state.players.p1.rage = COOP_RAGE_MAX; // 战意满也不出手
    expect(engine.smash('p1', (now += 500))).toHaveLength(0);
  });

  it('开局六秒首次出击，卡帧不补打', () => {
    const engine = makeEngine(30);
    engine.start(100);
    expect(engine.update(6099)).toEqual([]);
    expect(types(engine.update(6100))).toEqual(['ambush']);
    expect(types(engine.update(30000))).toEqual(['ambush']);
    expect(engine.state.ambushAt).toBe(36000);
  });

  it('重击重置蓄力，进入狂暴不会推迟即将到来的攻击', () => {
    const engine = makeEngine(9);
    engine.start(0);
    engine.state.players.p1.rage = COOP_RAGE_MAX;
    engine.smash('p1', 5900);
    expect(engine.update(6000)).toEqual([]);
    expect(engine.state.ambushAt).toBe(11900);
    for (const time of [9000, 9100]) {
      answerCorrect(engine, 'p1', time);
      answerCorrect(engine, 'p2', time);
      engine.update(time);
    }
    expect(engine.state.enraged).toBe(true);
    expect(types(engine.update(11900))).toEqual(['ambush']);
    expect(engine.state.ambushAt).toBe(15900);
  });

  it('零伤害不开启蓄力', () => {
    const engine = makeEngine(9, { demonDamage: 0 });
    engine.start(0);
    expect(engine.state.ambushAt).toBe(0);
    expect(engine.update(30000)).toEqual([]);
  });

  it('狂暴后每 4 秒偷袭一次，优先扑血多的一侧', () => {
    const engine = makeEngine(30);
    engine.start(0);
    engine.state.enraged = true;
    engine.state.ambushAt = 10000;
    expect(engine.update(9999).filter(e => e.type === 'ambush')).toHaveLength(0);

    const first = engine.update(10000).filter((e): e is Extract<CoopEvent, { type: 'ambush' }> => e.type === 'ambush');
    expect(first).toHaveLength(1);
    expect(first[0].target).toBe('p1'); // 血量相同，第一次打 P1
    expect(first[0].damage).toBe(250);
    expect(engine.state.players.p1.hp).toBe(1750);

    const second = engine.update(14000).filter((e): e is Extract<CoopEvent, { type: 'ambush' }> => e.type === 'ambush');
    expect(second).toHaveLength(1);
    expect(second[0].target).toBe('p2'); // P1 血少，改打 P2
    expect(engine.state.ambushes).toBe(2);
  });

  it('暂停会把偷袭计时一起顺延', () => {
    const engine = makeEngine(30);
    engine.start(0);
    engine.state.enraged = true;
    engine.state.ambushAt = 10000;
    engine.pause(1000);
    engine.resume(6000);
    expect(engine.state.ambushAt).toBe(15000);
    expect(engine.update(14000).filter(e => e.type === 'ambush')).toHaveLength(0);
    expect(engine.update(15000).filter(e => e.type === 'ambush')).toHaveLength(1);
  });

  it('偷袭同样被护盾挡下，只留 1 血', () => {
    const engine = makeEngine(30, { maxHp: 300, shields: 1 });
    engine.start(0);
    engine.state.players.p1.hp = 200;
    engine.state.players.p2.hp = 200; // 血量相同，第一下打 P1
    engine.state.enraged = true;
    engine.state.ambushAt = 1000;
    const list = engine.update(1000).filter((e): e is Extract<CoopEvent, { type: 'ambush' }> => e.type === 'ambush');
    expect(list).toHaveLength(1);
    expect(list[0].shielded).toBe(true);
    expect(engine.state.players.p1.hp).toBe(1);
    expect(engine.state.players.p1.shields).toBe(0);
  });

  it('偷袭打空两人血量时判失败', () => {
    const engine = makeEngine(30, { maxHp: 250, shields: 0 });
    engine.start(0);
    engine.state.players.p1.phase = 'down';
    engine.state.players.p1.question = null;
    engine.state.enraged = true;
    engine.state.ambushAt = 1000;
    const list = engine.update(1000);
    expect(list.map(e => e.type)).toContain('ambush');
    expect(list.map(e => e.type)).toContain('playerDown');
    expect(list.map(e => e.type)).toContain('end');
    expect(engine.summary().outcome).toBe('defeated');
  });

  it('能量格数常量可用于 HUD 渲染', () => {
    expect(COOP_ENERGY_CELLS).toBeGreaterThan(0);
  });
});
