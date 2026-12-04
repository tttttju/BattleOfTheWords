import { shuffle } from './rng';
import type { ChoiceEntry, ChoiceQuestion } from './types';

export function makeChoiceQuestion(entry: ChoiceEntry, id: number, rng: () => number): ChoiceQuestion {
  const options = shuffle([entry.answer, ...entry.distractors], rng);
  return { id, mode: 'choice', entry, prompt: entry.prompt, options, answerIndex: options.indexOf(entry.answer) };
}

export class ChoiceDeck {
  private queue: ChoiceEntry[] = [];
  private readonly review = new Map<ChoiceEntry, number>();
  private lastId?: string;

  constructor(private readonly entries: readonly ChoiceEntry[], private readonly rng: () => number) {
    if (!entries.length) throw new Error('题包至少需要一道题');
  }

  next(avoidId: string | undefined, id: number): ChoiceQuestion {
    let due: ChoiceEntry | undefined;
    this.review.forEach((wait, entry) => {
      if (wait > 0) this.review.set(entry, wait - 1);
      else if (!due && entry.id !== avoidId && entry.id !== this.lastId) due = entry;
    });
    const entry = due || this.draw(avoidId);
    this.review.delete(entry);
    this.lastId = entry.id;
    return makeChoiceQuestion(entry, id, this.rng);
  }

  markMissed(question: ChoiceQuestion): void {
    this.review.set(question.entry, 2);
  }

  private draw(avoidId?: string): ChoiceEntry {
    if (!this.queue.length) this.queue = shuffle(this.entries.slice(), this.rng);
    const fresh = this.queue.findIndex(entry => entry.id !== avoidId && entry.id !== this.lastId && !this.review.has(entry));
    if (fresh >= 0) return this.queue.splice(fresh, 1)[0];
    const different = this.queue.findIndex(entry => entry.id !== avoidId);
    return this.queue.splice(Math.max(0, different), 1)[0];
  }
}
