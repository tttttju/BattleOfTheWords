import { growthStage } from '../../core/awakening';
import type { PetId } from '../../data/unlock-catalog';

const NS = 'http://www.w3.org/2000/svg';

function svgEl(tag: string, attrs: Record<string, string | number>): SVGElement {
  const el = document.createElementNS(NS, tag);
  for (const k of Object.keys(attrs)) el.setAttribute(k, String(attrs[k]));
  return el;
}

/** 生成 6 只原创跟班星灵矢量 SVG（轻量、零图片体积） */
export function petSvg(id: PetId, size = 84, correct = 0): SVGSVGElement {
  const s = svgEl('svg', { viewBox: '0 0 100 100', width: size, height: size, class: 'ul-pet-svg', 'aria-hidden': 'true' }) as SVGSVGElement;
  const add = (tag: string, attrs: Record<string, string | number>) => s.appendChild(svgEl(tag, attrs));

  if (id === 'fire-fox') {
    add('polygon', { points: '22,42 30,12 48,30', fill: '#ff7a3d' });
    add('polygon', { points: '78,42 70,12 52,30', fill: '#ff7a3d' });
    add('polygon', { points: '28,36 33,20 43,31', fill: '#ffe184' });
    add('polygon', { points: '72,36 67,20 57,31', fill: '#ffe184' });
    add('circle', { cx: 50, cy: 56, r: 30, fill: '#ff7a3d' });
    add('ellipse', { cx: 50, cy: 65, rx: 20, ry: 15, fill: '#fff3d6' });
    add('circle', { cx: 39, cy: 52, r: 4.5, fill: '#2a1810' });
    add('circle', { cx: 61, cy: 52, r: 4.5, fill: '#2a1810' });
    add('circle', { cx: 40.5, cy: 50.5, r: 1.6, fill: '#fff' });
    add('circle', { cx: 62.5, cy: 50.5, r: 1.6, fill: '#fff' });
    add('polygon', { points: '46,60 54,60 50,65', fill: '#3c2015' });
  } else if (id === 'cloud-cat') {
    add('circle', { cx: 32, cy: 58, r: 20, fill: '#d6f0ff' });
    add('circle', { cx: 68, cy: 58, r: 20, fill: '#d6f0ff' });
    add('circle', { cx: 50, cy: 52, r: 26, fill: '#ffffff' });
    add('polygon', { points: '28,38 32,16 46,30', fill: '#9fd7ff' });
    add('polygon', { points: '72,38 68,16 54,30', fill: '#9fd7ff' });
    add('circle', { cx: 40, cy: 50, r: 4.5, fill: '#243b55' });
    add('circle', { cx: 60, cy: 50, r: 4.5, fill: '#243b55' });
    add('path', { d: 'M44 59 Q50 65 56 59', stroke: '#4c78a8', 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round' });
  } else if (id === 'gear-owl') {
    add('circle', { cx: 50, cy: 56, r: 30, fill: '#e8a838' });
    add('circle', { cx: 38, cy: 48, r: 12, fill: '#fff6dc', stroke: '#5a3d1a', 'stroke-width': 3 });
    add('circle', { cx: 62, cy: 48, r: 12, fill: '#fff6dc', stroke: '#5a3d1a', 'stroke-width': 3 });
    add('circle', { cx: 38, cy: 48, r: 5, fill: '#27496d' });
    add('circle', { cx: 62, cy: 48, r: 5, fill: '#27496d' });
    add('polygon', { points: '46,56 54,56 50,65', fill: '#ff7043' });
    add('circle', { cx: 50, cy: 22, r: 7, fill: '#6be5ff', stroke: '#27496d', 'stroke-width': 2.5 });
  } else if (id === 'ink-rabbit') {
    add('ellipse', { cx: 38, cy: 24, rx: 9, ry: 22, fill: '#8f9bff' });
    add('ellipse', { cx: 62, cy: 24, rx: 9, ry: 22, fill: '#8f9bff' });
    add('ellipse', { cx: 38, cy: 24, rx: 4.5, ry: 14, fill: '#f5d0ff' });
    add('ellipse', { cx: 62, cy: 24, rx: 4.5, ry: 14, fill: '#f5d0ff' });
    add('circle', { cx: 50, cy: 60, r: 27, fill: '#eceeff' });
    add('circle', { cx: 40, cy: 56, r: 4.5, fill: '#2a2252' });
    add('circle', { cx: 60, cy: 56, r: 4.5, fill: '#2a2252' });
    add('circle', { cx: 50, cy: 64, r: 3, fill: '#ff7aa2' });
  } else if (id === 'star-dragon') {
    add('polygon', { points: '20,40 34,14 44,34', fill: '#ffe787' });
    add('polygon', { points: '80,40 66,14 56,34', fill: '#ffe787' });
    add('circle', { cx: 50, cy: 56, r: 29, fill: '#3fd3a5' });
    add('ellipse', { cx: 50, cy: 66, rx: 19, ry: 13, fill: '#d8fff0' });
    add('circle', { cx: 39, cy: 51, r: 5, fill: '#12332a' });
    add('circle', { cx: 61, cy: 51, r: 5, fill: '#12332a' });
    add('circle', { cx: 40.5, cy: 49.5, r: 1.8, fill: '#ffe787' });
    add('circle', { cx: 62.5, cy: 49.5, r: 1.8, fill: '#ffe787' });
    add('polygon', { points: '50,24 53,31 60,31 54,35 56,42 50,38 44,42 46,35 40,31 47,31', fill: '#ffe787' });
  } else {
    // rainbow-moth
    add('ellipse', { cx: 30, cy: 48, rx: 22, ry: 18, fill: '#ff79c6' });
    add('ellipse', { cx: 70, cy: 48, rx: 22, ry: 18, fill: '#8ef5ff' });
    add('ellipse', { cx: 34, cy: 66, rx: 15, ry: 12, fill: '#ffd93d' });
    add('ellipse', { cx: 66, cy: 66, rx: 15, ry: 12, fill: '#a78bfa' });
    add('ellipse', { cx: 50, cy: 56, rx: 11, ry: 22, fill: '#fff5fb' });
    add('circle', { cx: 46, cy: 49, r: 3, fill: '#3b1d4a' });
    add('circle', { cx: 54, cy: 49, r: 3, fill: '#3b1d4a' });
  }
  const stage = growthStage(correct);
  if (stage >= 1) add('path', { d: 'M25 71 Q50 83 75 71 L68 82 L78 94 L55 88 Q32 90 25 71', fill: '#ff5077', stroke: '#862959', 'stroke-width': 2 });
  if (stage >= 2) {
    for (const x of [12, 88]) add('path', { transform: 'translate(' + x + ' 42)', d: 'M0 -16 L4 -4 12 0 4 4 0 16 -4 4 -12 0 -4 -4Z', fill: '#86fff7', stroke: '#4562c8', 'stroke-width': 2 });
  }
  if (stage >= 3) add('path', { d: 'M33 21 L28 5 43 12 50 1 57 12 72 5 67 21Z', fill: '#ffe566', stroke: '#b66a19', 'stroke-width': 2 });
  return s;
}

/** 宝箱矢量图标 */
export function chestSvg(size = 86): SVGSVGElement {
  const s = svgEl('svg', { viewBox: '0 0 100 100', width: size, height: size, class: 'ul-chest-svg', 'aria-hidden': 'true' }) as SVGSVGElement;
  const add = (tag: string, attrs: Record<string, string | number>) => s.appendChild(svgEl(tag, attrs));
  add('rect', { x: 14, y: 38, width: 72, height: 48, rx: 10, fill: '#c87228', stroke: '#ffd670', 'stroke-width': 5 });
  add('path', { d: 'M14 42 Q50 14 86 42 Z', fill: '#e08d35', stroke: '#ffd670', 'stroke-width': 5 });
  add('rect', { x: 14, y: 46, width: 72, height: 10, fill: '#ffd670' });
  add('rect', { x: 42, y: 42, width: 16, height: 22, rx: 4, fill: '#fff2b2', stroke: '#995816', 'stroke-width': 3 });
  add('circle', { cx: 50, cy: 52, r: 3.5, fill: '#7c430e' });
  return s;
}
