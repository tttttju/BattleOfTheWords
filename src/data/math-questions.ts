import { mulberry32, shuffle } from '../core/rng';
import type { ChoiceDifficulty, ChoiceEntry } from '../core/types';

type NumberPair = [number, number];
export type QuestionBuilder = (left: number, right: number, difficulty: ChoiceDifficulty) => ChoiceEntry;

export function integers(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, index) => from + index);
}

export function sampleMathQuestions(
  difficulty: ChoiceDifficulty,
  count: number,
  seed: number,
  leftValues: readonly number[],
  rightValues: readonly number[],
  include: (left: number, right: number) => boolean,
  makeQuestion: QuestionBuilder,
  excludePrompts?: ReadonlySet<string>,
): ChoiceEntry[] {
  const pairs: NumberPair[] = [];
  for (const left of leftValues) {
    for (const right of rightValues) {
      if (include(left, right)) pairs.push([left, right]);
    }
  }
  // 固定题池，题号由算式决定。每局的题序和选项仍由对战引擎洗牌。
  const questions: ChoiceEntry[] = [];
  for (const [left, right] of shuffle(pairs, mulberry32(seed))) {
    const question = makeQuestion(left, right, difficulty);
    if (excludePrompts?.has(question.prompt)) continue;
    questions.push(question);
    if (questions.length === count) break;
  }
  return questions;
}

export function mathQuestion(
  difficulty: ChoiceDifficulty,
  prompt: string,
  answer: number,
  commonErrors: readonly number[],
  explanation: string,
  format: (value: number) => string = String,
): ChoiceEntry {
  const candidates = [...commonErrors, answer - 1, answer + 1, answer + 2, answer + 3];
  const distinct = new Set(candidates.filter(value => value >= 0 && value !== answer));
  const [first, second, third] = Array.from(distinct);
  return {
    id: 'math-' + prompt.split(' ').join(''),
    difficulty,
    prompt,
    answer: format(answer),
    distractors: [format(first), format(second), format(third)],
    explanation,
  };
}
