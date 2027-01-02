// 认识钟表 · 钟面渲染器（纯函数：结构化数据进，SVG 元素出，不接受任何字符串 markup）。
import { CLOCK_VIEW, clockAriaLabel, clockGeometry, clockHandTip } from '../../core/questions/clock';
import type { ClockMeta, ClockSpec } from '../../core/types';
import { h } from './dom';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag: string, attrs: Record<string, string | number>): SVGElement {
  const el = document.createElementNS(SVG_NS, tag);
  for (const key of Object.keys(attrs)) el.setAttribute(key, String(attrs[key]));
  return el;
}

function line(className: string, x1: number, y1: number, x2: number, y2: number, width: number): SVGElement {
  return svgEl('line', {
    class: className,
    x1: round2(x1), y1: round2(y1), x2: round2(x2), y2: round2(y2),
    'stroke-width': width, 'stroke-linecap': 'round',
  });
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** 菱形叶状指针：尾部短尖、靠近轴心略宽、指向尖端收细，轴心仍落在线上。 */
function handPath(cx: number, cy: number, angle: number, length: number, tail: number, width: number): string {
  const rad = (angle * Math.PI) / 180;
  const ux = Math.sin(rad);
  const uy = -Math.cos(rad);
  const px = Math.cos(rad);
  const py = Math.sin(rad);
  const shoulder = length * 0.16;
  const backX = cx - ux * tail;
  const backY = cy - uy * tail;
  const tipX = cx + ux * length;
  const tipY = cy + uy * length;
  const aX = cx + px * (width / 2) + ux * shoulder;
  const aY = cy + py * (width / 2) + uy * shoulder;
  const bX = cx - px * (width / 2) + ux * shoulder;
  const bY = cy - py * (width / 2) + uy * shoulder;
  return [
    `M${round2(backX)} ${round2(backY)}`,
    `L${round2(aX)} ${round2(aY)}`,
    `L${round2(tipX)} ${round2(tipY)}`,
    `L${round2(bX)} ${round2(bY)}`,
    'Z',
  ].join(' ');
}

/** 生成一个钟面 SVG（viewBox 200×200）。指针角度由时钟数据连续计算，8:30 的时针落在 8 和 9 正中。 */
export function createClockFace(spec: ClockSpec): SVGSVGElement {
  const geo = clockGeometry(spec);
  const svg = svgEl('svg', {
    class: 'clock-face',
    viewBox: `0 0 ${CLOCK_VIEW.size} ${CLOCK_VIEW.size}`,
    role: 'img',
    'aria-label': clockAriaLabel(spec),
    'data-hour': spec.hour,
    'data-minute': spec.minute,
    ...(spec.second !== undefined ? { 'data-second': spec.second } : {}),
    ...(spec.snapHour ? { 'data-snap-hour': '1' } : {}),
  }) as SVGSVGElement;

  // 表壳金边 + 表盘 + 内圈细线，三层同心圆做出钟表的立体边沿。
  svg.appendChild(svgEl('circle', {
    class: 'clock-bezel', cx: geo.cx, cy: geo.cy, r: CLOCK_VIEW.radius + 3,
  }));
  svg.appendChild(svgEl('circle', {
    class: 'clock-dial', cx: geo.cx, cy: geo.cy, r: geo.radius,
  }));
  svg.appendChild(svgEl('circle', {
    class: 'clock-hairline', cx: geo.cx, cy: geo.cy, r: CLOCK_VIEW.hairlineRadius, fill: 'none',
  }));
  svg.appendChild(svgEl('circle', {
    class: 'clock-hub-ring', cx: geo.cx, cy: geo.cy, r: 15, fill: 'none',
  }));

  const ticks = spec.minuteTicks ? 60 : 12;
  for (let i = 0; i < ticks; i++) {
    const angle = (360 / ticks) * i;
    const rad = (angle * Math.PI) / 180;
    const isHour = spec.minuteTicks ? i % 5 === 0 : true;
    const outer = CLOCK_VIEW.tickOuter;
    const inner = spec.minuteTicks && !isHour ? CLOCK_VIEW.minuteTickInner : CLOCK_VIEW.tickInner;
    svg.appendChild(line(
      `clock-tick ${isHour ? 'clock-tick-hour' : 'clock-tick-minute'}`,
      geo.cx + Math.sin(rad) * inner,
      geo.cy - Math.cos(rad) * inner,
      geo.cx + Math.sin(rad) * outer,
      geo.cy - Math.cos(rad) * outer,
      isHour ? 4.2 : 1.7,
    ));
  }

  for (let n = 1; n <= 12; n++) {
    const rad = (n * 30 * Math.PI) / 180;
    const text = svgEl('text', {
      class: `clock-number${n >= 10 ? ' clock-number-wide' : ''}`,
      x: round2(geo.cx + Math.sin(rad) * CLOCK_VIEW.numberRadius),
      y: round2(geo.cy - Math.cos(rad) * CLOCK_VIEW.numberRadius),
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      'font-size': n >= 10 ? CLOCK_VIEW.numberSizeWide : CLOCK_VIEW.numberSize,
    });
    text.textContent = String(n);
    svg.appendChild(text);
  }

  // 指针先画一层轻投影，再画叶状指针本体；中心轴帽压在指针上方。
  const hourPath = handPath(geo.cx, geo.cy, geo.hourAngle, geo.hourLength, CLOCK_VIEW.hourTail, geo.hourWidth);
  const minutePath = handPath(geo.cx, geo.cy, geo.minuteAngle, geo.minuteLength, CLOCK_VIEW.minuteTail, geo.minuteWidth);
  svg.appendChild(svgEl('path', { class: 'clock-hand-shadow', d: hourPath, transform: 'translate(1.4 2.2)' }));
  svg.appendChild(svgEl('path', { class: 'clock-hand-shadow', d: minutePath, transform: 'translate(1.4 2.2)' }));
  svg.appendChild(svgEl('path', { class: 'clock-hand clock-hand-hour', d: hourPath, 'data-hand': 'hour' }));
  svg.appendChild(svgEl('path', { class: 'clock-hand clock-hand-minute', d: minutePath, 'data-hand': 'minute' }));
  if (geo.secondAngle !== undefined && geo.secondLength !== undefined && geo.secondTip) {
    const rad = (geo.secondAngle * Math.PI) / 180;
    const backX = geo.cx - Math.sin(rad) * CLOCK_VIEW.secondTail;
    const backY = geo.cy + Math.cos(rad) * CLOCK_VIEW.secondTail;
    const secLine = line(
      'clock-hand clock-hand-second',
      backX, backY, geo.secondTip.x, geo.secondTip.y,
      geo.secondWidth ?? CLOCK_VIEW.secondWidth,
    );
    secLine.setAttribute('data-hand', 'second');
    svg.appendChild(secLine);
    svg.appendChild(svgEl('circle', {
      class: 'clock-hand-second-dot',
      cx: round2(backX),
      cy: round2(backY),
      r: 3.1,
    }));
    svg.setAttribute('data-second-tip', `${geo.secondTip.x},${geo.secondTip.y}`);
  }
  // 保留两针尖端坐标供视觉核对（与核心几何一致）。
  const hourTip = clockHandTip(geo.hourAngle, geo.hourLength);
  const minuteTip = clockHandTip(geo.minuteAngle, geo.minuteLength);
  svg.setAttribute('data-hour-tip', `${hourTip.x},${hourTip.y}`);
  svg.setAttribute('data-minute-tip', `${minuteTip.x},${minuteTip.y}`);

  svg.appendChild(svgEl('circle', {
    class: 'clock-pin', cx: geo.cx, cy: geo.cy, r: CLOCK_VIEW.pinRadius,
  }));
  svg.appendChild(svgEl('circle', {
    class: 'clock-pin-core', cx: geo.cx, cy: geo.cy, r: CLOCK_VIEW.pinRadius - 3.2,
  }));
  svg.appendChild(svgEl('circle', {
    class: 'clock-pin-glint', cx: geo.cx - 2.1, cy: geo.cy - 2.1, r: 1.5,
  }));
  return svg;
}

/** 题面钟面区：单个钟面或双钟面（带「出发」「到达」标签）。 */
export function createClockPrompt(meta: ClockMeta): HTMLElement {
  const double = meta.faces.length > 1;
  const wrap = h('div', { class: `clock-prompt${double ? ' clock-prompt-double' : ''}` });
  for (const face of meta.faces) {
    const item = h('div', { class: 'clock-face-item' });
    if (face.caption) item.appendChild(h('span', { class: 'clock-caption' }, face.caption));
    item.appendChild(createClockFace(face));
    wrap.appendChild(item);
  }
  return wrap;
}
