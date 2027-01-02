import { describe, expect, it } from 'vitest';
import { AI_PROFILES, aiDelayScaleForQuestion, createAiPlayer } from '../src/core/battle/ai';
import { createBattle, createChoiceBattle } from '../src/core/battle/engine';
import { mulberry32 } from '../src/core/rng';
import { DEFAULT_CONFIG, type ChoiceEntry, type WordEntry } from '../src/core/types';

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

describe('aiDelayScaleForQuestion', () => {
  it('shortens delay on ≤10 char non-listening prompts and tightens hard vs normal', () => {
    const mathQ = { mode: 'choice', prompt: '3 + 5 = ?' };
    const pinyinQ = { mode: 'choice', prompt: 'mā 第几声？' };
    expect(aiDelayScaleForQuestion(mathQ)).toBeGreaterThanOrEqual(0.72);
    expect(aiDelayScaleForQuestion(mathQ)).toBeLessThanOrEqual(0.8);
    expect(aiDelayScaleForQuestion(pinyinQ, undefined, 'hard')).toBe(0.72);
    expect(aiDelayScaleForQuestion(pinyinQ, undefined, 'easy')).toBe(0.75);
    expect(aiDelayScaleForQuestion(pinyinQ, undefined, 'normal')).toBe(0.78);
  });

  it('keeps scale at 1.0 for 20-24 char sentences, listening mode, and clock questions, and scales ≥25 chars to 1.15x-1.25x', () => {
    const midLongQ = { mode: 'choice', prompt: '小明上午八点出门去公园，一共走了几小时？' };
    expect(midLongQ.prompt.length).toBe(20);
    expect(aiDelayScaleForQuestion(midLongQ)).toBe(1);
    expect(aiDelayScaleForQuestion(midLongQ, undefined, 'hard')).toBe(1);

    const longQ = { mode: 'choice', prompt: '小明上午八点出发去公园，下午两点回家，一共经过几小时？' };
    expect(aiDelayScaleForQuestion(longQ)).toBeGreaterThanOrEqual(1.15);
    expect(aiDelayScaleForQuestion(longQ)).toBeLessThanOrEqual(1.25);
    expect(aiDelayScaleForQuestion(longQ, undefined, 'hard')).toBeGreaterThanOrEqual(1.15);

    expect(aiDelayScaleForQuestion({ mode: 'listen', prompt: 'cat' }, undefined, 'hard')).toBe(1);
    expect(aiDelayScaleForQuestion({ mode: 'en2zh', prompt: 'cat' }, 'listen', 'hard')).toBe(1);
    expect(aiDelayScaleForQuestion({ mode: 'choice', prompt: '几点了？', entry: { clock: { skill: 'read', faces: [], kinds: ['a', 'b', 'c'] } } }, undefined, 'hard')).toBe(1);
  });

  it('interpolates smoothly between 10 and 20 chars and speeds up duel AI on short arithmetic vs long sentences', () => {
    const mid = aiDelayScaleForQuestion({ mode: 'choice', prompt: '下面哪一个数字最接近十五？' }, undefined, 'hard');
    expect(mid).toBeGreaterThan(0.72);
    expect(mid).toBeLessThan(1);

    const shortEntries: ChoiceEntry[] = [
      { id: 's1', difficulty: 'basic', prompt: '2 + 3 = ?', answer: '5', distractors: ['4', '6', '7'] },
      { id: 's2', difficulty: 'basic', prompt: '4 + 5 = ?', answer: '9', distractors: ['7', '8', '10'] },
      { id: 's3', difficulty: 'basic', prompt: '6 + 1 = ?', answer: '7', distractors: ['5', '6', '8'] },
      { id: 's4', difficulty: 'basic', prompt: '8 - 3 = ?', answer: '5', distractors: ['4', '6', '3'] },
    ];
    const longEntries: ChoiceEntry[] = [
      { id: 'l1', difficulty: 'basic', prompt: '图书馆原来有二十五本绘本，借走了八本后还剩下多少本？', answer: '17', distractors: ['16', '18', '19'] },
      { id: 'l2', difficulty: 'basic', prompt: '小朋友排队买票，前面有六人后面有九人，这一排一共几人？', answer: '16', distractors: ['14', '15', '17'] },
      { id: 'l3', difficulty: 'basic', prompt: '篮子里原来有十八个苹果，吃掉七个又放进五个，现在有几个？', answer: '16', distractors: ['15', '17', '14'] },
      { id: 'l4', difficulty: 'basic', prompt: '教室里有十二张桌子，每张桌子坐两位同学，一共能坐多少人？', answer: '24', distractors: ['20', '22', '26'] },
    ];

    const shortEng = createChoiceBattle(shortEntries, { ...DEFAULT_CONFIG, timePerQuestion: 0 }, mulberry32(1));
    const longEng = createChoiceBattle(longEntries, { ...DEFAULT_CONFIG, timePerQuestion: 0 }, mulberry32(1));
    shortEng.start(0);
    longEng.start(0);

    const shortAi = createAiPlayer('hard', () => 0);
    const longAi = createAiPlayer('hard', () => 0);
    // hard minMs=1200; short scale=0.72 => 864ms; long(34 chars) scale=1.24 => 1488ms
    expect(shortAi.step(shortEng.state, 900)).not.toBeNull();
    expect(longAi.step(longEng.state, 1200)).toBeNull();
    expect(longAi.step(longEng.state, 1500)).not.toBeNull();
  });
});
