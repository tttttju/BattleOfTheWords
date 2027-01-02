// Q08 数学可视化专题 · 独立数学反算门禁与纯几何计算工具（零 DOM 依赖）。
// 独立依据 ChoiceEntry.visual 原始数据与题干语义重新计算答案，供审计与单测校验。
import type {
  BarChartVisualSpec,
  ChoiceEntry,
  ChoiceVisualSpec,
  FractionGridVisualSpec,
  MoneyPriceVisualSpec,
  NumberLineVisualSpec,
} from '../types';

export function gcd(a: number, b: number): number {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

export function formatReducedFraction(num: number, den: number): string {
  const g = gcd(num, den);
  const n = num / g;
  const d = den / g;
  return d === 1 ? String(n) : `${n}/${d}`;
}

/** 金额（单位：角，整数）转为小学规范中文写法：50 → 5元、35 → 3元5角、8 → 8角、0 → 0元。 */
export function formatJiao(jiao: number): string {
  const v = Math.round(jiao);
  if (v === 0) return '0元';
  const yuan = Math.floor(v / 10);
  const rem = v % 10;
  if (yuan === 0) return `${rem}角`;
  if (rem === 0) return `${yuan}元`;
  return `${yuan}元${rem}角`;
}

/** 统计网格图形占用的去重单位格数（面积）。 */
export function computeGridArea(cells: readonly (readonly [number, number])[]): number {
  const seen = new Set<string>();
  for (let i = 0; i < cells.length; i++) {
    seen.add(`${cells[i][0]},${cells[i][1]}`);
  }
  return seen.size;
}

/** 根据四邻接关系独立计算任意网格连通/非连通图形的精确外周长（单位：格边）。 */
export function computeGridPerimeter(cells: readonly (readonly [number, number])[]): number {
  const set = new Set<string>();
  for (let i = 0; i < cells.length; i++) {
    set.add(`${cells[i][0]},${cells[i][1]}`);
  }
  let perimeter = 0;
  set.forEach((key) => {
    const parts = key.split(',');
    const r = Number(parts[0]);
    const c = Number(parts[1]);
    if (!set.has(`${r - 1},${c}`)) perimeter += 1;
    if (!set.has(`${r + 1},${c}`)) perimeter += 1;
    if (!set.has(`${r},${c - 1}`)) perimeter += 1;
    if (!set.has(`${r},${c + 1}`)) perimeter += 1;
  });
  return perimeter;
}

/** 立体小正方体叠高矩阵总体积（单位：个）。发现负值或非整数返回 -1。 */
export function computeCubesVolume(heights: readonly (readonly number[])[]): number {
  let total = 0;
  for (let r = 0; r < heights.length; r++) {
    const row = heights[r];
    for (let c = 0; c < row.length; c++) {
      const h = row[c];
      if (!Number.isInteger(h) || h < 0) return -1;
      total += h;
    }
  }
  return total;
}

/** 生成 ChoiceVisualSpec 的确定性结构指纹，用于语义去重校验。 */
export function visualSpecFingerprint(spec: ChoiceVisualSpec): string {
  switch (spec.kind) {
    case 'number-line': {
      const marks = spec.marks ? spec.marks.join(',') : '';
      const jumps = spec.jumps ? spec.jumps.map((j) => `${j.from}>${j.to}:${j.label || ''}`).join(';') : '';
      return `nl:${spec.min}..${spec.max}/${spec.step}|m=${marks}|h=${spec.hiddenValue ?? ''}|p=${spec.markerAt ?? ''}|j=${jumps}|c=${spec.caption || ''}`;
    }
    case 'fraction-grid': {
      const cells = spec.cells ? spec.cells.map((c) => `${c[0]}_${c[1]}`).sort().join(',') : '';
      const heights = spec.heights ? spec.heights.map((row) => row.join(',')).join('/') : '';
      return `fg:${spec.shape}:${spec.shaded}/${spec.total}|r=${spec.rows ?? ''}x${spec.cols ?? ''}|cells=${cells}|h=${heights}|p=${spec.highlightPerimeter ? 1 : 0}|c=${spec.caption || ''}`;
    }
    case 'bar-chart': {
      const bars = spec.bars.map((b) => `${b.label}=${b.value}`).join(',');
      return `bc:${spec.title || ''}|u=${spec.unit || ''}|max=${spec.max}/${spec.step ?? ''}|${bars}`;
    }
    case 'money-price': {
      const items = spec.items.map((it) => `${it.label}:${it.jiao}x${it.count ?? 1}`).join(',');
      return `mp:${items}|paid=${spec.paidJiao ?? ''}|c=${spec.caption || ''}`;
    }
    default: {
      const _never: never = spec;
      return String(_never);
    }
  }
}

function parseSignedInt(label: string): number | null {
  const s = label.trim();
  const m = s.match(/^([+\-−])(\d+)$/);
  if (!m) return null;
  const val = Number(m[2]);
  return m[1] === '+' ? val : -val;
}

function verifyNumberLine(spec: NumberLineVisualSpec, prompt: string): string | null {
  if (!(spec.max > spec.min) || !(spec.step > 0)) return null;
  const p = prompt.trim();

  if (spec.jumps && spec.jumps.length > 0) {
    const jumps = spec.jumps;
    for (let i = 0; i < jumps.length; i++) {
      const j = jumps[i];
      if (j.from < spec.min || j.from > spec.max || j.to < spec.min || j.to > spec.max) return null;
      if (i > 0 && j.from !== jumps[i - 1].to) return null;
      if (j.label !== undefined) {
        const parsed = parseSignedInt(j.label);
        if (parsed === null || parsed !== j.to - j.from) return null;
      }
    }
    const start = jumps[0].from;
    let end = start;
    let allPos = true;
    let allNeg = true;
    for (let i = 0; i < jumps.length; i++) {
      const d = jumps[i].to - jumps[i].from;
      if (d <= 0) allPos = false;
      if (d >= 0) allNeg = false;
      end += d;
    }
    const totalDelta = end - start;
    if (p.indexOf('算式') !== -1) {
      if (p.indexOf('连加') !== -1 && allPos) {
        return `${start} + ${jumps.map((j) => j.to - j.from).join(' + ')} = ${end}`;
      }
      if (p.indexOf('连减') !== -1 && allNeg) {
        return `${start} − ${jumps.map((j) => j.from - j.to).join(' − ')} = ${end}`;
      }
      if (totalDelta > 0) return `${start} + ${totalDelta} = ${end}`;
      if (totalDelta < 0) return `${start} − ${-totalDelta} = ${end}`;
      return null;
    }
    if (p.indexOf('一共') !== -1 && (p.indexOf('跳') !== -1 || p.indexOf('移动') !== -1)) {
      const dist = Math.abs(totalDelta);
      return p.indexOf('格') !== -1 ? `${dist}格` : String(dist);
    }
    return String(end);
  }

  if (spec.hiddenValue !== undefined) {
    if (spec.hiddenValue < spec.min || spec.hiddenValue > spec.max) return null;
    return String(spec.hiddenValue);
  }

  if (spec.markerAt !== undefined) {
    if (spec.markerAt < spec.min || spec.markerAt > spec.max) return null;
    return String(spec.markerAt);
  }

  return null;
}

function verifyFractionGrid(spec: FractionGridVisualSpec, prompt: string): string | null {
  const p = prompt.trim();

  if (spec.shape === 'circle' || spec.shape === 'bar') {
    if (!Number.isInteger(spec.total) || spec.total < 2) return null;
    if (!Number.isInteger(spec.shaded) || spec.shaded < 1 || spec.shaded >= spec.total) return null;
    const askUnshaded = p.indexOf('空白') !== -1 || p.indexOf('未涂色') !== -1 || p.indexOf('没涂色') !== -1;
    const num = askUnshaded ? spec.total - spec.shaded : spec.shaded;
    const askSimplified =
      p.indexOf('最简') !== -1 || p.indexOf('化简') !== -1 || p.indexOf('相等') !== -1 || p.indexOf('等值') !== -1;
    return askSimplified ? formatReducedFraction(num, spec.total) : `${num}/${spec.total}`;
  }

  if (spec.shape === 'grid') {
    if (!spec.cells || spec.cells.length === 0) return null;
    for (let i = 0; i < spec.cells.length; i++) {
      const r = spec.cells[i][0];
      const c = spec.cells[i][1];
      if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || c < 0) return null;
      if (spec.rows !== undefined && r >= spec.rows) return null;
      if (spec.cols !== undefined && c >= spec.cols) return null;
    }
    const area = computeGridArea(spec.cells);
    if (area !== spec.cells.length || spec.shaded !== area) return null;
    const perimeter = computeGridPerimeter(spec.cells);
    const hasPerimeter = p.indexOf('周长') !== -1;
    const hasArea = p.indexOf('面积') !== -1;
    if (hasPerimeter && !hasArea) {
      return p.indexOf('厘米') !== -1 ? `${perimeter}厘米` : String(perimeter);
    }
    if (hasArea && !hasPerimeter) {
      return p.indexOf('厘米') !== -1 ? `${area}平方厘米` : String(area);
    }
    return null;
  }

  if (spec.shape === 'cubes') {
    if (!spec.heights || spec.heights.length === 0) return null;
    const volume = computeCubesVolume(spec.heights);
    if (volume <= 0 || spec.shaded !== volume) return null;
    return p.indexOf('个') !== -1 ? `${volume}个` : String(volume);
  }

  return null;
}

function verifyMoneyPrice(spec: MoneyPriceVisualSpec, prompt: string): string | null {
  if (!spec.items || spec.items.length === 0) return null;
  const p = prompt.trim();
  let totalJiao = 0;
  for (let i = 0; i < spec.items.length; i++) {
    const it = spec.items[i];
    const count = it.count === undefined ? 1 : it.count;
    if (!Number.isInteger(it.jiao) || it.jiao <= 0) return null;
    if (!Number.isInteger(count) || count <= 0) return null;
    totalJiao += it.jiao * count;
  }

  if (spec.paidJiao !== undefined) {
    if (!Number.isInteger(spec.paidJiao) || spec.paidJiao < totalJiao) return null;
    const paidMatch = p.match(/付[^\d]{0,6}(\d+)元/);
    if (paidMatch && Number(paidMatch[1]) * 10 !== spec.paidJiao) return null;
    if (p.indexOf('找回') !== -1 || p.indexOf('剩') !== -1) {
      return formatJiao(spec.paidJiao - totalJiao);
    }
    return null;
  }

  if (p.indexOf('贵') !== -1 || p.indexOf('便宜') !== -1 || p.indexOf('相差') !== -1) {
    if (spec.items.length !== 2) return null;
    const a = spec.items[0].jiao * (spec.items[0].count === undefined ? 1 : spec.items[0].count);
    const b = spec.items[1].jiao * (spec.items[1].count === undefined ? 1 : spec.items[1].count);
    return formatJiao(Math.abs(a - b));
  }

  if (
    p.indexOf('一共') !== -1 ||
    p.indexOf('总共') !== -1 ||
    p.indexOf('合计') !== -1 ||
    p.indexOf('共要') !== -1 ||
    p.indexOf('总价') !== -1
  ) {
    return formatJiao(totalJiao);
  }

  return null;
}

function verifyBarChart(spec: BarChartVisualSpec, prompt: string): string | null {
  if (!spec.bars || spec.bars.length < 2 || !(spec.max > 0)) return null;
  for (let i = 0; i < spec.bars.length; i++) {
    const v = spec.bars[i].value;
    if (!Number.isFinite(v) || v < 0 || v > spec.max) return null;
  }
  const p = prompt.trim();
  const unit = spec.unit || '';

  // 找出题干中直接点名的柱标签（按标签长度降序匹配，避免短词误命中）
  const sortedBars = spec.bars.slice().sort((a, b) => b.label.length - a.label.length);
  const matched: { label: string; value: number; pos: number }[] = [];
  for (let i = 0; i < sortedBars.length; i++) {
    const b = sortedBars[i];
    const pos = p.indexOf(b.label);
    if (pos !== -1) {
      matched.push({ label: b.label, value: b.value, pos });
    }
  }
  matched.sort((a, b) => a.pos - b.pos);

  // 1. 最多比最少多多少 / 最高与最低相差多少
  const hasMaxWord = p.indexOf('最多') !== -1 || p.indexOf('最高') !== -1 || p.indexOf('最大') !== -1;
  const hasMinWord = p.indexOf('最少') !== -1 || p.indexOf('最低') !== -1 || p.indexOf('最小') !== -1;
  if (hasMaxWord && hasMinWord && (p.indexOf('多') !== -1 || p.indexOf('差') !== -1)) {
    let maxV = -Infinity;
    let minV = Infinity;
    for (let i = 0; i < spec.bars.length; i++) {
      if (spec.bars[i].value > maxV) maxV = spec.bars[i].value;
      if (spec.bars[i].value < minV) minV = spec.bars[i].value;
    }
    return `${maxV - minV}${unit}`;
  }

  // 2. 两柱求和或比差
  if (matched.length === 2) {
    if (p.indexOf('一共') !== -1 || p.indexOf('总共') !== -1 || p.indexOf('合计') !== -1) {
      return `${matched[0].value + matched[1].value}${unit}`;
    }
    if (p.indexOf('比') !== -1 || p.indexOf('相差') !== -1 || p.indexOf('多') !== -1 || p.indexOf('少') !== -1) {
      return `${Math.abs(matched[0].value - matched[1].value)}${unit}`;
    }
  }

  // 3. 全部合计
  if (matched.length === 0 && (p.indexOf('一共') !== -1 || p.indexOf('总共') !== -1 || p.indexOf('合计') !== -1 || p.indexOf('总数') !== -1)) {
    let sum = 0;
    for (let i = 0; i < spec.bars.length; i++) sum += spec.bars[i].value;
    return `${sum}${unit}`;
  }

  // 4. 找唯一最高 / 最多
  if (hasMaxWord || p.indexOf('最受欢迎') !== -1) {
    let maxV = -Infinity;
    for (let i = 0; i < spec.bars.length; i++) {
      if (spec.bars[i].value > maxV) maxV = spec.bars[i].value;
    }
    const leaders = spec.bars.filter((b) => b.value === maxV);
    if (leaders.length !== 1) return null;
    if (p.indexOf('多少') !== -1 || p.indexOf('几') !== -1) return `${leaders[0].value}${unit}`;
    return leaders[0].label;
  }

  // 5. 找唯一最低 / 最少
  if (hasMinWord) {
    let minV = Infinity;
    for (let i = 0; i < spec.bars.length; i++) {
      if (spec.bars[i].value < minV) minV = spec.bars[i].value;
    }
    const trailers = spec.bars.filter((b) => b.value === minV);
    if (trailers.length !== 1) return null;
    if (p.indexOf('多少') !== -1 || p.indexOf('几') !== -1) return `${trailers[0].value}${unit}`;
    return trailers[0].label;
  }

  // 6. 单柱读数
  if (matched.length === 1) {
    return `${matched[0].value}${unit}`;
  }

  return null;
}

/**
 * Q08 数学可视化题目独立反算入口。
 * 根据 entry.visual 的原始结构化数值与题干语义独立算出唯一正确答案；
 * 若缺少 visual、数据自相矛盾或无法解析则返回 null。
 */
export function reverseComputeVisualMath(entry: ChoiceEntry): string | null {
  const spec = entry.visual;
  if (!spec) return null;
  switch (spec.kind) {
    case 'number-line':
      return verifyNumberLine(spec, entry.prompt);
    case 'fraction-grid':
      return verifyFractionGrid(spec, entry.prompt);
    case 'money-price':
      return verifyMoneyPrice(spec, entry.prompt);
    case 'bar-chart':
      return verifyBarChart(spec, entry.prompt);
    default: {
      const _never: never = spec;
      return _never;
    }
  }
}
