import { describe, it, expect } from 'vitest';
import { activeTask, inputState } from '../src/core/battle/active-answer';
import { makeChoiceQuestion } from '../src/core/questions/choice-questions';
import { MATH_PACK } from '../src/data/math';
import { mulberry32 } from '../src/core/rng';
import type { Question } from '../src/core/types';

const word = (en = 'apple'): Question => ({
  mode: 'en2zh', word: { en, zh: '苹果' }, id: 1, prompt: en, options: ['苹果', '梨', '桃', '香蕉'], answerIndex: 0,
});
describe('主动输入', () => {
  it('低档位、短词、词组仍用选择题', () => {
    expect(activeTask(word(), 1, false)).toBeUndefined();
    for (const w of ['an', 'ice cream', 'a-b', 'abcdefghijkl']) expect(activeTask(word(w), 5, false)).toBeUndefined();
  });
  it('补空只有一个缺口，包含正确键', () => {
    const task = activeTask(word(), 2, false, mulberry32(2))!;
    const input = inputState(task);
    expect(task.mask.match(/_/g)).toHaveLength(1);
    input.push(task.keys.indexOf(task.answer[task.mask.indexOf('_')]));
    expect(input.value).toBe('apple');
    expect(input.ready).toBe(true);
  });
  it('乱序块不能重复用，退格可以还原，重复字母各有一块', () => {
    const task = activeTask(word(), 3, false, mulberry32(1))!;
    expect(task.keys).not.toBe('apple');
    const input = inputState(task);
    const p = task.keys.indexOf('p');
    input.push(p); input.push(p);
    expect(input.value).toBe('p____');
    input.undo();
    for (const c of 'apple') input.push(task.keys.split('').findIndex((v,i) => v === c && input.available(i)));
    expect(input.value).toBe('apple');
  });
  it('完整键盘可连输相同字母，满格后需退格', () => {
    const task = activeTask(word('Apple'), 4, false)!;
    const input = inputState(task);
    for (const c of 'applex') input.push(task.keys.indexOf(c));
    expect(input.value).toBe(task.answer);
    input.undo();
    expect(input.ready).toBe(false);
  });
  it('数学整数字键可重复，非数学和带单位答案回退', () => {
    const q = makeChoiceQuestion(MATH_PACK.questions[0], 1, mulberry32(3));
    expect(activeTask(q, 3, false)).toBeUndefined();
    expect(activeTask(q, 2, true)?.kind).toBe('fill');
    expect(activeTask({ ...q, entry: { ...q.entry, answer: '34米' } }, 4, true)).toBeUndefined();
    const task = activeTask(q, 3, true)!;
    const input = inputState(task);
    input.push(0); input.push(0);
    expect(input.value).toBe('11');
  });
});
