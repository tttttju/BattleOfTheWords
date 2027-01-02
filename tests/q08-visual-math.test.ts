import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  computeCubesVolume,
  computeGridArea,
  computeGridPerimeter,
  formatJiao,
  formatReducedFraction,
  reverseComputeVisualMath,
  visualSpecFingerprint,
} from '../src/core/questions/visual-math-verify';
import type { ChoiceDifficulty, ChoiceEntry, ChoicePack, ChoiceVisualSpec } from '../src/core/types';
import { CHOICE_PACKS } from '../src/data/choice-packs';
import { FRACTION_GRID_PACK } from '../src/data/visual-math-geometry';
import { MATH_LIFE_PACK } from '../src/data/visual-math-life';
import { NUMBER_LINE_PACK } from '../src/data/visual-math-numberline';
import { choiceVisualAriaLabel, renderChoiceVisual } from '../src/ui/common/choice-visual';

const ALL_Q08_PACKS: readonly ChoicePack[] = [NUMBER_LINE_PACK, FRACTION_GRID_PACK, MATH_LIFE_PACK];
const DIFFICULTIES: readonly ChoiceDifficulty[] = ['basic', 'intermediate', 'challenge'];
const MAX_PROMPT_LEN = 48;
const MAX_OPTION_LEN = 20;

function normalizePrompt(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[\s\u3000,?!，。？！、：:；;“”"'‘’（）()「」【】[\]—\-·]/g, '');
}

// 轻量无依赖 DOM 桩（供 Node 环境测试纯 createElementNS SVG 渲染树）
interface MockNode {
  tagName: string;
  namespaceURI: string | null;
  attrs: Record<string, string>;
  children: MockNode[];
  textContent: string;
  className: string;
  dataset: Record<string, string>;
  style: Record<string, string>;
  setAttribute(k: string, v: string): void;
  getAttribute(k: string): string | null;
  appendChild(child: MockNode): MockNode;
}

function makeMockNode(tagName: string, ns: string | null): MockNode {
  const node: MockNode = {
    tagName,
    namespaceURI: ns,
    attrs: {},
    children: [],
    textContent: '',
    className: '',
    dataset: {},
    style: {},
    setAttribute(k: string, v: string) {
      node.attrs[k] = String(v);
      if (k === 'class') node.className = String(v);
    },
    getAttribute(k: string) {
      return Object.prototype.hasOwnProperty.call(node.attrs, k) ? node.attrs[k] : null;
    },
    appendChild(child: MockNode) {
      node.children.push(child);
      return child;
    },
  };
  return node;
}

function findNodes(root: MockNode, pred: (n: MockNode) => boolean): MockNode[] {
  const out: MockNode[] = [];
  if (pred(root)) out.push(root);
  for (let i = 0; i < root.children.length; i++) {
    out.push(...findNodes(root.children[i], pred));
  }
  return out;
}

describe('Q08 数学可视化概念专题 · 题库结构与质量门禁', () => {
  it('3 个专题合计 ≥180 题，每包 60～72 题且三档各 ≥20 题，元数据齐全', () => {
    const total = ALL_Q08_PACKS.reduce((sum, p) => sum + p.questions.length, 0);
    expect(total).toBeGreaterThanOrEqual(180);
    expect(total).toBe(216);

    expect(NUMBER_LINE_PACK.id).toBe('builtin-math-number-line');
    expect(NUMBER_LINE_PACK.name).toBe('数轴与数感');
    expect(NUMBER_LINE_PACK.gradeRange).toBe('一～二年级');
    expect(NUMBER_LINE_PACK.skillId).toBe('math.number-line');
    expect(NUMBER_LINE_PACK.unit).toBe('数轴跳格与数感');

    expect(FRACTION_GRID_PACK.id).toBe('builtin-math-fraction-grid');
    expect(FRACTION_GRID_PACK.name).toBe('分数与图形');
    expect(FRACTION_GRID_PACK.gradeRange).toBe('三～五年级');
    expect(FRACTION_GRID_PACK.skillId).toBe('math.fraction-grid');
    expect(FRACTION_GRID_PACK.unit).toBe('分数切片与网格图形');

    expect(MATH_LIFE_PACK.id).toBe('builtin-math-life-chart');
    expect(MATH_LIFE_PACK.name).toBe('购物与统计图');
    expect(MATH_LIFE_PACK.gradeRange).toBe('二～四年级');
    expect(MATH_LIFE_PACK.skillId).toBe('math.life-chart');
    expect(MATH_LIFE_PACK.unit).toBe('人民币与条形统计图');

    for (const pack of ALL_Q08_PACKS) {
      expect(pack.subject, pack.id).toBe('math');
      expect(pack.packGroup, pack.id).toBe('special');
      expect(pack.builtin, pack.id).toBe(true);
      expect(pack.questions.length, pack.id).toBeGreaterThanOrEqual(60);
      expect(pack.questions.length, pack.id).toBeLessThanOrEqual(72);
      for (const diff of DIFFICULTIES) {
        const count = pack.questions.filter((q) => q.difficulty === diff).length;
        expect(count, `${pack.id} ${diff}`).toBeGreaterThanOrEqual(20);
        expect(count, `${pack.id} ${diff}`).toBeLessThanOrEqual(24);
      }
    }
  });

  it('ID 全局唯一且非裸数字、与既有全库零冲突、无重复语义、选项与长度合规、全量有解析', () => {
    // 收集除 Q08 三包以外的既有内置四选一 ID，确保新专题绝不与既有题库冲突
    const q08PackIds = new Set(ALL_Q08_PACKS.map((p) => p.id));
    const existingIds = new Set<string>();
    const subjects = Object.keys(CHOICE_PACKS) as (keyof typeof CHOICE_PACKS)[];
    for (const subj of subjects) {
      const bundle = CHOICE_PACKS[subj];
      if (!q08PackIds.has(bundle.pack.id)) {
        for (const q of bundle.pack.questions) existingIds.add(q.id);
      }
      if (bundle.additionalPacks) {
        for (const p of bundle.additionalPacks) {
          if (q08PackIds.has(p.id)) continue;
          for (const q of p.questions) existingIds.add(q.id);
        }
      }
    }

    const q08Ids = new Set<string>();
    const semanticSeen = new Set<string>();

    for (const pack of ALL_Q08_PACKS) {
      for (const q of pack.questions) {
        expect(/^\d+$/.test(q.id.trim()), `${pack.id}#${q.id} 禁止裸数字 ID`).toBe(false);
        expect(q08Ids.has(q.id), `重复 ID: ${q.id}`).toBe(false);
        expect(existingIds.has(q.id), `与既有题库冲突 ID: ${q.id}`).toBe(false);
        q08Ids.add(q.id);

        expect(q.visual, `${q.id} 缺少 visual`).toBeDefined();
        expect(q.skillId && q.skillId.trim().length > 0, `${q.id} 缺少 skillId`).toBe(true);
        expect(q.explanation && q.explanation.trim().length > 0, `${q.id} 缺少 explanation`).toBe(true);

        const prompt = q.prompt.trim();
        const answer = q.answer.trim();
        expect(prompt.length, `${q.id} 题干为空`).toBeGreaterThan(0);
        expect(prompt.length, `${q.id} 题干超 48 字: ${prompt}`).toBeLessThanOrEqual(MAX_PROMPT_LEN);

        const opts = [answer, ...q.distractors.map((d) => d.trim())];
        expect(q.distractors, `${q.id} 干扰项不为 3`).toHaveLength(3);
        expect(new Set(opts).size, `${q.id} 存在重复选项: ${opts.join('/')}`).toBe(4);
        for (const opt of opts) {
          expect(opt.length, `${q.id} 空选项`).toBeGreaterThan(0);
          expect(opt.length, `${q.id} 选项超 20 字: ${opt}`).toBeLessThanOrEqual(MAX_OPTION_LEN);
        }

        // option_length_anomaly 校验（与 audit-lib.ts 一致）
        const ansLen = answer.length;
        const dLens = q.distractors.map((d) => d.trim().length);
        const maxDLen = Math.max(...dLens);
        const minDLen = Math.min(...dLens);
        expect(ansLen >= maxDLen * 2 && ansLen - maxDLen >= 3, `${q.id} 答案过长异常: ${opts.join('/')}`).toBe(false);
        expect(minDLen >= ansLen * 2 && minDLen - ansLen >= 3, `${q.id} 答案过短异常: ${opts.join('/')}`).toBe(false);

        // duplicate_semantic 校验（按 visual + prompt 唯一）
        const semKey = `${visualSpecFingerprint(q.visual!)}|${normalizePrompt(prompt)}`;
        expect(semanticSeen.has(semKey), `${q.id} 语义重复: ${semKey}`).toBe(false);
        semanticSeen.add(semKey);
      }
    }
  });

  it('视觉可读性约束：条形图柱顶对齐网格步长、立体正方体满足后高前低单调可见', () => {
    for (const q of MATH_LIFE_PACK.questions) {
      if (q.visual?.kind === 'bar-chart') {
        const step = q.visual.step || 1;
        for (const bar of q.visual.bars) {
          expect(bar.value % step, `${q.id} ${bar.label}=${bar.value} 未对齐 step=${step}`).toBe(0);
          expect(bar.value <= q.visual.max, `${q.id} 柱高超 max`).toBe(true);
        }
      }
    }
    for (const q of FRACTION_GRID_PACK.questions) {
      if (q.visual?.kind === 'fraction-grid' && q.visual.shape === 'cubes' && q.visual.heights) {
        const h = q.visual.heights;
        for (let r = 0; r < h.length; r++) {
          for (let c = 0; c < h[r].length; c++) {
            if (r + 1 < h.length) {
              expect(h[r][c] >= h[r + 1][c], `${q.id} 行 (${r},${c})=${h[r][c]} 小于前方 (${r + 1},${c})=${h[r + 1][c]}`).toBe(true);
            }
            if (c + 1 < h[r].length) {
              expect(h[r][c] >= h[r][c + 1], `${q.id} 列 (${r},${c})=${h[r][c]} 小于右侧 (${r},${c + 1})=${h[r][c + 1]}`).toBe(true);
            }
          }
        }
      }
    }
  });
});

describe('Q08 独立数学反算门禁（visual-math-verify）', () => {
  it('纯几何与数值工具核算精准', () => {
    expect(formatReducedFraction(2, 4)).toBe('1/2');
    expect(formatReducedFraction(9, 12)).toBe('3/4');
    expect(formatReducedFraction(6, 6)).toBe('1');
    expect(formatJiao(0)).toBe('0元');
    expect(formatJiao(8)).toBe('8角');
    expect(formatJiao(50)).toBe('5元');
    expect(formatJiao(35)).toBe('3元5角');

    // 2×3 矩形：面积 6，周长 10
    const rect: [number, number][] = [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]];
    expect(computeGridArea(rect)).toBe(6);
    expect(computeGridPerimeter(rect)).toBe(10);

    // 3×3 U 形（挖去上中 2 格，凹槽深 2）：面积 7，周长 16（高于外框 12）
    const uShape: [number, number][] = [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2]];
    expect(computeGridArea(uShape)).toBe(7);
    expect(computeGridPerimeter(uShape)).toBe(16);
    // 3×3 浅凹形（仅挖去上中 1 格）：面积 8，周长 14（高于外框 12）
    const shallowU: [number, number][] = [[0, 0], [1, 0], [2, 0], [1, 1], [2, 1], [2, 2], [1, 2], [0, 2]];
    expect(computeGridArea(shallowU)).toBe(8);
    expect(computeGridPerimeter(shallowU)).toBe(14);

    // 立体方块
    expect(computeCubesVolume([[3, 2, 1], [2, 1, 0]])).toBe(9);
    expect(computeCubesVolume([[2, -1]])).toBe(-1);
  });

  it('3 个专题全部 216 题 100% 反算命中且等于 answer（0 mismatched、0 unparsed）', () => {
    let verified = 0;
    let unparsed = 0;
    let mismatched = 0;

    for (const pack of ALL_Q08_PACKS) {
      for (const q of pack.questions) {
        const expected = reverseComputeVisualMath(q);
        if (expected === null) {
          unparsed += 1;
        } else if (expected === q.answer) {
          verified += 1;
        } else {
          mismatched += 1;
        }
        expect(expected, `${pack.id}#${q.id} (${q.prompt})`).toBe(q.answer);
      }
    }

    expect(unparsed).toBe(0);
    expect(mismatched).toBe(0);
    expect(verified).toBe(216);
  });

  it('负向门禁：篡改答案时能检测不匹配，非法/自相矛盾 visual 返回 null', () => {
    // 1. 四类题型篡改答案均能检出不匹配
    const samples: ChoiceEntry[] = [
      NUMBER_LINE_PACK.questions[0],
      FRACTION_GRID_PACK.questions[0],
      MATH_LIFE_PACK.questions[0],
      MATH_LIFE_PACK.questions[14],
    ];
    for (const sample of samples) {
      const tampered: ChoiceEntry = { ...sample, answer: sample.distractors[0] };
      const computed = reverseComputeVisualMath(tampered);
      expect(computed, sample.id).toBe(sample.answer);
      expect(computed, sample.id).not.toBe(tampered.answer);
    }

    // 2. 无 visual 返回 null
    expect(reverseComputeVisualMath({
      id: 'no-vis', difficulty: 'basic', prompt: '1+1=?', answer: '2', distractors: ['1', '3', '4'],
    })).toBeNull();

    // 3. 跳格链断裂或标签与起止差不符返回 null
    expect(reverseComputeVisualMath({
      id: 'bad-jump-chain',
      difficulty: 'basic',
      prompt: '落到哪个数？',
      answer: '13',
      distractors: ['12', '14', '15'],
      visual: {
        kind: 'number-line', min: 0, max: 20, step: 1,
        jumps: [{ from: 8, to: 10, label: '+2' }, { from: 11, to: 13, label: '+2' }],
      },
    })).toBeNull();
    expect(reverseComputeVisualMath({
      id: 'bad-jump-label',
      difficulty: 'basic',
      prompt: '落到哪个数？',
      answer: '12',
      distractors: ['11', '13', '14'],
      visual: {
        kind: 'number-line', min: 0, max: 20, step: 1,
        jumps: [{ from: 8, to: 12, label: '+3' }],
      },
    })).toBeNull();

    // 4. 网格 shaded 与 cells 数量矛盾返回 null
    expect(reverseComputeVisualMath({
      id: 'bad-grid',
      difficulty: 'basic',
      prompt: '面积是多少？',
      answer: '3平方厘米',
      distractors: ['2平方厘米', '4平方厘米', '5平方厘米'],
      visual: {
        kind: 'fraction-grid', shape: 'grid', total: 9, shaded: 5, rows: 3, cols: 3,
        cells: [[0, 0], [0, 1], [1, 0]],
      },
    })).toBeNull();

    // 5. 付款不足返回 null
    expect(reverseComputeVisualMath({
      id: 'bad-money',
      difficulty: 'basic',
      prompt: '应找回多少钱？',
      answer: '1元',
      distractors: ['2元', '3元', '4元'],
      visual: { kind: 'money-price', items: [{ label: '书', jiao: 120 }], paidJiao: 100 },
    })).toBeNull();

    // 6. 条形图并列最高返回 null
    expect(reverseComputeVisualMath({
      id: 'bad-tie-chart',
      difficulty: 'basic',
      prompt: '哪项最多？',
      answer: '甲',
      distractors: ['乙', '丙', '丁'],
      visual: {
        kind: 'bar-chart', max: 10, step: 2,
        bars: [{ label: '甲', value: 8 }, { label: '乙', value: 8 }, { label: '丙', value: 4 }],
      },
    })).toBeNull();
  });
});

describe('Q08 纯内联 SVG 渲染器与 Chrome 61 样式合规', () => {
  const prevDoc = (globalThis as { document?: unknown }).document;

  beforeAll(() => {
    (globalThis as { document?: unknown }).document = {
      createElement: (tag: string) => makeMockNode(tag, null),
      createElementNS: (ns: string, tag: string) => makeMockNode(tag, ns),
      createTextNode: (text: string) => {
        const n = makeMockNode('#text', null);
        n.textContent = text;
        return n;
      },
    };
  });

  afterAll(() => {
    if (prevDoc === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      (globalThis as { document?: unknown }).document = prevDoc;
    }
  });

  it('renderChoiceVisual 对全部 4 种 kind 与全部子形态输出合法 <svg>（纯 createElementNS）', () => {
    const specs: ChoiceVisualSpec[] = [
      // number-line: hiddenValue / markerAt / jumps
      NUMBER_LINE_PACK.questions[0].visual!,
      NUMBER_LINE_PACK.questions[8].visual!,
      NUMBER_LINE_PACK.questions[24].visual!,
      // fraction-grid: circle / bar / grid(area) / grid(perimeter) / cubes
      FRACTION_GRID_PACK.questions[0].visual!,
      FRACTION_GRID_PACK.questions[10].visual!,
      FRACTION_GRID_PACK.questions[18].visual!,
      FRACTION_GRID_PACK.questions[32].visual!,
      FRACTION_GRID_PACK.questions[62].visual!,
      // money-price: buy / change with count
      MATH_LIFE_PACK.questions[0].visual!,
      MATH_LIFE_PACK.questions[54].visual!,
      // bar-chart
      MATH_LIFE_PACK.questions[14].visual!,
    ];

    for (const spec of specs) {
      const root = renderChoiceVisual(spec) as unknown as MockNode;
      expect(root.tagName).toBe('div');
      expect(root.className).toContain('vm-visual');
      expect(root.className).toContain(`vm-visual-${spec.kind}`);
      expect(root.dataset.visualKind).toBe(spec.kind);

      const svgs = findNodes(root, (n) => n.tagName === 'svg');
      expect(svgs, spec.kind).toHaveLength(1);
      const svg = svgs[0];
      expect(svg.namespaceURI).toBe('http://www.w3.org/2000/svg');
      expect(svg.getAttribute('viewBox')).toMatch(/^0 0 \d+ \d+$/);
      expect(svg.getAttribute('role')).toBe('img');
      expect(svg.getAttribute('aria-label')).toBe(choiceVisualAriaLabel(spec));
      expect(svg.children.length).toBeGreaterThan(2);
    }

    // 确认周长题渲染出了高亮外圈边界线 vm-grid-perimeter
    const perimNode = renderChoiceVisual(FRACTION_GRID_PACK.questions[32].visual!) as unknown as MockNode;
    const perimLines = findNodes(perimNode, (n) => (n.getAttribute('class') || '').indexOf('vm-grid-perimeter') !== -1);
    expect(perimLines.length).toBe(computeGridPerimeter(
      (FRACTION_GRID_PACK.questions[32].visual as Extract<ChoiceVisualSpec, { kind: 'fraction-grid' }>).cells!,
    ));

    // 确认立体方块题渲染出 3 * volume 个多边形面
    const cubeSpec = FRACTION_GRID_PACK.questions[62].visual as Extract<ChoiceVisualSpec, { kind: 'fraction-grid' }>;
    const cubeNode = renderChoiceVisual(cubeSpec) as unknown as MockNode;
    const cubeFaces = findNodes(cubeNode, (n) => (n.getAttribute('class') || '').indexOf('vm-cube-face') !== -1);
    expect(cubeFaces.length).toBe(computeCubesVolume(cubeSpec.heights!) * 3);
  });

  it('4 个渲染器源码禁用 innerHTML，visual-math.css 支持三主题与 low-fx 且遵守 Chrome 61', () => {
    const rendererFiles = [
      'src/ui/common/number-line.ts',
      'src/ui/common/fraction-grid.ts',
      'src/ui/common/chart-visual.ts',
      'src/ui/common/choice-visual.ts',
    ];
    for (const file of rendererFiles) {
      const src = readFileSync(file, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/[^\n]*/g, '');
      expect(src, `${file} 禁止使用 innerHTML`).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML/);
    }

    const cssRaw = readFileSync('src/styles/visual-math.css', 'utf8');
    const css = cssRaw.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).toContain(':root {');
    expect(css).toContain(':root.academy');
    expect(css).toContain(":root[data-theme='academy']");
    expect(css).toContain(":root[data-theme='sunset']");
    expect(css).toContain('html.low-fx');
    expect(css).not.toMatch(/color-mix\s*\(/i);
    expect(css).not.toMatch(/:has\s*\(/i);
    expect(css).not.toMatch(/@container\b/i);
    expect(css).not.toMatch(/@layer\b/i);
  });
});
