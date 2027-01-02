import { describe, expect, it } from 'vitest';
import { ChoiceDeck, makeChoiceQuestion } from '../src/core/questions/choice-questions';
import { createChoiceBattle } from '../src/core/battle/engine';
import { mulberry32 } from '../src/core/rng';
import { DEFAULT_CONFIG, type ChoiceDifficulty } from '../src/core/types';
import { CHOICE_PACKS, choicePackById, choicePackFor, choicePacksForSubject } from '../src/data/choice-packs';
import { MATH_PACK } from '../src/data/math';

const specialistPacks = () => choicePacksForSubject('math').slice(0, 3);

describe('数学题包', () => {
  it('列出三个内置专项，按所选题包和难度各取 40 道题', () => {
    const packs = specialistPacks();
    expect(packs.map(pack => pack.name)).toEqual(['退位减法', '加减法综合', '乘除法基础']);
    const levels: ChoiceDifficulty[] = ['basic', 'intermediate', 'challenge'];
    for (const pack of packs) {
      expect(choicePackById(pack.id)).toBe(pack);
      for (const level of levels) {
        const selected = choicePackFor('math', level, pack.id);
        expect(selected.id).toBe(pack.id);
        expect(selected.questions).toHaveLength(40);
        expect(selected.questions.every(entry => entry.difficulty === level)).toBe(true);
        if (pack.id !== MATH_PACK.id) {
          const [firstOperator, secondOperator] = pack.name === '加减法综合' ? ['+', '−'] : ['×', '÷'];
          expect(selected.questions.filter(entry => entry.prompt.includes(firstOperator))).toHaveLength(20);
          expect(selected.questions.filter(entry => entry.prompt.includes(secondOperator))).toHaveLength(20);
          expect(selected.questions.every(entry => entry.prompt.endsWith('= ?') === (level !== 'challenge'))).toBe(true);
        }
      }
    }
    expect(choicePackFor('math', 'basic', CHOICE_PACKS.chinese.pack.id).id).toBe(MATH_PACK.id);
  });

  it('所有数学算式互不重复，且四个备选数字恰有一个能使等式成立', () => {
    const prompts = new Set<string>();
    const calculate: Record<string, (left: number, right: number) => number> = {
      '+': (left, right) => left + right,
      '−': (left, right) => left - right,
      '×': (left, right) => left * right,
      '÷': (left, right) => left / right,
    };
    for (const pack of specialistPacks()) {
      const ids = new Set<string>();
      for (const entry of pack.questions) {
        const [, left, operator, right, result] = entry.prompt.match(/^(\d+|\?) ([+−×÷]) (\d+|\?) = (\d+|\?)$/)!;
        const options = [entry.answer, ...entry.distractors];
        expect(new Set(options).size).toBe(4);
        expect(options.every(option => /^\d+$/.test(option))).toBe(true);
        const solutions = options.filter(option => {
          const terms = [left, right, result].map(term => Number(term === '?' ? option : term));
          return calculate[operator](terms[0], terms[1]) === terms[2];
        });
        expect(solutions).toEqual([entry.answer]);
        expect(entry.explanation?.trim()).toBeTruthy();
        expect(ids.has(entry.id)).toBe(false);
        expect(prompts.has(entry.prompt)).toBe(false);
        ids.add(entry.id);
        prompts.add(entry.prompt);
      }
    }
    expect(prompts.size).toBe(360);
  });

  it('按运算要求分档，三个难度没有重复题号或遗漏', () => {
    const levels: ChoiceDifficulty[] = ['basic', 'intermediate', 'challenge'];
    const seen = new Set<string>();
    for (const level of levels) {
      const pack = choicePackFor('math', level);
      expect(pack.questions.length).toBeGreaterThanOrEqual(10);
      for (const entry of pack.questions) {
        expect(entry.difficulty).toBe(level);
        expect(seen.has(entry.id)).toBe(false);
        seen.add(entry.id);
        const [left, right] = entry.prompt.match(/\d+/g)!.map(Number);
        expect(left % 10).toBeLessThan(right % 10);
        expect(left).toBeGreaterThanOrEqual(level === 'challenge' ? 100 : 10);
        expect(left).toBeLessThan(level === 'challenge' ? 1000 : 100);
        expect(right).toBeGreaterThanOrEqual(level === 'basic' ? 1 : level === 'challenge' ? 100 : 10);
        expect(right).toBeLessThan(level === 'basic' ? 10 : level === 'challenge' ? 1000 : 100);
        if (level === 'challenge') expect(Math.floor(left / 10) % 10).toBe(0);
      }
    }
    expect(seen.size).toBe(MATH_PACK.questions.length);
  });

  it('洗牌后四个选项仍互不相同，正确数字指向原答案', () => {
    const rng = mulberry32(17);
    for (const [index, entry] of MATH_PACK.questions.entries()) {
      const question = makeChoiceQuestion(entry, index, rng);
      const [left, right] = entry.prompt.match(/\d+/g)!.map(Number);
      expect(Number(entry.answer)).toBe(left - right);
      expect(new Set(question.options)).toEqual(new Set([entry.answer, ...entry.distractors]));
      expect(question.options).toHaveLength(4);
      expect(question.options[question.answerIndex]).toBe(entry.answer);
    }
  });

  it('双方独立出题，同一时刻答错和超时分别记录同答案的两道题', () => {
    const battle = createChoiceBattle(MATH_PACK.questions.slice(0, 2), {
      ...DEFAULT_CONFIG, timePerQuestion: 1, mode: 'listen',
    }, mulberry32(7));
    battle.start(0);
    const { p1, p2 } = battle.state.players;
    expect(p1.question!.entry.id).not.toBe(p2.question!.entry.id);
    expect(p1.question!.entry.answer).toBe(p2.question!.entry.answer);
    expect([p1.phase, p2.phase]).toEqual(['answering', 'answering']);
    battle.answer('p1', (p1.question!.answerIndex + 1) % 4, 1000);
    battle.update(1000);
    const summary = battle.summary().players;
    expect(summary.p1.wrong).toBe(1);
    expect(summary.p1.missedChoices).toEqual([p1.question!.entry]);
    expect(summary.p2.timeouts).toBe(1);
    expect(summary.p2.missedChoices).toEqual([p2.question!.entry]);
    expect(summary.p1.missedWords.concat(summary.p2.missedWords)).toEqual([]);
  });

  it('隔两题回炉，同一玩家重复答错仍只保存一份原题', () => {
    const deck = new ChoiceDeck(MATH_PACK.questions, mulberry32(22));
    const first = deck.next(undefined, 1);
    deck.markMissed(first);
    expect(deck.next(undefined, 2).entry.id).not.toBe(first.entry.id);
    expect(deck.next(undefined, 3).entry.id).not.toBe(first.entry.id);
    expect(deck.next(undefined, 4).entry.id).toBe(first.entry.id);

    const battle = createChoiceBattle([first.entry], DEFAULT_CONFIG, mulberry32(31));
    battle.start(0);
    for (const now of [100, 800]) {
      const question = battle.state.players.p1.question!;
      battle.answer('p1', (question.answerIndex + 1) % 4, now);
      battle.update(now + DEFAULT_CONFIG.feedbackMs);
    }
    expect(battle.summary().players.p1.missedChoices).toEqual([first.entry]);
  });
});

describe.each(['chinese', 'science'] as const)('%s 题包', subject => {
  it('各档题目独立，每道题有四个不同选项及解析，且安全出题池不少于 24 题', () => {
    const { pack } = CHOICE_PACKS[subject];
    const levels: ChoiceDifficulty[] = ['basic', 'intermediate', 'challenge'];
    const ids = new Set<string>();
    for (const entry of pack.questions) {
      expect(ids.has(entry.id)).toBe(false);
      ids.add(entry.id);
      expect(new Set([entry.answer, ...entry.distractors]).size).toBe(4);
      expect(entry.explanation?.trim()).toBeTruthy();
    }
    expect(ids.size).toBe(pack.questions.length);

    for (const level of levels) {
      const levelEntries = pack.questions.filter(entry => entry.difficulty === level);
      expect(levelEntries.length).toBeGreaterThanOrEqual(8);
      const selection = choicePackFor(subject, level);
      expect(selection).toMatchObject({ id: pack.id, subject });
      expect(selection.questions.length).toBeGreaterThanOrEqual(Math.min(24, pack.questions.length));
      const selectedIds = new Set(selection.questions.map(entry => entry.id));
      expect(selectedIds.size).toBe(selection.questions.length);
      for (const entry of levelEntries) {
        expect(selectedIds.has(entry.id)).toBe(true);
      }
    }
  });
});
