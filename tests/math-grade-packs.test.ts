import { describe, expect, it } from 'vitest';
import { choicePackById, choicePackFor, choicePacksForSubject, isBuiltinChoicePack } from '../src/data/choice-packs';
import { MATH_STUDY_GRADES, mathStudyForPack } from '../src/data/math-grade-packs';
import { formatClockTime } from '../src/core/questions/clock';
import { reverseComputeVisualMath } from '../src/core/questions/visual-math-verify';

const levels = ['basic', 'intermediate', 'challenge'] as const;
const grades = ['一', '二', '三', '四', '五', '六'];

const numeric = (text: string): number => {
  const [numerator, denominator = '1'] = text.split('/');
  return Number(numerator) / Number(denominator);
};

// 由题干独立还原运算，用来核对出题器的答案和干扰项。
const solvers: readonly [RegExp, (...operands: number[]) => number][] = [
  [/^(\d+(?:\.\d+)?|\d+\/\d+) \+ (\d+(?:\.\d+)?|\d+\/\d+) = \?$/, (a, b) => a + b],
  [/^(\d+(?:\.\d+)?|\d+\/\d+) − (\d+(?:\.\d+)?|\d+\/\d+) = \?$/, (a, b) => a - b],
  [/^(\d+(?:\.\d+)?) × (\d+) = \?$/, (a, b) => a * b],
  [/^(\d+) × \? = (\d+)$/, (a, b) => b / a],
  [/^(\d+(?:\.\d+)?) ÷ (\d+) = \?$/, (a, b) => a / b],
  [/^(\d+) \+ \? = (\d+)$/, (a, b) => b - a],
  [/^(\d+)个十和(\d+)个一 = \?$/, (tens, ones) => 10 * tens + ones],
  [/^(\d+)米(\d+)厘米 = \?厘米$/, (m, cm) => 100 * m + cm],
  [/^(\d+) ÷ (\d+) 余几？$/, (a, b) => a % b],
  [/^(\d+) × (\d+) \+ (\d+) = \?$/, (a, b, c) => a * b + c],
  [/^长方形 (\d+)×(\d+) 的周长$/, (a, b) => 2 * (a + b)],
  [/^(\d+)时(\d+)分 = \?分$/, (h, m) => 60 * h + m],
  [/^(\d+) ÷ (\d+) × (\d+) = \?$/, (a, b, c) => a / b * c],
  [/^长方形 (\d+)×(\d+) 的面积$/, (a, b) => a * b],
  [/^长方体 (\d+)×(\d+)×(\d+) 的体积$/, (a, b, c) => a * b * c],
  [/^(\d+)x \+ (\d+) = (\d+)$/, (a, b, c) => (c - b) / a],
  [/^(\d+\.\d+) = \?%$/, x => x * 100],
  [/^(\d+) 的 (\d+)% 是几？$/, (a, b) => a * b / 100],
  [/^(\d+)∶(\d+) = (\d+)∶\?$/, (a, b, c) => b * c / a],
  [/^\? 的 (\d+)% 是 (\d+)$/, (a, b) => b * 100 / a],
  [/^圆半径 (\d+)，周长 = \?π$/, r => 2 * r],
  [/^圆半径 (\d+)，面积 = \?π$/, r => r * r],
];

describe('小学分年级数学题包', () => {
  it('上下册分别整册混练，也能直接按单个知识点抽题', () => {
    const upper = choicePackById('builtin-math-grade-5-upper');
    const lower = choicePackById('builtin-math-grade-5-lower');
    expect(upper?.name).toBe('五年级上册');
    expect(lower?.name).toBe('五年级下册');
    const topicId = 'builtin-math-grade-5-lower-fraction-addition';
    const selected = choicePackFor('math', 'basic', topicId);
    expect(selected.name).toBe('五年级下册 · 异分母分数加法');
    expect(selected.questions.length).toBeGreaterThanOrEqual(16);
    expect(selected.questions.every(entry => /^\d+\/\d+ \+ \d+\/\d+ = \?$/.test(entry.prompt))).toBe(true);
    const lowerIds = new Set(lower?.questions.map(entry => entry.id));
    expect(selected.questions.every(entry => lowerIds.has(entry.id))).toBe(true);
    expect(upper?.questions.every(entry => !lowerIds.has(entry.id))).toBe(true);
  });

  it('在保留专项题包的同时列出认识钟表、可视化数学与小学一到六年级，按题包和难度正确开局', () => {
    const packs = choicePacksForSubject('math');
    expect(packs).toHaveLength(13);
    expect(packs[3].id).toBe('builtin-math-clock');
    expect(packs[3].name).toBe('认识钟表');
    expect(packs[4].id).toBe('builtin-math-number-line');
    expect(packs[5].id).toBe('builtin-math-fraction-grid');
    expect(packs[6].id).toBe('builtin-math-life-chart');
    for (const [index, grade] of grades.entries()) {
      const pack = packs[index + 7];
      expect(pack.name).toBe(`${grade}年级`);
      expect(pack.unit?.trim()).toBeTruthy();
      expect(isBuiltinChoicePack(pack)).toBe(true);
      expect(choicePackById(pack.id)).toBe(pack);
      for (const level of levels) {
        const round = choicePackFor('math', level, pack.id);
        expect(round.id).toBe(pack.id);
        expect(round.questions.length).toBeGreaterThanOrEqual(24);
        expect(round.questions).toHaveLength(pack.questions.filter(entry => entry.difficulty === level).length);
        expect(round.questions.every(entry => entry.difficulty === level)).toBe(true);
      }
    }
  });

  it('12 册的知识点题池各自独立（一、二、三年级上册各多一个钟表知识点），整册和全年完整汇总', () => {
    for (const grade of MATH_STUDY_GRADES) {
      expect(grade.terms.map(term => term.name)).toEqual(['上册', '下册']);
      const hasClock = ['一年级', '二年级', '三年级'].includes(grade.pack.name);
      const all = new Set<string>();
      for (const term of grade.terms) {
        expect(term.topics).toHaveLength(term.name === '上册' && hasClock ? 4 : 3);
        expect(mathStudyForPack(term.pack.id)?.grade).toBe(grade);
        const termIds = new Set<string>();
        for (const topic of term.topics) {
          expect(mathStudyForPack(topic.pack.id)?.term).toBe(term);
          expect(choicePackFor('math', 'challenge', topic.pack.id)).toBe(topic.pack);
          expect(topic.pack.questions.length).toBeGreaterThanOrEqual(24);
          for (const entry of topic.pack.questions) {
            expect(all.has(entry.id)).toBe(false);
            termIds.add(entry.id);
            all.add(entry.id);
          }
        }
        expect(new Set(term.pack.questions.map(entry => entry.id))).toEqual(termIds);
      }
      expect(new Set(grade.pack.questions.map(entry => entry.id))).toEqual(all);
    }
  });

  it('逐题独立验算全年题池，四个选项数值各异且仅有一个正确；钟表题走钟面反算', () => {
    const packs = choicePacksForSubject('math');
    const prompts = new Set<string>();
    for (const pack of packs.slice(0, 3)) for (const entry of pack.questions) prompts.add(entry.prompt);
    const ids = new Set<string>();
    let count = 0;
    let clockCount = 0;
    let visualCount = 0;
    for (const pack of packs.slice(3)) {
      for (const entry of pack.questions) {
        expect(ids.has(entry.id), entry.id).toBe(false);
        ids.add(entry.id);
        if (entry.visual) {
          visualCount++;
          expect(entry.explanation?.trim(), entry.prompt).toBeTruthy();
          expect(reverseComputeVisualMath(entry), entry.id).toBe(entry.answer);
          const options = new Set([entry.answer, ...entry.distractors]);
          expect(options.size, entry.id).toBe(4);
          continue;
        }
        if (entry.clock) {
          clockCount++;
          expect(entry.explanation?.trim(), entry.prompt).toBeTruthy();
          const clock = entry.clock;
          expect(clock.kinds).toHaveLength(3);
          if (clock.faces.length === 1) {
            const face = clock.faces[0];
            expect(face.hour).toBeGreaterThanOrEqual(1);
            expect(face.hour).toBeLessThanOrEqual(12);
            expect(face.minute).toBeGreaterThanOrEqual(0);
            expect(face.minute).toBeLessThanOrEqual(59);
            if (face.second !== undefined) {
              expect(face.second).toBeGreaterThanOrEqual(0);
              expect(face.second).toBeLessThanOrEqual(59);
            }
            expect(entry.answer).toBe(formatClockTime(face.hour, face.minute, face.second));
          } else if (clock.faces.length === 2) {
            expect(clock.faces[0].caption).toBe('出发');
            expect(clock.faces[1].caption).toBe('到达');
            const start = clock.faces[0].hour * 60 + clock.faces[0].minute;
            const end = clock.faces[1].hour * 60 + clock.faces[1].minute;
            expect(entry.answer).toBe(`${end - start}分钟`);
          } else {
            expect(entry.answer.trim()).toBeTruthy();
          }
          const options = new Set([entry.answer, ...entry.distractors]);
          expect(options.size, entry.id).toBe(4);
          continue;
        }
        const solver = solvers.find(([pattern]) => pattern.test(entry.prompt));
        expect(solver, entry.prompt).toBeDefined();
        const operands = entry.prompt.match(solver![0])!.slice(1).map(numeric);
        const answer = solver![1](...operands);
        const entries = [entry.answer, ...entry.distractors];
        expect(entries.every(value => /^\d+(?:\.\d+|\/\d+)?$/.test(value)), entry.prompt).toBe(true);
        const options = entries.map(numeric);
        expect(options.every(value => Number.isFinite(value) && value >= 0), entry.prompt).toBe(true);
        expect(new Set(options).size, entry.prompt).toBe(4);
        expect(options.filter(option => Math.abs(option - answer) < 1e-9), entry.prompt).toEqual([numeric(entry.answer)]);
        expect(entry.explanation?.trim(), entry.prompt).toBeTruthy();
        expect(prompts.has(entry.prompt), entry.prompt).toBe(false);
        prompts.add(entry.prompt);
        count++;
      }
    }
    expect(count).toBe(897);
    expect(clockCount).toBe(96 + 96);
    expect(visualCount).toBe(216);
    expect(prompts.size).toBe(1257);
  });
});
