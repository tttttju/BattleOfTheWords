// 60fps 核心战场 Canvas2D 粒子打击层：
// - 元素能量光束弹道（弧线飞行 + Additive 发光尾焰 + 逸散微粒）
// - 命中冲击波 + 中心星芒瞬闪 + 重力物理火花飞溅
// 复用 battle.ts 的主 painters 循环，不额外启动 rAF；low-fx / 减弱动态下自动静默回退。

import { simpleFx } from '../common/legend';
import type { ElementKind } from '../common/icons';
import type { PlayerId } from '../../core/types';

interface Beam {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  arcH: number;
  color: string;
  glow: string;
  start: number;
  dur: number;
  trail: { x: number; y: number }[];
  sparks: { x: number; y: number; vx: number; vy: number; r: number; life: number; age: number }[];
}

interface Burst {
  x: number;
  y: number;
  color: string;
  glow: string;
  heavy: boolean;
  element: ElementKind;
  start: number;
  dur: number;
  particles: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    size: number;
    rot: number;
    vrot: number;
    bright: boolean;
  }[];
}

export interface BattleFxCanvas {
  canvas: HTMLCanvasElement;
  paint: (now: number) => void;
  launchBeam: (from: PlayerId, color: string, glow: string, isCoop: boolean) => void;
  burstImpact: (target: PlayerId | 'center', color: string, glow: string, heavy: boolean, element: ElementKind) => void;
  dispose: () => void;
}

const W = 1920;
const H = 610;
const SCALE = 0.65;

export function createBattleFxCanvas(container: HTMLElement): BattleFxCanvas {
  const canvas = document.createElement('canvas');
  canvas.className = 'bt-fx-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = Math.round(W * SCALE);
  canvas.height = Math.round(H * SCALE);
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  container.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  const beams: Beam[] = [];
  const bursts: Burst[] = [];
  let lastNow = performance.now();

  const launchBeam = (from: PlayerId, color: string, glow: string, isCoop: boolean) => {
    if (simpleFx() || !ctx) return;
    const x0 = from === 'p1' ? 460 : 1460;
    const y0 = 330;
    const x1 = isCoop ? 960 : (from === 'p1' ? 1420 : 500);
    const y1 = isCoop ? 275 : 320;
    beams.push({
      x0, y0, x1, y1,
      arcH: isCoop ? 85 : 108,
      color,
      glow: glow || '#fff2be',
      start: performance.now(),
      dur: 250,
      trail: [],
      sparks: [],
    });
  };

  const burstImpact = (
    target: PlayerId | 'center',
    color: string,
    glow: string,
    heavy: boolean,
    element: ElementKind,
  ) => {
    if (simpleFx() || !ctx) return;
    const x = target === 'center' ? 960 : (target === 'p1' ? 420 : 1500);
    const y = target === 'center' ? 280 : 325;
    const count = heavy ? 38 : 22;
    const particles: Burst['particles'] = [];
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const spd = (heavy ? 280 : 210) + Math.random() * (heavy ? 480 : 320);
      particles.push({
        x: 0,
        y: 0,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - (heavy ? 120 : 80),
        size: (heavy ? 5.5 : 4.2) + Math.random() * (heavy ? 6.5 : 4.5),
        rot: a,
        vrot: (Math.random() - 0.5) * 12,
        bright: i % 3 === 0,
      });
    }
    bursts.push({
      x, y, color, glow: glow || '#fff4c8',
      heavy, element,
      start: performance.now(),
      dur: heavy ? 620 : 420,
      particles,
    });
  };

  const paint = (now: number) => {
    if (!ctx) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;
    if (!beams.length && !bursts.length) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(SCALE, SCALE);
    ctx.globalCompositeOperation = 'lighter';

    // 1) 绘制元素弧线光束
    for (let i = beams.length - 1; i >= 0; i--) {
      const b = beams[i];
      const elapsed = now - b.start;
      const p = Math.min(1, Math.max(0, elapsed / b.dur));
      const ease = 1 - Math.pow(1 - p, 2.2);
      const cx = b.x0 + (b.x1 - b.x0) * ease;
      const cy = b.y0 + (b.y1 - b.y0) * ease - Math.sin(Math.PI * ease) * b.arcH;

      if (p < 1) {
        b.trail.push({ x: cx, y: cy });
        if (b.trail.length > 14) b.trail.shift();
        for (let s = 0; s < 2; s++) {
          b.sparks.push({
            x: cx + (Math.random() - 0.5) * 18,
            y: cy + (Math.random() - 0.5) * 18,
            vx: (Math.random() - 0.5) * 120,
            vy: (Math.random() - 0.5) * 120 - 30,
            r: 2.5 + Math.random() * 4,
            life: 0.24 + Math.random() * 0.16,
            age: 0,
          });
        }
      }

      const fade = p >= 1 ? Math.max(0, 1 - (elapsed - b.dur) / 160) : 1;

      // 发光多段拖尾
      if (b.trail.length > 1 && fade > 0.02) {
        for (let k = 1; k < b.trail.length; k++) {
          const ratio = k / b.trail.length;
          ctx.strokeStyle = ratio > 0.72 ? '#fffdf0' : ratio > 0.38 ? b.glow : b.color;
          ctx.globalAlpha = ratio * ratio * 0.92 * fade;
          ctx.lineWidth = 4 + ratio * 18;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(b.trail[k - 1].x, b.trail[k - 1].y);
          ctx.lineTo(b.trail[k].x, b.trail[k].y);
          ctx.stroke();
        }
      }

      // 彗核光团
      if (p < 1) {
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 46);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.28, b.glow);
        g.addColorStop(0.62, b.color);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = 0.96;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, 46, 0, Math.PI * 2);
        ctx.fill();
      }

      // 尾焰微粒
      for (let j = b.sparks.length - 1; j >= 0; j--) {
        const sp = b.sparks[j];
        sp.age += dt;
        if (sp.age >= sp.life) {
          b.sparks.splice(j, 1);
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        const a = 1 - sp.age / sp.life;
        ctx.globalAlpha = a * 0.85;
        ctx.fillStyle = a > 0.5 ? '#fff8dc' : b.glow;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r * a, 0, Math.PI * 2);
        ctx.fill();
      }

      if (elapsed > b.dur + 180 && b.sparks.length === 0) {
        beams.splice(i, 1);
      }
    }

    // 2) 绘制命中冲击波与物理火花
    for (let i = bursts.length - 1; i >= 0; i--) {
      const bu = bursts[i];
      const elapsed = now - bu.start;
      const p = Math.min(1, Math.max(0, elapsed / bu.dur));
      if (p >= 1) {
        bursts.splice(i, 1);
        continue;
      }
      const ease = 1 - Math.pow(1 - p, 2.5);
      const fade = 1 - p * p;

      // 中心瞬闪星芒（前 25% 强爆发）
      if (p < 0.35) {
        const flash = 1 - p / 0.35;
        const rFlash = (bu.heavy ? 148 : 96) * (0.65 + 0.5 * (1 - flash));
        const g = ctx.createRadialGradient(bu.x, bu.y, 0, bu.x, bu.y, rFlash);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.35, bu.glow);
        g.addColorStop(0.7, bu.color);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = flash * 0.92;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bu.x, bu.y, rFlash, 0, Math.PI * 2);
        ctx.fill();

        // 锐利十字星芒
        ctx.save();
        ctx.translate(bu.x, bu.y);
        ctx.globalAlpha = flash * 0.95;
        ctx.fillStyle = '#fffef2';
        const arm = (bu.heavy ? 124 : 78) * (0.5 + 0.65 * (1 - flash));
        const waist = bu.heavy ? 14 : 9;
        ctx.beginPath();
        ctx.moveTo(0, -arm);
        ctx.lineTo(waist, -waist);
        ctx.lineTo(arm, 0);
        ctx.lineTo(waist, waist);
        ctx.lineTo(0, arm);
        ctx.lineTo(-waist, waist);
        ctx.lineTo(-arm, 0);
        ctx.lineTo(-waist, -waist);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // 双层能量冲击波圆环
      const ringR = (bu.heavy ? 210 : 142) * ease;
      ctx.globalAlpha = fade * 0.85;
      ctx.strokeStyle = bu.glow;
      ctx.lineWidth = (bu.heavy ? 10 : 6) * (1 - p) + 0.6;
      ctx.beginPath();
      ctx.arc(bu.x, bu.y, ringR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = fade * 0.55;
      ctx.strokeStyle = bu.color;
      ctx.lineWidth = (bu.heavy ? 5 : 3) * (1 - p) + 0.4;
      ctx.beginPath();
      ctx.arc(bu.x, bu.y, ringR * 0.72, 0, Math.PI * 2);
      ctx.stroke();

      // 物理元素火花
      const isIce = bu.element === 'ice' || bu.element === 'steel';
      const isWater = bu.element === 'water' || bu.element === 'surge';
      for (let j = 0; j < bu.particles.length; j++) {
        const pt = bu.particles[j];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 640 * dt; // 重力
        pt.vx *= 0.96;
        pt.rot += pt.vrot * dt;

        ctx.save();
        ctx.translate(bu.x + pt.x, bu.y + pt.y);
        ctx.rotate(pt.rot);
        ctx.globalAlpha = fade * (pt.bright ? 0.98 : 0.82);
        ctx.fillStyle = pt.bright ? '#fffef0' : (j % 2 === 0 ? bu.glow : bu.color);
        const sz = pt.size * (0.4 + 0.6 * fade);
        ctx.beginPath();
        if (isWater) {
          ctx.arc(0, 0, sz * 0.85, 0, Math.PI * 2);
        } else if (isIce) {
          ctx.moveTo(0, -sz * 1.5);
          ctx.lineTo(sz * 0.75, 0);
          ctx.lineTo(0, sz * 1.5);
          ctx.lineTo(-sz * 0.75, 0);
          ctx.closePath();
        } else {
          ctx.moveTo(-sz * 1.8, 0);
          ctx.lineTo(0, -sz * 0.65);
          ctx.lineTo(sz * 2.2, 0);
          ctx.lineTo(0, sz * 0.65);
          ctx.closePath();
        }
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore();
    if (!beams.length && !bursts.length) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  return {
    canvas,
    paint,
    launchBeam,
    burstImpact,
    dispose() {
      beams.length = 0;
      bursts.length = 0;
      canvas.remove();
    },
  };
}
