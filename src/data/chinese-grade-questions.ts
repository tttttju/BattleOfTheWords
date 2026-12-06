import type { ChoiceDifficulty } from '../core/types';
import type { StudyTopicDefinition } from './study-catalog';

type QuestionRow = [prompt: string, answer: string, wrong1: string, wrong2: string, wrong3: string, explanation: string];

function lines(data: string): string[][] {
  return data.trim().split('\n').map(line => line.trim().split('|'));
}

export function authored(data: string): QuestionRow[] {
  return lines(data).map(([prompt, answer, wrong1, wrong2, wrong3, explanation]) =>
    [prompt, answer, wrong1, wrong2, wrong3, explanation]);
}

/** 同一组四个选项用于字音、标点和句式等辨认题。 */
export function classify(
  choices: readonly string[],
  data: string,
  prompt: (example: string) => string,
  explain: (example: string, answer: string) => string,
): QuestionRow[] {
  return lines(data).map(([example, answer, note], index) => {
    const others = choices.filter(option => option !== answer);
    const start = index % others.length;
    const [wrong1, wrong2, wrong3] = others.slice(start).concat(others.slice(0, start));
    return [prompt(example), answer, wrong1, wrong2, wrong3, note || explain(example, answer)];
  });
}

export const gradeNames = ['一年级', '二年级', '三年级', '四年级', '五年级', '六年级'] as const;

export function topic(id: string, name: string, difficulty: ChoiceDifficulty, rows: readonly QuestionRow[]): StudyTopicDefinition {
  return { id, name, questions: rows.map(([prompt, answer, a, b, c, explanation]) => ({
    id: `zh-${id}-${prompt}`, difficulty, prompt, answer, distractors: [a, b, c], explanation,
  })) };
}
