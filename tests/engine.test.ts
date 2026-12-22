import { describe, expect, it } from 'vitest';
import { createBattle } from '../src/core/battle/engine';
import { mulberry32 } from '../src/core/rng';
import { DEFAULT_CONFIG, type BattleConfig, type BattleEvent, type WordEntry } from '../src/core/types';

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
    maxHp: 1500, // 测试固定 1500，不跟随默认值变化
    timePerQuestion: DEFAULT_CONFIG.timePerQuestion,
    damageLadder: (patch.damageLadder || DEFAULT_CONFIG.damageLadder).slice(),
    wrongHeal: DEFAULT_CONFIG.wrongHeal,
    superCharge: DEFAULT_CONFIG.superCharge,
    superDamage: DEFAULT_CONFIG.superDamage,
    shields: DEFAULT_CONFIG.shields,
    feedbackMs: DEFAULT_CONFIG.feedbackMs,
    mode: DEFAULT_CONFIG.mode,
    ...patch,
  };
}

function battle(patch: Partial<BattleConfig> = {}, seed = 1) {
  return createBattle(WORDS, cfg(patch), mulberry32(seed));
}

function correct(engine: ReturnType<typeof createBattle>, player: 'p1' | 'p2', now: number) {
  const q = engine.state.players[player].question;
  if (!q) throw new Error('no question');
  return engine.answer(player, q.answerIndex, now);
}

function wrong(engine: ReturnType<typeof createBattle>, player: 'p1' | 'p2', now: number) {
  const q = engine.state.players[player].question;
  if (!q) throw new Error('no question');
  const i = (q.answerIndex + 1) % 4;
  return engine.answer(player, i, now);
}

function typesOf(events: BattleEvent[]): string[] {
  return events.map((e) => e.type);
}

describe('createBattle engine', () => {
  it('starts with two questions and ignores a second start', () => {
    const e = battle({ timePerQuestion: 0 });
    const ev = e.start(100);
    expect(typesOf(ev)).toEqual(['start', 'question', 'question']);
    expect(e.state.status).toBe('fighting');
    expect(e.state.players.p1.hp).toBe(1500);
    expect(e.state.players.p1.shields).toBe(1);
    expect(e.state.players.p1.question!.word.en).not.toBe(e.state.players.p2.question!.word.en);
    expect(e.start(200)).toEqual([]);
  });

  it('scales correct damage 100 / 150 / 220', () => {
    const e = battle({ timePerQuestion: 0, feedbackMs: 10, shields: 0 });
    e.start(0);
    expect(typesOf(correct(e, 'p1', 0))).toContain('attack');
    expect(e.state.players.p2.hp).toBe(1400);
    expect(e.state.players.p1.combo).toBe(1);
    e.update(10);
    correct(e, 'p1', 10);
    expect(e.state.players.p2.hp).toBe(1250);
    expect(e.state.players.p1.combo).toBe(2);
    e.update(20);
    const ev = correct(e, 'p1', 20);
    expect(e.state.players.p2.hp).toBe(1030);
    expect(e.state.players.p1.combo).toBe(3);
    const attack = ev.find((x) => x.type === 'attack') as Extract<BattleEvent, { type: 'attack' }>;
    expect(attack.damage).toBe(220);
    expect(attack.tier).toBe(3);
  });

  it('resets combo on wrong, heals opponent, and does not exceed max hp', () => {
    const e = battle({ timePerQuestion: 0, feedbackMs: 10, shields: 0, wrongHeal: 100 });
    e.start(0);
    correct(e, 'p1', 0);
    expect(e.state.players.p2.hp).toBe(1400);
    e.update(10);
    const ev = wrong(e, 'p1', 10);
    expect(e.state.players.p1.combo).toBe(0);
    expect(e.state.players.p1.wrong).toBe(1);
    expect(e.state.players.p1.charge).toBe(1);
    expect(e.state.players.p2.hp).toBe(1500);
    expect(typesOf(ev)).toEqual(['wrong', 'heal']);
    e.update(20);
    const ev2 = wrong(e, 'p1', 20);
    expect(e.state.players.p2.hp).toBe(1500);
    expect(typesOf(ev2)).toEqual(['wrong']);
    expect(e.state.players.p1.missedWords.length).toBeGreaterThanOrEqual(1);
  });

  it('treats timeout like a wrong answer', () => {
    const e = battle({ timePerQuestion: 10, feedbackMs: 10, shields: 0 });
    e.start(0);
    correct(e, 'p1', 0);
    expect(e.state.players.p2.hp).toBe(1400);
    e.update(10);
    const ev = e.update(10 + 10000);
    expect(typesOf(ev)).toContain('timeout');
    expect(e.state.players.p1.combo).toBe(0);
    expect(e.state.players.p1.timeouts).toBe(1);
    expect(e.state.players.p1.wrong).toBe(0);
    expect(e.state.players.p2.hp).toBe(1500);
    expect(e.state.players.p1.phase).toBe('feedback');
  });

  it('fills super after 3 correct and super ignores shield', () => {
    const e = battle({
      maxHp: 50,
      damageLadder: [10, 10, 10],
      superCharge: 3,
      superDamage: 50,
      shields: 1,
      timePerQuestion: 0,
      feedbackMs: 5,
    });
    e.start(0);
    correct(e, 'p1', 0);
    e.update(5);
    correct(e, 'p1', 5);
    e.update(10);
    const ev = correct(e, 'p1', 10);
    const charge = ev.filter((x) => x.type === 'charge').pop() as Extract<BattleEvent, { type: 'charge' }>;
    expect(charge.ready).toBe(true);
    expect(e.state.players.p1.superReady).toBe(true);
    expect(e.state.players.p1.charge).toBe(3);
    expect(e.state.players.p2.hp).toBe(20);
    expect(e.state.players.p2.shields).toBe(1);
    const sup = e.releaseSuper('p1', 11);
    expect(typesOf(sup)).toEqual(['super', 'ko']);
    expect(e.state.players.p2.hp).toBe(0);
    expect(e.state.players.p2.shields).toBe(1);
    expect(e.state.winner).toBe('p1');
    expect(e.state.players.p1.charge).toBe(0);
    expect(e.state.players.p1.superReady).toBe(false);
  });

  it('lets shield block a lethal hit once, leaving 1 hp', () => {
    const e = battle({
      maxHp: 100,
      damageLadder: [100, 150, 220],
      shields: 1,
      timePerQuestion: 0,
      feedbackMs: 5,
    });
    e.start(0);
    const ev = correct(e, 'p1', 0);
    expect(typesOf(ev)).toEqual(['correct', 'attack', 'guard', 'charge']);
    expect(e.state.players.p2.hp).toBe(1);
    expect(e.state.players.p2.shields).toBe(0);
    const atk = ev.find((x) => x.type === 'attack') as Extract<BattleEvent, { type: 'attack' }>;
    expect(atk.damage).toBe(99);
    e.update(5);
    const ev2 = correct(e, 'p1', 5);
    expect(typesOf(ev2)).toContain('ko');
    expect(e.state.players.p2.hp).toBe(0);
    expect(e.state.status).toBe('ko');
  });

  it('returns [] from every method after KO', () => {
    const e = battle({
      maxHp: 100,
      damageLadder: [100, 150, 220],
      shields: 0,
      timePerQuestion: 0,
      feedbackMs: 5,
    });
    e.start(0);
    correct(e, 'p1', 0);
    expect(e.state.status).toBe('ko');
    expect(e.answer('p1', 0, 1)).toEqual([]);
    expect(e.update(1)).toEqual([]);
    expect(e.releaseSuper('p1', 1)).toEqual([]);
    expect(e.start(1)).toEqual([]);
    expect(e.pause(1)).toEqual([]);
    expect(e.resume(1)).toEqual([]);
  });

  it('deals the next question only after feedback ends', () => {
    const e = battle({ timePerQuestion: 0, feedbackMs: 650 });
    e.start(0);
    const id1 = e.state.players.p1.question!.id;
    correct(e, 'p1', 100);
    expect(e.state.players.p1.phase).toBe('feedback');
    expect(e.update(749)).toEqual([]);
    expect(e.state.players.p1.question!.id).toBe(id1);
    const ev = e.update(750);
    expect(typesOf(ev)).toEqual(['question']);
    expect(e.state.players.p1.phase).toBe('answering');
    expect(e.state.players.p1.question!.id).not.toBe(id1);
  });

  it('freezes timers while paused and shifts them on resume', () => {
    const e = battle({ timePerQuestion: 10, feedbackMs: 10 });
    e.start(0);
    expect(typesOf(e.pause(5000))).toEqual(['pause']);
    expect(e.state.status).toBe('paused');
    expect(e.update(20000)).toEqual([]);
    expect(e.state.players.p1.timeouts).toBe(0);
    expect(typesOf(e.resume(8000))).toEqual(['resume']);
    expect(e.state.status).toBe('fighting');
    expect(e.state.players.p1.questionStartedAt).toBe(3000);
    expect(e.update(12999)).toEqual([]);
    expect(e.state.players.p1.timeouts).toBe(0);
    const ev = e.update(13000);
    expect(typesOf(ev)).toContain('timeout');
    expect(e.state.players.p1.timeouts).toBe(1);
  });

  it('builds summary numbers excluding pause time', () => {
    const e = battle({
      maxHp: 500,
      damageLadder: [100, 150, 220],
      shields: 0,
      timePerQuestion: 0,
      feedbackMs: 10,
      wrongHeal: 100,
    });
    e.start(1000);
    correct(e, 'p1', 1000);
    e.update(1010);
    wrong(e, 'p1', 1010);
    e.pause(2000);
    e.resume(2500);
    const sum = e.summary();
    expect(sum.durationMs).toBe(2500 - 1000 - 500);
    expect(sum.players.p1.correct).toBe(1);
    expect(sum.players.p1.wrong).toBe(1);
    expect(sum.players.p1.answered).toBe(2);
    expect(sum.players.p1.accuracy).toBe(0.5);
    expect(sum.players.p1.damageDealt).toBe(100);
    expect(sum.players.p2.hpLeft).toBe(500);
    expect(sum.players.p1.missedWords.length).toBe(1);
    expect(sum.players.p1.missedWords).not.toBe(e.state.players.p1.missedWords);
  });

  it('emits charge before ko on a finishing hit', () => {
    const e = battle({
      maxHp: 100,
      damageLadder: [100, 150, 220],
      shields: 0,
      timePerQuestion: 0,
      feedbackMs: 5,
    });
    e.start(0);
    expect(typesOf(correct(e, 'p1', 0))).toEqual(['correct', 'attack', 'charge', 'ko']);
  });

  it('supports per-player time limits including unlimited for one side', () => {
    const e = battle({
      timePerQuestion: 10,
      timePerQuestionByPlayer: { p1: 0, p2: 5 },
      feedbackMs: 100,
    });
    e.start(0);
    expect(e.update(4999)).toEqual([]);
    const ev = e.update(5000);
    expect(ev.some((x) => x.type === 'timeout' && x.player === 'p2')).toBe(true);
    expect(ev.some((x) => x.type === 'timeout' && x.player === 'p1')).toBe(false);
    expect(e.state.players.p1.timeouts).toBe(0);
    expect(e.state.players.p2.timeouts).toBe(1);
    e.update(30000);
    expect(e.state.players.p1.timeouts).toBe(0);
  });
});

describe('听力首播计时', () => {
  it('首播前拒绝作答和超时，独立限时只在本题首次解锁时启动', () => {
    const engine = createBattle(WORDS, cfg({ mode: 'listen', timePerQuestionByPlayer: { p1: 5, p2: 0 } }));
    engine.start(0);
    const left = engine.state.players.p1.question!;
    const right = engine.state.players.p2.question!;
    expect(left.options[left.answerIndex]).toBe(left.word.zh);
    expect(engine.answer('p1', left.answerIndex, 10)).toEqual([]);
    expect(engine.update(20000)).toEqual([]);
    expect(engine.openQuestion('p1', left.id, 20000)).toBe(true);
    expect(engine.openQuestion('p1', left.id, 22000)).toBe(false);
    engine.pause(23000);
    expect(engine.openQuestion('p2', right.id, 24000)).toBe(false);
    engine.resume(33000);
    expect(engine.openQuestion('p2', left.id, 33000)).toBe(false);
    expect(engine.openQuestion('p2', right.id, 33000)).toBe(true);
    expect(engine.update(34999)).toEqual([]);
    expect(engine.update(35000)).toContainEqual({ type: 'timeout', player: 'p1', answerIndex: left.answerIndex });
    expect(engine.state.players.p2.phase).toBe('answering');
  });
});

it('跳过只扣自己的血，一题只扣一次，下一题重新计时', () => {
  const engine = battle();
  engine.start(0);
  const foe = engine.state.players.p2.question;
  const first = engine.state.players.p1.question;
  engine.skip('p1', 100);
  engine.skip('p1', 110);
  expect(engine.state.players.p1.hp).toBe(1460);
  engine.update(550);
  expect(engine.state.players.p1.question).not.toBe(first);
  expect(engine.state.players.p1.questionStartedAt).toBe(550);
  expect(engine.state.players.p2.question).toBe(foe);
  expect(engine.state.players.p2.hp).toBe(1500);
});

it('跳过耗尽生命时对手获胜', () => {
  const engine = battle({ maxHp: 40 });
  engine.start(0);
  expect(engine.skip('p2', 100)).toContainEqual({ type: 'ko', winner: 'p1', loser: 'p2' });
});
