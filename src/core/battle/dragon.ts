import { other, type PlayerId } from '../types';

export const DRAGON_STAGES = ['亮星', '破盾', '蓄力', '合击'];
export const DRAGON_SOLO_STAGES = ['亮星', '破盾', '蓄力', '终极一击'];
// 双人：前两阶段各答对 1、2 题，第三阶段共享进度，最后双方各点亮一颗核心。
// 单人：依次答对 1、2、3、2 题，共 8 击，总题量 12 题。
export function createDragon(mode: 'short' | 'long', solo = false) {
  const goals = solo ? [1, 2, 3, 2] : [2, 4, mode === 'short' ? 4 : 8, 2];
  const target = goals.reduce((a, b) => a + b);
  return {
    goals, target, stage: 0, left: target + (solo ? 4 : mode === 'short' ? 6 : 8),
    marks: { p1: 0, p2: 0 }, support: { p1: 0, p2: 0 }, assists: 0,
  };
}
export type Dragon = ReturnType<typeof createDragon>;

export function dragonTask(d: Dragon, id: PlayerId, solo = false) {
  const goal = d.goals[d.stage];
  if (solo) return '答对 ' + d.marks[id] + '/' + goal;
  if (d.stage === 2) return '合力 ' + (d.marks.p1 + d.marks.p2) + '/' + goal;
  return d.marks[id] === goal / 2 ? '支援队友 ' + d.support[id] + '/2' : '答对 ' + d.marks[id] + '/' + goal / 2;
}

export function dragonStep(d: Dragon, id: PlayerId, solo = false) {
  const goal = d.goals[d.stage];
  if (!solo && d.stage !== 2 && d.marks[id] === goal / 2) {
    d.support[id] = (d.support[id] + 1) % 2;
    d.assists++;
    return 'assist';
  }
  d.marks[id]++;
  d.left--;
  const done = solo ? d.marks[id] : d.marks[id] + d.marks[other(id)];
  if (done < goal) return 'hit';
  if (d.stage === 3) return 'finish';
  d.stage++;
  d.marks = { p1: 0, p2: 0 };
  return 'next';
}
