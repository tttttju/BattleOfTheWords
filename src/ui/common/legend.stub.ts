// 远征与扩展英雄均关闭时的空实现：阻止 assets/legend/*.webp（5 MB）进入构建产物，保留基础命中粒子效果。
import type { CharacterId } from '../../core/types';
import type { World } from '../../core/progression/festival';

export function awakened(_id: CharacterId): string | undefined {
  return undefined;
}

export function bossArt(_level: number, _world?: World): string | undefined {
  return undefined;
}

export function landscape(_arena: HTMLElement, _world?: World): void {
  // 底座精简版不加载远征专属场景图。
}

export function simpleFx(): boolean {
  return document.documentElement.classList.contains('low-fx') || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function scatter(target: HTMLElement, color: string, heavy: boolean, element: string) {
  if (simpleFx()) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'lg-scatter';
  canvas.width = 560;
  canvas.height = 520;
  canvas.setAttribute('aria-hidden', 'true');
  const c = canvas.getContext('2d');
  if (!c) return;
  target.appendChild(canvas);
  const start = performance.now();
  const water = element === 'water' || element === 'surge';
  const ice = element === 'ice' || element === 'steel';
  const life = heavy ? 0.65 : 0.42;
  const count = heavy ? 30 : 15;
  return {
    canvas,
    paint(now: number) {
      const t = Math.max(0, (now - start) / 1000);
      const p = Math.min(1, t / life);
      c.clearRect(0, 0, 560, 520);
      c.save();
      c.translate(280, 250);
      c.globalAlpha = 1 - p * p;
      c.strokeStyle = color;
      c.lineWidth = (heavy ? 14 : 7) * (1 - p) + 0.1;
      c.beginPath();
      c.arc(0, 0, (heavy ? 225 : 160) * (2 * p - p * p), 0, Math.PI * 2);
      c.stroke();
      for (let i = 0; i < count; i++) {
        const a = i * 2.4;
        const speed = (200 + ((i * 97) % 270)) * (heavy ? 1 : 0.92);
        const x = Math.cos(a) * (45 + t * speed);
        const y = Math.sin(a) * (45 + t * speed) - 155 * t + 490 * t * t;
        c.save();
        c.translate(x, y);
        c.rotate(ice ? a + 7 * t : a);
        c.fillStyle = i % 3 ? color : '#fff6cf';
        c.beginPath();
        if (water) c.arc(0, 0, 4 + (i % 7), 0, Math.PI * 2);
        else {
          c.moveTo(0, -5);
          c.lineTo(ice ? 15 : 30, 0);
          c.lineTo(0, 5);
          c.lineTo(-7, 0);
        }
        c.fill();
        c.restore();
      }
      c.restore();
    },
  };
}
