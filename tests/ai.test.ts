import { describe, expect, it } from 'vitest';
import { AI_PROFILES, createAiPlayer } from '../src/core/battle/ai';
import { createBattle } from '../src/core/battle/engine';
import { mulberry32 } from '../src/core/rng';
import { DEFAULT_CONFIG, type WordEntry } from '../src/core/types';

const WORDS: WordEntry[] = [
  { en: 'cat', zh: '猫' },
  { en: 'dog', zh: '狗' },
  { en: 'bird', zh: '鸟' },
  { en: 'fish', zh: '鱼' },
  { en: 'bear', zh: '熊' },
];

describe('createAiPlayer', () => {
  it('waits until planned delay and answers p2 question within valid option range', () => {
    const engine = createBattle(WORDS, { ...DEFAULT_CONFIG, timePerQuestion: 0 }, mulberry32(1));
    engine.start(1000);
    const ai = createAiPlayer('hard', mulberry32(2));

    expect(ai.step(engine.state, 1500)).toBeNull();
    const act = ai.step(engine.state, 1000 + AI_PROFILES.hard.maxMs + 50);
    expect(act).not.toBeNull();
    expect(act!.type).toBe('answer');
    if (act!.type === 'answer') {
      expect(act!.index).toBeGreaterThanOrEqual(0);
      expect(act!.index).toBeLessThanOrEqual(3);
    }
  });

  it('releases super after superDelayMs when p2 charge is full', () => {
    const engine = createBattle(WORDS, { ...DEFAULT_CONFIG, superCharge: 1, timePerQuestion: 0 }, mulberry32(3));
    engine.start(0);
    const q = engine.state.players.p2.question!;
    engine.answer('p2', q.answerIndex, 500);
    expect(engine.state.players.p2.superReady).toBe(true);

    const ai = createAiPlayer('normal', mulberry32(4));
    expect(ai.step(engine.state, 1000)).toBeNull();
    expect(ai.step(engine.state, 1000 + AI_PROFILES.normal.superDelayMs)).toEqual({ type: 'super' });
  });

  it('does nothing while battle is paused', () => {
    const engine = createBattle(WORDS, { ...DEFAULT_CONFIG, timePerQuestion: 0 }, mulberry32(5));
    engine.start(0);
    engine.pause(500);
    const ai = createAiPlayer('hard', mulberry32(6));
    expect(ai.step(engine.state, 10000)).toBeNull();
  });
});
