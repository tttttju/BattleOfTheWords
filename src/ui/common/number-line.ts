// Q08 数轴与数感 · 纯内联 SVG 渲染器（零 innerHTML，纯 createElementNS 构建）。
import type { NumberLineVisualSpec } from '../../core/types';

const SVG_NS = 'http://www.w3.org/2000/svg';

export const NUMBER_LINE_VIEW = {
  width: 560,
  height: 210,
  padLeft: 44,
  padRight: 52,
  axisY: 142,
} as const;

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

/** 无障碍描述：只报数轴范围、可见标注或跳格动作，不直接报答案。 */
export function numberLineAriaLabel(spec: NumberLineVisualSpec): string {
  const parts: string[] = [`数轴范围 ${spec.min} 到 ${spec.max}`];
  if (spec.jumps && spec.jumps.length > 0) {
    const start = spec.jumps[0].from;
    const labels = spec.jumps.map((j) => j.label || (j.to >= j.from ? `+${j.to - j.from}` : `−${j.from - j.to}`));
    parts.push(`从 ${start} 起跳 ${labels.join('，再跳 ')}`);
  } else if (spec.hiddenValue !== undefined) {
    parts.push('有一处刻度用问号遮挡');
  } else if (spec.markerAt !== undefined) {
    parts.push('数轴上有一个红色标记点');
  }
  if (spec.caption) parts.push(spec.caption);
  return parts.join('，');
}

/** 渲染纯内联 SVG 数轴（支持缺失问号刻度、红点标记、单步/多步凑十弧线跳格）。 */
export function createNumberLineSvg(spec: NumberLineVisualSpec): SVGSVGElement {
  const W = NUMBER_LINE_VIEW.width;
  const H = NUMBER_LINE_VIEW.height;
  const xStart = NUMBER_LINE_VIEW.padLeft;
  const xEnd = W - NUMBER_LINE_VIEW.padRight;
  const axisY = NUMBER_LINE_VIEW.axisY;
  const span = Math.max(1, spec.max - spec.min);
  const xOf = (val: number): number => round2(xStart + ((val - spec.min) / span) * (xEnd - xStart));

  const svg = svgEl('svg', {
    class: 'vm-svg vm-number-line-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': numberLineAriaLabel(spec),
    'data-min': spec.min,
    'data-max': spec.max,
  }) as SVGSVGElement;

  // 主轴线与右端箭头
  const arrowTipX = xEnd + 22;
  svg.appendChild(svgEl('line', {
    class: 'vm-nl-axis',
    x1: xStart - 12,
    y1: axisY,
    x2: arrowTipX - 8,
    y2: axisY,
    'stroke-width': 4.5,
    'stroke-linecap': 'round',
  }));
  svg.appendChild(svgEl('polygon', {
    class: 'vm-nl-arrow',
    points: `${arrowTipX},${axisY} ${arrowTipX - 16},${axisY - 8} ${arrowTipX - 16},${axisY + 8}`,
  }));

  // 决定哪些刻度需要标数字
  const markSet = new Set<number>();
  if (spec.marks && spec.marks.length > 0) {
    for (let i = 0; i < spec.marks.length; i++) markSet.add(spec.marks[i]);
  } else {
    const count = Math.round(span / spec.step);
    const labelEvery = count <= 12 ? 1 : count <= 24 ? 2 : 5;
    for (let i = 0; i <= count; i++) {
      if (i % labelEvery === 0) markSet.add(spec.min + i * spec.step);
    }
  }

  // 绘制刻度线与刻度文字
  const tickCount = Math.round(span / spec.step);
  const dense = tickCount > 20;
  for (let i = 0; i <= tickCount; i++) {
    const val = round2(spec.min + i * spec.step);
    const x = xOf(val);
    const isHidden = spec.hiddenValue !== undefined && Math.abs(val - spec.hiddenValue) < 1e-6;
    const isLabeled = markSet.has(val);
    const isMajor = isLabeled || isHidden;
    const halfH = isMajor ? 11 : dense ? 5.5 : 7.5;

    svg.appendChild(svgEl('line', {
      class: `vm-nl-tick ${isMajor ? 'vm-nl-tick-major' : 'vm-nl-tick-minor'}`,
      x1: x,
      y1: axisY - halfH,
      x2: x,
      y2: axisY + halfH,
      'stroke-width': isMajor ? 3.5 : 2.5,
      'stroke-linecap': 'round',
    }));

    if (isHidden) {
      // 问号高亮徽章
      svg.appendChild(svgEl('circle', {
        class: 'vm-nl-hidden-dot',
        cx: x,
        cy: axisY,
        r: 7,
      }));
      svg.appendChild(svgEl('rect', {
        class: 'vm-nl-hidden-box',
        x: round2(x - 20),
        y: axisY + 18,
        width: 40,
        height: 36,
        rx: 9,
      }));
      const qText = svgEl('text', {
        class: 'vm-nl-hidden-text',
        x,
        y: axisY + 37,
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
        'font-size': 26,
      });
      qText.textContent = '?';
      svg.appendChild(qText);
    } else if (isLabeled) {
      const label = svgEl('text', {
        class: 'vm-nl-label',
        x,
        y: axisY + 36,
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
        'font-size': markSet.size > 11 ? 20 : 24,
      });
      label.textContent = String(val);
      svg.appendChild(label);
    }
  }

  // 若 hiddenValue 不在整步刻度上，仍补画问号标记
  if (spec.hiddenValue !== undefined) {
    const onGrid = Math.abs(((spec.hiddenValue - spec.min) / spec.step) - Math.round((spec.hiddenValue - spec.min) / spec.step)) < 1e-6;
    if (!onGrid) {
      const x = xOf(spec.hiddenValue);
      svg.appendChild(svgEl('circle', { class: 'vm-nl-hidden-dot', cx: x, cy: axisY, r: 7 }));
      svg.appendChild(svgEl('rect', {
        class: 'vm-nl-hidden-box',
        x: round2(x - 20),
        y: axisY + 18,
        width: 40,
        height: 36,
        rx: 9,
      }));
      const qText = svgEl('text', {
        class: 'vm-nl-hidden-text',
        x,
        y: axisY + 37,
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
        'font-size': 26,
      });
      qText.textContent = '?';
      svg.appendChild(qText);
    }
  }

  // 标记点（读数/估数）
  if (spec.markerAt !== undefined) {
    const mx = xOf(spec.markerAt);
    svg.appendChild(svgEl('polygon', {
      class: 'vm-nl-pin',
      points: `${mx},${axisY - 14} ${mx - 12},${axisY - 38} ${mx + 12},${axisY - 38}`,
    }));
    svg.appendChild(svgEl('circle', {
      class: 'vm-nl-marker-halo',
      cx: mx,
      cy: axisY,
      r: 13,
    }));
    svg.appendChild(svgEl('circle', {
      class: 'vm-nl-marker',
      cx: mx,
      cy: axisY,
      r: 8.5,
      'data-marker-at': spec.markerAt,
    }));
  }

  // 跳格弧线（单步 / 凑十两步 / 退位两步）
  if (spec.jumps && spec.jumps.length > 0) {
    const startX = xOf(spec.jumps[0].from);
    svg.appendChild(svgEl('circle', {
      class: 'vm-nl-jump-start',
      cx: startX,
      cy: axisY,
      r: 7.5,
    }));

    for (let i = 0; i < spec.jumps.length; i++) {
      const jump = spec.jumps[i];
      const x1 = xOf(jump.from);
      const x2 = xOf(jump.to);
      const isFwd = jump.to >= jump.from;
      const dist = Math.abs(x2 - x1);
      const arcH = Math.min(82, Math.max(46, dist * 0.42 + (i % 2) * 8));
      const midX = round2((x1 + x2) / 2);
      const ctrlY = round2(axisY - 10 - arcH * 1.38);
      const startY = axisY - 10;
      const endY = axisY - 12;

      const stepCls = `vm-nl-jump ${isFwd ? 'vm-nl-jump-fwd' : 'vm-nl-jump-bwd'} vm-nl-jump-step-${i % 2}`;
      svg.appendChild(svgEl('path', {
        class: `${stepCls} vm-nl-jump-arc`,
        d: `M ${x1} ${startY} Q ${midX} ${ctrlY} ${x2} ${endY}`,
        fill: 'none',
        'stroke-width': 4,
        'stroke-linecap': 'round',
      }));

      // 弧线末端的方向箭头（沿贝塞尔切线指向落点）
      const tx = x2 - midX;
      const ty = endY - ctrlY;
      const len = Math.sqrt(tx * tx + ty * ty) || 1;
      const ux = tx / len;
      const uy = ty / len;
      const px = -uy;
      const py = ux;
      const ah = 12;
      const aw = 6.5;
      const bx = x2 - ux * ah;
      const by = endY - uy * ah;
      svg.appendChild(svgEl('polygon', {
        class: `${stepCls} vm-nl-jump-head`,
        points: `${x2},${endY} ${round2(bx + px * aw)},${round2(by + py * aw)} ${round2(bx - px * aw)},${round2(by - py * aw)}`,
      }));

      // 弧顶数字胶囊标签（如 +2 / +3 / −5）
      const peakY = round2(0.25 * startY + 0.5 * ctrlY + 0.25 * endY);
      const labelText = jump.label || (isFwd ? `+${jump.to - jump.from}` : `−${jump.from - jump.to}`);
      const pillW = Math.max(48, labelText.length * 16 + 18);
      const pillY = round2(Math.max(10, peakY - 26));
      svg.appendChild(svgEl('rect', {
        class: `${stepCls} vm-nl-jump-pill`,
        x: round2(midX - pillW / 2),
        y: pillY,
        width: pillW,
        height: 30,
        rx: 15,
      }));
      const txt = svgEl('text', {
        class: 'vm-nl-jump-label',
        x: midX,
        y: round2(pillY + 15.5),
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
        'font-size': 21,
      });
      txt.textContent = labelText;
      svg.appendChild(txt);
    }

    // 最终落点高亮圆环
    const lastVal = spec.jumps[spec.jumps.length - 1].to;
    const endX = xOf(lastVal);
    svg.appendChild(svgEl('circle', {
      class: 'vm-nl-jump-end',
      cx: endX,
      cy: axisY,
      r: 8.5,
      'stroke-width': 3.5,
    }));
  }

  return svg;
}
