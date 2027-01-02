import type { ChoiceDifficulty, ChoiceEntry } from '../core/types';
import { MATH_PACK } from './math';
import * as grade from './math-grade-questions';
import { ADD_SUB_PACK, MUL_DIV_PACK, addition, exactDivision, multiplication, subtraction } from './math-packs';
import { CLOCK_GRADE_TOPICS } from './clock-questions';
import { integers, sampleMathQuestions, type QuestionBuilder } from './math-questions';
import { createStudyCatalog, type StudyTermId } from './study-catalog';

const usedPrompts = new Set<string>();
for (const pack of [MATH_PACK, ADD_SUB_PACK, MUL_DIV_PACK]) {
  for (const entry of pack.questions) usedPrompts.add(entry.prompt);
}

const singleDigit = integers(2, 9);
const nonzeroDigit = integers(1, 9);
const ordered = (left: number, right: number) => left <= right;
const positiveDifference = (left: number, right: number) => left > right;

interface TopicDefinition {
  id: string;
  name: string;
  term: StudyTermId;
  base: readonly ChoiceEntry[];
  extend: () => ChoiceEntry[];
}

function practice(
  [term, id, name]: [StudyTermId, string, string],
  level: ChoiceDifficulty,
  seed: number,
  left: readonly number[],
  right: readonly number[],
  build: QuestionBuilder,
  include: (left: number, right: number) => boolean = () => true,
): TopicDefinition {
  const take = (sampleSeed: number) => {
    const entries = sampleMathQuestions(level, 12, sampleSeed, left, right, include, build, usedPrompts);
    entries.forEach(entry => usedPrompts.add(entry.prompt));
    return entries;
  };
  return { id, name, term, base: take(seed), extend: () => take(seed + 1000) };
}

function clockTopic(term: StudyTermId, id: string, name: string, entries: readonly ChoiceEntry[]): TopicDefinition {
  return { id, name, term, base: entries, extend: () => [] };
}

function fixedTopic(term: StudyTermId, id: string, name: string, entries: readonly ChoiceEntry[]): TopicDefinition {
  return { id, name, term, base: entries, extend: () => [] };
}

/** 一上 · 10以内加法（36 题）：保留原有 21 组 + 含 0 加法 8 组 + 交换律组合 7 组，避开专项已有题干。 */
function buildAddTo10Questions(): ChoiceEntry[] {
  const digitsWithZero = integers(0, 9);
  const core = sampleMathQuestions(
    'basic', 25, 111, nonzeroDigit, nonzeroDigit, (a, b) => a <= b && a + b <= 10, addition, usedPrompts,
  );
  core.forEach(entry => usedPrompts.add(entry.prompt));
  const withZero = sampleMathQuestions(
    'basic', 8, 11101, digitsWithZero, digitsWithZero, (a, b) => (a === 0 || b === 0) && a + b >= 1 && a + b <= 9,
    addition, usedPrompts,
  );
  withZero.forEach(entry => usedPrompts.add(entry.prompt));
  const commutative = sampleMathQuestions(
    'basic', 36 - core.length - withZero.length, 11102, nonzeroDigit, nonzeroDigit,
    (a, b) => a > b && a + b <= 10, addition, usedPrompts,
  );
  commutative.forEach(entry => usedPrompts.add(entry.prompt));
  return [...core, ...withZero, ...commutative];
}

/** 二上 · 乘法口诀（45 组）：完整覆盖 1×1 ~ 9×9（含 2×2 ~ 9×9 全部不重复乘法对），按乘数自然分三档。 */
function buildTimesTablesQuestions(): ChoiceEntry[] {
  const out: ChoiceEntry[] = [];
  for (let a = 1; a <= 9; a++) {
    for (let b = a; b <= 9; b++) {
      const level: ChoiceDifficulty = a === 1 || b <= 5 ? 'basic' : a <= 5 ? 'intermediate' : 'challenge';
      let entry = multiplication(a, b, level);
      if (usedPrompts.has(entry.prompt)) {
        entry = a !== b ? multiplication(b, a, level) : grade.timesTableMissingFactor(a, a, level);
      }
      usedPrompts.add(entry.prompt);
      out.push(entry);
    }
  }
  return out;
}

function gradePack(year: number, name: string, unit: string, topics: readonly TopicDefinition[]) {
  return { id: `builtin-math-grade-${year}`, name, unit, topics };
}

const teenSum = (a: number, b: number) => a + b > 10 && a + b <= 20;
const centimetersByFive = integers(1, 19).map(value => 5 * value);
const hundredthsLeft = integers(125, 360);
const decimalParts = integers(13, 89);
const decimalFactors = integers(11, 47).filter(value => value % 10 !== 0);
const multiplesOfTwenty = integers(1, 10).map(value => 20 * value);
const percentages = integers(1, 19).map(value => 5 * value);
const wholePercent = (whole: number, percent: number) => whole * percent % 100 === 0;
const circleRadii = [...integers(2, 20), 25, 30, 40, 50, 60];

const gradeDefinitions = [
  gradePack(1, '一年级', '20 以内加减、百以内数位、认识钟表', [
    fixedTopic('upper', 'add-to-10', '10以内加法', buildAddTo10Questions()),
    practice(['upper', 'subtract-to-10', '10以内减法'], 'basic', 112, integers(3, 10), nonzeroDigit, subtraction, positiveDifference),
    practice(['upper', 'add-to-20', '20以内加法'], 'intermediate', 113, nonzeroDigit, integers(3, 18), addition, (a, b) => a <= b && teenSum(a, b)),
    practice(['lower', 'subtract-to-20', '20以内减法'], 'intermediate', 114, integers(11, 20), integers(3, 15), subtraction, positiveDifference),
    practice(['lower', 'missing-addend', '加法填空'], 'challenge', 115, nonzeroDigit, integers(2, 15), grade.missingAddend, teenSum),
    practice(['lower', 'place-value', '百以内数位'], 'challenge', 116, nonzeroDigit, integers(0, 9), grade.placeValue),
    clockTopic('upper', 'clock-reading', '认识钟表', CLOCK_GRADE_TOPICS.grade1),
  ]),
  gradePack(2, '二年级', '表内乘除、进位加法、米和厘米、余数、认识时间', [
    fixedTopic('upper', 'times-tables', '乘法口诀', buildTimesTablesQuestions()),
    practice(['lower', 'table-division', '表内除法'], 'basic', 122, singleDigit, singleDigit, exactDivision),
    practice(['upper', 'carry-addition', '百以内进位加法'], 'intermediate', 123, integers(12, 39), integers(17, 58), addition,
      (a, b) => a <= b && a + b <= 100 && a % 10 + b % 10 >= 10),
    practice(['upper', 'length-conversion', '米和厘米'], 'intermediate', 124, nonzeroDigit, centimetersByFive, grade.metersToCentimeters),
    practice(['lower', 'remainder', '有余数的除法'], 'challenge', 125, singleDigit, integers(3, 8), grade.remainder),
    practice(['lower', 'multiply-add', '乘加两步'], 'challenge', 126, singleDigit, singleDigit, grade.multiplicationThenAddition, ordered),
    clockTopic('upper', 'clock-time', '认识时间', CLOCK_GRADE_TOPICS.grade2),
  ]),
  gradePack(3, '三年级', '一位数乘除、周长、时间换算、时分秒与经过时间', [
    practice(['upper', 'multiply-by-one-digit', '两位数乘一位数'], 'basic', 131, integers(12, 49), singleDigit, multiplication),
    practice(['lower', 'divide-by-one-digit', '两位数除以一位数'], 'basic', 132, singleDigit, integers(11, 32), exactDivision, (a, b) => a * b < 100),
    practice(['upper', 'rectangle-perimeter', '长方形周长'], 'intermediate', 133, integers(4, 11), integers(5, 18), grade.rectanglePerimeter, ordered),
    practice(['upper', 'time-conversion', '时分换算'], 'intermediate', 134, integers(1, 5), integers(1, 11).map(value => 5 * value), grade.toMinutes),
    practice(['lower', 'multiply-three-digit', '三位数乘一位数'], 'challenge', 135, integers(107, 249), singleDigit, multiplication),
    practice(['lower', 'division-multiplication', '乘除两步'], 'challenge', 136, singleDigit, integers(14, 42), grade.divisionThenMultiplication, (a, b) => a * b >= 100),
    clockTopic('upper', 'clock-elapsed', '时分秒与经过时间', CLOCK_GRADE_TOPICS.grade3),
  ]),
  gradePack(4, '四年级', '两位数乘除、小数加减、面积', [
    practice(['upper', 'multiply-two-digits', '两位数乘两位数'], 'basic', 141, integers(11, 32), integers(12, 35), multiplication, ordered),
    practice(['upper', 'two-digit-divisor', '除数是两位数'], 'basic', 142, integers(11, 29), integers(12, 38), exactDivision),
    practice(['lower', 'decimal-addition', '小数加法'], 'intermediate', 143, hundredthsLeft, decimalParts, grade.decimalAddition),
    practice(['lower', 'decimal-subtraction', '小数减法'], 'intermediate', 144, hundredthsLeft, decimalParts, grade.decimalSubtraction),
    practice(['upper', 'rectangle-area', '长方形面积'], 'challenge', 145, integers(5, 12), integers(8, 18), grade.rectangleArea, ordered),
    practice(['lower', 'decimal-shift', '小数点右移'], 'challenge', 146, integers(15, 97), [1, 2], grade.shiftDecimalRight),
  ]),
  gradePack(5, '五年级', '小数乘除、异分母分数、体积、方程', [
    practice(['upper', 'decimal-multiplication', '小数乘整数'], 'basic', 151, decimalFactors, singleDigit, grade.decimalMultiplication),
    practice(['upper', 'decimal-division', '小数除以整数'], 'basic', 152, singleDigit, decimalFactors, grade.decimalDivision),
    practice(['lower', 'fraction-addition', '异分母分数加法'], 'intermediate', 153, integers(2, 8), integers(3, 12), grade.fractionAddition, (a, b) => a < b),
    practice(['lower', 'fraction-subtraction', '异分母分数减法'], 'intermediate', 154, integers(4, 10), integers(5, 12), grade.fractionSubtraction, (a, b) => a < b),
    practice(['lower', 'cuboid-volume', '长方体体积'], 'challenge', 155, integers(4, 12), integers(3, 8), grade.cuboidVolume, positiveDifference),
    practice(['upper', 'equation', '解简易方程'], 'challenge', 156, singleDigit, integers(4, 17), grade.equation),
  ]),
  gradePack(6, '六年级', '百分数、比例、圆的周长与面积', [
    practice(['upper', 'decimal-to-percent', '小数化百分数'], 'basic', 161, integers(1, 99), [0], grade.decimalToPercent),
    practice(['upper', 'percent-part', '求百分数对应的量'], 'basic', 162, multiplesOfTwenty, percentages, grade.partFromPercent, wholePercent),
    practice(['lower', 'proportion', '比例求未知项'], 'intermediate', 163, singleDigit, integers(3, 12), grade.proportion, (a, b) => a !== b),
    practice(['upper', 'percent-whole', '已知百分数求总量'], 'intermediate', 164, multiplesOfTwenty, percentages, grade.wholeFromPercent, wholePercent),
    practice(['lower', 'circle-circumference', '圆的周长'], 'challenge', 165, circleRadii, [0], grade.circleCircumference),
    practice(['lower', 'circle-area', '圆的面积'], 'challenge', 166, circleRadii, [0], grade.circleArea),
  ]),
];

const mathCatalog = createStudyCatalog('math', gradeDefinitions.map(definition => {
  const topicsFor = (term: StudyTermId) => definition.topics.filter(topic => topic.term === term).map(topic => ({
    id: topic.id,
    name: topic.name,
    questions: [...topic.base, ...topic.extend()],
  }));
  return { id: definition.id, name: definition.name, unit: definition.unit, upper: topicsFor('upper'), lower: topicsFor('lower') };
}));

export const MATH_STUDY_GRADES = mathCatalog.grades;
export const MATH_GRADE_PACKS = MATH_STUDY_GRADES.map(grade => grade.pack);
export const mathStudyForPack = mathCatalog.find;
