import type { ChoiceDifficulty } from '../core/types';
import { mathQuestion, type QuestionBuilder } from './math-questions';

const decimal = (value: number, places: number) => String(value / Math.pow(10, places));
const tenths = (value: number) => decimal(value, 1);
const hundredths = (value: number) => decimal(value, 2);

function gcd(a: number, b: number): number {
  while (b !== 0) {
    const remainder = a % b;
    a = b;
    b = remainder;
  }
  return a;
}

export const missingAddend: QuestionBuilder = (left, right, level) => {
  const total = left + right;
  return mathQuestion(level, `${left} + ? = ${total}`, right, [left, right - 2, right + 2],
    `用和减去已知加数：${total} − ${left} = ${right}。`);
};

export const placeValue: QuestionBuilder = (tens, ones, level) => {
  const result = 10 * tens + ones;
  return mathQuestion(level, `${tens}个十和${ones}个一 = ?`, result, [10 * ones + tens, tens + ones, result - 10],
    `${tens} 个十是 ${10 * tens}，再加 ${ones} 个一。`);
};

export const metersToCentimeters: QuestionBuilder = (meters, centimeters, level) => {
  const total = 100 * meters + centimeters;
  return mathQuestion(level, `${meters}米${centimeters}厘米 = ?厘米`, total,
    [10 * meters + centimeters, 100 * meters, total + 10],
    `1 米 = 100 厘米，${meters} 米 = ${100 * meters} 厘米，加上 ${centimeters} 厘米是 ${total} 厘米。`);
};

export const remainder: QuestionBuilder = (divisor, quotient, level) => {
  const rest = 1 + quotient % (divisor - 1);
  const full = divisor * quotient;
  const dividend = full + rest;
  return mathQuestion(level, `${dividend} ÷ ${divisor} 余几？`, rest, [quotient, divisor - rest, rest - 2],
    `${divisor} × ${quotient} = ${full}，还剩 ${rest}。`);
};

export const multiplicationThenAddition: QuestionBuilder = (left, right, level) => {
  const extra = (left + right) % 7 + 2;
  const product = left * right;
  return mathQuestion(level, `${left} × ${right} + ${extra} = ?`, product + extra,
    [product, left * (right + extra), product - extra], `先算乘法得 ${product}，再加 ${extra}。`);
};

export const rectanglePerimeter: QuestionBuilder = (length, width, level) => {
  const sum = length + width;
  return mathQuestion(level, `长方形 ${length}×${width} 的周长`, 2 * sum, [sum, length * width, 2 * length],
    `长方形周长等于（长 + 宽）× 2。`);
};

export const toMinutes: QuestionBuilder = (hours, minutes, level) => {
  const total = 60 * hours + minutes;
  return mathQuestion(level, `${hours}时${minutes}分 = ?分`, total, [hours * 100 + minutes, hours * 60, total + 10],
    `1 时 = 60 分，${hours} 时 = ${60 * hours} 分，加上 ${minutes} 分是 ${total} 分。`);
};

export const divisionThenMultiplication: QuestionBuilder = (divisor, quotient, level) => {
  const multiplier = Math.floor(quotient / 10) + 2;
  return mathQuestion(level, `${divisor * quotient} ÷ ${divisor} × ${multiplier} = ?`, quotient * multiplier,
    [quotient, quotient + multiplier, quotient * (multiplier - 1)],
    `乘除同级，从左往右算。先得 ${quotient}，再乘 ${multiplier}。`);
};

export const decimalAddition: QuestionBuilder = (left, right, level) =>
  mathQuestion(level, `${hundredths(left)} + ${hundredths(right)} = ?`, left + right,
    [left + right * 10, left - right, left + right - 10], '小数点对齐，再逐位相加。', hundredths);

export const decimalSubtraction: QuestionBuilder = (left, right, level) =>
  mathQuestion(level, `${hundredths(left)} − ${hundredths(right)} = ?`, left - right,
    [left + right, left - right + 10, left - right - 10], '小数点对齐，再逐位相减。', hundredths);

export const rectangleArea: QuestionBuilder = (length, width, level) =>
  mathQuestion(level, `长方形 ${length}×${width} 的面积`, length * width,
    [2 * (length + width), length + width, length * (width - 1)], '长方形面积等于长 × 宽。');

export const shiftDecimalRight: QuestionBuilder = (value, exponent, level) => {
  const multiplier = Math.pow(10, exponent);
  return mathQuestion(level, `${hundredths(value)} × ${multiplier} = ?`, value * multiplier,
    [value, value * multiplier / 10, value * multiplier * 10],
    `乘 ${multiplier}，小数点向右移动 ${exponent} 位。`, hundredths);
};

export const decimalMultiplication: QuestionBuilder = (value, multiplier, level) =>
  mathQuestion(level, `${tenths(value)} × ${multiplier} = ?`, value * multiplier,
    [value + multiplier * 10, value * multiplier * 10, value * (multiplier - 1)],
    `先算 ${value} × ${multiplier}，积再除以 10。`, tenths);

export const decimalDivision: QuestionBuilder = (divisor, quotient, level) => {
  const dividend = divisor * quotient;
  return mathQuestion(level, `${tenths(dividend)} ÷ ${divisor} = ?`, quotient,
    [quotient * 10, quotient + 10, quotient - 10],
    `先算 ${dividend} ÷ ${divisor}，商再除以 10。`, tenths);
};

function fractionOperation(left: number, right: number, subtract: boolean, level: ChoiceDifficulty) {
  const leftNumerator = subtract ? 3 : 1;
  const denominator = left * right / gcd(left, right);
  const numeratorA = leftNumerator * denominator / left;
  const numeratorB = denominator / right;
  const answer = subtract ? numeratorA - numeratorB : numeratorA + numeratorB;
  const op = subtract ? '−' : '+';
  const format = (value: number) => {
    const common = gcd(value, denominator);
    return common === denominator ? String(value / denominator) : `${value / common}/${denominator / common}`;
  };
  return mathQuestion(level, `${leftNumerator}/${left} ${op} 1/${right} = ?`, answer,
    [answer > 1 ? answer - 1 : answer + 3, answer + 1, answer + 2],
    `先通分：${numeratorA}/${denominator} ${op} ${numeratorB}/${denominator}，再算分子并约分。`, format);
}

export const fractionAddition: QuestionBuilder = (left, right, level) => fractionOperation(left, right, false, level);
export const fractionSubtraction: QuestionBuilder = (left, right, level) => fractionOperation(left, right, true, level);

export const cuboidVolume: QuestionBuilder = (length, width, level) => {
  const height = (length + width) % 7 + 2;
  return mathQuestion(level, `长方体 ${length}×${width}×${height} 的体积`, length * width * height,
    [length * width, 2 * (length * width + length * height + width * height), length + width + height],
    `长方体体积等于长 × 宽 × 高。`);
};

export const equation: QuestionBuilder = (coefficient, solution, level) => {
  const extra = (coefficient + solution) % 7 + 2;
  const result = coefficient * solution + extra;
  return mathQuestion(level, `${coefficient}x + ${extra} = ${result}`, solution,
    [result - extra, solution + extra, solution - 1], `等式两边先减 ${extra}，再除以 ${coefficient}。`);
};

export const decimalToPercent: QuestionBuilder = (value, _, level) =>
  mathQuestion(level, `${hundredths(value)} = ?%`, value, [value * 10, Math.floor(value / 10), value + 10],
    `小数点向右移动两位，在末尾加百分号。`);

export const partFromPercent: QuestionBuilder = (whole, percent, level) => {
  const part = whole * percent / 100;
  return mathQuestion(level, `${whole} 的 ${percent}% 是几？`, part, [whole - part, percent, part + 10],
    `用总数 ${whole} 乘 ${percent}%，得到 ${part}。`);
};

export const wholeFromPercent: QuestionBuilder = (whole, percent, level) => {
  const part = whole * percent / 100;
  return mathQuestion(level, `? 的 ${percent}% 是 ${part}`, whole, [part, whole - part, whole + 10],
    `用已知的部分 ${part} 除以 ${percent}%。`);
};

export const proportion: QuestionBuilder = (left, right, level) => {
  const scale = (left + right) % 4 + 2;
  return mathQuestion(level, `${left}∶${right} = ${left * scale}∶?`, right * scale,
    [right + left * scale - left, right * (scale + 1), right + scale],
    `比的前项乘了 ${scale}，后项也乘 ${scale}。`);
};

export const timesTableMissingFactor: QuestionBuilder = (factor, _, level) => {
  const product = factor * factor;
  return mathQuestion(level, `${factor} × ? = ${product}`, factor, [factor - 1, factor + 1, factor + 2],
    `背乘法口诀：${factor} × ${factor} = ${product}，所以填 ${factor}。`);
};

export const circleCircumference: QuestionBuilder = (radius, _, level) =>
  mathQuestion(level, `圆半径 ${radius}，周长 = ?π`, 2 * radius, [radius, radius * radius, 4 * radius],
    `半径 ${radius}（直径 ${2 * radius}），圆周长等于 2πr，填半径的 2 倍。`);

export const circleArea: QuestionBuilder = (radius, _, level) =>
  mathQuestion(level, `圆半径 ${radius}，面积 = ?π`, radius * radius, [radius, 2 * radius, 4 * radius * radius],
    `圆面积等于 πr²，填半径 ${radius} 的平方。`);
