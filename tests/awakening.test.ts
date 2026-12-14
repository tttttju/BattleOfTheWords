import { expect, it } from 'vitest';
import { AWAKEN, GROWTH, awakening, growthStage } from '../src/core/awakening';
import { LESSONS } from '../src/core/guide';
import { createPractice } from '../src/core/guide-practice';

it('连对逐步觉醒，断连后全部收起', () => {
  for (const part of Object.keys(AWAKEN) as (keyof typeof AWAKEN)[]) {
    const n = AWAKEN[part];
    expect(awakening(n - 1)[part]).toBe(false);
    expect(awakening(n)[part]).toBe(true);
    expect(awakening(20)[part]).toBe(true);
    expect(awakening(0)[part]).toBe(false);
    expect(LESSONS.duel.steps[0]).toContain(n + ' 题');
  }
});

it('指引中答对亮环，重练归零', () => {
  const game = createPractice('duel');
  for (let n = 1; n <= AWAKEN.ring; n++) {
    const q = game.state().question!;
    game.answer(q.id, q.answerIndex);
    expect(game.state().streak).toBe(n);
  }
  expect(createPractice('duel').state().streak).toBe(0);
});

it('星灵按玩家累计答对数成长，满级保留', () => {
  expect(growthStage(0)).toBe(0);
  GROWTH.forEach(({ goal }, index) => {
    if (index === 0) return;
    expect(growthStage(goal - 1)).toBe(index - 1);
    expect(growthStage(goal)).toBe(index);
    expect(JSON.stringify(LESSONS.collection.cards)).toContain(String(goal));
  });
  expect(growthStage(999)).toBe(GROWTH.length - 1);
});
