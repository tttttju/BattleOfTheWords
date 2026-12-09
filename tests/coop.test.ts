import { describe, expect, it } from 'vitest';
import { COOP_QUESTIONS_PER_PLAYER, COOP_SHIELD, CoopEngine, coopComboHintVisible, coopProgressLabel, createCoopBattle } from '../src/core/coop';
import { DEFAULT_CONFIG, type BattleConfig, type BattleEvent } from '../src/core/types';

const WORDS = [
  { en: 'apple', zh: '苹果' },
  { en: 'banana', zh: '香蕉' },
  { en: 'desk', zh: '书桌' },
  { en: 'clock', zh: '时钟' },
  { en: 'brother', zh: '哥哥' },
  { en: 'chair', zh: '椅子' },
  { en: 'evidence', zh: '证据' },
  { en: 'hypothesis', zh: '假设' },
];

function makeEngine(overrides: Partial<BattleConfig> = {}): CoopEngine<never> | CoopEngine<any> {
  return createCoopBattle(WORDS, { ...DEFAULT_CONFIG, feedbackMs: 0, ...overrides }) as unknown as CoopEngine<any>;
}

type AnyEngine = ReturnType<typeof createCoopBattle>;

function answerCorrect(engine: AnyEngine, player: 'p1' | 'p2', now: number): Array<{ type: string }> {
  const q = engine.state.players[player].question!;
  return engine.answer(player, q.answerIndex, now) as Array<{ type: string }>;
}

function events(list: Array<{ type: string }>): string[] {
  return list.map(e => e.type);
}

describe('联手破盾 · 合作规则（设计稿验收）', () => {
  it('3+3：普通攻击 6 点加三次合击 6 点，恰好通关', () => {
    const engine = makeEngine();
    const all: Array<{ type: string }> = [];
    all.push(...engine.start(0));
    let now = 0;
    const order: Array<'p1' | 'p2'> = ['p1', 'p2', 'p1', 'p2', 'p1', 'p2'];
    for (const p of order) {
      now += 1000;
      all.push(...answerCorrect(engine, p, now));
      all.push(...engine.update(now + 1));
    }
    const summary = engine.summary();
    expect(summary.outcome).toBe('cleared');
    expect(summary.shieldLeft).toBe(0);
    expect(summary.comboStrikes).toBe(3);
    expect(summary.players.p1.correct).toBe(3);
    expect(summary.players.p2.correct).toBe(3);
    // 结束只触发一次
    expect(events(all).filter(t => t === 'end')).toHaveLength(1);
    expect(events(all).filter(t => t === 'shield')).toHaveLength(6);
    expect(events(all).filter(t => t === 'combo')).toHaveLength(3);
  });

  it('6+2：先答完的一方攒下的能量仍能响应队友，8 点普攻加 4 点合击破盾', () => {
    const engine = makeEngine({ timePerQuestion: 0 }); // 合作默认不限时
    engine.start(0);
    let now = 0;
    for (let i = 0; i < 6; i++) {
      now += 1000;
      answerCorrect(engine, 'p1', now);
      engine.update(now + 1);
    }
    expect(engine.state.players.p1.phase).toBe('done');
    expect(engine.state.shield).toBe(6);
    for (let i = 0; i < 2; i++) {
      now += 1000;
      answerCorrect(engine, 'p2', now);
      engine.update(now + 1);
    }
    const summary = engine.summary();
    expect(summary.outcome).toBe('cleared');
    expect(summary.shieldLeft).toBe(0);
    expect(summary.comboStrikes).toBe(2);
    expect(summary.players.p1.energyLeft).toBe(4); // 两次合击各消耗 1 枚，多余保留
    expect(summary.players.p2.energyLeft).toBe(0);
    expect(engine.state.players.p2.phase).toBe('feedback'); // 破盾瞬间停在刚答完的题上
  });

  it('6+0：题量用尽剩余 6 点耐久，结算为挑战结束', () => {
    const engine = makeEngine({ timePerQuestion: 0 });
    engine.start(0);
    let now = 0;
    for (let i = 0; i < 6; i++) {
      now += 1000;
      answerCorrect(engine, 'p1', now);
      engine.update(now + 1);
    }
    expect(engine.state.shield).toBe(6);
    for (let i = 0; i < 6; i++) {
      now += 1000;
      engine.skip('p2', now);
      engine.update(now + 500); // 跳过有 450ms 反馈期，之后才标记完成
    }
    const summary = engine.summary();
    expect(summary.outcome).toBe('outOfQuestions');
    expect(summary.shieldLeft).toBe(6);
    expect(summary.players.p1.energyLeft).toBe(6); // 能量保留到本局结束
    expect(summary.players.p2.answered).toBe(6);
  });

  it('答错、跳过和超时均消耗 1 题但保留护盾与能量', () => {
    const engine = makeEngine({ timePerQuestion: 1 });
    engine.start(0);
    answerCorrect(engine, 'p1', 100); // 护盾 11，能量 1
    engine.update(101);
    const wrong = engine.state.players.p1.question!;
    engine.answer('p1', (wrong.answerIndex + 1) % 4, 200);
    expect(engine.state.shield).toBe(11);
    expect(engine.state.players.p1.energy).toBe(1);
    expect(engine.state.players.p1.wrong).toBe(1);
    engine.update(201);
    engine.skip('p1', 300);
    expect(engine.state.shield).toBe(11);
    expect(engine.state.players.p1.energy).toBe(1);
    engine.update(800); // 跳过的反馈期结束后发下一题
    // 超时：1 秒不答
    const timeoutEvents = engine.update(1900);
    expect(events(timeoutEvents)).toContain('timeout');
    expect(engine.state.shield).toBe(11);
    expect(engine.state.players.p1.energy).toBe(1);
    const summary = engine.summary();
    expect(summary.players.p1.answered).toBe(4);
    expect(summary.players.p1.timeouts).toBe(1);
  });

  it('同题重复提交仅扣一次题量', () => {
    const engine = makeEngine();
    engine.start(0);
    const q = engine.state.players.p1.question!;
    const first = engine.answer('p1', q.answerIndex, 100);
    const second = engine.answer('p1', q.answerIndex, 110);
    expect(second).toEqual([]);
    expect(engine.state.players.p1.answered).toBe(1);
    expect(events(first).filter(t => t === 'shield')).toHaveLength(1);
    expect(engine.skip('p1', 120)).toEqual([]);
    expect(engine.state.players.p1.answered).toBe(1);
  });

  it('最后一题破盾按通关处理，只产生一次通关', () => {
    const engine = createCoopBattle(WORDS, { ...DEFAULT_CONFIG, feedbackMs: 0 }, Math.random, 1, 1);
    const all: Array<{ type: string }> = [];
    all.push(...engine.start(0));
    all.push(...answerCorrect(engine, 'p1', 100));
    const list = engine.update(101);
    all.push(...list);
    const summary = engine.summary();
    expect(summary.outcome).toBe('cleared');
    expect(summary.shieldLeft).toBe(0);
    expect(events(all).filter(t => t === 'end')).toHaveLength(1);
    expect(engine.state.status).toBe('ended');
    // 结束后作答不再生效
    expect(engine.answer('p2', 0, 200)).toEqual([]);
    expect(engine.update(300)).toEqual([]);
  });

  it('收尾合击不被漏记：护盾剩 1 点时的普通攻击破盾仍完成能量配对（设计稿：完成扣盾及合击结算）', () => {
    const engine = makeEngine({ timePerQuestion: 0 });
    engine.start(0);
    let now = 0;
    // P1 先答对 5 题：护盾 12 → 7，P1 能量 5
    for (let i = 0; i < 5; i++) {
      now += 1000;
      answerCorrect(engine, 'p1', now);
      engine.update(now + 1);
    }
    expect(engine.state.shield).toBe(7);
    // P2 连答 3 题：第 1、2 次各触发一次合击；第 3 次普通攻击先破盾，收尾合击仍要结算
    const all: Array<{ type: string }> = [];
    for (let i = 0; i < 3; i++) {
      now += 1000;
      all.push(...answerCorrect(engine, 'p2', now));
      all.push(...engine.update(now + 1));
    }
    const summary = engine.summary();
    expect(summary.outcome).toBe('cleared');
    expect(summary.comboStrikes).toBe(3);
    expect(summary.shieldLeft).toBe(0);
    expect(events(all).filter(t => t === 'combo')).toHaveLength(3);
    // 收尾合击消耗了双方能量：P1 剩 2，P2 剩 0
    expect(summary.players.p1.energyLeft).toBe(2);
    expect(summary.players.p2.energyLeft).toBe(0);
  });

  it('提前破盾的破盾方停在刚答完的题号：3+3 恰好通关显示 题 3/6，不显示「题 4/6」', () => {
    const engine = makeEngine({ timePerQuestion: 0 });
    engine.start(0);
    let now = 0;
    const all: Array<{ type: string }> = [];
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
    expect(engine.state.shield).toBe(3); // P1×3 后 9，P2 前两题各带一次合击再 −4
    // P2 的第三题恰好破盾：结算横幅期间破盾方的界面取值
    now += 1000;
    all.push(...answerCorrect(engine, 'p2', now));
    expect(engine.summary().outcome).toBe('cleared');
    expect(events(all).filter(t => t === 'combo')).toHaveLength(3);
    expect(coopProgressLabel(engine.state.players.p2)).toBe('题 3/6');
    expect(engine.state.players.p2.phase).toBe('feedback');
  });

  it('题号显示：反馈期保持刚答完的题序，第六题恰好破盾也不出现「题 7/6」', () => {
    expect(coopProgressLabel({ phase: 'answering', answered: 2 })).toBe('题 3/6');
    expect(coopProgressLabel({ phase: 'feedback', answered: 3 })).toBe('题 3/6');
    expect(coopProgressLabel({ phase: 'done', answered: 6 })).toBe('已完成');
    // 第六题恰好破盾：答题者停在 answering 且已答数已到 6，界面不得越界
    expect(coopProgressLabel({ phase: 'answering', answered: 6 })).toBe('题 6/6');
    expect(coopProgressLabel({ phase: 'answering', answered: 99 })).toBe('题 6/6');
  });

  it('结算横幅期间：P2 先答对 2 题、P1 连答 6 题破盾，破盾侧题号停在 题 6/6', () => {
    const engine = makeEngine({ timePerQuestion: 0 });
    engine.start(0);
    let now = 0;
    for (let i = 0; i < 2; i++) {
      now += 1000;
      answerCorrect(engine, 'p2', now);
      engine.update(now + 1);
    }
    for (let i = 0; i < 6; i++) {
      now += 1000;
      answerCorrect(engine, 'p1', now);
      engine.update(now + 1);
    }
    expect(engine.summary().outcome).toBe('cleared');
    // 结算横幅期间破盾侧的真实界面取值
    const breaker = engine.state.players.p1;
    expect(coopProgressLabel(breaker)).toBe('题 6/6');
  });

  it('合击提示可见性：仅本局进行中且还有剩余题量时显示', () => {
    expect(coopComboHintVisible('fighting', { questionsLeft: 4 }, { energy: 1 })).toBe(true);
    expect(coopComboHintVisible('paused', { questionsLeft: 4 }, { energy: 2 })).toBe(true);
    // 队友没有能量、题量用尽后的反馈期、破盾等结算、开局前，都不亮提示
    expect(coopComboHintVisible('fighting', { questionsLeft: 4 }, { energy: 0 })).toBe(false);
    expect(coopComboHintVisible('fighting', { questionsLeft: 0 }, { energy: 1 })).toBe(false);
    expect(coopComboHintVisible('ended', { questionsLeft: 4 }, { energy: 1 })).toBe(false);
    expect(coopComboHintVisible('ready', { questionsLeft: 6 }, { energy: 1 })).toBe(false);
  });

  it('破盾等结算期间两侧合击提示熄灭（3+3 场景）', () => {
    const engine = makeEngine({ timePerQuestion: 0 });
    engine.start(0);
    let now = 0;
    for (let i = 0; i < 3; i++) {
      now += 1000;
      answerCorrect(engine, 'p1', now);
      engine.update(now + 1);
    }
    for (let i = 0; i < 2; i++) {
      now += 1000;
      answerCorrect(engine, 'p2', now);
      engine.update(now + 1);
    }
    now += 1000;
    answerCorrect(engine, 'p2', now); // 恰好破盾，P1 仍有能量
    expect(engine.summary().outcome).toBe('cleared');
    expect(engine.state.status).toBe('ended');
    // 结算横幅期间：尽管队友（P1）手里有能量，两侧都不再显示提示
    expect(coopComboHintVisible(engine.state.status, engine.state.players.p2, engine.state.players.p1)).toBe(false);
    expect(coopComboHintVisible(engine.state.status, engine.state.players.p1, engine.state.players.p2)).toBe(false);
  });

  it('交换两侧结果一致（无 p1 偏向）', () => {
    const engine = makeEngine({ timePerQuestion: 0 });
    engine.start(0);
    let now = 0;
    for (let i = 0; i < 6; i++) {
      now += 1000;
      answerCorrect(engine, 'p2', now);
      engine.update(now + 1);
    }
    expect(engine.state.shield).toBe(6);
    for (let i = 0; i < 2; i++) {
      now += 1000;
      answerCorrect(engine, 'p1', now);
      engine.update(now + 1);
    }
    const summary = engine.summary();
    expect(summary.outcome).toBe('cleared');
    expect(summary.comboStrikes).toBe(2);
    expect(summary.players.p2.energyLeft).toBe(4);
  });

  it('听英选中文：当前玩家听完才开放作答并开始计时', () => {
    const engine = makeEngine({ mode: 'listen' } as Partial<BattleConfig>);
    engine.start(0);
    expect(engine.state.players.p1.phase).toBe('listening');
    const q = engine.state.players.p1.question!;
    expect(engine.openQuestion('p1', q.id + 999, 100)).toBe(false); // 过期回调被忽略
    expect(engine.state.players.p1.phase).toBe('listening');
    expect(engine.openQuestion('p1', q.id, 100)).toBe(true);
    expect(engine.state.players.p1.phase).toBe('answering');
    expect(engine.state.players.p1.questionStartedAt).toBe(100);
    expect(engine.openQuestion('p1', q.id, 200)).toBe(false); // 重复回调被忽略
  });

  it('暂停期间冻结计时，恢复后不误判超时', () => {
    const engine = makeEngine({ timePerQuestion: 1 });
    engine.start(0);
    expect(events(engine.pause(100))).toContain('pause');
    expect(engine.update(6000)).toEqual([]);
    engine.resume(8000);
    const after = engine.update(8500);
    expect(events(after)).not.toContain('timeout');
    expect(engine.state.status).toBe('fighting');
  });

  it('summary 汇总正确率、剩余题量与错词去重', () => {
    const engine = makeEngine({ timePerQuestion: 0 });
    engine.start(0);
    // 双方各自错过同一词 → 个人清单各记一条，团队复习合并去重
    const q1 = engine.state.players.p1.question!;
    const q2 = engine.state.players.p2.question!;
    expect(q1.word.en).not.toBe(q2.word.en); // 双方独立取题，避免同词
    engine.answer('p1', (q1.answerIndex + 1) % 4, 100);
    engine.answer('p2', (q2.answerIndex + 1) % 4, 100);
    engine.update(101);
    const summary = engine.summary();
    expect(summary.players.p1.missedWords).toHaveLength(1);
    expect(summary.players.p2.missedWords).toHaveLength(1);
    expect(summary.players.p1.accuracy).toBe(0);
    expect(summary.players.p1.questionsLeft).toBe(COOP_QUESTIONS_PER_PLAYER - 1);
    expect(summary.shieldLeft).toBe(COOP_SHIELD);
  });
});
