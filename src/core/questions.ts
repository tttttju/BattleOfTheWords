import { shuffle } from './rng';
import type { Question, QuestionMode, WordEntry } from './types';
import { validateForBattle } from './wordlist';

function sameOption(a: string, b: string, english: boolean): boolean {
  if (english) return a.toLowerCase() === b.toLowerCase();
  return a === b;
}

function isReduplicatedZh(text: string): boolean {
  return text.length === 2 && text[0] === text[1];
}

function distractorScore(target: WordEntry, cand: WordEntry, isEn: boolean): number {
  let score = 0;
  if (isEn) {
    const a = target.en.toLowerCase();
    const b = cand.en.toLowerCase();
    score += Math.max(0, 5 - Math.abs(a.length - b.length));
    if ((a.indexOf(' ') >= 0) === (b.indexOf(' ') >= 0)) score += 3;
    if (a[0] && a[0] === b[0]) score += 3;
    if (a.length >= 2 && b.length >= 2 && a.slice(-2) === b.slice(-2)) score += 3;
    else if (a[a.length - 1] && a[a.length - 1] === b[b.length - 1]) score += 1;
  } else {
    const a = target.zh;
    const b = cand.zh;
    score += Math.max(0, 4 - Math.abs(a.length - b.length));
    if (a.length === 1 && b.length === 1) score += 2;
    if (a.length >= 2 && b.length >= 2) {
      if (a[a.length - 1] === b[b.length - 1]) score += 4;
      if (a[0] === b[0]) score += 2;
      if (isReduplicatedZh(a) && isReduplicatedZh(b)) score += 3;
    }
  }
  return score;
}

export class QuestionDeck {
  private words: WordEntry[];
  private mode: QuestionMode;
  private rng: () => number;
  private queue: WordEntry[] = [];
  private reviewQueue: { word: WordEntry; wait: number }[] = [];
  private lastEn: string | null = null;

  constructor(words: WordEntry[], mode: QuestionMode, rng: () => number) {
    const reason = validateForBattle(words);
    if (reason) throw new Error(reason);
    this.words = words.slice();
    this.mode = mode;
    this.rng = rng;
    this.refill();
  }

  next(avoidEn: string | undefined, id: number): Question {
    return this.forWord(this.takeNext(avoidEn), id);
  }

  forWord(word: WordEntry, id: number): Question {
    const qMode: 'en2zh' | 'zh2en' | 'pic2en' =
      this.mode === 'mixed'
        ? this.rng() < 0.5
          ? 'en2zh'
          : 'zh2en'
        : this.mode === 'listen'
          ? 'en2zh'
          : this.mode;
    const picked = this.pickOptions(word, qMode === 'en2zh' ? 'en2zh' : 'zh2en');
    return {
      id,
      mode: qMode,
      prompt: qMode === 'en2zh' ? word.en : word.zh,
      options: picked.options,
      answerIndex: picked.answerIndex,
      word,
    };
  }

  private refill(): void {
    let next = shuffle(this.words, this.rng);
    if (this.lastEn && next.length > 1 && next[0].en === this.lastEn) {
      for (let i = 1; i < next.length; i++) {
        if (next[i].en !== this.lastEn) {
          const tmp = next[0];
          next[0] = next[i];
          next[i] = tmp;
          break;
        }
      }
    }
    this.queue = next;
  }

  private hasOtherEn(avoidEn: string): boolean {
    for (let i = 0; i < this.words.length; i++) {
      if (this.words[i].en !== avoidEn) return true;
    }
    return false;
  }

  private takeFromQueue(avoidEn?: string): WordEntry | null {
    if (!avoidEn || !this.hasOtherEn(avoidEn)) {
      return this.queue.length ? this.queue.shift()! : null;
    }
    for (let i = 0; i < this.queue.length; i++) {
      if (this.queue[i].en !== avoidEn) {
        return this.queue.splice(i, 1)[0];
      }
    }
    return null;
  }

  /** 登记本局答错/超时的词：间隔 2 题后优先回炉重现，强化当场记忆。 */
  markMissed(word: WordEntry): void {
    const key = word.en.toLowerCase();
    for (let i = 0; i < this.reviewQueue.length; i++) {
      if (this.reviewQueue[i].word.en.toLowerCase() === key) {
        this.reviewQueue[i].wait = 2;
        return;
      }
    }
    this.reviewQueue.push({ word: { en: word.en, zh: word.zh }, wait: 2 });
  }

  private takeDueReview(avoidEn?: string): WordEntry | null {
    for (let i = 0; i < this.reviewQueue.length; i++) {
      const item = this.reviewQueue[i];
      if (item.wait > 0) {
        item.wait -= 1;
        continue;
      }
      if (item.word.en === avoidEn || item.word.en === this.lastEn) continue;
      this.reviewQueue.splice(i, 1);
      return item.word;
    }
    return null;
  }

  private takeNext(avoidEn?: string): WordEntry {
    const due = this.takeDueReview(avoidEn);
    if (due) {
      this.lastEn = due.en;
      return due;
    }
    if (this.queue.length === 0) this.refill();
    let word = this.takeFromQueue(avoidEn);
    if (!word) {
      this.refill();
      word = this.takeFromQueue(avoidEn);
    }
    if (!word) {
      word = this.queue.length ? this.queue.shift()! : this.words[0];
    }
    this.lastEn = word.en;
    return word;
  }

  private pickOptions(
    word: WordEntry,
    qMode: 'en2zh' | 'zh2en',
  ): { options: string[]; answerIndex: number } {
    const isEn = qMode === 'zh2en';
    const correct = qMode === 'en2zh' ? word.zh : word.en;
    const selfKey = word.en.toLowerCase();
    const others: WordEntry[] = [];
    for (let i = 0; i < this.words.length; i++) {
      if (this.words[i].en.toLowerCase() !== selfKey) others.push(this.words[i]);
    }
    const pool = shuffle(others, this.rng);
    const unique: { text: string; score: number }[] = [];
    for (let i = 0; i < pool.length; i++) {
      const t = qMode === 'en2zh' ? pool[i].zh : pool[i].en;
      if (sameOption(t, correct, isEn)) continue;
      let dup = false;
      for (let j = 0; j < unique.length; j++) {
        if (sameOption(t, unique[j].text, isEn)) {
          dup = true;
          break;
        }
      }
      if (!dup) unique.push({ text: t, score: distractorScore(word, pool[i], isEn) });
    }
    unique.sort((a, b) => b.score - a.score);
    const cutoff = unique.length >= 3 ? unique[2].score : -Infinity;
    const topPool = unique.filter((item) => item.score >= cutoff);
    const texts = shuffle(topPool, this.rng)
      .slice(0, 3)
      .map((item) => item.text);
    let answerIndex = Math.floor(this.rng() * 4);
    if (answerIndex < 0) answerIndex = 0;
    if (answerIndex > 3) answerIndex = 3;
    const options = texts.slice(0, 3);
    options.splice(answerIndex, 0, correct);
    return { options, answerIndex };
  }
}
