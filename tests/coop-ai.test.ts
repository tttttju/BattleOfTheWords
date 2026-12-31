import { describe, expect, it } from 'vitest';
import { COOP_AI_TAKEOVER_DELAY_MS, createCoopAiPlayer, shouldOfferCoopAiTakeover } from '../src/core/battle/ai';
import { COOP_RAGE_MAX, CoopEngine, createCoopBattle } from '../src/core/battle/coop';
import { DEFAULT_CONFIG } from '../src/core/types';

const WORDS = [
  { en: 'apple', zh: '苹果' },
  { en: 'banana', zh: '香蕉' },
  { en: 'desk', zh: '书桌' },
  { en: 'clock', zh: '时钟' },
  { en: 'brother', zh: '哥哥' },
  { en: 'chair', zh: '椅子' },
  { en: 'garden', zh: '花园' },
  { en: 'window', zh: '窗户' },
  { en: 'pencil', zh: '铅笔' },
  { en: 'kitchen', zh: '厨房' },
  { en: 'mountain', zh: '山' },
  { en: 'library', zh: '图书馆' },
];

type Engine = CoopEngine<any>;

function makeEngine(target = 3): Engine {
  return createCoopBattle(
    WORDS,
    { ...DEFAULT_CONFIG, feedbackMs: 0, timePerQuestion: 0 },
    Math.random,
    target,
  ) as Engine;
}

describe('合作局 AI 队友', () => {
  it('按难度延时作答，未到点不动', () => {
    const engine = makeEngine();
    engine.start(0);
    const ai = createCoopAiPlayer('normal', () => 0);
    expect(ai.step(engine.state, 0)).toBeNull();
    expect(ai.step(engine.state, 1999)).toBeNull();
    const action = ai.step(engine.state, 2000);
    expect(action).toEqual({ type: 'answer', index: engine.state.players.p2.question!.answerIndex });
  });

  it('命中率决定对错：rng 高值会故意答错', () => {
    const engine = makeEngine();
    engine.start(0);
    const ai = createCoopAiPlayer('normal', () => 0.99);
    const action = ai.step(engine.state, 4000);
    expect(action?.type).toBe('answer');
    const index = action && action.type === 'answer' ? action.index : -1;
    expect(index).not.toBe(engine.state.players.p2.question!.answerIndex);
  });

  it('一直答对能把恶魔打到目标击数', () => {
    const engine = makeEngine(3);
    engine.start(0);
    const ai = createCoopAiPlayer('hard', () => 0);
    let now = 0;
    for (let i = 0; i < 80 && engine.state.status === 'fighting'; i += 1) {
      now += 100;
      const action = ai.step(engine.state, now);
      if (!action) continue;
      if (action.type === 'smash') engine.smash('p2', now);
      else engine.answer('p2', action.index, now);
      engine.update(now + 1);
    }
    const summary = engine.summary();
    expect(summary.outcome).toBe('cleared');
    expect(summary.players.p2.correct).toBe(3);
  });

  it('自己的血被打空后不再作答', () => {
    const engine = createCoopBattle(
      WORDS,
      { ...DEFAULT_CONFIG, feedbackMs: 0, timePerQuestion: 0, maxHp: 500, shields: 0 },
      Math.random,
      9,
    ) as Engine;
    engine.start(0);
    let now = 0;
    for (let i = 0; i < 2; i += 1) {
      const q = engine.state.players.p2.question!;
      engine.answer('p2', (q.answerIndex + 1) % 4, (now += 100));
      engine.update(now + 1);
    }
    expect(engine.state.players.p2.phase).toBe('down');
    const ai = createCoopAiPlayer('hard', () => 0);
    expect(ai.step(engine.state, now + 5000)).toBeNull();
  });

  it('开了答题时限时会在铃响前出手', () => {
    const engine = createCoopBattle(
      WORDS,
      { ...DEFAULT_CONFIG, feedbackMs: 0, timePerQuestion: 5 },
      Math.random,
      9,
    ) as Engine;
    engine.start(0);
    // rng 取 1 让 AI 抽到最慢的 5500ms，仍必须早于 5 秒时限
    const ai = createCoopAiPlayer('easy', () => 1);
    expect(ai.step(engine.state, 4399)).toBeNull();
    expect(ai.step(engine.state, 4400)).not.toBeNull();
  });

  it('攒满战意会先主动重击，再继续答题', () => {
    const engine = makeEngine(20);
    engine.start(0);
    const ai = createCoopAiPlayer('hard', () => 0);
    let now = 0;
    let sawSmash = false;
    for (let i = 0; i < 200 && engine.state.status === 'fighting' && !sawSmash; i += 1) {
      now += 100;
      const action = ai.step(engine.state, now);
      if (!action) continue;
      if (action.type === 'smash') { sawSmash = true; engine.smash('p2', now); }
      else engine.answer('p2', action.index, now);
      engine.update(now + 1);
    }
    expect(sawSmash).toBe(true);
    expect(engine.summary().smashStrikes).toBe(1);
  });

  it('对局未开始或已结束时不出手', () => {
    const engine = makeEngine(1);
    const ai = createCoopAiPlayer('hard', () => 0);
    expect(ai.step(engine.state, 5000)).toBeNull();
    engine.start(0);
    engine.answer('p1', engine.state.players.p1.question!.answerIndex, 100);
    expect(engine.state.status).toBe('ended');
    expect(ai.step(engine.state, 9000)).toBeNull();
  });

  it('巨龙合作战中 AI 队友不会卡在无效重击上，继续正常答题', () => {
    const engine = createCoopBattle(
      WORDS,
      { ...DEFAULT_CONFIG, feedbackMs: 0, timePerQuestion: 0, dragon: 'short' },
      Math.random,
      9,
    ) as Engine;
    engine.start(0);
    engine.state.players.p2.rage = COOP_RAGE_MAX;
    const ai = createCoopAiPlayer('normal', () => 0);
    expect(ai.step(engine.state, 600)).toBeNull();
    const act = ai.step(engine.state, 2000);
    expect(act?.type).toBe('answer');
  });

  it('合作关 P2 零操作 AI 托管兜底仅在满 18 秒、P1≥2 题且 P2=0 作答时触发', () => {
    const base = {
      isCoop: true,
      isSolo: false,
      aiControlled: false,
      status: 'fighting' as const,
      elapsedMs: COOP_AI_TAKEOVER_DELAY_MS,
      p1Answered: 2,
      p2Answered: 0,
      p2Phase: 'answering' as const,
    };
    expect(shouldOfferCoopAiTakeover(base)).toBe(true);
    expect(shouldOfferCoopAiTakeover({ ...base, elapsedMs: COOP_AI_TAKEOVER_DELAY_MS - 1 })).toBe(false);
    expect(shouldOfferCoopAiTakeover({ ...base, p1Answered: 1 })).toBe(false);
    expect(shouldOfferCoopAiTakeover({ ...base, p2Answered: 1 })).toBe(false);
    expect(shouldOfferCoopAiTakeover({ ...base, aiControlled: true })).toBe(false);
    expect(shouldOfferCoopAiTakeover({ ...base, isSolo: true })).toBe(false);
    expect(shouldOfferCoopAiTakeover({ ...base, isCoop: false })).toBe(false);
    expect(shouldOfferCoopAiTakeover({ ...base, status: 'paused' })).toBe(false);
    expect(shouldOfferCoopAiTakeover({ ...base, p2Phase: 'down' })).toBe(false);
  });
});
