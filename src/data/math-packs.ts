import type { ChoiceDifficulty, ChoicePack } from '../core/types';
import { MATH_PACK } from './math';
import { integers, mathQuestion, sampleMathQuestions } from './math-questions';

const borrowingPrompts = new Set(MATH_PACK.questions.map(question => question.prompt));
const twoDigits = integers(12, 89);
const largeAddends = integers(80, 360);
const oneDigit = integers(2, 9);
const smallFactors = integers(2, 5);
const twoDigitFactors = integers(11, 24);
const challengeFactors = integers(13, 36);

const allowsSubtraction = (left: number, right: number) => (
  left > right && !borrowingPrompts.has(`${left} − ${right} = ?`)
);
const withinHundred = (left: number, right: number) => left <= right && left + right <= 100;
const carriesAtOnes = (left: number, right: number) => left % 10 + right % 10 >= 10;
const borrowsAtOnes = (left: number, right: number) => left % 10 < right % 10;
const orderedFactors = (left: number, right: number) => left <= right;
const anyPair = () => true;

export function addition(left: number, right: number, level: ChoiceDifficulty) {
  const answer = left + right;
  const carries = carriesAtOnes(left, right);
  const placeError = carries ? answer - 10 : answer + 10;
  const errors = level === 'basic'
    ? [right - left, answer - 1, answer + 1]
    : [placeError, answer + 1, answer - 2];
  const explanation = left < 10 && right < 10
    ? `把 ${left} 和 ${right} 合起来算，得到 ${answer}。`
    : `先加个位，再加十位。${carries ? '个位满十向十位进 1。' : ''}`;
  return mathQuestion(level, `${left} + ${right} = ?`, answer, errors, explanation);
}

export function subtraction(left: number, right: number, level: ChoiceDifficulty) {
  const answer = left - right;
  const mistakenSum = left + right <= 20 ? left + right : right;
  const placeError = borrowsAtOnes(left, right) ? answer + 10 : answer - 10;
  const errors = level === 'basic'
    ? [mistakenSum, answer - 1, answer + 1]
    : [placeError, answer - 1, answer + 2];
  return mathQuestion(level, `${left} − ${right} = ?`, answer, errors, `用加法验算：${answer} + ${right} = ${left}。`);
}

function missingAddend(left: number, right: number, level: ChoiceDifficulty) {
  const sum = left + right;
  const missingFirst = left % 2 === 0;
  const shown = missingFirst ? right : left;
  const answer = sum - shown;
  const prompt = missingFirst ? `? + ${right} = ${sum}` : `${left} + ? = ${sum}`;
  return mathQuestion(level, prompt, answer, [answer + 10, answer - 10, answer + 1], `用和减去已知加数：${sum} − ${shown} = ${answer}。`);
}

function missingSubtractionTerm(left: number, right: number, level: ChoiceDifficulty) {
  const difference = left - right;
  if (left % 2 === 0) {
    return mathQuestion(level, `? − ${right} = ${difference}`, left, [left - 10, left + 10, left - 1],
      `用差加上减数：${difference} + ${right} = ${left}。`);
  }
  return mathQuestion(level, `${left} − ? = ${difference}`, right, [right + 10, right - 10, right + 2],
    `用被减数减去差：${left} − ${difference} = ${right}。`);
}

export function multiplication(left: number, right: number, level: ChoiceDifficulty) {
  const answer = left * right;
  const ones = left % 10;
  const tens = left - ones;
  const explanation = tens
    ? `拆开算：${tens} × ${right} + ${ones} × ${right} = ${answer}。`
    : `把 ${left} 个 ${right} 相加，得到 ${answer}。`;
  return mathQuestion(level, `${left} × ${right} = ?`, answer, [answer - left, answer + right, left + right],
    explanation);
}

export function exactDivision(divisor: number, quotient: number, level: ChoiceDifficulty) {
  const dividend = divisor * quotient;
  return mathQuestion(level, `${dividend} ÷ ${divisor} = ?`, quotient, [quotient - 1, quotient + 1, divisor],
    `用乘法验算：${divisor} × ${quotient} = ${dividend}。`);
}

function missingFactor(factor: number, shown: number, level: ChoiceDifficulty) {
  const product = factor * shown;
  return mathQuestion(level, `? × ${shown} = ${product}`, factor, [factor + 1, factor - 1, factor + shown],
    `积除以已知乘数：${product} ÷ ${shown} = ${factor}。`);
}

function missingDivisor(divisor: number, quotient: number, level: ChoiceDifficulty) {
  const dividend = divisor * quotient;
  return mathQuestion(level, `${dividend} ÷ ? = ${quotient}`, divisor, [divisor - 1, divisor + 1, divisor + 3],
    `被除数除以商：${dividend} ÷ ${quotient} = ${divisor}。`);
}

export const ADD_SUB_PACK: ChoicePack = {
  id: 'builtin-math-add-subtract',
  subject: 'math',
  name: '加减法综合',
  grade: '小学',
  unit: '加减法综合专项',
  gradeRange: '一～三年级',
  skillId: 'math.add-sub',
  packGroup: 'special',
  builtin: true,
  questions: [
    ...sampleMathQuestions('basic', 20, 41, oneDigit, integers(2, 18), (a, b) => a <= b && a + b <= 20, addition),
    ...sampleMathQuestions('basic', 20, 43, integers(5, 20), integers(2, 18), allowsSubtraction, subtraction),
    ...sampleMathQuestions('intermediate', 10, 47, twoDigits, twoDigits, (a, b) => withinHundred(a, b) && carriesAtOnes(a, b), addition),
    ...sampleMathQuestions('intermediate', 10, 53, twoDigits, twoDigits, (a, b) => withinHundred(a, b) && !carriesAtOnes(a, b), addition),
    ...sampleMathQuestions('intermediate', 10, 59, twoDigits, twoDigits, (a, b) => allowsSubtraction(a, b) && borrowsAtOnes(a, b), subtraction),
    ...sampleMathQuestions('intermediate', 10, 67, twoDigits, twoDigits, (a, b) => allowsSubtraction(a, b) && !borrowsAtOnes(a, b), subtraction),
    ...sampleMathQuestions('challenge', 20, 71, largeAddends, twoDigits, anyPair, missingAddend),
    ...sampleMathQuestions('challenge', 20, 73, largeAddends, twoDigits, (a, b) => a > b, missingSubtractionTerm),
  ],
};

export const MUL_DIV_PACK: ChoicePack = {
  id: 'builtin-math-multiply-divide',
  subject: 'math',
  name: '乘除法基础',
  grade: '小学',
  unit: '乘除法基础专项',
  gradeRange: '二～四年级',
  skillId: 'math.mul-div',
  packGroup: 'special',
  builtin: true,
  questions: [
    ...sampleMathQuestions('basic', 20, 79, smallFactors, oneDigit, orderedFactors, multiplication),
    ...sampleMathQuestions('basic', 20, 83, smallFactors, oneDigit, anyPair, exactDivision),
    ...sampleMathQuestions('intermediate', 20, 89, twoDigitFactors, oneDigit, anyPair, multiplication),
    ...sampleMathQuestions('intermediate', 20, 97, oneDigit, twoDigitFactors, anyPair, exactDivision),
    ...sampleMathQuestions('challenge', 20, 101, challengeFactors, integers(3, 9), anyPair, missingFactor),
    ...sampleMathQuestions('challenge', 20, 103, challengeFactors, integers(3, 9), anyPair, missingDivisor),
  ],
};
