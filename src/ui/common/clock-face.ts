// 认识钟表 · 钟面渲染器（纯函数：结构化数据进，SVG 元素出，不接受任何字符串 markup）。
import { CLOCK_VIEW, clockAriaLabel, clockGeometry } from '../../core/clock';
import type { ClockMeta, ClockSpec } from '../../core/types';
import { h } from './dom';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag: string, attrs: Record<string, string | number>): SVGElement {
  const el = document.createElementNS(SVG_NS, tag);
  for (const key of Object.keys(attrs)) el.setAttribute(key, String(attrs[key]));
  return el;
}

function line(className: string, x1: number, y1: number, x2: number, y2: number, width: number, extra?: Record<string, string>): SVGElement {
  const attrs: Record<string, string | number> = {
    class: className, x1, y1, x2, y2, 'stroke-width': width, 'stroke-linecap': 'round',
  };
  if (extra) for (const k of Object.keys(extra)) attrs[k] = extra[k];
  return svgEl('line', attrs);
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
  }) as SVGSVGElement;

  svg.appendChild(svgEl('circle', {
    class: 'clock-dial', cx: geo.cx, cy: geo.cy, r: geo.radius,
  }));
  svg.appendChild(svgEl('circle', {
    class: 'clock-ring', cx: geo.cx, cy: geo.cy, r: geo.radius - 1.5, fill: 'none', 'stroke-width': 3,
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
      Math.round((geo.cx + Math.sin(rad) * inner) * 100) / 100,
      Math.round((geo.cy - Math.cos(rad) * inner) * 100) / 100,
      Math.round((geo.cx + Math.sin(rad) * outer) * 100) / 100,
      Math.round((geo.cy - Math.cos(rad) * outer) * 100) / 100,
      isHour ? 3 : 1.2,
    ));
  }

  for (let n = 1; n <= 12; n++) {
    const rad = (n * 30 * Math.PI) / 180;
    const text = svgEl('text', {
      class: 'clock-number',
      x: Math.round((geo.cx + Math.sin(rad) * CLOCK_VIEW.numberRadius) * 100) / 100,
      y: Math.round((geo.cy - Math.cos(rad) * CLOCK_VIEW.numberRadius) * 100) / 100,
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      'font-size': CLOCK_VIEW.numberSize,
    });
    text.textContent = String(n);
    svg.appendChild(text);
  }

  svg.appendChild(line('clock-hand clock-hand-hour', geo.cx, geo.cy, geo.hourTip.x, geo.hourTip.y, geo.hourWidth, { 'data-hand': 'hour' }));
  svg.appendChild(line('clock-hand clock-hand-minute', geo.cx, geo.cy, geo.minuteTip.x, geo.minuteTip.y, geo.minuteWidth, { 'data-hand': 'minute' }));
  svg.appendChild(svgEl('circle', {
    class: 'clock-pin', cx: geo.cx, cy: geo.cy, r: CLOCK_VIEW.pinRadius,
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