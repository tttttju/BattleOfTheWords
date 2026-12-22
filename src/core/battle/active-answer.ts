import type { BattleQuestion } from '../types';
import { shuffle } from '../rng';

export const INPUT_BOX = 2;
export interface ActiveTask {
  kind: 'fill' | 'tiles' | 'spell' | 'number';
  prompt: string;
  answer: string;
  mask: string;
  keys: string;
}

export function activeTask(q: BattleQuestion, box: number, math: boolean, rng = Math.random): ActiveTask | undefined {
  if (box < INPUT_BOX) return;
  const numeric = q.mode === 'choice';
  const answer = numeric ? q.entry.answer.trim() : q.word.en.trim().toLowerCase();
  if (numeric) {
    if (!math || q.entry.clock || !/^(0|[1-9]\d{0,5})$/.test(answer)) return;
  } else if (!/^[a-z]{3,10}$/.test(answer) || q.word.zh.toLowerCase().includes(answer)) return;
  const prompt = numeric ? q.prompt : q.word.zh;
  const blank = '_'.repeat(answer.length);
  if (box === INPUT_BOX && answer.length > 1) {
    const pos = Math.floor(rng() * (answer.length - 1)) + 1;
    const mask = answer.slice(0, pos) + '_' + answer.slice(pos + 1);
    const alphabet = numeric ? '0123456789' : 'abcdefghijklmnopqrstuvwxyz';
    const distractors = shuffle(alphabet.replace(answer[pos], '').split(''), rng).slice(0, 4);
    return { kind: 'fill', prompt, answer, mask, keys: shuffle([answer[pos], ...distractors], rng).join('') };
  }
  if (numeric) return { kind: 'number', prompt, answer, mask: blank, keys: '1234567890' };
  if (box === INPUT_BOX + 1 && new Set(answer).size > 1) {
    let keys = shuffle(answer.split(''), rng).join('');
    if (keys === answer) keys = answer.slice(1) + answer[0];
    return { kind: 'tiles', prompt, answer, mask: blank, keys };
  }
  return { kind: 'spell', prompt, answer, mask: blank, keys: 'qwertyuiopasdfghjklzxcvbnm' };
}

export function inputState(task: ActiveTask) {
  const used: number[] = [];
  const limit = task.mask.split('_').length - 1;
  function available(i: number) {
    return used.length < limit && !!task.keys[i] && (task.kind !== 'tiles' || !used.includes(i));
  }
  return {
    available,
    push(i: number) { if (available(i)) used.push(i); },
    undo() { used.pop(); },
    get ready() { return used.length === limit; },
    get value() {
      let n = 0;
      return task.mask.replace(/_/g, () => task.keys[used[n++]] || '_');
    },
  };
}
