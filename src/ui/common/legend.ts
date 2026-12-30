import type { CharacterId } from '../../core/types';
import { WORLDS, type World } from '../../core/progression/festival';
import { h } from './dom';

const art = import.meta.glob<string>('../../assets/legend/*.webp', { eager: true, import: 'default' });
function asset(key: string): string | undefined {
  return art['../../assets/legend/' + key + '.webp'];
}

import {poetArt} from '../../poets/art';
export function awakened(id: CharacterId) {
  return asset(id) || poetArt(id,'awaken') || undefined;
}

export function bossArt(level: number, world?: World) {
  if (world) return asset('boss-' + WORLDS.indexOf(world));
  if (level < 3) return asset(level === 2 ? 'boss-8' : 'boss-7');
  return undefined;
}

export function landscape(arena: HTMLElement, world?: World) {
  const index = world ? WORLDS.indexOf(world) + 1 : 0;
  const layer = h('div', { class: 'lg-land', 'aria-hidden': 'true' },
    h('img', { src: asset('land-' + index), alt: '' }));
  layer.style.setProperty('--dust', world?.color ?? '#cfff70');
  for (let i = 0; i < 22; i++) {
    const mote = h('i', { style: {
      left: ((i * 37) % 100) + '%', animationDelay: -(i * 1.31) + 's',
      animationDuration: (4 + i % 6) + 's',
    } });
    layer.appendChild(mote);
  }
  if (index === 3) layer.classList.add('lg-snow');
  if (index === 4) layer.classList.add('lg-bubbles');
  arena.appendChild(layer);
}

export function simpleFx() {
  return document.documentElement.classList.contains('low-fx') || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// 落点取自舞台坐标，重力按实际经过的秒数计算。
export function scatter(target: HTMLElement, color: string, heavy: boolean, element: string) {
  if (simpleFx()) return;
  const canvas = h('canvas', { class: 'lg-scatter', width: 560, height: 520, 'aria-hidden': 'true' });
  const c = canvas.getContext('2d');
  if (!c) return;
  target.appendChild(canvas);
  const start = performance.now();
  const water = element === 'water' || element === 'surge';
  const ice = element === 'ice' || element === 'steel';
  const life = heavy ? .65 : .42;
  const count = heavy ? 30 : 15;
  return { canvas, paint(now: number) {
    const t = Math.max(0, (now - start) / 1000);
    const p = Math.min(1, t / life);
    c.clearRect(0, 0, 560, 520);
    c.save();
    c.translate(280, 250);
    c.globalAlpha = 1 - p * p;
    c.strokeStyle = color;
    c.lineWidth = (heavy ? 14 : 7) * (1 - p) + .1;
    c.beginPath();
    c.arc(0, 0, (heavy ? 225 : 160) * (2*p - p*p), 0, Math.PI * 2);
    c.stroke();
    for (let i = 0; i < count; i++) {
      const a = i * 2.4;
      const speed = (200 + i * 97 % 270) * (heavy ? 1 : .92);
      const x = Math.cos(a) * (45 + t * speed);
      const y = Math.sin(a) * (45 + t * speed) - 155*t + 490*t*t;
      c.save();
      c.translate(x,y);
      c.rotate(ice ? a + 7*t : a);
      c.fillStyle = i % 3 ? color : '#fff6cf';
      c.beginPath();
      if (water) c.arc(0,0,4+i%7,0,Math.PI*2);
      else {
        c.moveTo(0,-5); c.lineTo(ice ? 15 : 30,0); c.lineTo(0,5); c.lineTo(-7,0);
      }
      c.fill();
      c.restore();
    }
    c.restore();
  }};
}
