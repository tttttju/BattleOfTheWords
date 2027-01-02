// 认识钟表 · 题库生成器（T 段）：三档 72 题固定池 + 年级目录复用（换种子、换题面措辞）。
// 全部程序化生成、固定题池；每局题序与选项位置仍由对战引擎洗牌。
import { mulberry32, shuffle } from '../core/rng';
import { formatClockTime } from '../core/questions/clock';
import type { ChoiceDifficulty, ChoiceEntry, ChoicePack, ClockMeta, ClockSpec } from '../core/types';

export const CLOCK_PACK_ID = 'builtin-math-clock';

export const CLOCK_SKILL_LABELS: Readonly<Record<string, string>> = {
  'read-hour': '读整时',
  'read-half': '读半时',
  'hand-identify': '认针与生活',
  'read-five': '读五分格',
  'read-minute': '读任意分钟',
  'read-second': '读时分秒',
  'hour-hand-shift': '时针偏移辨析',
  elapsed: '算经过时间',
  'minute-second': '时分秒换算',
  ampm: '上午下午与 24 时',
  'pick-clock': '看时间选钟面',
};

export const CLOCK_ERROR_LABELS: Readonly<Record<string, string>> = {
  'swap-hands': '看反指针',
  'minute-number': '把分针所指数字当分钟',
  'second-number': '把秒针所指数字当秒数',
  'hour-round': '时针读大了一格',
  'half-swap': '整时半时混淆',
  'off-by-five': '数小格差了几格',
  'base-100': '按百进制换算',
  'unit-confuse': '单位混淆',
  'end-minute-only': '只读结束分针',
  'miss-grid': '少数一大格',
  'borrow-mistake': '借位算错',
  'miss-multiply': '漏乘或漏算',
  'ampm-forgot': '下午没加 12 时',
  'hand-confuse': '时针分针认反',
  'fact-slip': '钟面常识记错',
  'unshifted-hour': '时针没跟着偏移',
};

interface ClockEntryInput {
  readonly id: string;
  readonly difficulty: ChoiceDifficulty;
  readonly skill: string;
  readonly prompt: string;
  readonly answer: string;
  readonly wrong: readonly [string, string, string];
  readonly kinds: readonly [string, string, string];
  readonly faces: readonly ClockSpec[];
  readonly optionFaces?: Readonly<Record<string, ClockSpec>>;
  readonly explanation: string;
}

function clockEntry(input: ClockEntryInput): ChoiceEntry {
  const options = [input.answer, ...input.wrong];
  if (new Set(options).size !== options.length) {
    throw new Error(`钟表题选项重复: ${input.id} → ${options.join(' / ')}`);
  }
  const meta: ClockMeta = {
    skill: input.skill,
    faces: input.faces,
    kinds: input.kinds,
    ...(input.optionFaces ? { optionFaces: input.optionFaces } : {}),
  };
  return {
    id: input.id,
    difficulty: input.difficulty,
    prompt: input.prompt,
    answer: input.answer,
    distractors: input.wrong,
    explanation: input.explanation,
    clock: meta,
  };
}

const HOURS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const nextHour = (hour: number): number => (hour % 12) + 1;
const pad2 = (value: number): string => (value < 10 ? '0' + value : String(value));

/** 读整时：整时「N时」，干扰项覆盖看反指针、半时混淆与差一格。 */
function readHourEntries(difficulty: ChoiceDifficulty, variant: number, seed: number, prefix: string, count: number): ChoiceEntry[] {
  const prompt = variant === 0 ? '钟面上是几时？' : '看钟面，现在是几时？';
  const picked = shuffle(HOURS.slice(), mulberry32(seed)).slice(0, count);
  return picked.map((hour): ChoiceEntry => {
    const face: ClockSpec = { hour, minute: 0 };
    return clockEntry({
      id: `${prefix}read-hour-${pad2(hour)}00`,
      difficulty,
      skill: 'read-hour',
      prompt,
      answer: `${hour}时`,
      wrong: [formatClockTime(12, hour * 5), `${hour}时30分`, `${nextHour(hour)}时`],
      kinds: ['swap-hands', 'half-swap', 'hour-round'],
      faces: [face],
      explanation: `长针指着 12，短针指着 ${hour}，是${hour}时。`,
    });
  });
}

/** 读半时：长针指 6，短针落在两数正中。 */
function readHalfEntries(difficulty: ChoiceDifficulty, variant: number, seed: number, prefix: string, count: number): ChoiceEntry[] {
  const prompt = variant === 0 ? '钟面上是几时？' : '看钟面，现在是几时？';
  const pool = HOURS.filter(hour => hour !== 5 && hour !== 6); // 避开与「看反指针 / 时针读大」干扰项重名
  const picked = shuffle(pool, mulberry32(seed)).slice(0, count);
  return picked.map((hour): ChoiceEntry => {
    const face: ClockSpec = { hour, minute: 30 };
    return clockEntry({
      id: `${prefix}read-half-${pad2(hour)}30`,
      difficulty,
      skill: 'read-half',
      prompt,
      answer: formatClockTime(hour, 30),
      wrong: [formatClockTime(nextHour(hour), 30), `${hour}时`, formatClockTime(6, 30)],
      kinds: ['hour-round', 'half-swap', 'swap-hands'],
      faces: [face],
      explanation: `长针指着 6，是 30 分；短针在 ${hour} 和 ${nextHour(hour)} 中间，是${hour}时30分。`,
    });
  });
}

/** 读五分格：分针指的数字 ×5 才是分钟。 */
function readFiveEntries(difficulty: ChoiceDifficulty, variant: number, seed: number, prefix: string, count: number): ChoiceEntry[] {
  const prompt = variant === 0 ? '钟面上是几时几分？' : '看钟面，现在是几时几分？';
  const minutes = [10, 15, 20, 25, 30, 35, 40, 45, 50];
  const rng = mulberry32(seed);
  const minuteOrder = shuffle(minutes.slice(), rng);
  const picked: [number, number][] = [];
  let turn = 0;
  while (picked.length < count) {
    const minute = minuteOrder[turn % minuteOrder.length];
    const hourPool = HOURS.filter(hour => minute !== hour * 5);
    const hour = shuffle(hourPool, rng)[0];
    if (!picked.some(([h, m]) => h === hour && m === minute)) picked.push([hour, minute]);
    turn++;
  }
  return picked.map(([hour, minute]): ChoiceEntry => {
    const face: ClockSpec = { hour, minute };
    return clockEntry({
      id: `${prefix}read-five-${pad2(hour)}${pad2(minute)}`,
      difficulty,
      skill: 'read-five',
      prompt,
      answer: formatClockTime(hour, minute),
      wrong: [
        formatClockTime(hour, minute / 5),
        formatClockTime(nextHour(hour), minute),
        formatClockTime(minute / 5, (hour % 12) * 5),
      ],
      kinds: ['minute-number', 'hour-round', 'swap-hands'],
      faces: [face],
      explanation: `分针指着 ${minute / 5}，${minute / 5} × 5 = ${minute} 分；时针在 ${hour} 和 ${nextHour(hour)} 之间，是${hour}时${minute}分。`,
    });
  });
}

/** 读任意分钟：打开 60 小格，按小格数分钟。 */
function readMinuteEntries(difficulty: ChoiceDifficulty, variant: number, seed: number, prefix: string, count: number): ChoiceEntry[] {
  const prompt = variant === 0 ? '钟面上是几时几分？' : '看钟面，现在是几时几分？';
  const pairs: [number, number][] = [];
  for (const hour of HOURS) {
    for (let minute = 1; minute < 60; minute++) {
      if (minute % 5 === 0) continue;
      pairs.push([hour, minute]);
    }
  }
  const picked = shuffle(pairs, mulberry32(seed)).slice(0, count);
  return picked.map(([hour, minute]): ChoiceEntry => {
    const face: ClockSpec = { hour, minute, minuteTicks: true };
    const near = minute > 2 ? minute - 2 : minute + 2;
    const far = minute + 5 <= 59 ? minute + 5 : minute - 5;
    return clockEntry({
      id: `${prefix}read-minute-${pad2(hour)}${pad2(minute)}`,
      difficulty,
      skill: 'read-minute',
      prompt,
      answer: formatClockTime(hour, minute),
      wrong: [
        formatClockTime(hour, near),
        formatClockTime(nextHour(hour), minute),
        formatClockTime(hour, far),
      ],
      kinds: ['off-by-five', 'hour-round', 'off-by-five'],
      faces: [face],
      explanation: `分针从 12 起走了 ${minute} 小格，是 ${minute} 分；时针在 ${hour} 和 ${nextHour(hour)} 之间，是${hour}时${minute}分。`,
    });
  });
}

/** 时针偏移辨析：专练「快到整点 / 刚过整点」时时针位置，防止把时针读成下一个数。 */
function hourShiftEntries(difficulty: ChoiceDifficulty, variant: number, seed: number, prefix: string, count: number): ChoiceEntry[] {
  const prompt = variant === 0 ? '钟面上是几时几分？' : '看钟面，现在是几时几分？';
  const pairs: [number, number][] = [
    [8, 55], [7, 5], [10, 55], [3, 5], [6, 55], [4, 5],
    [9, 55], [2, 5], [5, 55], [12, 5],
  ];
  const picked = shuffle(pairs, mulberry32(seed)).slice(0, count);
  return picked.map(([hour, minute]): ChoiceEntry => {
    const face: ClockSpec = { hour, minute, minuteTicks: true };
    const shifted = minute === 55 ? minute - 5 : minute + 5;
    return clockEntry({
      id: `${prefix}hour-shift-${pad2(hour)}${pad2(minute)}`,
      difficulty,
      skill: 'hour-hand-shift',
      prompt,
      answer: formatClockTime(hour, minute),
      wrong: [
        formatClockTime(nextHour(hour), minute),
        formatClockTime(minute / 5, (hour % 12) * 5),
        formatClockTime(hour, shifted),
      ],
      kinds: ['hour-round', 'swap-hands', 'off-by-five'],
      faces: [face],
      explanation: minute === 55
        ? `还没到 ${nextHour(hour)} 时，时针快到 ${nextHour(hour)}、但还在 ${hour} 和 ${nextHour(hour)} 之间，是${hour}时55分。`
        : `刚过 ${hour} 时，时针在 ${hour} 和 ${nextHour(hour)} 之间，是${hour}时5分。`,
    });
  });
}

/** 经过时间：双钟面（出发 / 到达），计算分钟差。 */
function elapsedEntries(difficulty: ChoiceDifficulty, variant: number, seed: number, prefix: string, count: number): ChoiceEntry[] {
  const prompt = variant === 0 ? '经过了多少分钟？' : '从出发到到达，经过了多少分钟？';
  const candidates: { start: ClockSpec; end: ClockSpec; duration: number; wrong: [string, string, string] }[] = [];
  for (let hour = 1; hour <= 10; hour++) {
    for (let startMin = 5; startMin <= 55; startMin += 5) {
      for (let duration = 5; duration <= 55; duration += 5) {
        const total = hour * 60 + startMin + duration;
        const endHour = Math.floor(total / 60);
        const endMin = total % 60;
        if (endHour > 12 || endMin === 0) continue;
        const first = endMin; // 只读结束分针
        const second = duration - 10 >= 5 ? duration - 10 : duration + 10; // 少数一大格
        const third = duration + 10; // 借位算错
        if (new Set([duration, first, second, third]).size !== 4) continue;
        candidates.push({
          start: { hour, minute: startMin, caption: '出发', minuteTicks: false },
          end: { hour: endHour, minute: endMin, caption: '到达', minuteTicks: false },
          duration,
          wrong: [`${first}分钟`, `${second}分钟`, `${third}分钟`],
        });
      }
    }
  }
  const picked = shuffle(candidates, mulberry32(seed)).slice(0, count);
  return picked.map((item): ChoiceEntry => {
    const startText = formatClockTime(item.start.hour, item.start.minute);
    const endText = formatClockTime(item.end.hour, item.end.minute);
    return clockEntry({
      id: `${prefix}elapsed-${pad2(item.start.hour)}${pad2(item.start.minute)}-${pad2(item.end.hour)}${pad2(item.end.minute)}`,
      difficulty,
      skill: 'elapsed',
      prompt,
      answer: `${item.duration}分钟`,
      wrong: item.wrong,
      kinds: ['end-minute-only', 'miss-grid', 'borrow-mistake'],
      faces: [item.start, item.end],
      explanation: `从${startText}到${endText}，经过 ${item.duration} 分钟。`,
    });
  });
}

interface TextFact {
  readonly prompt: string;
  readonly answer: string;
  readonly wrong: readonly [string, string, string];
  readonly kinds: readonly [string, string, string];
  readonly explanation: string;
}

const HAND_FACTS: readonly TextFact[] = [
  { prompt: '钟面上，短针叫什么？', answer: '时针', wrong: ['分针', '秒针', '刻度线'], kinds: ['hand-confuse', 'hand-confuse', 'fact-slip'], explanation: '短而粗的是时针，用来读几时。' },
  { prompt: '钟面上，长针叫什么？', answer: '分针', wrong: ['时针', '秒针', '刻度线'], kinds: ['hand-confuse', 'hand-confuse', 'fact-slip'], explanation: '细而长的是分针，用来读几分。' },
  { prompt: '分针走一大格是多少分钟？', answer: '5分钟', wrong: ['1分钟', '10分钟', '60分钟'], kinds: ['off-by-five', 'off-by-five', 'unit-confuse'], explanation: '分针走一小格是 1 分钟，一大格有 5 小格，就是 5 分钟。' },
  { prompt: '分针走一圈是多少分钟？', answer: '60分钟', wrong: ['30分钟', '12分钟', '5分钟'], kinds: ['half-swap', 'fact-slip', 'off-by-five'], explanation: '分针走一圈是 60 小格，也就是 60 分钟。' },
  { prompt: '时针走一大格是多少小时？', answer: '1小时', wrong: ['5小时', '12小时', '60小时'], kinds: ['off-by-five', 'fact-slip', 'unit-confuse'], explanation: '时针走一大格是 1 小时。' },
  { prompt: '钟面上一共有多少个大格？', answer: '12个', wrong: ['60个', '24个', '10个'], kinds: ['fact-slip', 'fact-slip', 'fact-slip'], explanation: '钟面上有 12 个大格，标着 1 到 12。' },
  { prompt: '钟面上一共有多少个小格？', answer: '60个', wrong: ['12个', '24个', '100个'], kinds: ['fact-slip', 'fact-slip', 'base-100'], explanation: '每个大格有 5 小格，12 个大格一共 60 小格。' },
  { prompt: '分针走一小格是多少分钟？', answer: '1分钟', wrong: ['5分钟', '10分钟', '60分钟'], kinds: ['off-by-five', 'off-by-five', 'unit-confuse'], explanation: '分针走一小格是 1 分钟。' },
  // 年级目录（variant 1）使用后 8 题，与专题包不重复
  { prompt: '一天里，时针转几圈？', answer: '2圈', wrong: ['1圈', '12圈', '24圈'], kinds: ['fact-slip', 'fact-slip', 'fact-slip'], explanation: '一天 24 小时，时针转 2 圈。' },
  { prompt: '时针走一圈是多少小时？', answer: '12小时', wrong: ['24小时', '60小时', '1小时'], kinds: ['fact-slip', 'fact-slip', 'unit-confuse'], explanation: '时针走一圈是 12 小时。' },
  { prompt: '小明上午 8 时上学，钟面短针指着几？', answer: '指着8', wrong: ['指着12', '指着5', '指着4'], kinds: ['hand-confuse', 'swap-hands', 'off-by-five'], explanation: '8 时整，短针（时针）指着 8。' },
  { prompt: '6 时整，钟面上两针在哪里？', answer: '时针指6，分针指12', wrong: ['时针指12，分针指6', '两针都指6', '两针都指12'], kinds: ['swap-hands', 'fact-slip', 'fact-slip'], explanation: '整时时分针总是指着 12，6 时整时针指着 6。' },
  { prompt: '中午 12 时，钟面上两针指着哪里？', answer: '两针都指12', wrong: ['时针指12，分针指6', '两针都指6', '时针指6，分针指12'], kinds: ['fact-slip', 'fact-slip', 'swap-hands'], explanation: '12 时整，时针和分针都指着 12。' },
  { prompt: '9 时整，分针指着几？', answer: '指着12', wrong: ['指着9', '指着3', '指着6'], kinds: ['hand-confuse', 'hand-confuse', 'half-swap'], explanation: '整时时分针都指着 12。' },
  { prompt: '钟面上最细最长、走得最快的是哪根针？', answer: '秒针', wrong: ['时针', '分针', '刻度线'], kinds: ['hand-confuse', 'hand-confuse', 'fact-slip'], explanation: '最细最长、走得最快的是秒针。' },
  { prompt: '过了 1 小时，钟面上的针会怎样？', answer: '时针走一大格', wrong: ['分针走一大格', '时针走一小格', '两针都不动'], kinds: ['hand-confuse', 'off-by-five', 'fact-slip'], explanation: '过 1 小时，时针走一大格，分针正好走一圈。' },
];

/** 文字辨认题（不渲染钟面）：variant 0 用前 8 题，variant 1 用后 8 题。 */
function handIdentifyEntries(difficulty: ChoiceDifficulty, variant: number, prefix: string): ChoiceEntry[] {
  const start = variant === 0 ? 0 : 8;
  return HAND_FACTS.slice(start, start + 8).map((fact, index) => clockEntry({
    id: `${prefix}hand-identify-${index + 1}`,
    difficulty,
    skill: 'hand-identify',
    prompt: fact.prompt,
    answer: fact.answer,
    wrong: fact.wrong,
    kinds: fact.kinds,
    faces: [],
    explanation: fact.explanation,
  }));
}

const MINUTE_SECOND_FACTS: readonly [string, number, number][] = [
  // [题干, 答案秒数, 百进制错答案秒数]
  ['2分 = ?秒', 120, 200],
  ['3分 = ?秒', 180, 300],
  ['4分 = ?秒', 240, 400],
  ['5分 = ?秒', 300, 500],
  ['1分30秒 = ?秒', 90, 130],
  ['2分15秒 = ?秒', 135, 215],
  ['6分 = ?秒', 360, 600],
  ['7分 = ?秒', 420, 700],
  ['8分 = ?秒', 480, 800],
  ['9分 = ?秒', 540, 900],
  ['1分45秒 = ?秒', 105, 145],
  ['3分20秒 = ?秒', 200, 320],
];

/** 时分秒换算（文字题，无钟面）：variant 0 前 6 题，variant 1 后 6 题。 */
function minuteSecondEntries(difficulty: ChoiceDifficulty, variant: number, prefix: string): ChoiceEntry[] {
  const start = variant === 0 ? 0 : 6;
  return MINUTE_SECOND_FACTS.slice(start, start + 6).map(([prompt, answerSec, base100], index) => clockEntry({
    id: `${prefix}minute-second-${index + 1}`,
    difficulty,
    skill: 'minute-second',
    prompt,
    answer: `${answerSec}秒`,
    wrong: [`${base100}秒`, `${answerSec}分`, `${answerSec - 30}秒`],
    kinds: ['base-100', 'unit-confuse', 'miss-multiply'],
    faces: [],
    explanation: `1 分 = 60 秒，${prompt.replace(' = ?秒', '')} = ${answerSec} 秒。`,
  }));
}

const AMPM_FACTS: readonly { prompt: string; hour: number; minute: number; period: '下午' | '晚上' }[] = [
  { prompt: '下午 1 时用 24 时计时法怎么表示？', hour: 1, minute: 0, period: '下午' },
  { prompt: '下午 3 时用 24 时计时法怎么表示？', hour: 3, minute: 0, period: '下午' },
  { prompt: '下午 5 时用 24 时计时法怎么表示？', hour: 5, minute: 0, period: '下午' },
  { prompt: '下午 4 时用 24 时计时法怎么表示？', hour: 4, minute: 0, period: '下午' },
  { prompt: '晚上 7 时用 24 时计时法怎么表示？', hour: 7, minute: 0, period: '晚上' },
  { prompt: '晚上 8 时用 24 时计时法怎么表示？', hour: 8, minute: 0, period: '晚上' },
  { prompt: '下午 2 时用 24 时计时法怎么表示？', hour: 2, minute: 0, period: '下午' },
  { prompt: '下午 6 时用 24 时计时法怎么表示？', hour: 6, minute: 0, period: '下午' },
  { prompt: '晚上 9 时用 24 时计时法怎么表示？', hour: 9, minute: 0, period: '晚上' },
  { prompt: '晚上 10 时用 24 时计时法怎么表示？', hour: 10, minute: 0, period: '晚上' },
  { prompt: '晚上 11 时用 24 时计时法怎么表示？', hour: 11, minute: 0, period: '晚上' },
  { prompt: '下午 4 时 30 分用 24 时计时法怎么表示？', hour: 4, minute: 30, period: '下午' },
];

/** 上午下午与 24 时初步（文字题，无钟面）：variant 0 前 6 题，variant 1 后 6 题。 */
function ampmEntries(difficulty: ChoiceDifficulty, variant: number, prefix: string): ChoiceEntry[] {
  const start = variant === 0 ? 0 : 6;
  return AMPM_FACTS.slice(start, start + 6).map((fact, index) => {
    const answerHour = fact.hour + 12;
    return clockEntry({
      id: `${prefix}ampm-${index + 1}`,
      difficulty,
      skill: 'ampm',
      prompt: fact.prompt,
      answer: formatClockTime(answerHour, fact.minute),
      wrong: [
        formatClockTime(fact.hour, fact.minute),
        formatClockTime(answerHour - 2, fact.minute),
        formatClockTime(answerHour + 1, fact.minute),
      ],
      kinds: ['ampm-forgot', 'hour-round', 'hour-round'],
      faces: [],
      explanation: `${fact.period}的时刻要加 12 时：${fact.hour} + 12 = ${answerHour}，所以是${formatClockTime(answerHour, fact.minute)}。`,
    });
  });
}

/** T06 看时间选钟面（四宫格选项）：题面报时间，四个选项是四个钟面；按档位构造假时针/读大/看反干扰项。 */
function pickClockEntries(difficulty: ChoiceDifficulty, variant: number, seed: number, prefix: string, count: number): ChoiceEntry[] {
  const ask = (timeText: string) =>
    variant === 0 ? `哪个钟面是「${timeText}」？` : `找一找，哪个钟面是「${timeText}」？`;
  const rng = mulberry32(seed);

  if (difficulty === 'basic') {
    const wholePool = HOURS.filter(hour => hour !== 6);
    const halfPool = HOURS.filter(hour => hour !== 5 && hour !== 6);
    const wholeCount = Math.floor(count / 2);
    const halfCount = count - wholeCount;
    const wholes = shuffle(wholePool, rng).slice(0, wholeCount).map((hour): ChoiceEntry => {
      const timeText = formatClockTime(hour, 0);
      const wrongA = formatClockTime(12, hour * 5);
      const wrongB = formatClockTime(hour, 30);
      const wrongC = formatClockTime(nextHour(hour), 0);
      return clockEntry({
        id: `${prefix}pick-clock-${pad2(hour)}00`,
        difficulty,
        skill: 'pick-clock',
        prompt: ask(timeText),
        answer: timeText,
        wrong: [wrongA, wrongB, wrongC],
        kinds: ['swap-hands', 'half-swap', 'hour-round'],
        faces: [],
        optionFaces: {
          [timeText]: { hour, minute: 0 },
          [wrongA]: { hour: 12, minute: hour * 5 },
          [wrongB]: { hour, minute: 30 },
          [wrongC]: { hour: nextHour(hour), minute: 0 },
        },
        explanation: `${timeText}整：长针指着 12，短针正指着 ${hour}。`,
      });
    });
    const halfs = shuffle(halfPool, rng).slice(0, halfCount).map((hour): ChoiceEntry => {
      const timeText = formatClockTime(hour, 30);
      const wrongA = `${timeText}（短针未偏移）`;
      const wrongB = formatClockTime(nextHour(hour), 30);
      const wrongC = formatClockTime(hour, 0);
      return clockEntry({
        id: `${prefix}pick-clock-${pad2(hour)}30`,
        difficulty,
        skill: 'pick-clock',
        prompt: ask(timeText),
        answer: timeText,
        wrong: [wrongA, wrongB, wrongC],
        kinds: ['unshifted-hour', 'hour-round', 'half-swap'],
        faces: [],
        optionFaces: {
          [timeText]: { hour, minute: 30 },
          [wrongA]: { hour, minute: 30, snapHour: true },
          [wrongB]: { hour: nextHour(hour), minute: 30 },
          [wrongC]: { hour, minute: 0 },
        },
        explanation: `${timeText}：长针指着 6，短针要走到 ${hour} 和 ${nextHour(hour)} 正中间，不会停在 ${hour} 上不动。`,
      });
    });
    return [...wholes, ...halfs];
  }

  if (difficulty === 'intermediate') {
    const minutes = [15, 20, 25, 35, 40, 45, 50];
    const minuteOrder = shuffle(minutes.slice(), rng);
    const picked: [number, number][] = [];
    let turn = 0;
    while (picked.length < count) {
      const minute = minuteOrder[turn % minuteOrder.length];
      const hourPool = HOURS.filter(hour => minute !== hour * 5 && minute / 5 !== hour && minute / 5 !== nextHour(hour));
      const hour = shuffle(hourPool, rng)[0];
      if (!picked.some(([h, m]) => h === hour && m === minute)) picked.push([hour, minute]);
      turn++;
    }
    return picked.map(([hour, minute]): ChoiceEntry => {
      const timeText = formatClockTime(hour, minute);
      const wrongA = `${timeText}（短针未偏移）`;
      const wrongB = formatClockTime(nextHour(hour), minute);
      const wrongC = formatClockTime(minute / 5, hour * 5);
      return clockEntry({
        id: `${prefix}pick-clock-${pad2(hour)}${pad2(minute)}`,
        difficulty,
        skill: 'pick-clock',
        prompt: ask(timeText),
        answer: timeText,
        wrong: [wrongA, wrongB, wrongC],
        kinds: ['unshifted-hour', 'hour-round', 'swap-hands'],
        faces: [],
        optionFaces: {
          [timeText]: { hour, minute },
          [wrongA]: { hour, minute, snapHour: true },
          [wrongB]: { hour: nextHour(hour), minute },
          [wrongC]: { hour: minute / 5, minute: hour * 5 },
        },
        explanation: `${timeText}：长针指着 ${minute / 5}（${minute} 分），短针已经过 ${hour}、往 ${nextHour(hour)} 方向走。`,
      });
    });
  }

  const challengeMinutes = [17, 23, 34, 42, 47, 52, 55, 58];
  const pairs: [number, number][] = [];
  for (const hour of HOURS) {
    for (const minute of challengeMinutes) pairs.push([hour, minute]);
  }
  const picked = shuffle(pairs, rng).slice(0, count);
  return picked.map(([hour, minute]): ChoiceEntry => {
    const timeText = formatClockTime(hour, minute);
    const shiftedMin = minute >= 50 ? minute - 5 : minute + 5;
    const wrongA = `${timeText}（短针未偏移）`;
    const wrongB = formatClockTime(nextHour(hour), minute);
    const wrongC = formatClockTime(hour, shiftedMin);
    return clockEntry({
      id: `${prefix}pick-clock-${pad2(hour)}${pad2(minute)}`,
      difficulty,
      skill: 'pick-clock',
      prompt: ask(timeText),
      answer: timeText,
      wrong: [wrongA, wrongB, wrongC],
      kinds: ['unshifted-hour', 'hour-round', 'off-by-five'],
      faces: [],
      optionFaces: {
        [timeText]: { hour, minute, minuteTicks: true },
        [wrongA]: { hour, minute, minuteTicks: true, snapHour: true },
        [wrongB]: { hour: nextHour(hour), minute, minuteTicks: true },
        [wrongC]: { hour, minute: shiftedMin, minuteTicks: true },
      },
      explanation: `${timeText}：长针从 12 起数 ${minute} 小格，短针落在 ${hour} 和 ${nextHour(hour)} 之间。`,
    });
  });
}

/** Q08 三上「时分秒」完整三针读时题：红秒针清晰可读，覆盖五分格与任意秒刻度。 */
const READ_SECOND_SPECS: readonly (readonly [number, number, number])[] = [
  // variant 0（专项包挑战档，6 题）
  [3, 15, 20],
  [8, 25, 45],
  [1, 40, 10],
  [10, 5, 35],
  [6, 12, 30],
  [4, 28, 50],
  // variant 1（三年级上册「时分秒与经过时间」，6 题，与专项包不重复）
  [2, 20, 40],
  [7, 10, 25],
  [9, 35, 15],
  [5, 45, 30],
  [11, 18, 55],
  [1, 32, 45],
];

function readSecondEntries(difficulty: ChoiceDifficulty, variant: number, prefix: string): ChoiceEntry[] {
  const prompt = variant === 0 ? '看三根指针，钟面上是几时几分几秒？' : '连同红秒针一起看，现在是几时几分几秒？';
  const start = variant === 0 ? 0 : 6;
  return READ_SECOND_SPECS.slice(start, start + 6).map(([hour, minute, second]): ChoiceEntry => {
    const face: ClockSpec = { hour, minute, second, minuteTicks: true };
    const answer = formatClockTime(hour, minute, second);
    const secNum = Math.max(1, Math.round(second / 5));
    const wrongSecNum = formatClockTime(hour, minute, secNum);
    const wrongSwap = formatClockTime(hour, second, minute);
    const shiftedSec = second + 5 < 60 ? second + 5 : second - 5;
    const wrongShift = formatClockTime(hour, minute, shiftedSec);
    return clockEntry({
      id: `${prefix}read-second-${pad2(hour)}${pad2(minute)}${pad2(second)}`,
      difficulty,
      skill: 'read-second',
      prompt,
      answer,
      wrong: [wrongSecNum, wrongSwap, wrongShift],
      kinds: ['second-number', 'swap-hands', 'off-by-five'],
      faces: [face],
      explanation: `时针在 ${hour} 和 ${nextHour(hour)} 之间，分针指 ${minute} 分，细红秒针指着 ${second / 5}（${second / 5} × 5 = ${second} 秒），合起来是${answer}。`,
    });
  });
}

export interface ClockBuildOptions {
  readonly variant: number; // 0 专题包，1 年级目录
  readonly seed: number;
  readonly idPrefix: string;
}

/** 按档位生成题池（基础 30 题 / 进阶 30 题 / 挑战 36 题，含 T06 看时间选钟面与 Q08 三上完整秒针读时）。 */
export function buildClockLevel(difficulty: ChoiceDifficulty, opts: ClockBuildOptions): ChoiceEntry[] {
  const { variant, seed, idPrefix } = opts;
  if (difficulty === 'basic') {
    return [
      ...readHourEntries(difficulty, variant, seed + 1, idPrefix, 8),
      ...readHalfEntries(difficulty, variant, seed + 2, idPrefix, 8),
      ...handIdentifyEntries(difficulty, variant, idPrefix),
      ...pickClockEntries(difficulty, variant, seed + 4, idPrefix, 6),
    ];
  }
  if (difficulty === 'intermediate') {
    return [
      ...readFiveEntries(difficulty, variant, seed + 1, idPrefix, 10),
      ...readMinuteEntries(difficulty, variant, seed + 2, idPrefix, 8),
      ...hourShiftEntries(difficulty, variant, seed + 3, idPrefix, 6),
      ...pickClockEntries(difficulty, variant, seed + 4, idPrefix, 6),
    ];
  }
  return [
    ...elapsedEntries(difficulty, variant, seed + 1, idPrefix, 12),
    ...readSecondEntries(difficulty, variant, idPrefix),
    ...minuteSecondEntries(difficulty, variant, idPrefix),
    ...ampmEntries(difficulty, variant, idPrefix),
    ...pickClockEntries(difficulty, variant, seed + 4, idPrefix, 6),
  ];
}

export const CLOCK_PACK: ChoicePack = {
  id: CLOCK_PACK_ID,
  subject: 'math',
  name: '认识钟表',
  grade: '小学',
  unit: '认识钟表与时间计算专项',
  gradeRange: '一～三年级',
  skillId: 'math.clock',
  packGroup: 'special',
  builtin: true,
  questions: [
    ...buildClockLevel('basic', { variant: 0, seed: 7001, idPrefix: 'clock-b-' }),
    ...buildClockLevel('intermediate', { variant: 0, seed: 7002, idPrefix: 'clock-i-' }),
    ...buildClockLevel('challenge', { variant: 0, seed: 7003, idPrefix: 'clock-c-' }),
  ],
};

/** 年级目录三个知识点：复用同一生成器，换种子与题面措辞，各 24 题。 */
export const CLOCK_GRADE_TOPICS = {
  grade1: buildClockLevel('basic', { variant: 1, seed: 8101, idPrefix: 'clock-g1-' }),
  grade2: buildClockLevel('intermediate', { variant: 1, seed: 8201, idPrefix: 'clock-g2-' }),
  grade3: buildClockLevel('challenge', { variant: 1, seed: 8301, idPrefix: 'clock-g3-' }),
} as const;

/**
 * 错因变式：按 skill 换新时间重新生成，干扰项与错因码沿用原题；
 * 文字类（认针/时分秒/24 时）从同 skill 其它题里挑一道不同题干的。
 */
export function buildClockVariant(orig: ChoiceEntry, seed: number): ChoiceEntry | null {
  const clock = orig.clock;
  if (!clock) return null;
  const skill = clock.skill;
  const rng = mulberry32(seed);
  const variantId = `${orig.id}-v`;

  if (skill === 'pick-clock' && clock.optionFaces) {
    const picked = pickClockEntries(orig.difficulty, 0, seed, 'v-', 6).find(entry => entry.answer !== orig.answer);
    return picked ? { ...picked, id: variantId } : null;
  }

  if (clock.faces.length === 0) {
    const seen = new Set<string>([orig.prompt]);
    const pool: ChoiceEntry[] = [];
    for (const entries of [CLOCK_PACK.questions, CLOCK_GRADE_TOPICS.grade1, CLOCK_GRADE_TOPICS.grade2, CLOCK_GRADE_TOPICS.grade3]) {
      for (const entry of entries) {
        if (entry.clock?.skill !== skill) continue;
        if (seen.has(entry.prompt)) continue;
        seen.add(entry.prompt);
        pool.push(entry);
      }
    }
    if (!pool.length) return null;
    const picked = pool[Math.floor(rng() * pool.length)];
    return { ...picked, id: variantId, difficulty: orig.difficulty };
  }

  const origFace = clock.faces[0];
  const differs = (entry: ChoiceEntry): boolean => {
    const face = entry.clock?.faces[0];
    if (!face) return false;
    return face.hour !== origFace.hour || face.minute !== origFace.minute;
  };
  let candidate: ChoiceEntry | undefined;
  if (skill === 'read-hour') {
    candidate = readHourEntries(orig.difficulty, 0, seed, 'v-', 8).find(differs);
  } else if (skill === 'read-half') {
    candidate = readHalfEntries(orig.difficulty, 0, seed, 'v-', 8).find(differs);
  } else if (skill === 'read-five') {
    candidate = readFiveEntries(orig.difficulty, 0, seed, 'v-', 10).find(entry => entry.clock!.faces[0].minute !== origFace.minute);
  } else if (skill === 'read-minute') {
    candidate = readMinuteEntries(orig.difficulty, 0, seed, 'v-', 8).find(entry => entry.clock!.faces[0].minute !== origFace.minute);
  } else if (skill === 'read-second') {
    const allSec = [...readSecondEntries(orig.difficulty, 0, 'v0-'), ...readSecondEntries(orig.difficulty, 1, 'v1-')];
    candidate = shuffle(allSec, rng).find(entry => entry.clock!.faces[0].second !== origFace.second || entry.clock!.faces[0].hour !== origFace.hour);
  } else if (skill === 'hour-hand-shift') {
    candidate = hourShiftEntries(orig.difficulty, 0, seed, 'v-', 6).find(differs);
  } else if (skill === 'elapsed' && clock.faces.length === 2) {
    const [start, end] = clock.faces;
    const duration = (end.hour * 60 + end.minute) - (start.hour * 60 + start.minute);
    const canPlus = start.minute + 10 <= 55 && end.minute + 10 <= 55;
    const canMinus = start.minute - 10 >= 5 && end.minute - 10 >= 5;
    const shift = canPlus ? 10 : canMinus ? -10 : 0;
    if (!shift) {
      candidate = elapsedEntries(orig.difficulty, 0, seed, 'v-', 12).find(differs);
    }
    const nextStart = start.minute + shift;
    const nextEnd = end.minute + shift;
    const first = nextEnd;
    const second = duration - 10 >= 5 ? duration - 10 : duration + 10;
    const third = duration + 10;
    if (shift && new Set([duration, first, second, third]).size === 4) {
      const nextStartFace: ClockSpec = { hour: start.hour, minute: nextStart, caption: '出发', minuteTicks: false };
      const nextEndFace: ClockSpec = { hour: end.hour, minute: nextEnd, caption: '到达', minuteTicks: false };
      candidate = clockEntry({
        id: variantId,
        difficulty: orig.difficulty,
        skill: 'elapsed',
        prompt: orig.prompt,
        answer: `${duration}分钟`,
        wrong: [`${first}分钟`, `${second}分钟`, `${third}分钟`],
        kinds: clock.kinds,
        faces: [nextStartFace, nextEndFace],
        explanation: `从${formatClockTime(start.hour, nextStart)}到${formatClockTime(end.hour, nextEnd)}，经过 ${duration} 分钟。`,
      });
    } else {
      candidate = elapsedEntries(orig.difficulty, 0, seed, 'v-', 12).find(differs);
    }
  }
  if (!candidate) return null;
  return { ...candidate, id: variantId, prompt: orig.prompt };
}