// 24 × 24 定制双层线性/微填充 SVG 图标；纯离线内联，沿用 currentColor。
const NS = 'http://www.w3.org/2000/svg';

type ShapeDef =
  | { tag: 'path'; d: string; fill?: string; opacity?: string; sw?: string }
  | { tag: 'circle'; cx: string; cy: string; r: string; fill?: string; opacity?: string }
  | { tag: 'rect'; x: string; y: string; width: string; height: string; rx?: string; fill?: string; opacity?: string };

const ICONS: Record<string, ShapeDef[]> = {
  moonStar: [
    { tag: 'path', d: 'M19 15.5A8 8 0 0 1 8.5 5a8 8 0 1 0 10.5 10.5Z', fill: 'currentColor', opacity: '.2' },
    { tag: 'path', d: 'M19 15.5A8 8 0 0 1 8.5 5a8 8 0 1 0 10.5 10.5Z' },
    { tag: 'path', d: 'M17.5 3.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8Z', fill: 'currentColor', sw: '1.5' },
  ],
  sun: [
    { tag: 'circle', cx: '12', cy: '12', r: '4.6', fill: 'currentColor', opacity: '.24' },
    { tag: 'circle', cx: '12', cy: '12', r: '4.6' },
    { tag: 'path', d: 'M12 2.5v2.2m0 14.6v2.2M2.5 12h2.2m14.6 0h2.2M5.3 5.3l1.6 1.6m10.2 10.2 1.6 1.6M5.3 18.7l1.6-1.6m10.2-10.2 1.6-1.6', opacity: '.85' },
  ],
  sunsetCloud: [
    { tag: 'path', d: 'M7.5 15a4.5 4.5 0 1 1 9 0', fill: 'currentColor', opacity: '.24' },
    { tag: 'path', d: 'M7.5 15a4.5 4.5 0 1 1 9 0' },
    { tag: 'path', d: 'M3 16h18M5.5 20h13' },
    { tag: 'path', d: 'M12 3.5v2.8M5 8.5l2 1.7m12-1.7-2 1.7', opacity: '.82' },
  ],
  trophy: [
    { tag: 'path', d: 'M7 3.5h10v5.5a5 5 0 0 1-10 0Z', fill: 'currentColor', opacity: '.2' },
    { tag: 'path', d: 'M7 3.5h10v5.5a5 5 0 0 1-10 0ZM12 14v6m-4.5.5h9' },
    { tag: 'path', d: 'M7 5.5H3.5V7a4.5 4.5 0 0 0 4.5 4.5M17 5.5h3.5V7A4.5 4.5 0 0 1 16 11.5', opacity: '.8' },
  ],
  music: [
    { tag: 'path', d: 'M9 17.5V5.5l11-2v12' },
    { tag: 'circle', cx: '6.5', cy: '18', r: '2.5', fill: 'currentColor', opacity: '.28' },
    { tag: 'circle', cx: '6.5', cy: '18', r: '2.5' },
    { tag: 'circle', cx: '17.5', cy: '16', r: '2.5', fill: 'currentColor', opacity: '.28' },
    { tag: 'circle', cx: '17.5', cy: '16', r: '2.5' },
  ],
  volumeOn: [
    { tag: 'path', d: 'M3.5 9.5h4l5-4.8v14.6l-5-4.8h-4Z', fill: 'currentColor', opacity: '.22' },
    { tag: 'path', d: 'M3.5 9.5h4l5-4.8v14.6l-5-4.8h-4Z' },
    { tag: 'path', d: 'M16 8.5a5 5 0 0 1 0 7m2.8-9.8a8.8 8.8 0 0 1 0 12.6', opacity: '.85' },
  ],
  volumeOff: [
    { tag: 'path', d: 'M3.5 9.5h4l5-4.8v14.6l-5-4.8h-4Z', fill: 'currentColor', opacity: '.18' },
    { tag: 'path', d: 'M3.5 9.5h4l5-4.8v14.6l-5-4.8h-4Z' },
    { tag: 'path', d: 'M16 9.5l5 5m0-5-5 5', opacity: '.9' },
  ],
  fullscreen: [
    { tag: 'path', d: 'M3.5 9V3.5H9m6 0h5.5V9m0 6v5.5H15m-6 0H3.5V15' },
  ],
  arrowLeft: [
    { tag: 'path', d: 'M10.5 5.5 4 12l6.5 6.5M4.5 12H20' },
  ],
  swords: [
    { tag: 'path', d: 'M4 4l4 1 11.5 11.5-2.5 2.5L5.5 7.5Z', fill: 'currentColor', opacity: '.2' },
    { tag: 'path', d: 'M4 4l4 1 11.5 11.5-2.5 2.5L5.5 7.5Zm10.5 16.5 5-5M15 9l2.5-4L20 4l-1 2.5-4 2.5M4 20l5.5-5.5m-4.5-1 5.5 5.5' },
  ],
  book: [
    { tag: 'path', d: 'M12 6.5C8.5 3.8 4.8 3.6 2.5 4.8v14c2.3-1.2 6-1 9.5 1.7 3.5-2.7 7.2-2.9 9.5-1.7v-14c-2.3-1.2-6-1-9.5 1.7Z', fill: 'currentColor', opacity: '.18' },
    { tag: 'path', d: 'M12 6.5C8.5 3.8 4.8 3.6 2.5 4.8v14c2.3-1.2 6-1 9.5 1.7 3.5-2.7 7.2-2.9 9.5-1.7v-14c-2.3-1.2-6-1-9.5 1.7Zm0 0v14' },
  ],
  userPick: [
    { tag: 'circle', cx: '9.5', cy: '7.5', r: '3.8', fill: 'currentColor', opacity: '.2' },
    { tag: 'circle', cx: '9.5', cy: '7.5', r: '3.8' },
    { tag: 'path', d: 'M2.5 19.5c.8-4.3 4.3-6.2 8.5-5.8' },
    { tag: 'path', d: 'M15 16.5l2.2 2.2 4.8-5', opacity: '.9' },
  ],
  dice: [
    { tag: 'rect', x: '3.5', y: '3.5', width: '17', height: '17', rx: '3.5', fill: 'currentColor', opacity: '.16' },
    { tag: 'rect', x: '3.5', y: '3.5', width: '17', height: '17', rx: '3.5' },
    { tag: 'circle', cx: '8.5', cy: '8.5', r: '1.1', fill: 'currentColor' },
    { tag: 'circle', cx: '12', cy: '12', r: '1.1', fill: 'currentColor' },
    { tag: 'circle', cx: '15.5', cy: '15.5', r: '1.1', fill: 'currentColor' },
  ],
  plus: [
    { tag: 'path', d: 'M12 4.5v15M4.5 12h15' },
  ],
  check: [
    { tag: 'path', d: 'M4.5 12.5l5 5L19.5 6.5', sw: '2.6' },
  ],
  cross: [
    { tag: 'path', d: 'M6 6l12 12M6 18 18 6', sw: '2.5' },
  ],
  replay: [
    { tag: 'path', d: 'M4.5 10.5a7.8 7.8 0 1 1 1.4 7.2' },
    { tag: 'path', d: 'M4.5 4.8v5.7h5.7' },
  ],
  pause: [
    { tag: 'rect', x: '6', y: '5', width: '4', height: '14', rx: '1.5', fill: 'currentColor', opacity: '.28' },
    { tag: 'rect', x: '6', y: '5', width: '4', height: '14', rx: '1.5' },
    { tag: 'rect', x: '14', y: '5', width: '4', height: '14', rx: '1.5', fill: 'currentColor', opacity: '.28' },
    { tag: 'rect', x: '14', y: '5', width: '4', height: '14', rx: '1.5' },
  ],
  clock: [
    { tag: 'circle', cx: '12', cy: '12.5', r: '8', fill: 'currentColor', opacity: '.2' },
    { tag: 'circle', cx: '12', cy: '12.5', r: '8' },
    { tag: 'path', d: 'M12 8v4.8l3.2 2M9 2.8h6', opacity: '.9' },
  ],
  shield: [
    { tag: 'path', d: 'M12 2.5l7.5 3v5.8c0 5-3.2 8.4-7.5 10.2-4.3-1.8-7.5-5.2-7.5-10.2V5.5Z', fill: 'currentColor', opacity: '.28' },
    { tag: 'path', d: 'M12 2.5l7.5 3v5.8c0 5-3.2 8.4-7.5 10.2-4.3-1.8-7.5-5.2-7.5-10.2V5.5Z' },
    { tag: 'path', d: 'M9 12l2.2 2.2L15.5 9.8', opacity: '.92' },
  ],
  bolt: [
    { tag: 'path', d: 'M13.5 2.5 5 13.5h6.5l-1 8 8.5-11h-6.5Z', fill: 'currentColor', opacity: '.3' },
    { tag: 'path', d: 'M13.5 2.5 5 13.5h6.5l-1 8 8.5-11h-6.5Z' },
  ],
  crown: [
    { tag: 'path', d: 'M3.5 17.5 5 7.5l4.5 4 2.5-5.5 2.5 5.5 4.5-4 1.5 10Z', fill: 'currentColor', opacity: '.28' },
    { tag: 'path', d: 'M3.5 17.5 5 7.5l4.5 4 2.5-5.5 2.5 5.5 4.5-4 1.5 10Zm1.5 3h14' },
  ],
  sparkle: [
    { tag: 'path', d: 'M12 2.5l2.2 7.3L21.5 12l-7.3 2.2L12 21.5l-2.2-7.3L2.5 12l7.3-2.2Z', fill: 'currentColor', opacity: '.28' },
    { tag: 'path', d: 'M12 2.5l2.2 7.3L21.5 12l-7.3 2.2L12 21.5l-2.2-7.3L2.5 12l7.3-2.2Z' },
  ],
  keyboard: [
    { tag: 'rect', x: '2.5', y: '5.5', width: '19', height: '13', rx: '2.5', fill: 'currentColor', opacity: '.18' },
    { tag: 'rect', x: '2.5', y: '5.5', width: '19', height: '13', rx: '2.5' },
    { tag: 'path', d: 'M6 9.5h1.5m2.5 0h1.5m2.5 0h1.5m2.5 0h1M6 13h1.5m2.5 0h1.5m2.5 0h1.5m2.5 0h1M8 16h8' },
  ],
};

export type IconName =
  | 'moonStar' | 'sun' | 'sunsetCloud' | 'trophy' | 'music'
  | 'volumeOn' | 'volumeOff' | 'fullscreen' | 'arrowLeft'
  | 'swords' | 'book' | 'userPick' | 'dice' | 'plus'
  | 'check' | 'cross' | 'replay' | 'pause' | 'shield'
  | 'bolt' | 'crown' | 'sparkle' | 'keyboard' | 'speaker' | 'clock';

export function icon(name: IconName, size = 30): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'ui-icon');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.1');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');

  const shapes = ICONS[name === 'speaker' ? 'volumeOn' : name] || ICONS.sparkle;
  for (let i = 0; i < shapes.length; i++) {
    const def = shapes[i];
    const el = document.createElementNS(NS, def.tag);
    if (def.tag === 'path') {
      el.setAttribute('d', def.d);
      if (def.sw) el.setAttribute('stroke-width', def.sw);
    } else if (def.tag === 'circle') {
      el.setAttribute('cx', def.cx);
      el.setAttribute('cy', def.cy);
      el.setAttribute('r', def.r);
    } else {
      el.setAttribute('x', def.x);
      el.setAttribute('y', def.y);
      el.setAttribute('width', def.width);
      el.setAttribute('height', def.height);
      if (def.rx) el.setAttribute('rx', def.rx);
    }
    if (def.fill) el.setAttribute('fill', def.fill);
    if (def.opacity) el.setAttribute('opacity', def.opacity);
    svg.appendChild(el);
  }
  return svg;
}

/** 标题顶部典藏星盘冠冕弧饰（纯离线内联 SVG） */
export function titleCrestSvg(): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 520 52');
  svg.setAttribute('width', '520');
  svg.setAttribute('height', '52');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'sc-title-crest');
  svg.innerHTML =
    '<path d="M40 34 C130 12, 200 10, 232 24 M480 34 C390 12, 320 10, 288 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".62"/>' +
    '<path d="M105 34 C165 20, 208 20, 236 28 M415 34 C355 20, 312 20, 284 28" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" opacity=".38"/>' +
    '<circle cx="40" cy="34" r="3" fill="currentColor" opacity=".7"/>' +
    '<circle cx="480" cy="34" r="3" fill="currentColor" opacity=".7"/>' +
    '<path d="M260 4 L265 18 L279 23 L265 28 L260 42 L255 28 L241 23 L255 18 Z" fill="currentColor" opacity=".95"/>' +
    '<circle cx="212" cy="23" r="2.6" fill="currentColor" opacity=".7"/>' +
    '<circle cx="308" cy="23" r="2.6" fill="currentColor" opacity=".7"/>';
  return svg;
}

/**
 * 学院印记（V07 · docs/design/visual/visual-craft.md §四）：从星盘冠冕提取四角星、短弧与打开
 * 书页重组的原创 SVG。64 单位画布、约 3 单位笔画，currentColor 继承主题；
 * 32px 以下只保留星与书页。装饰图形不接收点击，读屏忽略。
 */
export function academyCrestSvg(px = 80): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  const detailed = px >= 32;
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('width', String(px));
  svg.setAttribute('height', String(px));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'academy-crest');
  const star =
    '<path d="M32 4 34.8 11.2 42 14 34.8 16.8 32 24 29.2 16.8 22 14 29.2 11.2 Z" fill="currentColor" opacity=".9"/>';
  const book =
    '<path d="M32 30c-5.6-4-11-4.4-14.6-2.6v20.4c3.6-1.8 9-1.4 14.6 2.6 5.6-4 11-4.4 14.6-2.6V27.4C43 25.6 37.6 26 32 30Z" fill="currentColor" opacity=".16"/>' +
    '<path d="M32 30c-5.6-4-11-4.4-14.6-2.6v20.4c3.6-1.8 9-1.4 14.6 2.6 5.6-4 11-4.4 14.6-2.6V27.4C43 25.6 37.6 26 32 30Zm0 0v20.4" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round"/>';
  const arcs = detailed
    ? '<path d="M10 22c4.2-6.4 10-9 14.6-7.4M54 22c-4.2-6.4-10-9-14.6-7.4" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" opacity=".62"/>' +
      '<circle cx="10.8" cy="22.6" r="2.4" fill="currentColor" opacity=".7"/>' +
      '<circle cx="53.2" cy="22.6" r="2.4" fill="currentColor" opacity=".7"/>'
    : '';
  svg.innerHTML = arcs + star + book;
  return svg;
}

export type ElementKind =
  | 'fire' | 'ice' | 'thunder' | 'steel' | 'leaf' | 'star'
  | 'water' | 'wind' | 'sand' | 'ink' | 'chime' | 'moon'
  | 'staff' | 'rake' | 'beads' | 'dragon'
  | 'fan' | 'axe' | 'halberd' | 'lotus' | 'pebble' | 'drum' | 'claw' | 'plume' | 'dance' | 'horn' | 'echo' | 'surge';

const IMPACT_PALETTE: Record<ElementKind, { core: string; mid: string; outer: string }> = {
  fire: { core: '#fffbe0', mid: '#ffba42', outer: '#ff5126' },
  ice: { core: '#ffffff', mid: '#9ef2ff', outer: '#2fb8ff' },
  thunder: { core: '#ffffff', mid: '#fff080', outer: '#ffb81c' },
  steel: { core: '#f2fffd', mid: '#8ff7eb', outer: '#22b8aa' },
  leaf: { core: '#f8ffe6', mid: '#c6f56e', outer: '#4ea83b' },
  star: { core: '#fff8ff', mid: '#f3b7ff', outer: '#b965f5' },
  water: { core: '#f2fbff', mid: '#78d4ff', outer: '#1c78f2' },
  wind: { core: '#f2fff9', mid: '#8cffd8', outer: '#14b882' },
  sand: { core: '#fff9e6', mid: '#f3c677', outer: '#b87128' },
  ink: { core: '#fbf2ff', mid: '#d89cf2', outer: '#5b399c' },
  chime: { core: '#fffce8', mid: '#ffd86b', outer: '#e06438' },
  moon: { core: '#fffdf0', mid: '#a8dcff', outer: '#497be8' },
  staff: { core: '#fffbe6', mid: '#ffd24d', outer: '#e84820' },
  rake: { core: '#fff5f8', mid: '#ffb0c4', outer: '#d9577b' },
  beads: { core: '#f0fffc', mid: '#7ae8d8', outer: '#22877a' },
  dragon: { core: '#f5feff', mid: '#9eeaff', outer: '#2996c9' },
  fan: { core: '#f0fff6', mid: '#88f5be', outer: '#1f9e60' },
  axe: { core: '#fff6eb', mid: '#ffb278', outer: '#b84220' },
  pebble: { core: '#fff1c5', mid: '#dfab73', outer: '#904f42' },
  claw: { core: '#fff4da', mid: '#ffc565', outer: '#a65c30' },
  dance: { core: '#fff8e6', mid: '#ffe29b', outer: '#e25b49' },
  horn: { core: '#fff8e6', mid: '#fff2c9', outer: '#b78b4b' },
  echo: { core: '#fff8e6', mid: '#e2c3ff', outer: '#9770cd' },
  surge: { core: '#fff8e6', mid: '#abf6ff', outer: '#259fba' },
  plume: { core: '#fff4cd', mid: '#ff8756', outer: '#be3548' },
  drum: { core: '#efffff', mid: '#6bedde', outer: '#237c94' },
  lotus: { core: '#fffbe8', mid: '#ff9678', outer: '#e63946' },
  halberd: { core: '#f5fbff', mid: '#9cc8ff', outer: '#2f6de0' },
};

/** 兼容 Chrome 61 的 6 属性 SVG 受击爆裂纹章（替代 repeating-conic-gradient） */
export function impactBurstSvg(element: ElementKind): SVGSVGElement {
  const c = IMPACT_PALETTE[element];
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 140 140');
  svg.setAttribute('width', '140');
  svg.setAttribute('height', '140');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'bt-impact-svg');
  svg.innerHTML =
    `<circle cx="70" cy="70" r="46" fill="none" stroke="${c.outer}" stroke-width="5" opacity=".72"/>` +
    `<circle cx="70" cy="70" r="30" fill="none" stroke="${c.mid}" stroke-width="3" opacity=".88"/>` +
    `<path d="M70 4 L78 46 L116 24 L94 62 L136 70 L94 78 L116 116 L78 94 L70 136 L62 94 L24 116 L46 78 L4 70 L46 62 L24 24 L62 46 Z" fill="${c.mid}" opacity=".9"/>` +
    `<path d="M70 22 L76 54 L104 42 L86 64 L118 70 L86 76 L104 98 L76 86 L70 118 L64 86 L36 98 L54 76 L22 70 L54 64 L36 42 L64 54 Z" fill="${c.core}"/>`;
  return svg;
}

/** 6 属性专属 SVG 弹道核心（含高速拖尾与高光层，100% 兼容 Chrome 61） */
export function projectileSvg(element: ElementKind): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 110 64');
  svg.setAttribute('width', '110');
  svg.setAttribute('height', '64');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'bt-proj-svg');
  if (element === 'pebble') {
    svg.innerHTML = '<path d="M6 43 Q28 25 61 25L43 33Z" fill="#ffc784"/><path d="M58 30l12-15 22 2 10 15-16 12-23-3Z" fill="#aa7654" stroke="#ffdb99" stroke-width="4"/>';
  } else if (element === 'claw') {
    svg.innerHTML = '<path d="M8 30Q48 4 99 10L51 21ZM12 45Q57 17 105 22L56 34ZM22 56Q63 33 99 35L61 47Z" fill="#ffbe63" stroke="#a35b32" stroke-width="2"/>';
  } else if (element === 'dance') {
    svg.innerHTML = '<path d="M23 42l23-25 18 14-26 22z M58 31l18-19 14 10-19 22z" fill="#e25b49" stroke="#ffe29b" stroke-width="5" stroke-linejoin="round"/>';
  } else if (element === 'horn') {
    svg.innerHTML = '<path d="M7 42L101 14 68 41 49 37 28 46Z" fill="#b78b4b" stroke="#fff2c9" stroke-width="5" stroke-linejoin="round"/>';
  } else if (element === 'echo') {
    svg.innerHTML = '<path d="M18 41Q27 8 38 33T58 30T80 29T99 23" fill="none" stroke="#e2c3ff" stroke-width="5" stroke-linejoin="round"/>';
  } else if (element === 'surge') {
    svg.innerHTML = '<path d="M6 41Q30 17 46 29Q66 49 98 13Q94 49 64 48Q40 38 6 48Z" fill="#259fba" stroke="#abf6ff" stroke-width="5" stroke-linejoin="round"/>';
  } else if (element === 'plume') {
    svg.innerHTML = '<path d="M7 48Q26 8 100 14Q86 34 64 39L67 30L50 44Z" fill="#e6554e"/><path d="M9 51Q51 30 94 17" fill="none" stroke="#ffda98" stroke-width="4"/>';
  } else if (element === 'drum') {
    svg.innerHTML = '<path d="M24 12q32 20 0 40m24-44q40 24 0 48m24-46q37 22 0 44" fill="none" stroke="#70e8dc" stroke-width="7"/>';
  } else if (element === 'lotus') {
    svg.innerHTML = '<path d="M2 40 Q17 8 40 29 T78 27 Q61 52 38 37 T2 40Z" fill="#ec3c50"/>' +
      '<circle cx="82" cy="31" r="21" fill="none" stroke="#dc861e" stroke-width="9"/>' +
      '<circle cx="82" cy="30" r="22" fill="none" stroke="#fff09d" stroke-width="3"/>';
  } else if (element === 'fire') {
    svg.innerHTML =
      '<path d="M6 32 C28 16, 54 12, 92 22 C104 26, 108 32, 92 42 C54 52, 28 48, 6 32 Z" fill="#ff5a26" opacity=".82"/>' +
      '<path d="M24 32 C44 20, 66 18, 94 27 C102 30, 102 34, 94 37 C66 46, 44 44, 24 32 Z" fill="#ffbe3b"/>' +
      '<ellipse cx="80" cy="32" rx="14" ry="8" fill="#fffbe0"/>';
  } else if (element === 'ice') {
    svg.innerHTML =
      '<path d="M8 32 L54 16 L104 32 L54 48 Z" fill="#2fb8ff" opacity=".88"/>' +
      '<path d="M26 32 L58 21 L98 32 L58 43 Z" fill="#b8f4ff"/>' +
      '<path d="M46 32 L64 26 L92 32 L64 38 Z" fill="#ffffff"/>';
  } else if (element === 'thunder') {
    svg.innerHTML =
      '<path d="M6 34 L44 12 L40 28 L76 14 L64 32 L106 24 L56 54 L62 36 L26 48 Z" fill="#ffb81c" opacity=".9"/>' +
      '<path d="M18 33 L46 18 L43 30 L74 20 L65 33 L96 27 L59 48 L64 35 L32 43 Z" fill="#fffce0"/>';
  } else if (element === 'steel') {
    svg.innerHTML =
      '<path d="M56 6 C84 6, 102 18, 102 32 C102 46, 84 58, 56 58 C74 48, 82 40, 82 32 C82 24, 74 16, 56 6 Z" fill="#2ec4b6"/>' +
      '<path d="M36 12 C62 12, 82 20, 82 32 C82 44, 62 52, 36 52 C52 44, 60 38, 60 32 C60 26, 52 20, 36 12 Z" fill="#9ff9ef" opacity=".9"/>' +
      '<path d="M68 13 C86 16, 95 23, 95 32 C95 41, 86 48, 68 51" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round"/>';
  } else if (element === 'leaf') {
    svg.innerHTML =
      '<path d="M12 42 C34 10, 74 8, 104 26 C80 54, 40 56, 12 42 Z" fill="#4eb842"/>' +
      '<path d="M24 39 C44 17, 74 16, 96 27 C76 46, 46 48, 24 39 Z" fill="#c7f56e"/>' +
      '<path d="M20 40 C48 33, 72 29, 96 27" fill="none" stroke="#f7ffe0" stroke-width="3" stroke-linecap="round"/>';
  } else if (element === 'water') {
    svg.innerHTML =
      '<path d="M8 38 C28 16, 56 8, 96 24 C106 28, 104 40, 88 46 C58 56, 28 52, 8 38 Z" fill="#2585ff" opacity=".86"/>' +
      '<path d="M22 36 C42 20, 66 16, 92 28 C98 31, 96 38, 86 41 C62 48, 38 46, 22 36 Z" fill="#7ad8ff"/>' +
      '<path d="M46 28 C62 23, 78 24, 90 31" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round"/>' +
      '<circle cx="28" cy="18" r="4" fill="#b8f0ff"/>' +
      '<circle cx="42" cy="52" r="3.5" fill="#9ee4ff"/>';
  } else if (element === 'wind') {
    svg.innerHTML =
      '<path d="M8 34 C34 14, 68 10, 104 26 C78 26, 52 30, 18 42 Z" fill="#18d69a" opacity=".88"/>' +
      '<path d="M16 44 C44 30, 74 28, 98 40 C72 48, 44 52, 16 44 Z" fill="#8effd9" opacity=".9"/>' +
      '<path d="M26 30 C52 20, 76 20, 96 27" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>';
  } else if (element === 'sand') {
    svg.innerHTML =
      '<circle cx="72" cy="32" r="21" fill="#b87128" opacity=".9"/>' +
      '<path d="M12 38 C34 38, 52 20, 74 16 C92 14, 98 28, 86 44 C68 54, 36 50, 12 38 Z" fill="#f3c677"/>' +
      '<circle cx="74" cy="32" r="9" fill="#fff7db"/>';
  } else if (element === 'ink') {
    svg.innerHTML =
      '<path d="M10 34 C36 18, 62 12, 92 22 C104 26, 104 38, 90 44 C62 52, 36 46, 10 34 Z" fill="#52338c" opacity=".92"/>' +
      '<path d="M28 33 C48 22, 68 20, 88 28 C94 31, 94 35, 86 38 C68 44, 48 42, 28 33 Z" fill="#df9ef5"/>' +
      '<circle cx="24" cy="18" r="4" fill="#c77dff"/>';
  } else if (element === 'chime') {
    svg.innerHTML =
      '<path d="M14 26 L66 18 L66 46 L14 38 Z" fill="#e0533c" opacity=".85"/>' +
      '<circle cx="68" cy="32" r="18" fill="#f29f24"/>' +
      '<circle cx="68" cy="32" r="10" fill="#fff4b8"/>' +
      '<path d="M88 16 C98 24, 98 40, 88 48 M96 10 C108 22, 108 42, 96 54" fill="none" stroke="#ffe17d" stroke-width="3.5" stroke-linecap="round"/>';
  } else if (element === 'moon') {
    svg.innerHTML =
      '<path d="M12 34 C36 28, 56 24, 78 24 L78 40 C56 40, 36 38, 12 34 Z" fill="#7cb8ff" opacity=".75"/>' +
      '<path d="M66 10 C88 12, 100 22, 100 32 C100 42, 88 52, 66 54 C78 46, 84 39, 84 32 C84 25, 78 18, 66 10 Z" fill="#ffe484"/>' +
      '<circle cx="72" cy="32" r="7" fill="#fffbe6"/>';
  } else if (element === 'staff') {
    svg.innerHTML =
      '<rect x="10" y="25" width="88" height="14" rx="7" fill="#d9381e"/>' +
      '<rect x="10" y="24" width="18" height="16" rx="5" fill="#ffd24d"/>' +
      '<rect x="80" y="24" width="18" height="16" rx="5" fill="#ffd24d"/>' +
      '<path d="M18 32 H92" stroke="#fff5b8" stroke-width="3" stroke-linecap="round"/>';
  } else if (element === 'rake') {
    svg.innerHTML =
      '<path d="M12 32 C34 14, 62 10, 96 20 C84 28, 84 36, 96 44 C62 54, 34 50, 12 32 Z" fill="#f07c98" opacity=".88"/>' +
      '<path d="M58 14 L98 20 M62 26 L102 32 M58 50 L98 44" stroke="#ffe0a3" stroke-width="4.5" stroke-linecap="round"/>';
  } else if (element === 'beads') {
    svg.innerHTML =
      '<path d="M14 32 C36 24, 60 22, 86 32 C60 42, 36 40, 14 32 Z" fill="#2a9d8f" opacity=".85"/>' +
      '<circle cx="42" cy="32" r="8" fill="#d98a36"/><circle cx="62" cy="32" r="9.5" fill="#f5b452"/><circle cx="84" cy="32" r="11" fill="#ffe09e"/>';
  } else if (element === 'dragon') {
    svg.innerHTML =
      '<path d="M8 38 C28 16, 56 14, 78 24 C90 28, 102 26, 106 32 C94 42, 72 48, 44 44 C26 42, 16 44, 8 38 Z" fill="#47b8e0" opacity=".9"/>' +
      '<path d="M22 36 C44 22, 68 22, 94 31 C76 40, 50 42, 22 36 Z" fill="#d8fbff"/>' +
      '<circle cx="82" cy="30" r="4" fill="#ffe17d"/>';
  } else if (element === 'fan') {
    svg.innerHTML =
      '<path d="M12 36 C36 10, 74 10, 102 30 C76 52, 36 52, 12 36 Z" fill="#28c47a" opacity=".9"/>' +
      '<path d="M22 35 C44 18, 72 18, 94 31 C74 45, 44 46, 22 35 Z" fill="#9effce"/>' +
      '<path d="M18 35 H94" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round"/>';
  } else if (element === 'axe') {
    svg.innerHTML =
      '<path d="M14 28 H68 V36 H14 Z" fill="#8c5432"/>' +
      '<path d="M62 8 C90 10, 104 20, 104 32 C104 44, 90 54, 62 56 C72 44, 72 20, 62 8 Z" fill="#c95b36"/>' +
      '<path d="M74 14 C92 18, 98 25, 98 32 C98 39, 92 46, 74 50" fill="none" stroke="#ffe0a6" stroke-width="3.5" stroke-linecap="round"/>';
  } else if (element === 'halberd') {
    svg.innerHTML =
      '<path d="M8 32 L78 26 L106 32 L78 38 Z" fill="#4b8df8" opacity=".92"/>' +
      '<path d="M64 12 C74 20, 74 44, 64 52 C80 46, 86 38, 86 32 C86 26, 80 18, 64 12 Z" fill="#d6ecff"/>' +
      '<path d="M18 32 H98" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>';
  } else {
    svg.innerHTML =
      '<path d="M8 32 L54 22 L72 6 L78 24 L104 32 L78 40 L72 58 L54 42 Z" fill="#c77dff" opacity=".88"/>' +
      '<path d="M34 32 L60 25 L72 13 L77 26 L96 32 L77 38 L72 51 L60 39 Z" fill="#ffe6ff"/>' +
      '<circle cx="72" cy="32" r="7" fill="#ffffff"/>';
  }
  return svg;
}
