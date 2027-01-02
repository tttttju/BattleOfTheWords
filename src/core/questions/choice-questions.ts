import { shuffle } from '../rng';
import { choiceKey } from '../learning/mastery';
import { pickByTarget } from './selection';
import type { ChoiceDifficulty, ChoiceEntry, ChoiceQuestion, ItemSelector } from '../types';

const PREFERRED_DIFFICULTY_WEIGHT = 0.7;

export function makeChoiceQuestion(entry: ChoiceEntry, id: number, rng: () => number): ChoiceQuestion {
  const options = shuffle([entry.answer, ...entry.distractors], rng);
  return { id, mode: 'choice', entry, prompt: entry.prompt, options, answerIndex: options.indexOf(entry.answer) };
}

export class ChoiceDeck {
  private queue: ChoiceEntry[] = [];
  private preferredQueue: ChoiceEntry[] = [];
  private otherQueue: ChoiceEntry[] = [];
  private readonly preferredEntries: readonly ChoiceEntry[];
  private readonly otherEntries: readonly ChoiceEntry[];
  private readonly review = new Map<ChoiceEntry, number>();
  private lastId?: string;
  private readonly selector?: ItemSelector;
  private readonly asked = new Set<string>();
  private readonly askedCount = new Map<string, number>();

  constructor(
    private readonly entries: readonly ChoiceEntry[],
    private readonly rng: () => number,
    selector?: ItemSelector,
    preferredDifficulty?: ChoiceDifficulty,
  ) {
    if (!entries.length) throw new Error('题包至少需要一道题');
    this.selector = selector;
    if (preferredDifficulty) {
      const preferred: ChoiceEntry[] = [];
      const other: ChoiceEntry[] = [];
      for (let i = 0; i < entries.length; i++) {
        if (entries[i].difficulty === preferredDifficulty) preferred.push(entries[i]);
        else other.push(entries[i]);
      }
      if (preferred.length > 0 && other.length > 0) {
        this.preferredEntries = preferred;
        this.otherEntries = other;
      } else {
        this.preferredEntries = [];
        this.otherEntries = [];
      }
    } else {
      this.preferredEntries = [];
      this.otherEntries = [];
    }
  }

  next(avoidId: string | undefined, id: number): ChoiceQuestion {
    let due: ChoiceEntry | undefined;
    this.review.forEach((wait, entry) => {
      if (wait > 0) this.review.set(entry, wait - 1);
      else if (!due && entry.id !== avoidId && entry.id !== this.lastId) due = entry;
    });
    const entry = due || this.pickDue(avoidId) || this.pickFair(avoidId) || this.draw(avoidId);
    this.review.delete(entry);
    this.lastId = entry.id;
    this.noteAsked(entry);
    return makeChoiceQuestion(entry, id, this.rng);
  }

  markMissed(question: ChoiceQuestion): void {
    this.review.set(question.entry, 2);
  }

  private noteAsked(entry: ChoiceEntry): void {
    const key = choiceKey(entry.id);
    this.asked.add(key);
    this.askedCount.set(key, (this.askedCount.get(key) || 0) + 1);
  }

  private removeFromQueue(entry: ChoiceEntry): void {
    const queues = [this.queue, this.preferredQueue, this.otherQueue];
    for (let q = 0; q < queues.length; q++) {
      const list = queues[q];
      for (let i = 0; i < list.length; i++) {
        if (list[i].id === entry.id) {
          list.splice(i, 1);
          break;
        }
      }
    }
  }

  private minAsked(pool: readonly ChoiceEntry[]): number {
    let min = Infinity;
    for (let i = 0; i < pool.length; i++) {
      const count = this.askedCount.get(choiceKey(pool[i].id)) || 0;
      if (count < min) min = count;
    }
    return min === Infinity ? 0 : min;
  }

  private takeFromQueue(queue: ChoiceEntry[], source: readonly ChoiceEntry[], avoidId?: string): ChoiceEntry | null {
    if (!queue.length) {
      const nextRound = shuffle(source.slice(), this.rng);
      for (let i = 0; i < nextRound.length; i++) queue.push(nextRound[i]);
    }
    const fresh = queue.findIndex(entry => entry.id !== avoidId && entry.id !== this.lastId && !this.review.has(entry));
    if (fresh >= 0) return queue.splice(fresh, 1)[0];
    return null;
  }

  private pickDue(avoidId?: string): ChoiceEntry | null {
    if (!this.selector) return null;
    const candidates = this.entries.filter(entry =>
      !this.asked.has(choiceKey(entry.id)) &&
      !this.review.has(entry) &&
      entry.id !== avoidId &&
      entry.id !== this.lastId &&
      this.selector!.isDue(choiceKey(entry.id)),
    );
    if (!candidates.length || this.rng() >= 0.6) return null;
    let i = Math.floor(this.rng() * candidates.length);
    if (i < 0) i = 0;
    if (i >= candidates.length) i = candidates.length - 1;
    const picked = candidates[i];
    this.removeFromQueue(picked);
    return picked;
  }

  private pickFair(avoidId?: string): ChoiceEntry | null {
    if (!this.selector || typeof this.selector.target !== 'number') return null;
    const available = this.entries.filter(entry => !this.review.has(entry));
    const filtered = available.filter(entry => entry.id !== avoidId && entry.id !== this.lastId);
    const fallback = this.entries.filter(entry => entry.id !== avoidId && entry.id !== this.lastId);
    const candidates = filtered.length
      ? filtered
      : available.length
        ? available
        : fallback.length
          ? fallback
          : this.entries.slice();
    const picked = pickByTarget(
      candidates,
      this.selector,
      this.selector.target,
      this.rng,
      this.askedCount,
      entry => choiceKey(entry.id),
      entry => ({ key: choiceKey(entry.id), kind: 'choice', difficulty: entry.difficulty }),
    );
    if (picked) this.removeFromQueue(picked);
    return picked;
  }

  private draw(avoidId?: string): ChoiceEntry {
    if (this.preferredEntries.length > 0 && this.otherEntries.length > 0) {
      const minPref = this.minAsked(this.preferredEntries);
      const minOther = this.minAsked(this.otherEntries);
      let wantPreferred: boolean;
      if (minPref >= minOther + 2) {
        wantPreferred = false;
      } else if (minOther >= minPref + 1) {
        wantPreferred = true;
      } else {
        wantPreferred = this.rng() < PREFERRED_DIFFICULTY_WEIGHT;
      }
      const primaryQueue = wantPreferred ? this.preferredQueue : this.otherQueue;
      const primarySource = wantPreferred ? this.preferredEntries : this.otherEntries;
      const secondaryQueue = wantPreferred ? this.otherQueue : this.preferredQueue;
      const secondarySource = wantPreferred ? this.otherEntries : this.preferredEntries;

      const primaryPick = this.takeFromQueue(primaryQueue, primarySource, avoidId);
      if (primaryPick) return primaryPick;
      const secondaryPick = this.takeFromQueue(secondaryQueue, secondarySource, avoidId);
      if (secondaryPick) return secondaryPick;
      const different = primaryQueue.findIndex(entry => entry.id !== avoidId);
      return primaryQueue.splice(Math.max(0, different), 1)[0];
    }

    if (!this.queue.length) this.queue = shuffle(this.entries.slice(), this.rng);
    const fresh = this.queue.findIndex(entry => entry.id !== avoidId && entry.id !== this.lastId && !this.review.has(entry));
    if (fresh >= 0) return this.queue.splice(fresh, 1)[0];
    const different = this.queue.findIndex(entry => entry.id !== avoidId);
    return this.queue.splice(Math.max(0, different), 1)[0];
  }
}
