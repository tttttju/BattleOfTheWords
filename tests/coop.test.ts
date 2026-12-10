import { describe, expect, it } from 'vitest';
import {
  COOP_QUESTIONS_PER_PLAYER,
  COOP_TARGET_HITS_DEFAULT,
  COOP_TARGET_HITS_MAX,
  CoopEngine,
  coopComboHintVisible,
  coopProgressLabel,
  createCoopBattle,
  createCoopChoiceBattle,
  normalizeCoopTargetHits,
  type CoopEvent,
} from '../src/core/coop';
import { DEFAULT_CONFIG, type BattleConfig, type ChoiceEntry, type PlayerId } from '../src/core/types';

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

function makeEngine(
  target: number = COOP_TARGET_HITS_DEFAULT,
  overrides: Partial<BattleConfig> = {},
  perPlayer: number = COOP_QUESTIONS_PER_PLAYER,
): Engine {
  return createCoopBattle(
    WORDS,
    { ...DEFAULT_CONFIG, feedbackMs: 0, timePerQuestion: 0, ...overrides },
    Math.random,
    target,
    perPlayer,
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

function playCorrect(engine: Engine, player: PlayerId, now: number, all: CoopEvent[]): number {
  all.push(...answerCorrect(engine, player, now));
  all.push(...engine.update(now + 1));
  return now + 1000;
}

describe('联手击败恶魔 · 合作规则（设计稿验收）', () => {
  it('目标次数校验：缺失/字符串/小数回退 9，整数越界钳制到 1～18', () => {
    expect(normalizeCoopTargetHits(undefined)).toBe(COOP_TARGET_HITS_DEFAULT);
    expect(normalizeCoopTargetHits(null)).toBe(COOP_TARGET_HITS_DEFAULT);
    expect(normalizeCoopTargetHits('7')).toBe(COOP_TARGET_HITS_DEFAULT);
    expect(normalizeCoopTargetHits(3.5)).toBe(COOP_TARGET_HITS_DEFAULT);
    expect(normalizeCoopTargetHits(Number.NaN)).toBe(COOP_TARGET_HITS_DEFAULT);
    expect(normalizeCoopTargetHits(Number.POSITIVE_INFINITY)).toBe(COOP_TARGET_HITS_DEFAULT);
    expect(normalizeCoopTargetHits(0)).toBe(1);
    expect(normalizeCoopTargetHits(-4)).toBe(1);
    expect(normalizeCoopTargetHits(19)).toBe(COOP_TARGET_HITS_MAX);
    expect(normalizeCoopTargetHits(7)).toBe(7);
    expect(normalizeCoopTargetHits(10, 1)).toBe(3);
    // 题量不足时，回退值也不能超过本题量下的可达上限。
    expect(normalizeCoopTargetHits(Number.NaN, 1)).toBe(3);
    expect(normalizeCoopTargetHits(undefined, 1)).toBe(3);
    expect(normalizeCoopTargetHits(undefined, 2)).toBe(6);
    expect(normalizeCoopTargetHits(undefined, 3)).toBe(9);
    expect(makeEngine(0).state.targetHits).toBe(1);
    expect(makeEngine(19).state.targetHits).toBe(18);
    expect(makeEngine(9, {}, 1).state.targetHits).toBe(3);
  });

  it('短题量下回退目标可达：每人 1 题、双方全对刚好 3 击', () => {
    const engine = makeEngine(9, {}, 1);
    engine.start(0);
    answerCorrect(engine, 'p1', 100);
    engine.update(101);
    answerCorrect(engine, 'p2', 200);
    const summary = engine.summary();
    expect(summary.targetHits).toBe(3);
    expect(summary.outcome).toBe('cleared');
    expect(summary.hitsLanded).toBe(3);
    expect(summary.comboStrikes).toBe(1);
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
      { ...DEFAULT_CONFIG, feedbackMs: 0, timePerQuestion: 0 },
      Math.random,
      7,
    );
    engine.start(0);
    let now = 0;
    const seq: PlayerId[] = ['p1', 'p2', 'p1', 'p2', 'p1'];
    for (const p of seq) {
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
    expect(summary.targetHits).toBe(9);
    expect(summary.hitsLanded).toBe(9);
    expect(summary.comboStrikes).toBe(3);
    expect(summary.players.p1.correct).toBe(3);
    expect(summary.players.p2.correct).toBe(3);
    expect(types(all).filter(t => t === 'end')).toHaveLength(1);
    const hitEvents = hits(all);
    expect(hitEvents).toHaveLength(9);
    expect(hitEvents.filter(e => e.kind === 'normal')).toHaveLength(6);
    expect(hitEvents.filter(e => e.kind === 'combo')).toHaveLength(3);
    // 每个命中事件都带连续累计值，实际命中最远只到目标。
    expect(hitEvents.map(e => e.hitsLanded)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(hitEvents.every(e => e.targetHits === 9)).toBe(true);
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
    const end = list[list.length - 1] as Extract<CoopEvent, { type: 'end' }>;
    expect(end.remaining).toBe(0);
    expect(engine.state.status).toBe('ended');
    // 结束后作答、更新都不再生效。
    expect(engine.answer('p2', 0, 200)).toEqual([]);
    expect(engine.update(300)).toEqual([]);
  });

  it('目标 2：双方各答对一题，第二下普攻即胜，合击数为 0', () => {
    const engine = makeEngine(2);
    const all: CoopEvent[] = [];
    engine.start(0);
    all.push(...answerCorrect(engine, 'p1', 100));
    engine.update(101);
    all.push(...answerCorrect(engine, 'p2', 200));
    const summary = engine.summary();
    expect(summary.outcome).toBe('cleared');
    expect(summary.hitsLanded).toBe(2);
    expect(summary.comboStrikes).toBe(0);
    expect(hits(all).map(e => e.kind)).toEqual(['normal', 'normal']);
    // 普攻达标后不再扣能量：双方各保留 1 枚。
    expect(summary.players.p1.energyLeft).toBe(1);
    expect(summary.players.p2.energyLeft).toBe(1);
    expect(types(all).filter(t => t === 'end')).toHaveLength(1);
  });

  it('目标 3：相同操作由一次合击收尾，合击数为 1', () => {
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
    expect(summary.players.p1.energyLeft).toBe(0);
    expect(summary.players.p2.energyLeft).toBe(0);
  });

  it('目标 9：一人先答完 6 题，另一人第一题后 8 击，第二题普攻到 9 击停止', () => {
    const engine = makeEngine(9);
    const all: CoopEvent[] = [];
    engine.start(0);
    let now = 0;
    for (let i = 0; i < 6; i++) {
      now += 1000;
      all.push(...answerCorrect(engine, 'p1', now));
      all.push(...engine.update(now + 1));
    }
    expect(engine.state.players.p1.phase).toBe('done');
    expect(engine.state.hitsLanded).toBe(6);
    now += 1000;
    all.push(...answerCorrect(engine, 'p2', now));
    engine.update(now + 1);
    expect(engine.state.hitsLanded).toBe(8);
    now += 1000;
    all.push(...answerCorrect(engine, 'p2', now));
    const summary = engine.summary();
    expect(summary.outcome).toBe('cleared');
    expect(summary.hitsLanded).toBe(9);
    expect(summary.comboStrikes).toBe(1);
    expect(summary.players.p1.energyLeft).toBe(5);
    // 第二下普攻直接达标，按设计不再扣能量，所以 P2 保留刚攒的 1 枚。
    expect(summary.players.p2.energyLeft).toBe(1);
    expect(engine.state.players.p2.phase).toBe('feedback'); // 达标瞬间停在刚答完的题
  });

  it('目标 18：双方全对刚好通过，6 次合击打满', () => {
    const engine = makeEngine(18);
    engine.start(0);
    let now = 0;
    for (let i = 0; i < 6; i++) {
      now += 1000;
      answerCorrect(engine, 'p1', now);
      engine.update(now + 1);
    }
    for (let i = 0; i < 6; i++) {
      now += 1000;
      answerCorrect(engine, 'p2', now);
      engine.update(now + 1);
    }
    const summary = engine.summary();
    expect(summary.outcome).toBe('cleared');
    expect(summary.hitsLanded).toBe(18);
    expect(summary.comboStrikes).toBe(6);
    expect(summary.players.p1.energyLeft).toBe(0);
    expect(summary.players.p2.energyLeft).toBe(0);
  });

  it('目标 18：一人错一道、其余全对，最终 16/18 并显示还差 2 击', () => {
    const engine = makeEngine(18);
    const all: CoopEvent[] = [];
    engine.start(0);
    let now = 0;
    for (let i = 0; i < 6; i++) {
      now += 1000;
      answerCorrect(engine, 'p1', now);
      engine.update(now + 1);
    }
    now += 1000;
    all.push(...answerWrong(engine, 'p2', now));
    engine.update(now + 1);
    for (let i = 0; i < 5; i++) {
      now += 1000;
      all.push(...answerCorrect(engine, 'p2', now));
      all.push(...engine.update(now + 1));
    }
    const summary = engine.summary();
    expect(summary.outcome).toBe('outOfQuestions');
    expect(summary.hitsLanded).toBe(16);
    expect(summary.comboStrikes).toBe(5);
    const end = all.filter((e): e is Extract<CoopEvent, { type: 'end' }> => e.type === 'end');
    expect(end).toHaveLength(1);
    expect(end[0].remaining).toBe(2);
    expect(summary.players.p2.wrong).toBe(1);
    expect(summary.players.p2.answered).toBe(6);
  });

  it('答错、跳过和超时均消耗 1 题，但命中数与能量保留', () => {
    const engine = makeEngine(9, { timePerQuestion: 1 });
    engine.start(0);
    answerCorrect(engine, 'p1', 100);
    engine.update(101);
    expect(engine.state.hitsLanded).toBe(1);
    expect(engine.state.players.p1.energy).toBe(1);
    answerWrong(engine, 'p1', 200);
    expect(engine.state.hitsLanded).toBe(1);
    expect(engine.state.players.p1.energy).toBe(1);
    engine.update(201);
    engine.skip('p1', 300);
    expect(engine.state.hitsLanded).toBe(1);
    expect(engine.state.players.p1.energy).toBe(1);
    engine.update(800);
    const timeoutEvents = engine.update(1900);
    expect(types(timeoutEvents)).toContain('timeout');
    expect(engine.state.hitsLanded).toBe(1);
    expect(engine.state.players.p1.energy).toBe(1);
    const summary = engine.summary();
    expect(summary.players.p1.answered).toBe(4);
    expect(summary.players.p1.timeouts).toBe(1);
  });

  it('双方同时答对：依次登记两次普攻并触发一次合击', () => {
    const engine = makeEngine(9);
    engine.start(0);
    const first = answerCorrect(engine, 'p1', 100);
    const second = answerCorrect(engine, 'p2', 100);
    expect(types(first)).toEqual(['correct', 'hit']);
    expect(types(second)).toEqual(['correct', 'hit', 'hit']);
    expect(engine.state.hitsLanded).toBe(3);
    expect(engine.state.comboStrikes).toBe(1);
    expect(engine.state.players.p1.answered).toBe(1);
    expect(engine.state.players.p2.answered).toBe(1);
  });

  it('同题重复提交仅扣一次题量、只记一次命中', () => {
    const engine = makeEngine();
    engine.start(0);
    const q = engine.state.players.p1.question!;
    const first = engine.answer('p1', q.answerIndex, 100);
    const second = engine.answer('p1', q.answerIndex, 110);
    expect(second).toEqual([]);
    expect(engine.state.players.p1.answered).toBe(1);
    expect(types(first).filter(t => t === 'hit')).toHaveLength(1);
    expect(engine.state.hitsLanded).toBe(1);
    expect(engine.skip('p1', 120)).toEqual([]);
  });

  it('最后一题达标按通关处理，只产生一次结束事件', () => {
    const engine = createCoopBattle(WORDS, { ...DEFAULT_CONFIG, feedbackMs: 0 }, Math.random, 1, 1);
    const all: CoopEvent[] = [];
    all.push(...engine.start(0));
    all.push(...answerCorrect(engine, 'p1', 100));
    all.push(...engine.update(101));
    const summary = engine.summary();
    expect(summary.outcome).toBe('cleared');
    expect(summary.hitsLanded).toBe(1);
    expect(types(all).filter(t => t === 'end')).toHaveLength(1);
    expect(engine.state.status).toBe('ended');
    expect(engine.answer('p2', 0, 200)).toEqual([]);
    expect(engine.update(300)).toEqual([]);
  });

  it('提前达标时破击方停在刚答完的题号：3+3 显示题 3/6', () => {
    const engine = makeEngine(9);
    const all: CoopEvent[] = [];
    engine.start(0);
    let now = 0;
    for (let i = 0; i < 3; i++) {
      now += 1000;
      all.push(...answerCorrect(engine, 'p1', now));
      all.push(...engine.update(now + 1));
    }
    for (let i = 0; i < 2; i++) {
      now += 1000;
      all.push(...answerCorrect(engine, 'p2', now));
      all.push(...engine.update(now + 1));
    }
    now += 1000;
    all.push(...answerCorrect(engine, 'p2', now));
    expect(engine.summary().outcome).toBe('cleared');
    expect(hits(all).filter(e => e.kind === 'combo')).toHaveLength(3);
    expect(coopProgressLabel(engine.state.players.p2)).toBe('题 3/6');
    expect(engine.state.players.p2.phase).toBe('feedback');
  });

  it('题号显示：反馈期保持刚答完的题序，第六题恰好达标也不出现「题 7/6」', () => {
    expect(coopProgressLabel({ phase: 'answering', answered: 2 })).toBe('题 3/6');
    expect(coopProgressLabel({ phase: 'feedback', answered: 3 })).toBe('题 3/6');
    expect(coopProgressLabel({ phase: 'done', answered: 6 })).toBe('已完成');
    expect(coopProgressLabel({ phase: 'answering', answered: 6 })).toBe('题 6/6');
    expect(coopProgressLabel({ phase: 'answering', answered: 99 })).toBe('题 6/6');
  });

  it('合击提示可见性：仅本局进行中且还有剩余题量时显示', () => {
    expect(coopComboHintVisible('fighting', { questionsLeft: 4 }, { energy: 1 })).toBe(true);
    expect(coopComboHintVisible('paused', { questionsLeft: 4 }, { energy: 2 })).toBe(true);
    expect(coopComboHintVisible('fighting', { questionsLeft: 4 }, { energy: 0 })).toBe(false);
    expect(coopComboHintVisible('fighting', { questionsLeft: 0 }, { energy: 1 })).toBe(false);
    expect(coopComboHintVisible('ended', { questionsLeft: 4 }, { energy: 1 })).toBe(false);
    expect(coopComboHintVisible('ready', { questionsLeft: 6 }, { energy: 1 })).toBe(false);
  });

  it('交换两侧结果一致（无 p1 偏向）', () => {
    const engine = makeEngine(9);
    engine.start(0);
    let now = 0;
    for (let i = 0; i < 6; i++) {
      now += 1000;
      answerCorrect(engine, 'p2', now);
      engine.update(now + 1);
    }
    expect(engine.state.hitsLanded).toBe(6);
    for (let i = 0; i < 2; i++) {
      now += 1000;
      answerCorrect(engine, 'p1', now);
      engine.update(now + 1);
    }
    const summary = engine.summary();
    expect(summary.outcome).toBe('cleared');
    expect(summary.hitsLanded).toBe(9);
    expect(summary.comboStrikes).toBe(1);
    expect(summary.players.p2.energyLeft).toBe(5);
  });

  it('听英选中文：当前玩家听完才开放作答并开始计时', () => {
    const engine = makeEngine(9, { mode: 'listen' });
    engine.start(0);
    expect(engine.state.players.p1.phase).toBe('listening');
    const q = engine.state.players.p1.question!;
    expect(engine.openQuestion('p1', q.id + 999, 100)).toBe(false);
    expect(engine.state.players.p1.phase).toBe('listening');
    expect(engine.openQuestion('p1', q.id, 100)).toBe(true);
    expect(engine.state.players.p1.phase).toBe('answering');
    expect(engine.state.players.p1.questionStartedAt).toBe(100);
    expect(engine.openQuestion('p1', q.id, 200)).toBe(false);
  });

  it('暂停期间冻结计时，恢复后不误判超时', () => {
    const engine = makeEngine(9, { timePerQuestion: 1 });
    engine.start(0);
    expect(types(engine.pause(100))).toContain('pause');
    expect(engine.update(6000)).toEqual([]);
    engine.resume(8000);
    const after = engine.update(8500);
    expect(types(after)).not.toContain('timeout');
    expect(engine.state.status).toBe('fighting');
  });

  it('summary 汇总目标、命中、合击、正确率、剩余题量与错词去重', () => {
    const engine = makeEngine(9);
    engine.start(0);
    const q1 = engine.state.players.p1.question!;
    const q2 = engine.state.players.p2.question!;
    expect(q1.word.en).not.toBe(q2.word.en);
    engine.answer('p1', (q1.answerIndex + 1) % 4, 100);
    engine.answer('p2', (q2.answerIndex + 1) % 4, 100);
    engine.update(101);
    const summary = engine.summary();
    expect(summary.targetHits).toBe(9);
    expect(summary.hitsLanded).toBe(0);
    expect(summary.comboStrikes).toBe(0);
    expect(summary.players.p1.missedWords).toHaveLength(1);
    expect(summary.players.p2.missedWords).toHaveLength(1);
    expect(summary.players.p1.accuracy).toBe(0);
    expect(summary.players.p1.questionsLeft).toBe(COOP_QUESTIONS_PER_PLAYER - 1);
  });
});
