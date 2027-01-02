// Q08 专题 2 · 分数切片与网格图形（72 题：基础 24 / 进阶 24 / 挑战 24）。
// 覆盖：圆形/长条等分认分数、等值分数化简、空白部分化简、方格数面积 vs 数周长辨析、凹凸组合图形周长、立体小正方体叠高数体积。
import {
  computeCubesVolume,
  computeGridArea,
  computeGridPerimeter,
  formatReducedFraction,
} from '../core/questions/visual-math-verify';
import type { ChoiceDifficulty, ChoiceEntry, ChoicePack, FractionGridVisualSpec } from '../core/types';

export const FRACTION_GRID_PACK_ID = 'builtin-math-fraction-grid';

function rectCells(r0: number, c0: number, h: number, w: number): [number, number][] {
  const out: [number, number][] = [];
  for (let r = r0; r < r0 + h; r++) {
    for (let c = c0; c < c0 + w; c++) out.push([r, c]);
  }
  return out;
}

function uniqueStrings(answer: string, candidates: readonly string[], fallbacks: readonly string[]): [string, string, string] {
  const out: string[] = [];
  const seen = new Set<string>([answer]);
  for (let i = 0; i < candidates.length && out.length < 3; i++) {
    const s = candidates[i];
    if (s && !seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }
  for (let i = 0; i < fallbacks.length && out.length < 3; i++) {
    const s = fallbacks[i];
    if (s && !seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }
  return [out[0], out[1], out[2]];
}

function uniqueUnitNums(answer: number, unit: string, candidates: readonly number[]): [string, string, string] {
  const out: string[] = [];
  const seen = new Set<number>([answer]);
  for (let i = 0; i < candidates.length && out.length < 3; i++) {
    const v = candidates[i];
    if (v > 0 && !seen.has(v)) {
      seen.add(v);
      out.push(`${v}${unit}`);
    }
  }
  let d = 1;
  while (out.length < 3) {
    for (const v of [answer + d, answer - d]) {
      if (v > 0 && !seen.has(v) && out.length < 3) {
        seen.add(v);
        out.push(`${v}${unit}`);
      }
    }
    d += 1;
  }
  return [out[0], out[1], out[2]];
}

// 圆形等分认分数（基础 10 题，均为最简分数）
const BASIC_CIRCLES: readonly { shaded: number; total: number }[] = [
  { shaded: 1, total: 2 },
  { shaded: 1, total: 3 },
  { shaded: 2, total: 3 },
  { shaded: 1, total: 4 },
  { shaded: 3, total: 4 },
  { shaded: 1, total: 5 },
  { shaded: 2, total: 5 },
  { shaded: 3, total: 5 },
  { shaded: 5, total: 6 },
  { shaded: 3, total: 8 },
];

// 长条等分认分数（基础 8 题，均为最简分数）
const BASIC_BARS: readonly { shaded: number; total: number; rows?: number; cols?: number }[] = [
  { shaded: 1, total: 3 },
  { shaded: 2, total: 3 },
  { shaded: 1, total: 4 },
  { shaded: 3, total: 4 },
  { shaded: 4, total: 5 },
  { shaded: 5, total: 8, rows: 2, cols: 4 },
  { shaded: 3, total: 7 },
  { shaded: 7, total: 10, rows: 2, cols: 5 },
];

// 单位方格数面积（基础 6 题）
const BASIC_AREA_GRIDS: readonly { rows: number; cols: number; cells: readonly (readonly [number, number])[]; name: string }[] = [
  { rows: 4, cols: 5, cells: rectCells(1, 1, 2, 2), name: '2×2 正方形' },
  { rows: 4, cols: 5, cells: rectCells(1, 1, 2, 3), name: '2×3 长方形' },
  { rows: 4, cols: 6, cells: rectCells(1, 1, 2, 4), name: '2×4 长方形' },
  { rows: 5, cols: 5, cells: rectCells(1, 1, 3, 3), name: '3×3 正方形' },
  { rows: 5, cols: 6, cells: rectCells(1, 1, 2, 5), name: '2×5 长方形' },
  { rows: 5, cols: 6, cells: rectCells(1, 1, 3, 4), name: '3×4 长方形' },
];

// 进阶：等值分数化简（8 题）
const INTER_EQUIV: readonly { shape: 'circle' | 'bar'; shaded: number; total: number; rows?: number; cols?: number }[] = [
  { shape: 'circle', shaded: 2, total: 4 },
  { shape: 'circle', shaded: 4, total: 6 },
  { shape: 'circle', shaded: 2, total: 6 },
  { shape: 'circle', shaded: 6, total: 8 },
  { shape: 'bar', shaded: 2, total: 8, rows: 2, cols: 4 },
  { shape: 'bar', shaded: 4, total: 10, rows: 2, cols: 5 },
  { shape: 'bar', shaded: 6, total: 10, rows: 2, cols: 5 },
  { shape: 'bar', shaded: 3, total: 9, rows: 3, cols: 3 },
];

// 进阶：网格数周长（8 题：4 规则 + 4 L 形）
const INTER_PERIM_GRIDS: readonly { rows: number; cols: number; cells: readonly (readonly [number, number])[] }[] = [
  { rows: 4, cols: 5, cells: rectCells(1, 1, 1, 3) }, // 面积 3，周长 8
  { rows: 4, cols: 5, cells: rectCells(1, 1, 2, 2) }, // 面积 4，周长 8
  { rows: 4, cols: 6, cells: rectCells(1, 1, 2, 3) }, // 面积 6，周长 10
  { rows: 5, cols: 6, cells: rectCells(1, 1, 3, 4) }, // 面积 12，周长 14
  { rows: 4, cols: 5, cells: [[1, 1], [2, 1], [2, 2]] }, // 小 L：面积 3，周长 8
  { rows: 4, cols: 5, cells: [[1, 1], [2, 1], [3, 1], [3, 2]] }, // 长 L：面积 4，周长 10
  { rows: 5, cols: 5, cells: [[1, 1], [2, 1], [3, 1], [3, 2], [3, 3]] }, // 大 L：面积 5，周长 12
  { rows: 5, cols: 5, cells: [[1, 1], [1, 2], [2, 1], [3, 1], [3, 2], [3, 3]] }, // 折角：面积 6，周长 14
];

// 进阶：不规则图形面积 vs 周长辨析（8 题：4 面积 + 4 周长）
const INTER_MIXED_GRIDS: readonly {
  mode: 'area' | 'perimeter';
  rows: number;
  cols: number;
  cells: readonly (readonly [number, number])[];
}[] = [
  { mode: 'area', rows: 4, cols: 5, cells: [[1, 1], [1, 2], [1, 3], [2, 2]] }, // T 形：面积 4，周长 10
  { mode: 'area', rows: 5, cols: 5, cells: [[1, 1], [2, 1], [2, 2], [3, 2], [3, 3]] }, // 阶梯：面积 5，周长 12
  { mode: 'area', rows: 5, cols: 5, cells: [[1, 1], [1, 2], [2, 1], [2, 2], [2, 3], [3, 2]] }, // 异形：面积 6，周长 12
  { mode: 'area', rows: 5, cols: 6, cells: [[1, 1], [1, 2], [1, 3], [2, 1], [2, 3], [3, 1], [3, 3]] }, // 门形：面积 7，周长 16
  { mode: 'perimeter', rows: 4, cols: 5, cells: [[1, 1], [1, 2], [1, 3], [2, 2]] }, // T 形周长 10
  { mode: 'perimeter', rows: 5, cols: 5, cells: [[1, 1], [2, 1], [2, 2], [3, 2], [3, 3]] }, // 阶梯周长 12
  { mode: 'perimeter', rows: 5, cols: 5, cells: [[1, 2], [2, 1], [2, 2], [2, 3], [3, 2]] }, // 十字周长 12
  { mode: 'perimeter', rows: 5, cols: 6, cells: [[1, 1], [1, 2], [2, 2], [2, 3], [2, 4]] }, // 拐弯周长 12
];

// 挑战：进阶等值分数（4 涂色化简 + 4 空白部分化简）
const CHAL_FRAC_ADV: readonly {
  shape: 'circle' | 'bar';
  shaded: number;
  total: number;
  rows?: number;
  cols?: number;
  askUnshaded: boolean;
}[] = [
  { shape: 'bar', shaded: 8, total: 12, rows: 2, cols: 6, askUnshaded: false }, // 2/3
  { shape: 'bar', shaded: 9, total: 12, rows: 3, cols: 4, askUnshaded: false }, // 3/4
  { shape: 'circle', shaded: 4, total: 12, askUnshaded: false }, // 1/3
  { shape: 'circle', shaded: 10, total: 12, askUnshaded: false }, // 5/6
  { shape: 'bar', shaded: 3, total: 12, rows: 3, cols: 4, askUnshaded: true }, // 空白 9/12 = 3/4
  { shape: 'bar', shaded: 4, total: 12, rows: 2, cols: 6, askUnshaded: true }, // 空白 8/12 = 2/3
  { shape: 'bar', shaded: 6, total: 10, rows: 2, cols: 5, askUnshaded: true }, // 空白 4/10 = 2/5
  { shape: 'circle', shaded: 2, total: 8, askUnshaded: true }, // 空白 6/8 = 3/4
];

// 挑战：凹凸组合图形周长（6 题）
const CHAL_CONCAVE_PERIM: readonly {
  rows: number;
  cols: number;
  cells: readonly (readonly [number, number])[];
  boxPerim: number;
}[] = [
  // U 形（3×3 挖去上中 2 格）：外框周长 12，实际周长 16
  { rows: 5, cols: 5, cells: [[1, 1], [2, 1], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3]], boxPerim: 12 },
  // 宽 U 形（3×4 挖去上中 4 格）：外框周长 14，实际周长 18
  { rows: 5, cols: 6, cells: [[1, 1], [2, 1], [3, 1], [3, 2], [3, 3], [3, 4], [2, 4], [1, 4]], boxPerim: 14 },
  // H 形：面积 7，外框 3×3 周长 12，实际周长 16
  { rows: 5, cols: 5, cells: [[1, 1], [2, 1], [3, 1], [2, 2], [1, 3], [2, 3], [3, 3]], boxPerim: 12 },
  // C 形（4×3 挖去右侧 2 格）：面积 10，外框周长 14，实际周长 18
  { rows: 6, cols: 5, cells: [[1, 1], [1, 2], [1, 3], [2, 1], [3, 1], [4, 1], [4, 2], [4, 3]], boxPerim: 14 },
  // 凸字形（3×5 中间上凸）：面积 7，周长 14
  { rows: 5, cols: 7, cells: [[1, 3], [2, 2], [2, 3], [2, 4], [3, 1], [3, 2], [3, 3], [3, 4], [3, 5]], boxPerim: 16 },
  // 双向缺口工字形：面积 8，实际周长 18
  { rows: 5, cols: 6, cells: [[1, 1], [1, 2], [1, 3], [2, 2], [3, 2], [4, 1], [4, 2], [4, 3]], boxPerim: 14 },
];

// 挑战：立体小正方体叠高数体积（10 题，全部满足后高前低单调可见性，隐藏方块仅限上方方块的正下方支撑）
const CHAL_CUBES: readonly { heights: readonly (readonly number[])[]; hiddenCount: number }[] = [
  { heights: [[2, 1], [1, 0]], hiddenCount: 1 }, // 4 个
  { heights: [[2, 1], [1, 1]], hiddenCount: 1 }, // 5 个
  { heights: [[2, 2], [1, 1]], hiddenCount: 2 }, // 6 个
  { heights: [[3, 1], [2, 1]], hiddenCount: 3 }, // 7 个
  { heights: [[2, 2], [2, 2]], hiddenCount: 4 }, // 8 个（2×2×2 大正方体）
  { heights: [[3, 2, 1], [2, 1, 0]], hiddenCount: 4 }, // 9 个
  { heights: [[3, 2, 1], [2, 1, 1]], hiddenCount: 4 }, // 10 个
  { heights: [[3, 2, 2], [2, 1, 1]], hiddenCount: 5 }, // 11 个
  { heights: [[3, 3, 2], [2, 1, 1]], hiddenCount: 6 }, // 12 个
  { heights: [[3, 3, 2], [2, 2, 1]], hiddenCount: 7 }, // 13 个
];

function buildQuestions(): ChoiceEntry[] {
  const out: ChoiceEntry[] = [];
  let seq = 1;
  const nextId = (): string => {
    const s = seq < 10 ? `0${seq}` : String(seq);
    seq += 1;
    return `vm-fg-${s}`;
  };

  // 基础 1-10：圆形等分认分数
  for (let i = 0; i < BASIC_CIRCLES.length; i++) {
    const c = BASIC_CIRCLES[i];
    const ans = `${c.shaded}/${c.total}`;
    const unshaded = c.total - c.shaded;
    const distractors = uniqueStrings(
      ans,
      [
        `${unshaded}/${c.total}`,
        `${c.shaded}/${unshaded}`,
        `${Math.min(c.total - 1, c.shaded + 1)}/${c.total}`,
        `${Math.max(1, c.shaded - 1)}/${c.total}`,
        `${c.shaded}/${c.total + 1}`,
      ],
      ['1/2', '1/3', '1/4', '2/5', '3/8'],
    );
    out.push({
      id: nextId(),
      difficulty: 'basic',
      skillId: 'math.fraction-grid.circle',
      prompt: '图中涂色部分占整个圆的几分之几？',
      answer: ans,
      distractors,
      explanation: `圆被平均分成 ${c.total} 份，涂色占 ${c.shaded} 份，用分数表示是 ${ans}。`,
      visual: {
        kind: 'fraction-grid',
        shape: 'circle',
        total: c.total,
        shaded: c.shaded,
      },
    });
  }

  // 基础 11-18：长条等分认分数
  for (let i = 0; i < BASIC_BARS.length; i++) {
    const b = BASIC_BARS[i];
    const ans = `${b.shaded}/${b.total}`;
    const unshaded = b.total - b.shaded;
    const distractors = uniqueStrings(
      ans,
      [
        `${unshaded}/${b.total}`,
        `${b.shaded}/${unshaded}`,
        `${Math.min(b.total - 1, b.shaded + 1)}/${b.total}`,
        `${Math.max(1, b.shaded - 1)}/${b.total}`,
        `${b.shaded}/${b.total + 1}`,
      ],
      ['1/2', '1/4', '2/5', '3/7', '5/8'],
    );
    const visual: FractionGridVisualSpec = {
      kind: 'fraction-grid',
      shape: 'bar',
      total: b.total,
      shaded: b.shaded,
      ...(b.rows ? { rows: b.rows, cols: b.cols } : {}),
    };
    out.push({
      id: nextId(),
      difficulty: 'basic',
      skillId: 'math.fraction-grid.bar',
      prompt: '长条中涂色部分占整体的几分之几？',
      answer: ans,
      distractors,
      explanation: `长条平均分成 ${b.total} 格，涂色有 ${b.shaded} 格，所以是 ${ans}。`,
      visual,
    });
  }

  // 基础 19-24：规则单位方格数面积
  for (let i = 0; i < BASIC_AREA_GRIDS.length; i++) {
    const g = BASIC_AREA_GRIDS[i];
    const area = computeGridArea(g.cells);
    const perim = computeGridPerimeter(g.cells);
    out.push({
      id: nextId(),
      difficulty: 'basic',
      skillId: 'math.fraction-grid.area',
      prompt: '每小格边长 1 厘米，涂色面积是多少？',
      answer: `${area}平方厘米`,
      distractors: uniqueUnitNums(area, '平方厘米', [perim, area - 1, area + 1, area + 2]),
      explanation: `涂色部分是 ${g.name}，共占 ${area} 个小方格，面积是 ${area} 平方厘米。`,
      visual: {
        kind: 'fraction-grid',
        shape: 'grid',
        total: g.rows * g.cols,
        shaded: area,
        rows: g.rows,
        cols: g.cols,
        cells: g.cells,
        highlightPerimeter: false,
      },
    });
  }

  // 进阶 25-32：等值分数化简
  for (let i = 0; i < INTER_EQUIV.length; i++) {
    const eq = INTER_EQUIV[i];
    const ans = formatReducedFraction(eq.shaded, eq.total);
    const unshadedReduced = formatReducedFraction(eq.total - eq.shaded, eq.total);
    const distractors = uniqueStrings(
      ans,
      [unshadedReduced, '1/2', '1/3', '1/4', '2/3', '3/4', '2/5', '3/5'],
      ['1/5', '1/6', '4/5'],
    );
    const visual: FractionGridVisualSpec = {
      kind: 'fraction-grid',
      shape: eq.shape,
      total: eq.total,
      shaded: eq.shaded,
      ...(eq.rows ? { rows: eq.rows, cols: eq.cols } : {}),
    };
    out.push({
      id: nextId(),
      difficulty: 'intermediate',
      skillId: 'math.fraction-grid.equivalent',
      prompt: '与图中涂色部分相等的最简分数是？',
      answer: ans,
      distractors,
      explanation: `涂色占 ${eq.shaded}/${eq.total}，分子分母同时约分后等于 ${ans}。`,
      visual,
    });
  }

  // 进阶 33-40：规则与 L 形网格数周长
  for (let i = 0; i < INTER_PERIM_GRIDS.length; i++) {
    const g = INTER_PERIM_GRIDS[i];
    const area = computeGridArea(g.cells);
    const perim = computeGridPerimeter(g.cells);
    out.push({
      id: nextId(),
      difficulty: 'intermediate',
      skillId: 'math.fraction-grid.perimeter',
      prompt: '每小格边长 1 厘米，涂色图形的周长是多少？',
      answer: `${perim}厘米`,
      distractors: uniqueUnitNums(perim, '厘米', [area, perim - 2, perim + 2, perim - 1]),
      explanation: `沿着高亮外圈数一圈边长，共有 ${perim} 段 1 厘米边，周长是 ${perim} 厘米（注意面积是 ${area}）。`,
      visual: {
        kind: 'fraction-grid',
        shape: 'grid',
        total: g.rows * g.cols,
        shaded: area,
        rows: g.rows,
        cols: g.cols,
        cells: g.cells,
        highlightPerimeter: true,
      },
    });
  }

  // 进阶 41-48：不规则图形面积 vs 周长辨析
  for (let i = 0; i < INTER_MIXED_GRIDS.length; i++) {
    const g = INTER_MIXED_GRIDS[i];
    const area = computeGridArea(g.cells);
    const perim = computeGridPerimeter(g.cells);
    const isPerim = g.mode === 'perimeter';
    out.push({
      id: nextId(),
      difficulty: 'intermediate',
      skillId: isPerim ? 'math.fraction-grid.perimeter' : 'math.fraction-grid.area',
      prompt: isPerim
        ? '每小格边长 1 厘米，不规则图形的周长是？'
        : '每小格边长 1 厘米，不规则图形的面积是？',
      answer: isPerim ? `${perim}厘米` : `${area}平方厘米`,
      distractors: isPerim
        ? uniqueUnitNums(perim, '厘米', [area, perim - 2, perim + 2, perim - 1])
        : uniqueUnitNums(area, '平方厘米', [perim, area - 1, area + 1, area + 2]),
      explanation: isPerim
        ? `求周长只数最外圈的边，共 ${perim} 厘米；里面的格子数 ${area} 是面积。`
        : `求面积数涂色格子总数，共 ${area} 格，即 ${area} 平方厘米；外圈周长才是 ${perim} 厘米。`,
      visual: {
        kind: 'fraction-grid',
        shape: 'grid',
        total: g.rows * g.cols,
        shaded: area,
        rows: g.rows,
        cols: g.cols,
        cells: g.cells,
        highlightPerimeter: isPerim,
      },
    });
  }

  // 挑战 49-56：进阶等值分数与空白部分化简
  for (let i = 0; i < CHAL_FRAC_ADV.length; i++) {
    const f = CHAL_FRAC_ADV[i];
    const targetNum = f.askUnshaded ? f.total - f.shaded : f.shaded;
    const otherNum = f.askUnshaded ? f.shaded : f.total - f.shaded;
    const ans = formatReducedFraction(targetNum, f.total);
    const otherAns = formatReducedFraction(otherNum, f.total);
    const distractors = uniqueStrings(
      ans,
      [otherAns, '1/2', '1/3', '1/4', '2/3', '3/4', '2/5', '5/6'],
      ['1/6', '3/5', '4/5'],
    );
    const visual: FractionGridVisualSpec = {
      kind: 'fraction-grid',
      shape: f.shape,
      total: f.total,
      shaded: f.shaded,
      ...(f.rows ? { rows: f.rows, cols: f.cols } : {}),
    };
    out.push({
      id: nextId(),
      difficulty: 'challenge',
      skillId: 'math.fraction-grid.equivalent',
      prompt: f.askUnshaded ? '图中空白部分化简后等于哪个分数？' : '图中涂色部分化简后等于哪个分数？',
      answer: ans,
      distractors,
      explanation: f.askUnshaded
        ? `共 ${f.total} 份，涂色 ${f.shaded} 份，空白有 ${targetNum} 份，${targetNum}/${f.total} 约分后是 ${ans}。`
        : `共 ${f.total} 份，涂色 ${f.shaded} 份，${f.shaded}/${f.total} 分子分母约分后等于 ${ans}。`,
      visual,
    });
  }

  // 挑战 57-62：凹凸组合图形周长
  for (let i = 0; i < CHAL_CONCAVE_PERIM.length; i++) {
    const g = CHAL_CONCAVE_PERIM[i];
    const area = computeGridArea(g.cells);
    const perim = computeGridPerimeter(g.cells);
    out.push({
      id: nextId(),
      difficulty: 'challenge',
      skillId: 'math.fraction-grid.concave-perimeter',
      prompt: '每小格边长 1 厘米，组合图形的周长是多少？',
      answer: `${perim}厘米`,
      distractors: uniqueUnitNums(perim, '厘米', [g.boxPerim, area, perim - 2, perim + 2]),
      explanation: `凹进去的边也要算进周长！沿高亮外圈逐段数完，总周长是 ${perim} 厘米。`,
      visual: {
        kind: 'fraction-grid',
        shape: 'grid',
        total: g.rows * g.cols,
        shaded: area,
        rows: g.rows,
        cols: g.cols,
        cells: g.cells,
        highlightPerimeter: true,
      },
    });
  }

  // 挑战 63-72：立体小正方体叠高数体积
  for (let i = 0; i < CHAL_CUBES.length; i++) {
    const c = CHAL_CUBES[i];
    const vol = computeCubesVolume(c.heights);
    const visibleOnly = Math.max(1, vol - c.hiddenCount);
    out.push({
      id: nextId(),
      difficulty: 'challenge',
      skillId: 'math.fraction-grid.cubes',
      prompt: '这个立体图形一共用了多少个小正方体？',
      answer: `${vol}个`,
      distractors: uniqueUnitNums(vol, '个', [visibleOnly, vol - 1, vol + 1, vol + 2]),
      explanation: `分层数或按列加高度，别漏掉压在底下的 ${c.hiddenCount} 个支撑方块，一共 ${vol} 个。`,
      visual: {
        kind: 'fraction-grid',
        shape: 'cubes',
        total: vol,
        shaded: vol,
        heights: c.heights,
      },
    });
  }

  return out;
}

export const FRACTION_GRID_PACK: ChoicePack = {
  id: FRACTION_GRID_PACK_ID,
  subject: 'math',
  name: '分数与图形',
  grade: '小学',
  gradeRange: '三～五年级',
  skillId: 'math.fraction-grid',
  unit: '分数切片与网格图形',
  packGroup: 'special',
  builtin: true,
  questions: buildQuestions(),
};
