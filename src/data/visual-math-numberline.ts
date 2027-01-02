// Q08 专题 1 · 数轴跳格与数感（72 题：基础 24 / 进阶 24 / 挑战 24）。
// 覆盖：补全缺失刻度、标记点读数、单步/凑十两步加法跳格、看跳格选算式、破十两步减法、百以内数轴与估数落点。
import type { ChoiceDifficulty, ChoiceEntry, ChoicePack, NumberLineVisualSpec } from '../core/types';

export const NUMBER_LINE_PACK_ID = 'builtin-math-number-line';

interface NumberLineItemInput {
  readonly id: string;
  readonly difficulty: ChoiceDifficulty;
  readonly skillId: string;
  readonly prompt: string;
  readonly answer: string;
  readonly distractors: readonly [string, string, string];
  readonly explanation: string;
  readonly visual: NumberLineVisualSpec;
}

function entry(input: NumberLineItemInput): ChoiceEntry {
  return {
    id: input.id,
    difficulty: input.difficulty,
    skillId: input.skillId,
    prompt: input.prompt,
    answer: input.answer,
    distractors: input.distractors,
    explanation: input.explanation,
    visual: input.visual,
  };
}

function uniqueNums(answer: number, candidates: readonly number[], minVal = 0): [string, string, string] {
  const out: string[] = [];
  const seen = new Set<string>([String(answer)]);
  for (let i = 0; i < candidates.length && out.length < 3; i++) {
    const v = candidates[i];
    if (v < minVal) continue;
    const s = String(v);
    if (!seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }
  let offset = 1;
  while (out.length < 3) {
    for (const v of [answer + offset, answer - offset]) {
      if (v >= minVal && !seen.has(String(v)) && out.length < 3) {
        seen.add(String(v));
        out.push(String(v));
      }
    }
    offset += 1;
  }
  return [out[0], out[1], out[2]];
}

function rangeMarks(min: number, max: number, step: number, exclude?: number): number[] {
  const out: number[] = [];
  for (let v = min; v <= max; v += step) {
    if (exclude !== undefined && v === exclude) continue;
    out.push(v);
  }
  return out;
}

function benchMarks(min: number, max: number, by: number, exclude?: number): number[] {
  const out: number[] = [];
  for (let v = min; v <= max; v += by) {
    if (exclude !== undefined && v === exclude) continue;
    out.push(v);
  }
  return out;
}

// ---------- 基础档（24 题）：补全刻度 8 + 标记读数 8 + 单步跳格 8 ----------
const BASIC_MISSING: readonly { min: number; max: number; step: number; hidden: number }[] = [
  { min: 0, max: 10, step: 1, hidden: 4 },
  { min: 0, max: 10, step: 1, hidden: 7 },
  { min: 0, max: 10, step: 1, hidden: 9 },
  { min: 10, max: 20, step: 1, hidden: 13 },
  { min: 10, max: 20, step: 1, hidden: 17 },
  { min: 0, max: 20, step: 2, hidden: 8 },
  { min: 0, max: 20, step: 2, hidden: 14 },
  { min: 0, max: 20, step: 2, hidden: 18 },
];

const BASIC_READ: readonly { min: number; max: number; step: number; marks: readonly number[]; at: number; wrongs: readonly number[] }[] = [
  { min: 0, max: 10, step: 1, marks: [0, 5, 10], at: 3, wrongs: [2, 4, 6] },
  { min: 0, max: 10, step: 1, marks: [0, 5, 10], at: 8, wrongs: [7, 9, 6] },
  { min: 0, max: 20, step: 1, marks: [0, 5, 10, 15, 20], at: 6, wrongs: [5, 7, 4] },
  { min: 0, max: 20, step: 1, marks: [0, 5, 10, 15, 20], at: 12, wrongs: [11, 13, 8] },
  { min: 0, max: 20, step: 1, marks: [0, 5, 10, 15, 20], at: 14, wrongs: [13, 15, 16] },
  { min: 0, max: 20, step: 1, marks: [0, 5, 10, 15, 20], at: 17, wrongs: [16, 18, 13] },
  { min: 0, max: 20, step: 1, marks: [0, 5, 10, 15, 20], at: 19, wrongs: [18, 20, 16] },
  { min: 10, max: 30, step: 2, marks: [10, 20, 30], at: 24, wrongs: [22, 26, 16] },
];

const BASIC_SINGLE_JUMP: readonly { min: number; max: number; from: number; delta: number }[] = [
  { min: 0, max: 12, from: 3, delta: 4 },
  { min: 0, max: 12, from: 5, delta: 4 },
  { min: 0, max: 15, from: 6, delta: 5 },
  { min: 0, max: 15, from: 4, delta: 7 },
  { min: 0, max: 20, from: 12, delta: 5 },
  { min: 0, max: 20, from: 11, delta: 7 },
  { min: 0, max: 15, from: 10, delta: -4 },
  { min: 0, max: 20, from: 14, delta: -5 },
];

// ---------- 进阶档（24 题）：凑十两步加法 10 + 看跳格选算式 8 + 破十两步减法 6 ----------
const INTER_MAKE_TEN: readonly { from: number; k2: number }[] = [
  { from: 8, k2: 3 }, // 8 + 5 = 13
  { from: 9, k2: 4 }, // 9 + 5 = 14
  { from: 7, k2: 3 }, // 7 + 6 = 13
  { from: 8, k2: 5 }, // 8 + 7 = 15
  { from: 6, k2: 2 }, // 6 + 6 = 12
  { from: 9, k2: 6 }, // 9 + 7 = 16
  { from: 7, k2: 4 }, // 7 + 7 = 14
  { from: 8, k2: 6 }, // 8 + 8 = 16
  { from: 9, k2: 8 }, // 9 + 9 = 18
  { from: 6, k2: 5 }, // 6 + 9 = 15
];

const INTER_EQUATION: readonly {
  from: number;
  mid: number;
  to: number;
  wrongs: readonly [string, string, string];
  exp: string;
}[] = [
  {
    from: 7, mid: 10, to: 12,
    wrongs: ['7 + 3 = 10', '7 + 6 = 13', '12 − 5 = 7'],
    exp: '从 7 向右先跳 3 格到 10，再跳 2 格到 12，一共加 5，算式是 7 + 5 = 12。',
  },
  {
    from: 8, mid: 10, to: 12,
    wrongs: ['8 + 2 = 10', '8 + 5 = 13', '12 − 4 = 8'],
    exp: '从 8 向右先跳 2 格到 10，再跳 2 格到 12，一共加 4，算式是 8 + 4 = 12。',
  },
  {
    from: 9, mid: 10, to: 14,
    wrongs: ['9 + 4 = 13', '9 + 6 = 15', '14 − 5 = 9'],
    exp: '从 9 向右先跳 1 格到 10，再跳 4 格到 14，一共加 5，算式是 9 + 5 = 14。',
  },
  {
    from: 6, mid: 10, to: 13,
    wrongs: ['6 + 4 = 10', '6 + 8 = 14', '13 − 7 = 6'],
    exp: '从 6 向右先跳 4 格到 10，再跳 3 格到 13，一共加 7，算式是 6 + 7 = 13。',
  },
  {
    from: 13, mid: 10, to: 8,
    wrongs: ['13 − 3 = 10', '13 − 4 = 9', '8 + 5 = 13'],
    exp: '从 13 向左先跳 3 格到 10，再跳 2 格到 8，一共减 5，算式是 13 − 5 = 8。',
  },
  {
    from: 15, mid: 10, to: 9,
    wrongs: ['15 − 5 = 10', '15 − 7 = 8', '9 + 6 = 15'],
    exp: '从 15 向左先跳 5 格到 10，再跳 1 格到 9，一共减 6，算式是 15 − 6 = 9。',
  },
  {
    from: 14, mid: 10, to: 7,
    wrongs: ['14 − 4 = 10', '14 − 6 = 8', '7 + 7 = 14'],
    exp: '从 14 向左先跳 4 格到 10，再跳 3 格到 7，一共减 7，算式是 14 − 7 = 7。',
  },
  {
    from: 16, mid: 10, to: 8,
    wrongs: ['16 − 6 = 10', '16 − 9 = 7', '8 + 8 = 16'],
    exp: '从 16 向左先跳 6 格到 10，再跳 2 格到 8，一共减 8，算式是 16 − 8 = 8。',
  },
];

const INTER_SUB_JUMP: readonly { from: number; k2: number }[] = [
  { from: 12, k2: 3 }, // 12 - 5 = 7
  { from: 14, k2: 2 }, // 14 - 6 = 8
  { from: 15, k2: 4 }, // 15 - 9 = 6
  { from: 16, k2: 3 }, // 16 - 9 = 7
  { from: 17, k2: 2 }, // 17 - 9 = 8
  { from: 13, k2: 6 }, // 13 - 9 = 4
];

// ---------- 挑战档（24 题）：百以内大步刻度 8 + 百以内跨整十跳格 8 + 估数落点 8 ----------
const CHAL_HUNDRED_MISSING: readonly { min: number; max: number; step: number; hidden: number }[] = [
  { min: 0, max: 50, step: 5, hidden: 35 },
  { min: 50, max: 100, step: 5, hidden: 65 },
  { min: 0, max: 100, step: 10, hidden: 40 },
  { min: 0, max: 100, step: 10, hidden: 80 },
];

const CHAL_HUNDRED_READ: readonly { min: number; max: number; step: number; marks: readonly number[]; at: number; wrongs: readonly number[] }[] = [
  { min: 0, max: 50, step: 5, marks: [0, 10, 20, 30, 40, 50], at: 25, wrongs: [20, 30, 15] },
  { min: 50, max: 100, step: 5, marks: [50, 60, 70, 80, 90, 100], at: 55, wrongs: [52, 65, 60] },
  { min: 0, max: 100, step: 10, marks: [0, 20, 40, 60, 80, 100], at: 70, wrongs: [65, 75, 50] },
  { min: 50, max: 100, step: 5, marks: [50, 60, 70, 80, 90, 100], at: 95, wrongs: [85, 90, 98] },
];

const CHAL_CROSS_TEN: readonly { min: number; max: number; from: number; mid: number; to: number }[] = [
  { min: 20, max: 40, from: 28, mid: 30, to: 37 },
  { min: 40, max: 60, from: 46, mid: 50, to: 58 },
  { min: 50, max: 70, from: 57, mid: 60, to: 66 },
  { min: 60, max: 80, from: 69, mid: 70, to: 79 },
  { min: 20, max: 40, from: 34, mid: 30, to: 25 },
  { min: 40, max: 60, from: 52, mid: 50, to: 43 },
  { min: 60, max: 80, from: 73, mid: 70, to: 64 },
  { min: 70, max: 90, from: 81, mid: 80, to: 72 },
];

const CHAL_ESTIMATE: readonly {
  min: number;
  max: number;
  step: number;
  marks: readonly number[];
  at: number;
  wrongs: readonly [number, number, number];
  exp: string;
}[] = [
  { min: 0, max: 100, step: 25, marks: [0, 50, 100], at: 25, wrongs: [10, 45, 75], exp: '标记点正好在 0 和 50 的正中间，所以是 25。' },
  { min: 0, max: 100, step: 25, marks: [0, 50, 100], at: 75, wrongs: [25, 55, 95], exp: '标记点正好在 50 和 100 的正中间，所以是 75。' },
  { min: 0, max: 100, step: 10, marks: [0, 50, 100], at: 10, wrongs: [30, 45, 60], exp: '标记点靠近 0，离 0 只有 1 大格，最接近 10。' },
  { min: 0, max: 100, step: 10, marks: [0, 50, 100], at: 90, wrongs: [60, 75, 40], exp: '标记点紧靠 100 左侧 1 大格，最接近 90。' },
  { min: 0, max: 100, step: 10, marks: [0, 50, 100], at: 40, wrongs: [15, 60, 85], exp: '标记点在 50 左边一点，离 50 差 1 大格，是 40。' },
  { min: 0, max: 100, step: 10, marks: [0, 50, 100], at: 60, wrongs: [35, 85, 95], exp: '标记点在 50 右边 1 大格，是 60。' },
  { min: 0, max: 50, step: 5, marks: [0, 25, 50], at: 15, wrongs: [5, 30, 45], exp: '标记点在 0 到 25 偏右位置，离 25 差 10，是 15。' },
  { min: 0, max: 50, step: 5, marks: [0, 25, 50], at: 40, wrongs: [15, 25, 50], exp: '标记点在 25 和 50 之间且更靠近 50，是 40。' },
];

function buildQuestions(): ChoiceEntry[] {
  const out: ChoiceEntry[] = [];
  let seq = 1;
  const nextId = (): string => {
    const s = seq < 10 ? `0${seq}` : String(seq);
    seq += 1;
    return `vm-nl-${s}`;
  };

  // 基础 1-8：补全缺失刻度
  for (let i = 0; i < BASIC_MISSING.length; i++) {
    const m = BASIC_MISSING[i];
    out.push(entry({
      id: nextId(),
      difficulty: 'basic',
      skillId: 'math.number-line.missing',
      prompt: '数轴上问号处应该填哪个数？',
      answer: String(m.hidden),
      distractors: uniqueNums(m.hidden, [m.hidden - m.step, m.hidden + m.step, m.hidden + m.step * 2]),
      explanation: `数轴每格增加 ${m.step}，${m.hidden - m.step} 往右 1 格就是 ${m.hidden}。`,
      visual: {
        kind: 'number-line',
        min: m.min,
        max: m.max,
        step: m.step,
        marks: rangeMarks(m.min, m.max, m.step, m.hidden),
        hiddenValue: m.hidden,
      },
    }));
  }

  // 基础 9-16：标记点读数
  for (let i = 0; i < BASIC_READ.length; i++) {
    const r = BASIC_READ[i];
    out.push(entry({
      id: nextId(),
      difficulty: 'basic',
      skillId: 'math.number-line.read',
      prompt: '数轴上红点指着哪个数？',
      answer: String(r.at),
      distractors: uniqueNums(r.at, r.wrongs),
      explanation: `每 1 小格代表 ${r.step}，从最近的标注刻度数过去，红点落在 ${r.at}。`,
      visual: {
        kind: 'number-line',
        min: r.min,
        max: r.max,
        step: r.step,
        marks: r.marks,
        markerAt: r.at,
      },
    }));
  }

  // 基础 17-24：单步跳格求落点
  for (let i = 0; i < BASIC_SINGLE_JUMP.length; i++) {
    const j = BASIC_SINGLE_JUMP[i];
    const to = j.from + j.delta;
    const isAdd = j.delta > 0;
    const label = isAdd ? `+${j.delta}` : `−${-j.delta}`;
    const marks = benchMarks(j.min, j.max, 5, to);
    if (marks.indexOf(j.from) === -1) marks.push(j.from);
    marks.sort((a, b) => a - b);
    out.push(entry({
      id: nextId(),
      difficulty: 'basic',
      skillId: 'math.number-line.jump-single',
      prompt: '跟着数轴跳一跳，最后落到哪个数？',
      answer: String(to),
      distractors: uniqueNums(to, [to - 1, to + 1, isAdd ? Math.max(0, j.from - j.delta) : j.from - j.delta]),
      explanation: isAdd
        ? `从 ${j.from} 向右跳 ${j.delta} 格，${j.from} + ${j.delta} = ${to}。`
        : `从 ${j.from} 向左跳 ${-j.delta} 格，${j.from} − ${-j.delta} = ${to}。`,
      visual: {
        kind: 'number-line',
        min: j.min,
        max: j.max,
        step: 1,
        marks,
        jumps: [{ from: j.from, to, label }],
      },
    }));
  }

  // 进阶 25-34：凑十两步跳格加法
  for (let i = 0; i < INTER_MAKE_TEN.length; i++) {
    const t = INTER_MAKE_TEN[i];
    const k1 = 10 - t.from;
    const to = 10 + t.k2;
    const marks = [0, 5, 10, 15, 20].filter((v) => v !== to);
    if (marks.indexOf(t.from) === -1) marks.push(t.from);
    marks.sort((a, b) => a - b);
    out.push(entry({
      id: nextId(),
      difficulty: 'intermediate',
      skillId: 'math.number-line.make-ten',
      prompt: '看凑十跳格，最后落到哪个数？',
      answer: String(to),
      distractors: uniqueNums(to, [to - 1, to + 1, 10 + k1, to + 2]),
      explanation: `先从 ${t.from} 跳 +${k1} 凑成 10，再跳 +${t.k2}，落到 ${to}。`,
      visual: {
        kind: 'number-line',
        min: 0,
        max: 20,
        step: 1,
        marks,
        jumps: [
          { from: t.from, to: 10, label: `+${k1}` },
          { from: 10, to, label: `+${t.k2}` },
        ],
        caption: '凑十法跳格',
      },
    }));
  }

  // 进阶 35-42：看跳格选算式
  for (let i = 0; i < INTER_EQUATION.length; i++) {
    const eq = INTER_EQUATION[i];
    const totalDelta = eq.to - eq.from;
    const isAdd = totalDelta > 0;
    const d1 = eq.mid - eq.from;
    const d2 = eq.to - eq.mid;
    const answer = isAdd ? `${eq.from} + ${totalDelta} = ${eq.to}` : `${eq.from} − ${-totalDelta} = ${eq.to}`;
    const marks = [0, 10, 20];
    if (marks.indexOf(eq.from) === -1) marks.push(eq.from);
    if (marks.indexOf(eq.to) === -1) marks.push(eq.to);
    marks.sort((a, b) => a - b);
    out.push(entry({
      id: nextId(),
      difficulty: 'intermediate',
      skillId: 'math.number-line.equation',
      prompt: '图中两步跳格合起来表示哪道算式？',
      answer,
      distractors: eq.wrongs,
      explanation: eq.exp,
      visual: {
        kind: 'number-line',
        min: 0,
        max: 20,
        step: 1,
        marks,
        jumps: [
          { from: eq.from, to: eq.mid, label: d1 > 0 ? `+${d1}` : `−${-d1}` },
          { from: eq.mid, to: eq.to, label: d2 > 0 ? `+${d2}` : `−${-d2}` },
        ],
      },
    }));
  }

  // 进阶 43-48：两步跳格破十减法
  for (let i = 0; i < INTER_SUB_JUMP.length; i++) {
    const s = INTER_SUB_JUMP[i];
    const k1 = s.from - 10;
    const to = 10 - s.k2;
    const marks = [0, 5, 10, 15, 20].filter((v) => v !== to);
    if (marks.indexOf(s.from) === -1) marks.push(s.from);
    marks.sort((a, b) => a - b);
    out.push(entry({
      id: nextId(),
      difficulty: 'intermediate',
      skillId: 'math.number-line.sub-jump',
      prompt: '看数轴向左跳两步，最后停在几？',
      answer: String(to),
      distractors: uniqueNums(to, [to + 1, to - 1, 10 - k1, s.from - k1]),
      explanation: `先从 ${s.from} 退 ${k1} 格到 10，再退 ${s.k2} 格，停在 ${to}。`,
      visual: {
        kind: 'number-line',
        min: 0,
        max: 20,
        step: 1,
        marks,
        jumps: [
          { from: s.from, to: 10, label: `−${k1}` },
          { from: 10, to, label: `−${s.k2}` },
        ],
        caption: '破十法退格',
      },
    }));
  }

  // 挑战 49-52：百以内大步数轴补全
  for (let i = 0; i < CHAL_HUNDRED_MISSING.length; i++) {
    const m = CHAL_HUNDRED_MISSING[i];
    out.push(entry({
      id: nextId(),
      difficulty: 'challenge',
      skillId: 'math.number-line.hundred',
      prompt: '百以内数轴上，问号处是哪个数？',
      answer: String(m.hidden),
      distractors: uniqueNums(m.hidden, [m.hidden - m.step, m.hidden + m.step, m.hidden + m.step * 2]),
      explanation: `每相邻两格相差 ${m.step}，${m.hidden - m.step} 加 ${m.step} 得到 ${m.hidden}。`,
      visual: {
        kind: 'number-line',
        min: m.min,
        max: m.max,
        step: m.step,
        marks: rangeMarks(m.min, m.max, m.step, m.hidden),
        hiddenValue: m.hidden,
      },
    }));
  }

  // 挑战 53-56：百以内大步数轴红点读数
  for (let i = 0; i < CHAL_HUNDRED_READ.length; i++) {
    const r = CHAL_HUNDRED_READ[i];
    out.push(entry({
      id: nextId(),
      difficulty: 'challenge',
      skillId: 'math.number-line.hundred',
      prompt: '看大数轴刻度，红点表示哪个数？',
      answer: String(r.at),
      distractors: uniqueNums(r.at, r.wrongs),
      explanation: `每 1 小格表示 ${r.step}，红点位于相邻整十正中，是 ${r.at}。`,
      visual: {
        kind: 'number-line',
        min: r.min,
        max: r.max,
        step: r.step,
        marks: r.marks,
        markerAt: r.at,
      },
    }));
  }

  // 挑战 57-64：百以内跨整十两步加减跳格
  for (let i = 0; i < CHAL_CROSS_TEN.length; i++) {
    const c = CHAL_CROSS_TEN[i];
    const d1 = c.mid - c.from;
    const d2 = c.to - c.mid;
    const isAdd = d1 > 0;
    const marks = [c.min, c.mid, c.max].filter((v) => v !== c.to);
    if (marks.indexOf(c.from) === -1) marks.push(c.from);
    marks.sort((a, b) => a - b);
    out.push(entry({
      id: nextId(),
      difficulty: 'challenge',
      skillId: 'math.number-line.cross-ten',
      prompt: '看跨整十两步跳格，落点是哪个数？',
      answer: String(c.to),
      distractors: uniqueNums(c.to, [c.to - 1, c.to + 1, isAdd ? c.to - 10 : c.to + 10]),
      explanation: isAdd
        ? `先从 ${c.from} 跳 +${d1} 到整十 ${c.mid}，再跳 +${d2} 到 ${c.to}。`
        : `先从 ${c.from} 退 ${-d1} 到整十 ${c.mid}，再退 ${-d2} 到 ${c.to}。`,
      visual: {
        kind: 'number-line',
        min: c.min,
        max: c.max,
        step: 1,
        marks,
        jumps: [
          { from: c.from, to: c.mid, label: isAdd ? `+${d1}` : `−${-d1}` },
          { from: c.mid, to: c.to, label: isAdd ? `+${d2}` : `−${-d2}` },
        ],
      },
    }));
  }

  // 挑战 65-72：估数落点判断
  for (let i = 0; i < CHAL_ESTIMATE.length; i++) {
    const e = CHAL_ESTIMATE[i];
    out.push(entry({
      id: nextId(),
      difficulty: 'challenge',
      skillId: 'math.number-line.estimate',
      prompt: '估一估，红点在数轴上最接近哪个数？',
      answer: String(e.at),
      distractors: uniqueNums(e.at, e.wrongs),
      explanation: e.exp,
      visual: {
        kind: 'number-line',
        min: e.min,
        max: e.max,
        step: e.step,
        marks: e.marks,
        markerAt: e.at,
      },
    }));
  }

  return out;
}

export const NUMBER_LINE_PACK: ChoicePack = {
  id: NUMBER_LINE_PACK_ID,
  subject: 'math',
  name: '数轴与数感',
  grade: '小学',
  gradeRange: '一～二年级',
  skillId: 'math.number-line',
  unit: '数轴跳格与数感',
  packGroup: 'special',
  builtin: true,
  questions: buildQuestions(),
};
