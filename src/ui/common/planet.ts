import planetDioramaUrl from '../../assets/planet-diorama.webp';
import { PLANET_SUBJECTS, type Planet } from '../../core/learning/planet';
import type { Subject } from '../../core/types';
import { h } from './dom';

interface ZoneSpec {
  subject: Subject;
  x: number;
  width: number;
  center: number;
  lanterns: readonly [number, number][];
}

const ZONES: readonly ZoneSpec[] = [
  { subject: 'english', x: 0, width: 280, center: 148, lanterns: [[72, 232], [164, 212], [230, 260]] },
  { subject: 'math', x: 280, width: 278, center: 432, lanterns: [[346, 250], [516, 246], [462, 318]] },
  { subject: 'chinese', x: 558, width: 274, center: 706, lanterns: [[642, 234], [708, 168], [768, 238]] },
  { subject: 'science', x: 832, width: 268, center: 966, lanterns: [[968, 198], [892, 118], [1006, 98]] },
];

// 只拼接本地绘图常量、内置微缩全景底图与进度坐标，不把玩家名、词条或自建题目放入 SVG。
export function planetScene(world: Planet, selected: Subject) {
  const centers: Record<Subject, number> = {
    english: 148,
    math: 432,
    chinese: 706,
    science: 966,
  };
  const art = h('div', { class: 'kp-scene', 'aria-hidden': 'true' });

  const mists = ZONES.map((z) => {
    const lv = world[z.subject].level;
    const shade = lv === 0 ? 0.56 : lv === 1 ? 0.34 : lv === 2 ? 0.18 : lv === 3 ? 0.08 : 0;
    const mask = shade > 0
      ? `<rect x="${z.x}" y="0" width="${z.width}" height="400" fill="url(#kp-mist)" opacity="${shade}"/>`
      : '';
    const glow = lv > 0
      ? z.lanterns.slice(0, Math.min(z.lanterns.length, lv)).map(([lx, ly]) =>
          `<circle cx="${lx}" cy="${ly}" r="${26 + lv * 5}" fill="url(#kp-glow)" opacity="${(0.32 + lv * 0.12).toFixed(2)}"/>`
        ).join('')
      : '';
    const pips = [0, 1, 2, 3].map((i) => {
      const lit = i < lv;
      const px = z.center - 30 + i * 20;
      const py = 352;
      return `<path d="M${px} ${py - 7}L${px + 2.4} ${py - 2.4}L${px + 7} ${py}L${px + 2.4} ${py + 2.4}L${px} ${py + 7}L${px - 2.4} ${py + 2.4}L${px - 7} ${py}L${px - 2.4} ${py - 2.4}Z" fill="${lit ? '#ffe89a' : 'rgba(20, 32, 58, 0.55)'}" stroke="${lit ? '#fff8d4' : 'rgba(230, 198, 128, 0.45)'}" stroke-width="1.2"/>`;
    }).join('');
    return `${mask}${glow}<g>${pips}</g>`;
  }).join('');

  const sparks = PLANET_SUBJECTS.map((subject, column) => {
    const count = Math.min(10, world[subject].mastered);
    return Array.from({ length: count }, (_, i) => {
      const x = 28 + column * 274 + i * 24;
      const y = 378 - Math.round(10 * Math.sin(i * 0.72));
      return `<g class="kp-spark" transform="translate(${x} ${y})">
        <circle r="16" fill="url(#kp-glow)"/>
        <path d="M0-9L2.8-2.8L8 0L2.8 2.8L0 9L-2.8 2.8L-8 0L-2.8-2.8Z" fill="#fff9be"/>
      </g>`;
    }).join('');
  }).join('');

  const selX = centers[selected];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1100 400" width="100%" height="100%">
    <defs>
      <radialGradient id="kp-glow">
        <stop offset="0%" stop-color="#fff8b8" stop-opacity="0.92"/>
        <stop offset="55%" stop-color="#ffbe5c" stop-opacity="0.34"/>
        <stop offset="100%" stop-color="#ff9949" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="kp-mist" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0b1530" stop-opacity="0.78"/>
        <stop offset="58%" stop-color="#122146" stop-opacity="0.64"/>
        <stop offset="100%" stop-color="#091228" stop-opacity="0.88"/>
      </linearGradient>
      <linearGradient id="kp-frame-grad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0a1228" stop-opacity="0.36"/>
        <stop offset="18%" stop-color="#0a1228" stop-opacity="0"/>
        <stop offset="82%" stop-color="#0a1228" stop-opacity="0"/>
        <stop offset="100%" stop-color="#0a1228" stop-opacity="0.62"/>
      </linearGradient>
    </defs>
    <image href="${planetDioramaUrl}" x="0" y="0" width="1100" height="400" preserveAspectRatio="xMidYMid slice"/>
    ${mists}
    <rect width="1100" height="400" fill="url(#kp-frame-grad)"/>
    ${sparks}
    <g transform="translate(${selX} 14)">
      <circle r="18" fill="url(#kp-glow)" opacity="0.72"/>
      <path d="M-16 0H16L0 22Z" fill="#ffe08e" stroke="#fff9d2" stroke-width="2.5" stroke-linejoin="round"/>
    </g>
  </svg>`;
  art.innerHTML = svg;
  return art;
}
