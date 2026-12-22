import { MASTERY_BOX_ACCURACY } from '../learning/mastery';
import type { ChoiceDifficulty, ItemSelector, PlayerId } from '../types';

export interface SelectableItem {
  key: string;
  kind: 'word' | 'choice';
  difficulty?: ChoiceDifficulty;
}

export const UNKNOWN_WORD_ACCURACY = 0.6;
export const UNKNOWN_CHOICE_ACCURACY: Record<ChoiceDifficulty, number> = {
  basic: 0.75,
  intermediate: 0.6,
  challenge: 0.45,
};
export const FAIR_WINDOW = 0.08;
export const FAIR_TARGET_CENTER = 0.8;
export const FAIR_SPREAD = 0.25;
export const FAIR_MIN_GAP = 0.05;
export const FAIR_TARGET_MIN = 0.55;
export const FAIR_TARGET_MAX = 0.95;

export interface FairTargets {
  p1: number;
  p2: number;
  weak: PlayerId;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/** 没有档案记录时的初始预计答对概率。 */
export function defaultAccuracy(item: SelectableItem): number {
  if (item.kind === 'choice') return UNKNOWN_CHOICE_ACCURACY[item.difficulty || 'intermediate'];
  return UNKNOWN_WORD_ACCURACY;
}

/** 档案有记录按档位，没记录用题目类型的初始值。 */
export function predictItem(selector: ItemSelector | undefined, item: SelectableItem): number {
  const predicted = selector ? selector.predict(item.key) : undefined;
  if (typeof predicted === 'number' && Number.isFinite(predicted)) {
    return clamp(predicted, 0, 1);
  }
  return defaultAccuracy(item);
}

/** 一位玩家在本批题目上的水平：所有题预计答对概率的平均值。 */
export function averageLevel(items: readonly SelectableItem[], selector: ItemSelector | undefined): number {
  if (!items.length) return defaultAccuracy({ key: '', kind: 'word' });
  let sum = 0;
  for (let i = 0; i < items.length; i++) sum += predictItem(selector, items[i]);
  return sum / items.length;
}

/** 水平差达到 0.05 才启用公平出题；目标值限制在 0.55～0.95。 */
export function fairTargets(levelP1: number, levelP2: number): FairTargets | null {
  const gap = Math.abs(levelP1 - levelP2);
  if (gap < FAIR_MIN_GAP) return null;
  const weak: PlayerId = levelP1 < levelP2 ? 'p1' : 'p2';
  const strongTarget = clamp(FAIR_TARGET_CENTER - FAIR_SPREAD * gap, FAIR_TARGET_MIN, FAIR_TARGET_MAX);
  const weakTarget = clamp(FAIR_TARGET_CENTER + FAIR_SPREAD * gap, FAIR_TARGET_MIN, FAIR_TARGET_MAX);
  return weak === 'p1'
    ? { p1: weakTarget, p2: strongTarget, weak }
    : { p1: strongTarget, p2: weakTarget, weak };
}

function pickRandom<T>(items: readonly T[], rng: () => number): T | null {
  if (!items.length) return null;
  let i = Math.floor(rng() * items.length);
  if (i < 0) i = 0;
  if (i >= items.length) i = items.length - 1;
  return items[i];
}

function leastAsked<T>(items: readonly T[], keyOf: (item: T) => string, asked: Map<string, number>): T[] {
  let min = Infinity;
  for (let i = 0; i < items.length; i++) {
    const n = asked.get(keyOf(items[i])) || 0;
    if (n < min) min = n;
  }
  return items.filter(item => (asked.get(keyOf(item)) || 0) === min);
}

/**
 * 按目标值挑题：80% 落在目标上下 0.08，20% 从本局问得最少的题里随机挑。
 * 没有匹配窗口时取最接近目标的题。
 */
export function pickByTarget<T>(
  items: readonly T[],
  selector: ItemSelector | undefined,
  target: number,
  rng: () => number,
  asked: Map<string, number>,
  keyOf: (item: T) => string,
  itemOf: (item: T) => SelectableItem,
): T | null {
  if (!items.length) return null;
  if (rng() < 0.2) {
    const pool = leastAsked(items, keyOf, asked);
    return pickRandom(pool.length ? pool : items, rng);
  }
  const inWindow: T[] = [];
  let nearest: T[] = [];
  let nearestDistance = Infinity;
  for (let i = 0; i < items.length; i++) {
    const distance = Math.abs(predictItem(selector, itemOf(items[i])) - target);
    if (distance <= FAIR_WINDOW) inWindow.push(items[i]);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearest = [items[i]];
    } else if (distance === nearestDistance) {
      nearest.push(items[i]);
    }
  }
  return pickRandom(inWindow.length ? inWindow : nearest.length ? nearest : items, rng);
}

/** 档位 0～5 对应的预计答对概率。 */
export function boxAccuracy(box: number): number {
  const b = clamp(Math.round(box), 0, 5);
  return MASTERY_BOX_ACCURACY[b];
}
