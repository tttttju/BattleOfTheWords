// Q08 分数与图形 · 纯内联 SVG 渲染器（圆形分数切片 / 长条等分 / 网格周长与面积 / 立体小正方体）。
import type { FractionGridVisualSpec } from '../../core/types';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag: string, attrs: Record<string, string | number>): SVGElement {
  const el = document.createElementNS(SVG_NS, tag);
  const keys = Object.keys(attrs);
  for (let i = 0; i < keys.length; i++) {
    el.setAttribute(keys[i], String(attrs[keys[i]]));
  }
  return el;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/** 无障碍描述：只报图形结构，不直接泄露天机答案。 */
export function fractionGridAriaLabel(spec: FractionGridVisualSpec): string {
  switch (spec.shape) {
    case 'circle':
      return `等分为 ${spec.total} 份的圆形，部分扇形已涂色`;
    case 'bar':
      return `等分为 ${spec.total} 格的长条图形，部分格子已涂色`;
    case 'grid':
      return spec.highlightPerimeter
        ? '单位方格纸上的涂色图形，外圈轮廓已加粗标出'
        : '单位方格纸上的涂色图形';
    case 'cubes':
      return '由若干单位小正方体叠放而成的立体图形';
    default: {
      const _never: never = spec.shape;
      return String(_never);
    }
  }
}

function renderCircleFraction(spec: FractionGridVisualSpec): SVGSVGElement {
  const size = 260;
  const cx = 130;
  const cy = 130;
  const r = 104;
  const total = Math.max(1, spec.total);

  const svg = svgEl('svg', {
    class: 'vm-svg vm-fraction-circle-svg',
    viewBox: `0 0 ${size} ${size}`,
    role: 'img',
    'aria-label': fractionGridAriaLabel(spec),
    'data-shape': 'circle',
  }) as SVGSVGElement;

  svg.appendChild(svgEl('circle', {
    class: 'vm-frac-ring-back',
    cx,
    cy,
    r: r + 5,
  }));

  if (total === 1) {
    svg.appendChild(svgEl('circle', {
      class: spec.shaded >= 1 ? 'vm-frac-slice vm-frac-shaded' : 'vm-frac-slice vm-frac-empty',
      cx,
      cy,
      r,
      'stroke-width': 3.5,
    }));
  } else {
    for (let i = 0; i < total; i++) {
      const a0 = -Math.PI / 2 + (2 * Math.PI * i) / total;
      const a1 = -Math.PI / 2 + (2 * Math.PI * (i + 1)) / total;
      const x0 = round2(cx + Math.cos(a0) * r);
      const y0 = round2(cy + Math.sin(a0) * r);
      const x1 = round2(cx + Math.cos(a1) * r);
      const y1 = round2(cy + Math.sin(a1) * r);
      const largeArc = a1 - a0 > Math.PI ? 1 : 0;
      const d = `M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 ${largeArc} 1 ${x1} ${y1} Z`;
      svg.appendChild(svgEl('path', {
        class: `vm-frac-slice ${i < spec.shaded ? 'vm-frac-shaded' : 'vm-frac-empty'}`,
        d,
        'stroke-width': 3.5,
        'stroke-linejoin': 'round',
      }));
    }
  }

  svg.appendChild(svgEl('circle', {
    class: 'vm-frac-outer-ring',
    cx,
    cy,
    r,
    fill: 'none',
    'stroke-width': 4,
  }));
  svg.appendChild(svgEl('circle', {
    class: 'vm-frac-center-dot',
    cx,
    cy,
    r: 4.5,
  }));
  return svg;
}

function renderBarFraction(spec: FractionGridVisualSpec): SVGSVGElement {
  const W = 460;
  const H = 170;
  const total = Math.max(1, spec.total);
  const rows = spec.rows && spec.cols && spec.rows * spec.cols === total ? spec.rows : 1;
  const cols = rows === 1 ? total : spec.cols!;

  const padX = 26;
  const barW = W - padX * 2;
  const barH = rows === 1 ? 82 : Math.min(118, rows * 44);
  const startY = round2((H - barH) / 2);
  const cellW = barW / cols;
  const cellH = barH / rows;

  const svg = svgEl('svg', {
    class: 'vm-svg vm-fraction-bar-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': fractionGridAriaLabel(spec),
    'data-shape': 'bar',
  }) as SVGSVGElement;

  let idx = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const isShaded = idx < spec.shaded;
      svg.appendChild(svgEl('rect', {
        class: `vm-frac-cell ${isShaded ? 'vm-frac-shaded' : 'vm-frac-empty'}`,
        x: round2(padX + c * cellW),
        y: round2(startY + r * cellH),
        width: round2(cellW),
        height: round2(cellH),
        'stroke-width': 3.5,
      }));
      idx += 1;
    }
  }

  svg.appendChild(svgEl('rect', {
    class: 'vm-frac-outer-ring',
    x: padX,
    y: startY,
    width: barW,
    height: barH,
    rx: 6,
    fill: 'none',
    'stroke-width': 4,
  }));
  return svg;
}

function renderGridShape(spec: FractionGridVisualSpec): SVGSVGElement {
  const W = 380;
  const H = 260;
  const cells = spec.cells || [];
  let maxR = 0;
  let maxC = 0;
  const cellSet = new Set<string>();
  for (let i = 0; i < cells.length; i++) {
    const r = cells[i][0];
    const c = cells[i][1];
    if (r > maxR) maxR = r;
    if (c > maxC) maxC = c;
    cellSet.add(`${r},${c}`);
  }
  const rows = Math.max(spec.rows || 0, maxR + 1, 3);
  const cols = Math.max(spec.cols || 0, maxC + 1, 3);

  const availW = W - 64;
  const availH = H - 56;
  const size = Math.floor(Math.min(availW / cols, availH / rows));
  const gridW = size * cols;
  const gridH = size * rows;
  const ox = round2((W - gridW) / 2);
  const oy = round2((H - gridH) / 2 - 8);

  const svg = svgEl('svg', {
    class: 'vm-svg vm-fraction-grid-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': fractionGridAriaLabel(spec),
    'data-shape': 'grid',
  }) as SVGSVGElement;

  // 背景单位格网
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const active = cellSet.has(`${r},${c}`);
      svg.appendChild(svgEl('rect', {
        class: active ? 'vm-grid-cell vm-grid-active' : 'vm-grid-cell vm-grid-bg',
        x: round2(ox + c * size),
        y: round2(oy + r * size),
        width: size,
        height: size,
        'stroke-width': active ? 2.5 : 1.8,
      }));
    }
  }

  // 周长题：精准高亮全部外边界线段
  if (spec.highlightPerimeter) {
    for (let i = 0; i < cells.length; i++) {
      const r = cells[i][0];
      const c = cells[i][1];
      const x0 = round2(ox + c * size);
      const y0 = round2(oy + r * size);
      const x1 = round2(x0 + size);
      const y1 = round2(y0 + size);
      if (!cellSet.has(`${r - 1},${c}`)) {
        svg.appendChild(svgEl('line', {
          class: 'vm-grid-perimeter', x1: x0, y1: y0, x2: x1, y2: y0, 'stroke-width': 6, 'stroke-linecap': 'round',
        }));
      }
      if (!cellSet.has(`${r + 1},${c}`)) {
        svg.appendChild(svgEl('line', {
          class: 'vm-grid-perimeter', x1: x0, y1: y1, x2: x1, y2: y1, 'stroke-width': 6, 'stroke-linecap': 'round',
        }));
      }
      if (!cellSet.has(`${r},${c - 1}`)) {
        svg.appendChild(svgEl('line', {
          class: 'vm-grid-perimeter', x1: x0, y1: y0, x2: x0, y2: y1, 'stroke-width': 6, 'stroke-linecap': 'round',
        }));
      }
      if (!cellSet.has(`${r},${c + 1}`)) {
        svg.appendChild(svgEl('line', {
          class: 'vm-grid-perimeter', x1: x1, y1: y0, x2: x1, y2: y1, 'stroke-width': 6, 'stroke-linecap': 'round',
        }));
      }
    }
  }

  // 底部 1 厘米单位标尺提示
  const legendY = round2(oy + gridH + 18);
  svg.appendChild(svgEl('line', {
    class: 'vm-grid-scale-line',
    x1: ox,
    y1: legendY,
    x2: round2(ox + size),
    y2: legendY,
    'stroke-width': 3.5,
    'stroke-linecap': 'round',
  }));
  svg.appendChild(svgEl('line', {
    class: 'vm-grid-scale-line', x1: ox, y1: legendY - 5, x2: ox, y2: legendY + 5, 'stroke-width': 2.5,
  }));
  svg.appendChild(svgEl('line', {
    class: 'vm-grid-scale-line',
    x1: round2(ox + size),
    y1: legendY - 5,
    x2: round2(ox + size),
    y2: legendY + 5,
    'stroke-width': 2.5,
  }));
  const scaleTxt = svgEl('text', {
    class: 'vm-grid-scale-text',
    x: round2(ox + size + 10),
    y: legendY + 1,
    'text-anchor': 'start',
    'dominant-baseline': 'central',
    'font-size': 19,
  });
  scaleTxt.textContent = '1厘米';
  svg.appendChild(scaleTxt);

  return svg;
}

interface CubePos {
  r: number;
  c: number;
  z: number;
}

function renderIsometricCubes(spec: FractionGridVisualSpec): SVGSVGElement {
  const W = 320;
  const H = 260;
  const heights = spec.heights || [];
  const cubes: CubePos[] = [];
  for (let r = 0; r < heights.length; r++) {
    for (let c = 0; c < heights[r].length; c++) {
      const h = heights[r][c];
      for (let z = 0; z < h; z++) {
        cubes.push({ r, c, z });
      }
    }
  }

  // 画家算法：由后向前、由下向上绘制
  cubes.sort((a, b) => (a.r + a.c) - (b.r + b.c) || a.z - b.z || a.r - b.r);

  const svg = svgEl('svg', {
    class: 'vm-svg vm-fraction-cubes-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': fractionGridAriaLabel(spec),
    'data-shape': 'cubes',
  }) as SVGSVGElement;

  if (cubes.length === 0) return svg;

  // 先以单位边长 s=1 算外接包围盒，再自动等比缩放居中
  const uDx = 0.866;
  const uDy = 0.5;
  const uDz = 0.96;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < cubes.length; i++) {
    const { r, c, z } = cubes[i];
    const cx = (c - r) * uDx;
    const cy = (c + r) * uDy - z * uDz;
    minX = Math.min(minX, cx - uDx);
    maxX = Math.max(maxX, cx + uDx);
    minY = Math.min(minY, cy - uDz - uDy);
    maxY = Math.max(maxY, cy + uDy);
  }
  const pad = 22;
  const rawW = Math.max(0.1, maxX - minX);
  const rawH = Math.max(0.1, maxY - minY);
  const s = Math.min((W - pad * 2) / rawW, (H - pad * 2) / rawH, 48);
  const offX = (W - rawW * s) / 2 - minX * s;
  const offY = (H - rawH * s) / 2 - minY * s;

  const dx = uDx * s;
  const dy = uDy * s;
  const dz = uDz * s;

  for (let i = 0; i < cubes.length; i++) {
    const { r, c, z } = cubes[i];
    // 立方体底面中心
    const bx = offX + (c - r) * dx;
    const by = offY + (c + r) * dy - z * dz;
    // 顶面 4 点（上、右、下、左）
    const tTop = [round2(bx), round2(by - dz - dy)];
    const tRight = [round2(bx + dx), round2(by - dz)];
    const tBot = [round2(bx), round2(by - dz + dy)];
    const tLeft = [round2(bx - dx), round2(by - dz)];
    // 底面 3 可见点（右、下、左）
    const bRight = [round2(bx + dx), round2(by)];
    const bBot = [round2(bx), round2(by + dy)];
    const bLeft = [round2(bx - dx), round2(by)];

    const pts = (arr: number[][]): string => arr.map((p) => `${p[0]},${p[1]}`).join(' ');

    // 左面
    svg.appendChild(svgEl('polygon', {
      class: 'vm-cube-face vm-cube-left',
      points: pts([tLeft, tBot, bBot, bLeft]),
      'stroke-width': 2.5,
      'stroke-linejoin': 'round',
    }));
    // 右面
    svg.appendChild(svgEl('polygon', {
      class: 'vm-cube-face vm-cube-right',
      points: pts([tBot, tRight, bRight, bBot]),
      'stroke-width': 2.5,
      'stroke-linejoin': 'round',
    }));
    // 顶面
    svg.appendChild(svgEl('polygon', {
      class: 'vm-cube-face vm-cube-top',
      points: pts([tTop, tRight, tBot, tLeft]),
      'stroke-width': 2.5,
      'stroke-linejoin': 'round',
    }));
  }

  return svg;
}

/** 统一渲染分数与图形 4 种形态的纯内联 SVG。 */
export function createFractionGridSvg(spec: FractionGridVisualSpec): SVGSVGElement {
  switch (spec.shape) {
    case 'circle':
      return renderCircleFraction(spec);
    case 'bar':
      return renderBarFraction(spec);
    case 'grid':
      return renderGridShape(spec);
    case 'cubes':
      return renderIsometricCubes(spec);
    default: {
      const _never: never = spec.shape;
      throw new Error(`Unsupported fraction-grid shape: ${String(_never)}`);
    }
  }
}
