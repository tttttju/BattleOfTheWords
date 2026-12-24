// 60fps 轻量化空气光尘与散景微粒画布（供大厅活画框与对战舞台共用）。
// 纯原生 Canvas2D，零依赖，自动响应 low-fx / is-still / prefers-reduced-motion / 页面切后台停帧。

export interface AmbientOptions {
  width?: number;
  height?: number;
  count?: number;
  leftColor?: string;
  rightColor?: string;
  mode?: 'lobby' | 'battle';
}

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
  speed: number;
  kind: 0 | 1 | 2; // 0: 暖金星尘, 1: 左侧属性微粒, 2: 右侧属性微粒
  bokeh: boolean;
}

function isReducedOrLow(root?: HTMLElement | null): boolean {
  if (typeof document === 'undefined') return true;
  if (document.documentElement.classList.contains('low-fx')) return true;
  if (root && root.closest('.is-still')) return true;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
  }
  return false;
}

function isLightTheme(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement;
  const theme = el.getAttribute('data-theme');
  return el.classList.contains('academy') || theme === 'academy' || theme === 'scroll';
}

export function mountAmbientCanvas(container: HTMLElement, opts: AmbientOptions = {}): () => void {
  const width = opts.width ?? 1920;
  const height = opts.height ?? 1080;
  const count = opts.count ?? (opts.mode === 'battle' ? 34 : 46);
  const leftColor = opts.leftColor ?? '#ff9e58';
  const rightColor = opts.rightColor ?? '#7be8ff';

  const canvas = document.createElement('canvas');
  canvas.className = 'fx-ambient-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  // 适度分辨率兼顾 Retina 清晰度与零掉帧
  const scale = opts.mode === 'battle' ? 0.5 : 0.6;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.style.width = width + 'px';
  canvas.style.height = height + 'px';
  container.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) return () => { canvas.remove(); };

  const motes: Mote[] = [];
  for (let i = 0; i < count; i++) {
    const bokeh = i < Math.round(count * 0.22);
    const kind = (i % 5 === 0 ? 1 : i % 5 === 1 ? 2 : 0) as 0 | 1 | 2;
    const xBase = kind === 1
      ? Math.random() * width * 0.42
      : kind === 2
        ? width * 0.58 + Math.random() * width * 0.42
        : Math.random() * width;
    motes.push({
      x: xBase,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * (bokeh ? 8 : 14),
      vy: -(bokeh ? 6 + Math.random() * 10 : 12 + Math.random() * 20),
      r: bokeh ? 16 + Math.random() * 26 : 2.2 + Math.random() * 4.2,
      phase: Math.random() * Math.PI * 2,
      speed: 0.7 + Math.random() * 1.4,
      kind,
      bokeh,
    });
  }

  let raf = 0;
  let stopped = false;
  let last = performance.now();

  const drawFrame = (now: number, step: boolean) => {
    const dt = step ? Math.min(0.05, Math.max(0.001, (now - last) / 1000)) : 0;
    last = now;
    const cw = canvas.width;
    const ch = canvas.height;
    ctx.clearRect(0, 0, cw, ch);

    const light = isLightTheme();
    const goldColor = light ? '#d88c1e' : '#ffe39a';
    ctx.save();
    ctx.scale(scale, scale);
    ctx.globalCompositeOperation = light ? 'source-over' : 'lighter';

    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      if (step) {
        m.phase += dt * m.speed;
        m.x += (m.vx + Math.sin(m.phase) * (m.bokeh ? 6 : 12)) * dt;
        m.y += m.vy * dt;
        if (m.y < -40) {
          m.y = height + 30;
          m.x = m.kind === 1
            ? Math.random() * width * 0.44
            : m.kind === 2
              ? width * 0.56 + Math.random() * width * 0.44
              : Math.random() * width;
        }
        if (m.x < -40) m.x = width + 30;
        if (m.x > width + 40) m.x = -30;
      }

      const pulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(m.phase * 1.3));
      const color = m.kind === 1 ? leftColor : m.kind === 2 ? rightColor : goldColor;

      if (m.bokeh) {
        const alpha = (light ? 0.10 : 0.14) * pulse;
        const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r);
        g.addColorStop(0, color);
        g.addColorStop(0.55, color);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = alpha;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const glowR = m.r * 3.2;
        const g = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, glowR);
        g.addColorStop(0, light ? '#fff8df' : '#ffffff');
        g.addColorStop(0.32, color);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = (light ? 0.52 : 0.78) * pulse;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(m.x, m.y, glowR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  };

  const loop = (now: number) => {
    if (stopped) return;
    if (document.hidden || isReducedOrLow(container)) {
      raf = 0;
      return;
    }
    drawFrame(now, true);
    raf = window.requestAnimationFrame(loop);
  };

  // 先绘一帧静帧作为首帧氛围（即使静止模式也有优雅微光，但 low-fx 隐藏）
  if (!isReducedOrLow(container)) {
    drawFrame(last, false);
    raf = window.requestAnimationFrame(loop);
  }

  const onVis = () => {
    if (stopped) return;
    if (!document.hidden && !raf && !isReducedOrLow(container)) {
      last = performance.now();
      raf = window.requestAnimationFrame(loop);
    }
  };
  document.addEventListener('visibilitychange', onVis);

  return () => {
    stopped = true;
    if (raf) window.cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange', onVis);
    canvas.remove();
  };
}
