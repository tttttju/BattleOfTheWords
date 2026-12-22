import * as THREE from 'three';
import type { CharacterDef } from '../../../characters';
import { awakening } from '../../../core/battle/awakening';
import type { PlayerId, RenderMode } from '../../../core/types';
import { loadModel, modelForCharacter } from './model-source';
import { SpriteStage, type StageSchedule } from './sprite-stage';
import { ThreeActor } from './three-actor';
import type { ActorSetup, EnergyAnchor, StageRenderer, StageSide } from './types';

const VIEW_W = 1920;
const VIEW_H = 610;
/** 竞技场逻辑高度对应的世界高度（半宽 5.2，1920×610 裁切）。 */
const HALF_W = 5.2;
const CAM_TOP = VIEW_H / (1920 / 10.4);
/** 双人同台时短绒截取比例，与样板查看器一致。 */
const FLEECE_DENSITY = 0.44;
const SIDES: readonly PlayerId[] = ['p1', 'p2'];

interface ActorSlot {
  setup: ActorSetup | null;
  status: 'sprite' | 'loading' | 'ready' | 'failed';
  actor: ThreeActor | null;
}

export interface WebGLStageOptions {
  mode: RenderMode;
  chars: Record<PlayerId, CharacterDef>;
  star: boolean;
  schedule: StageSchedule;
  lowFx?: boolean;
}

// 宽顶柔光箱、暖色主光与冷色补光：与 production/prototypes/tuantuan/viewer.mjs 的光照一致。
function makeStudioEnv(): THREE.DataTexture {
  const studio = new Float32Array(128 * 64 * 4);
  for (let j = 0; j < 64; j++) {
    for (let i = 0; i < 128; i++) {
      const y = j / 64;
      const x = i / 128;
      const stripe = ((x > 0.28 && x < 0.33) || (x > 0.66 && x < 0.77)) && y > 0.34 && y < 0.79;
      const energy = stripe ? 3.4 : y > 0.82 ? 1.58 : y < 0.33 ? 0.18 : 0.042;
      const at = (j * 128 + i) * 4;
      studio[at] = energy;
      studio[at + 1] = energy * 0.91;
      studio[at + 2] = energy * 0.86;
      studio[at + 3] = 1;
    }
  }
  const env = new THREE.DataTexture(studio, 128, 64, THREE.RGBAFormat, THREE.FloatType);
  env.mapping = THREE.EquirectangularReflectionMapping;
  env.needsUpdate = true;
  return env;
}

/**
 * 3D 舞台：内部始终养着一个同步的 SpriteStage。
 * - 有 3D 模型（目前只有团团）的一侧：模型加载好后隐藏该侧精灵，改由 three 渲染；
 * - 没有模型的另一侧继续显示精灵，同一场对局两种显示并存；
 * - WebGL 不可用、上下文丢失或模型损坏时把精灵亮回来并停掉 3D，过程不掉帧不留空档。
 */
export class WebGLStage implements StageRenderer {
  readonly kind = 'webgl' as const;
  private readonly sprite: SpriteStage;
  private readonly lowFx: boolean;
  private readonly schedule: StageSchedule;
  private readonly slots: Record<PlayerId, ActorSlot> = {
    p1: { setup: null, status: 'sprite', actor: null },
    p2: { setup: null, status: 'sprite', actor: null },
  };
  private readonly streaks: Record<PlayerId, number> = { p1: 0, p2: 0 };
  private readonly wardedState: Record<PlayerId, boolean> = { p1: false, p2: false };
  private arena: HTMLElement | null = null;
  private root: HTMLDivElement | null = null;
  private anchors: Record<PlayerId, HTMLDivElement> | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.OrthographicCamera | null = null;
  private env: THREE.DataTexture | null = null;
  private contextLostBound: ((event: Event) => void) | null = null;
  private resizeBound: (() => void) | null = null;
  private raf = 0;
  private disposed = false;
  private broken = false;
  private quality = 1;
  private qualityFloor = 1;
  private lastTs = 0;
  private warmUntil = 0;
  private statSince = 0;
  private statFrames = 0;
  private statTime = 0;
  private slowStreak = 0;
  private animsSeen = '';
  /** 调试面板（URL 带 ?debug=1 时显示），验收时用来直接读帧率与最慢帧。 */
  private hud: HTMLDivElement | null = null;
  private worstMs = 0;
  private recentWorst: number[] = [];

  constructor(opts: WebGLStageOptions) {
    this.sprite = new SpriteStage({ chars: opts.chars, star: opts.star, schedule: opts.schedule });
    this.lowFx = Boolean(opts.lowFx);
    this.schedule = opts.schedule;
  }

  mount(arena: HTMLElement, before?: Node | null): void {
    this.arena = arena;
    const root = document.createElement('div');
    root.className = 'bt-stage3d';
    root.setAttribute('aria-hidden', 'true');
    const p1 = document.createElement('div');
    p1.className = 'bt-stage3d-anchor bt-stage3d-p1';
    const p2 = document.createElement('div');
    p2.className = 'bt-stage3d-anchor bt-stage3d-p2';
    root.appendChild(p1);
    root.appendChild(p2);
    if (typeof location !== 'undefined' && /[?&]debug=1\b/.test(location.search)) {
      const hud = document.createElement('div');
      hud.className = 'bt-stage3d-hud';
      hud.textContent = '3D 舞台 · 统计中…';
      root.appendChild(hud);
      this.hud = hud;
    }
    this.root = root;
    this.anchors = { p1, p2 };
    // 精灵角色先在前面（加载期间可见），3D 画布插在它们之后、特效层之前。
    this.sprite.mount(arena, before);
    const ref = before && before.parentNode === arena ? before : null;
    arena.insertBefore(root, ref);
  }

  setup(side: StageSide, setup: ActorSetup): void {
    this.sprite.setup(side, setup);
    this.slots[side].setup = setup;
    if (this.broken || this.disposed) return;
    const modelId = modelForCharacter(setup.char.id);
    if (!modelId) return;
    const slot = this.slots[side];
    slot.status = 'loading';
    loadModel(modelId).then((template) => {
      if (this.disposed || this.broken || this.slots[side] !== slot) return;
      if (!this.ensureScene()) {
        slot.status = 'failed';
        console.warn('[stage3d] WebGL 舞台创建失败，保留精灵显示');
        return;
      }
      const scene = this.scene;
      if (!scene) { slot.status = 'failed'; return; }
      const actor = new ThreeActor({
        template,
        side,
        hasArmor: Boolean(setup.armor),
        lookLevel: setup.lookLevel,
        lowFx: this.lowFx,
        density: FLEECE_DENSITY,
        auraColor: setup.auraColor,
      });
      scene.add(actor.object);
      slot.actor = actor;
      slot.status = 'ready';
      this.sprite.anchor(side).style.display = 'none';
      // 加载期间可能已经连对或上了守护，补一次光环状态。
      const state = awakening(this.streaks[side]);
      actor.setAura(state.ring, state.glow, this.wardedState[side]);
      this.startLoop();
    }).catch((err) => {
      slot.status = 'failed';
      console.warn('[stage3d] 模型加载失败，保留精灵显示：' + modelId, err);
    });
  }

  anchor(side: StageSide): HTMLElement {
    if (this.anchors && this.slots[side].status === 'ready') return this.anchors[side];
    return this.sprite.anchor(side);
  }

  energyAnchor(side: StageSide): EnergyAnchor {
    return this.sprite.energyAnchor(side);
  }

  streak(side: StageSide, value: number): void {
    this.sprite.streak(side, value);
    this.streaks[side] = value;
    const actor = this.liveActor(side);
    if (actor) {
      const state = awakening(value);
      actor.setAura(state.ring, state.glow, this.wardedState[side]);
      actor.setArmored(state.wings);
    }
  }

  charged(side: StageSide, ready: boolean): void {
    this.sprite.charged(side, ready);
  }

  warded(side: StageSide, on: boolean): void {
    this.sprite.warded(side, on);
    this.wardedState[side] = on;
    const actor = this.liveActor(side);
    if (actor) {
      const state = awakening(this.streaks[side]);
      actor.setAura(state.ring, state.glow, on);
    }
  }

  attack(side: StageSide, opts?: { durationMs?: number }): boolean {
    const played = this.sprite.attack(side, opts);
    if (played) {
      const actor = this.liveActor(side);
      if (actor) actor.attack();
    }
    return played;
  }

  cast(side: StageSide, opts?: { durationMs?: number }): void {
    this.sprite.cast(side, opts);
    const actor = this.liveActor(side);
    if (actor) actor.cast();
  }

  hit(side: StageSide, heavy: boolean, color: string): boolean {
    const played = this.sprite.hit(side, heavy, color);
    if (played) {
      const actor = this.liveActor(side);
      if (actor) actor.hit();
    }
    return played;
  }

  clear(side: StageSide): void {
    this.sprite.clear(side);
    const actor = this.liveActor(side);
    if (actor) actor.idle();
  }

  win(side: StageSide): void {
    this.sprite.win(side);
    const actor = this.liveActor(side);
    if (actor) actor.win();
  }

  down(side: StageSide): void {
    this.sprite.down(side);
    const actor = this.liveActor(side);
    if (actor) actor.tipOver();
  }

  settle(winner: StageSide, loser: StageSide, star: boolean): void {
    this.sprite.settle(winner, loser, star);
    const win = this.liveActor(winner);
    if (win) win.win();
    const lose = this.liveActor(loser);
    if (lose) {
      lose.hit();
      this.schedule(() => {
        if (!this.disposed && !this.broken) lose.tipOver();
      }, 20);
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopLoop();
    this.teardown();
    if (this.root && this.root.parentNode) this.root.parentNode.removeChild(this.root);
    this.root = null;
    this.arena = null;
    this.anchors = null;
    this.sprite.dispose();
  }

  private liveActor(side: StageSide): ThreeActor | null {
    if (this.broken || this.disposed) return null;
    return this.slots[side].actor;
  }

  private ensureScene(): boolean {
    if (this.renderer) return true;
    if (this.broken || !this.root) return false;
    const canvas = document.createElement('canvas');
    canvas.className = 'bt-stage3d-canvas';
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    } catch {
      return false;
    }
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xfff5ef, 0xffa77a, 0.89));
    const key = new THREE.DirectionalLight(0xffebd9, 1.39);
    const rim = new THREE.DirectionalLight(0xffd584, 4);
    const fill = new THREE.DirectionalLight(0xafdbff, 0.64);
    key.position.set(-3, 5, 4);
    rim.position.set(-1, 3, -4);
    fill.position.set(3, 1, 4);
    scene.add(key, rim, fill);
    this.env = makeStudioEnv();
    scene.environment = this.env;
    const camera = new THREE.OrthographicCamera(-HALF_W, HALF_W, CAM_TOP / 2, -CAM_TOP / 2, 0.1, 50);
    camera.position.set(0, CAM_TOP / 2, 12);
    camera.lookAt(0, CAM_TOP / 2, 0);
    camera.updateProjectionMatrix();
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.canvas = canvas;
    this.root.insertBefore(canvas, this.root.firstChild);
    this.contextLostBound = (event: Event) => {
      event.preventDefault();
      this.fallback();
    };
    canvas.addEventListener('webglcontextlost', this.contextLostBound as EventListener);
    this.resizeBound = () => this.resetQuality();
    window.addEventListener('resize', this.resizeBound);
    this.resetQuality();
    return true;
  }

  /** 内部分辨率跟随舞台缩放：fit × 设备像素比，上限 2（Mac / M 系列 iPad）。 */
  private baseQuality(): number {
    const fit = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    const dpr = window.devicePixelRatio || 1;
    return Math.min(2, Math.max(0.6, fit * dpr));
  }

  private resetQuality(): void {
    this.quality = this.baseQuality();
    this.applySize();
  }

  private applySize(): void {
    if (!this.renderer) return;
    this.renderer.setSize(
      Math.max(1, Math.round(VIEW_W * this.quality)),
      Math.max(1, Math.round(VIEW_H * this.quality)),
      false,
    );
    this.qualityFloor = Math.min(1, this.baseQuality());
  }

  private startLoop(): void {
    if (this.raf || this.disposed || this.broken) return;
    this.lastTs = performance.now();
    this.statSince = this.lastTs;
    this.statFrames = 0;
    this.statTime = 0;
    this.slowStreak = 0;
    this.warmUntil = 0;
    const tick = (now: number): void => {
      this.raf = 0;
      if (this.disposed || this.broken) return;
      this.raf = requestAnimationFrame(tick);
      this.frame(now);
    };
    this.raf = requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private frame(now: number): void {
    const renderer = this.renderer;
    const scene = this.scene;
    const camera = this.camera;
    if (!renderer || !scene || !camera) return;
    const battleRoot = this.arena ? this.arena.parentElement : null;
    if (battleRoot && battleRoot.querySelector('.bt-pause-mask')) {
      // 暂停时冻结动画与统计，恢复后不把暂停时长算成慢帧。
      this.lastTs = now;
      this.statSince = now;
      this.statFrames = 0;
      this.statTime = 0;
      this.slowStreak = 0;
      return;
    }
    const raw = now - this.lastTs;
    this.lastTs = now;
    const dt = Math.min(raw / 1000, 0.18);
    let visible = 0;
    for (const side of SIDES) {
      const actor = this.slots[side].actor;
      if (!actor) continue;
      actor.update(dt);
      visible += 1;
    }
    if (!visible) return;
    renderer.render(scene, camera);
    const anims = SIDES.map((side) => {
      const actor = this.slots[side].actor;
      return actor ? side + ':' + actor.clip : side + ':-';
    }).join(',');
    if (anims !== this.animsSeen && this.root) {
      this.animsSeen = anims;
      this.root.dataset.anims = anims;
    }
    // 启动后的第一秒含着色器编译，不计入帧率。
    if (this.warmUntil === 0) this.warmUntil = now + 700;
    if (now < this.warmUntil) { this.statSince = now; return; }
    this.statFrames += 1;
    this.statTime += raw;
    if (raw > this.worstMs) this.worstMs = raw;
    const span = now - this.statSince;
    if (span < 1000) return;
    const fps = (this.statFrames * 1000) / span;
    if (this.root) {
      this.root.dataset.fps = String(Math.round(fps));
      this.root.dataset.tris = String(renderer.info.render.triangles);
      this.root.dataset.ratio = this.quality.toFixed(2);
    }
    this.recentWorst.push(this.worstMs);
    if (this.recentWorst.length > 10) this.recentWorst.shift();
    this.worstMs = 0;
    if (this.hud) {
      const worst = Math.max.apply(null, this.recentWorst);
      const canvas = this.canvas;
      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const raw = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'WebGL2';
      const gpu = (/Apple M\d+(?:\s(?:Pro|Max|Ultra))?/.exec(raw) || [raw.slice(0, 22)])[0];
      const clips = SIDES.map((side) => {
        const actor = this.slots[side].actor;
        return side + ' ' + (actor ? actor.clip : '精灵');
      }).join(' · ');
      this.hud.textContent = [
        'FPS ' + Math.round(fps),
        '最慢帧 ' + worst.toFixed(1) + 'ms',
        '三角面 ' + renderer.info.render.triangles,
        '像素比 ' + this.quality.toFixed(2),
        '画布 ' + (canvas ? canvas.width + '×' + canvas.height : '-') + ' @' + (window.devicePixelRatio || 1) + 'x',
        clips,
        gpu,
      ].join('   ·   ');
    }
    // 动态分辨率：连续 2 秒（两个 1 秒窗口）平均帧时 > 20ms 才降 0.25，最低 1.0。
    const avg = this.statTime / Math.max(1, this.statFrames);
    if (avg > 20) this.slowStreak += 1;
    else this.slowStreak = 0;
    if (this.slowStreak >= 2) {
      this.slowStreak = 0;
      if (this.quality > this.qualityFloor + 0.001) {
        this.quality = Math.max(this.qualityFloor, this.quality - 0.25);
        this.applySize();
      }
    }
    this.statSince = now;
    this.statFrames = 0;
    this.statTime = 0;
  }

  /** WebGL 上下文丢失或初始化失败：亮回精灵、关掉 3D，本场不再切回。 */
  private fallback(): void {
    if (this.broken || this.disposed) return;
    this.broken = true;
    this.stopLoop();
    if (this.hud) this.hud.textContent = '3D 已回退到 2D 精灵（WebGL 不可用或上下文丢失）';
    for (const side of SIDES) {
      const slot = this.slots[side];
      if (slot.status === 'ready') {
        this.sprite.anchor(side).style.display = '';
        slot.status = 'sprite';
      }
    }
    if (this.root) this.root.style.display = 'none';
    this.teardown();
  }

  private teardown(): void {
    for (const side of SIDES) {
      const actor = this.slots[side].actor;
      if (actor) actor.dispose();
      this.slots[side].actor = null;
    }
    if (this.canvas && this.contextLostBound) {
      this.canvas.removeEventListener('webglcontextlost', this.contextLostBound as EventListener);
    }
    this.contextLostBound = null;
    if (this.resizeBound) window.removeEventListener('resize', this.resizeBound);
    this.resizeBound = null;
    if (this.canvas && this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
    if (this.renderer) this.renderer.dispose();
    if (this.env) this.env.dispose();
    this.renderer = null;
    this.env = null;
    this.scene = null;
    this.camera = null;
    this.canvas = null;
    if (this.root) {
      delete this.root.dataset.fps;
      delete this.root.dataset.tris;
      delete this.root.dataset.ratio;
    }
  }
}