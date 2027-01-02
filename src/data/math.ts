import type { ChoiceEntry, ChoicePack } from '../core/types';
import { integers, mathQuestion, sampleMathQuestions } from './math-questions';

const originalQuestions: readonly ChoiceEntry[] = [
  { id: 'math-sub-1', difficulty: 'intermediate', prompt: '52 − 18 = ?', answer: '34', distractors: ['44', '36', '46'], explanation: '个位借十后，12 减 8 得 4。十位剩 4，再减 1 得 3。' },
  { id: 'math-sub-2', difficulty: 'intermediate', prompt: '63 − 29 = ?', answer: '34', distractors: ['44', '36', '46'], explanation: '个位借十后，13 减 9 得 4。十位剩 5，再减 2 得 3。' },
  { id: 'math-sub-3', difficulty: 'intermediate', prompt: '71 − 26 = ?', answer: '45', distractors: ['55', '49', '59'], explanation: '个位借十后，11 减 6 得 5。十位剩 6，再减 2 得 4。' },
  { id: 'math-sub-4', difficulty: 'intermediate', prompt: '82 − 45 = ?', answer: '37', distractors: ['47', '43', '33'], explanation: '个位借十后，12 减 5 得 7。十位剩 7，再减 4 得 3。' },
  { id: 'math-sub-5', difficulty: 'intermediate', prompt: '94 − 57 = ?', answer: '37', distractors: ['47', '43', '33'], explanation: '个位借十后，14 减 7 得 7。十位剩 8，再减 5 得 3。' },
  { id: 'math-sub-6', difficulty: 'intermediate', prompt: '46 − 28 = ?', answer: '18', distractors: ['28', '22', '12'], explanation: '个位借十后，16 减 8 得 8。十位剩 3，再减 2 得 1。' },
  { id: 'math-sub-7', difficulty: 'intermediate', prompt: '73 − 38 = ?', answer: '35', distractors: ['45', '44', '34'], explanation: '个位借十后，13 减 8 得 5。十位剩 6，再减 3 得 3。' },
  { id: 'math-sub-8', difficulty: 'intermediate', prompt: '61 − 47 = ?', answer: '14', distractors: ['24', '26', '16'], explanation: '个位借十后，11 减 7 得 4。十位剩 5，再减 4 得 1。' },
  { id: 'math-sub-9', difficulty: 'intermediate', prompt: '55 − 19 = ?', answer: '36', distractors: ['46', '44', '34'], explanation: '个位借十后，15 减 9 得 6。十位剩 4，再减 1 得 3。' },
  { id: 'math-sub-10', difficulty: 'intermediate', prompt: '83 − 66 = ?', answer: '17', distractors: ['27', '23', '13'], explanation: '个位借十后，13 减 6 得 7。十位剩 7，再减 6 得 1。' },
  { id: 'math-sub-11', difficulty: 'intermediate', prompt: '92 − 35 = ?', answer: '57', distractors: ['67', '63', '53'], explanation: '个位借十后，12 减 5 得 7。十位剩 8，再减 3 得 5。' },
  { id: 'math-sub-12', difficulty: 'intermediate', prompt: '34 − 17 = ?', answer: '17', distractors: ['27', '23', '13'], explanation: '个位借十后，14 减 7 得 7。十位剩 2，再减 1 得 1。' },
  { id: 'math-sub-13', difficulty: 'basic', prompt: '32 − 7 = ?', answer: '25', distractors: ['35', '27', '23'], explanation: '个位借十后，12 减 7 得 5，十位剩 2。' },
  { id: 'math-sub-14', difficulty: 'basic', prompt: '41 − 6 = ?', answer: '35', distractors: ['45', '36', '34'], explanation: '个位借十后，11 减 6 得 5，十位剩 3。' },
  { id: 'math-sub-15', difficulty: 'basic', prompt: '53 − 8 = ?', answer: '45', distractors: ['55', '48', '42'], explanation: '个位借十后，13 减 8 得 5，十位剩 4。' },
  { id: 'math-sub-16', difficulty: 'basic', prompt: '62 − 9 = ?', answer: '53', distractors: ['63', '57', '51'], explanation: '个位借十后，12 减 9 得 3，十位剩 5。' },
  { id: 'math-sub-17', difficulty: 'basic', prompt: '70 − 4 = ?', answer: '66', distractors: ['76', '64', '74'], explanation: '个位借十后，10 减 4 得 6，十位剩 6。' },
  { id: 'math-sub-18', difficulty: 'basic', prompt: '84 − 7 = ?', answer: '77', distractors: ['87', '83', '73'], explanation: '个位借十后，14 减 7 得 7，十位剩 7。' },
  { id: 'math-sub-19', difficulty: 'basic', prompt: '92 − 5 = ?', answer: '87', distractors: ['97', '93', '83'], explanation: '个位借十后，12 减 5 得 7，十位剩 8。' },
  { id: 'math-sub-20', difficulty: 'basic', prompt: '24 − 8 = ?', answer: '16', distractors: ['26', '24', '14'], explanation: '个位借十后，14 减 8 得 6，十位剩 1。' },
  { id: 'math-sub-21', difficulty: 'basic', prompt: '15 − 9 = ?', answer: '6', distractors: ['16', '4', '14'], explanation: '个位借十后，15 减 9 得 6，十位剩 0。' },
  { id: 'math-sub-22', difficulty: 'basic', prompt: '43 − 5 = ?', answer: '38', distractors: ['48', '42', '32'], explanation: '个位借十后，13 减 5 得 8，十位剩 3。' },
  { id: 'math-sub-23', difficulty: 'challenge', prompt: '304 − 178 = ?', answer: '126', distractors: ['136', '226', '124'], explanation: '十位从百位借 1，再借给个位 1。个位 14 减 8，十位 9 减 7，百位 2 减 1。' },
  { id: 'math-sub-24', difficulty: 'challenge', prompt: '402 − 167 = ?', answer: '235', distractors: ['245', '335', '225'], explanation: '十位从百位借 1，再借给个位 1。个位 12 减 7，十位 9 减 6，百位 3 减 1。' },
  { id: 'math-sub-25', difficulty: 'challenge', prompt: '503 − 286 = ?', answer: '217', distractors: ['227', '317', '213'], explanation: '十位从百位借 1，再借给个位 1。个位 13 减 6，十位 9 减 8，百位 4 减 2。' },
  { id: 'math-sub-26', difficulty: 'challenge', prompt: '607 − 348 = ?', answer: '259', distractors: ['269', '359', '251'], explanation: '十位从百位借 1，再借给个位 1。个位 17 减 8，十位 9 减 4，百位 5 减 3。' },
  { id: 'math-sub-27', difficulty: 'challenge', prompt: '704 − 259 = ?', answer: '445', distractors: ['455', '545', '435'], explanation: '十位从百位借 1，再借给个位 1。个位 14 减 9，十位 9 减 5，百位 6 减 2。' },
  { id: 'math-sub-28', difficulty: 'challenge', prompt: '806 − 478 = ?', answer: '328', distractors: ['338', '428', '322'], explanation: '十位从百位借 1，再借给个位 1。个位 16 减 8，十位 9 减 7，百位 7 减 4。' },
  { id: 'math-sub-29', difficulty: 'challenge', prompt: '905 − 687 = ?', answer: '218', distractors: ['228', '318', '212'], explanation: '十位从百位借 1，再借给个位 1。个位 15 减 7，十位 9 减 8，百位 8 减 6。' },
  { id: 'math-sub-30', difficulty: 'challenge', prompt: '600 − 287 = ?', answer: '313', distractors: ['323', '413', '317'], explanation: '十位从百位借 1，再借给个位 1。个位 10 减 7，十位 9 减 8，百位 5 减 2。' },
  { id: 'math-sub-31', difficulty: 'challenge', prompt: '501 − 263 = ?', answer: '238', distractors: ['248', '338', '232'], explanation: '十位从百位借 1，再借给个位 1。个位 11 减 3，十位 9 减 6，百位 4 减 2。' },
  { id: 'math-sub-32', difficulty: 'challenge', prompt: '700 − 456 = ?', answer: '244', distractors: ['254', '344', '246'], explanation: '十位从百位借 1，再借给个位 1。个位 10 减 6，十位 9 减 5，百位 6 减 4。' },
];

const originalPrompts = new Set(originalQuestions.map(question => question.prompt));
const borrowsAtOnes = (left: number, right: number) => left % 10 < right % 10;
const subtractPrompt = (left: number, right: number) => `${left} − ${right} = ?`;
const newBorrowingPair = (left: number, right: number) => (
  left > right && borrowsAtOnes(left, right) && !originalPrompts.has(subtractPrompt(left, right))
);

const newSubtractions = [
  ...sampleMathQuestions('basic', 30, 13, integers(21, 98), integers(2, 9), newBorrowingPair, borrowingQuestion),
  ...sampleMathQuestions('intermediate', 28, 29, integers(30, 98), integers(12, 79),
    (left, right) => left - right >= 10 && newBorrowingPair(left, right), borrowingQuestion),
  ...sampleMathQuestions('challenge', 30, 61, integers(301, 909).filter(left => Math.floor(left / 10) % 10 === 0),
    integers(110, 798), (left, right) => left - right >= 100 && newBorrowingPair(left, right), borrowingQuestion),
];

function borrowingQuestion(left: number, right: number, difficulty: ChoiceEntry['difficulty']): ChoiceEntry {
  const answer = left - right;
  const reversedOnes = answer - answer % 10 + right % 10 - left % 10;
  const errors = left % 2 === 0 ? [answer + 10, reversedOnes, answer - 1] : [reversedOnes, answer - 10, answer + 2];
  const ones = `${left % 10 + 10} − ${right % 10} = ${answer % 10}`;
  const borrow = difficulty === 'challenge' ? '十位向百位借 1，再借给个位。' : '个位向十位借 1，十位少 1。';
  return mathQuestion(difficulty, subtractPrompt(left, right), answer, errors, `${borrow}个位算 ${ones}。`);
}

export const MATH_PACK: ChoicePack = {
  id: 'builtin-math-subtraction',
  subject: 'math',
  name: '退位减法',
  grade: '小学',
  unit: '退位减法专项',
  gradeRange: '一～二年级',
  skillId: 'math.borrow-sub',
  packGroup: 'special',
  builtin: true,
  questions: [...originalQuestions, ...newSubtractions],
};
