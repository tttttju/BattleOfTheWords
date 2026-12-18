import * as THREE from 'three';
import type { PlayerId } from '../../../core/types';
import { clonePuppet, type ModelTemplate } from './model-source';

/** 竞技场 1 世界单位的像素数，与样板查看器双人镜头同比例（半宽 5.2 单位对应 960 像素）。 */
export const PIXELS_PER_UNIT = 1920 / 10.4;

/** 角色站位中心（竞技场像素），与 .bt-actor 的 370px 框中心对齐。 */
const SLOT_X: Record<PlayerId, number> = { p1: 420, p2: 1500 };
/** 脚底离竞技场底边 10px，与 .bt-actor 的 bottom: 10px 对齐。 */
const FOOT_PX = 10;
/** 模型站高换算成竞技场像素（与 2D 团团精灵的角色本体约 356px 对齐）。 */
const TARGET_HEIGHT_PX = 360;
/** 面向镜头的偏转角：左侧略向右转，右侧镜像后略向左转。 */
const YAW = 0.52;
const TIP_TIME = 0.45;
const TIP_ANGLE = 1.22;
/** 动作交叉淡化时长（秒），与方案第四节的 120ms 对齐。 */
const FADE_SEC = 0.12;
const GEAR_NODES = ['Armor', 'Diadem', 'MantleL', 'MantleR'];
const RING_GEOMETRY = new THREE.TorusGeometry(0.92, 0.035, 8, 56);

function makeShadowTexture(): THREE.CanvasTexture {
  const pad = document.createElement('canvas');
  pad.width = pad.height = 128;
  const ctx = pad.getContext('2d');
  const gradient = ctx ? ctx.createRadialGradient(64, 64, 0, 64, 64, 64) : null;
  if (ctx && gradient) {
    gradient.addColorStop(0, '#04021aff');
    gradient.addColorStop(0.56, '#04021ab0');
    gradient.addColorStop(1, '#04021a00');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(pad);
}

export interface ThreeActorOptions {
  template: ModelTemplate;
  side: PlayerId;
  /** 有觉醒战甲：连对到「英雄觉醒」时播 Awaken 穿上，和 2D 的 sp-wings-on 规则一致。 */
  hasArmor: boolean;
  lowFx: boolean;
  /** 短绒绘制比例（双人同台 0.44，与样板一致）。 */
  density: number;
  auraColor: string;
}

/**
 * 一个 3D 角色实例：GLB 克隆体 + 骨架动画 + 短绒 + 脚下阴影 + 连对光环。
 * 动作名沿用 GLB 的八段：Idle / Run / Attack / Hit / Victory / Awaken / Ultimate / Ko。
 * 动作之间交叉淡化 120ms；有 Ko 片段的模型倒地时播 Ko，老模型仍用枢轴倒下兜底。
 */
export class ThreeActor {
  readonly side: PlayerId;
  /** 场景挂载点：包含倒地枢轴、光环与阴影。 */
  readonly object = new THREE.Group();
  private readonly pivot = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly puppet: THREE.Group;
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private readonly gear: THREE.Object3D[] = [];
  private readonly shadow: THREE.Sprite;
  private readonly shadowTexture: THREE.CanvasTexture;
  private readonly shadowMaterial: THREE.SpriteMaterial;
  private readonly ring: THREE.Mesh;
  private readonly ringMaterial: THREE.MeshBasicMaterial;
  private readonly pelvis: THREE.Object3D;
  private readonly baseY: number;
  private readonly pelvisY: number;
  private readonly point = new THREE.Vector3();
  private readonly auraColor: string;
  private readonly hasArmor: boolean;
  private armored = false;
  private readonly onFinished: (e: { action: THREE.AnimationAction }) => void;
  private current = '';
  private currentAction: THREE.AnimationAction | null = null;
  private tip = 0;
  private tipping = false;
  private disposed = false;

  constructor(opts: ThreeActorOptions) {
    this.side = opts.side;
    this.auraColor = opts.auraColor || '#ffffff';
    this.hasArmor = opts.hasArmor;
    const t = opts.template;
    const scale = TARGET_HEIGHT_PX / PIXELS_PER_UNIT / t.height;
    const baseY = FOOT_PX / PIXELS_PER_UNIT;
    this.baseY = baseY;
    this.pivot.position.set((SLOT_X[opts.side] - 960) / PIXELS_PER_UNIT, baseY, 0);
    this.body.rotation.y = opts.side === 'p1' ? YAW : -YAW;
    if (opts.side === 'p2') this.body.scale.x = -1;
    this.puppet = clonePuppet(t);
    this.puppet.scale.setScalar(scale);
    this.puppet.position.set(-t.centerX * scale, -t.minY * scale, 0);
    this.body.add(this.puppet);
    this.pivot.add(this.body);

    // 短绒：低特效不生成；双人同台按 0.44 比例截取共享缓冲。
    if (!opts.lowFx && t.surfaceName) {
      const part = this.puppet.getObjectByName(t.surfaceName) as THREE.SkinnedMesh | undefined;
      const attach = part ? t.fleece() : null;
      if (part && attach) {
        const coat = attach(part);
        const fibers = coat.geometry;
        const strands = fibers.index ? fibers.index.count / 3 : 0;
        fibers.setDrawRange(0, 3 * Math.floor(strands * opts.density));
      }
    }

    this.shadowTexture = makeShadowTexture();
    this.shadowMaterial = new THREE.SpriteMaterial({ map: this.shadowTexture, depthWrite: false });
    this.shadow = new THREE.Sprite(this.shadowMaterial);
    this.shadow.position.set(this.pivot.position.x, 0.019, -0.42);

    this.ringMaterial = new THREE.MeshBasicMaterial({
      color: this.auraColor, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.ring = new THREE.Mesh(RING_GEOMETRY, this.ringMaterial);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.set(this.pivot.position.x, 0.06, 0);
    this.ring.scale.set(1.05, 0.8, 1);
    this.ring.visible = false;

    this.object.add(this.pivot, this.ring, this.shadow);

    this.mixer = new THREE.AnimationMixer(this.puppet);
    for (const clip of t.animations) this.actions.set(clip.name, this.mixer.clipAction(clip));
    this.pelvis = this.puppet.getObjectByName('Pelvis') || this.puppet;
    for (const name of GEAR_NODES) {
      const node = this.puppet.getObjectByName(name);
      if (node) this.gear.push(node);
    }
    this.object.updateMatrixWorld(true);
    this.pelvis.getWorldPosition(this.point);
    this.pelvisY = this.point.y;
    this.onFinished = (e) => {
      if (this.disposed || e.action !== this.actions.get(this.current)) return;
      if (this.current === 'Idle' || this.current === 'Victory' || this.current === 'Ko') return;
      this.play('Idle');
    };
    this.mixer.addEventListener('finished', this.onFinished);
    this.play('Idle');
  }

  /** 当前正在播的片段名（调试与冒烟用）。 */
  get clip(): string { return this.current; }

  /** 觉醒战甲开关：只在连对到觉醒段位时亮出，和 2D 精灵的 sp-wings-on 同规则。 */
  setArmored(on: boolean): void {
    if (!this.hasArmor || on === this.armored) return;
    this.armored = on;
    if (this.tipping) return;
    if (on) this.play('Awaken');
    else this.setGear(false);
  }

  /** 淡入到指定片段：新片段 120ms 淡入、旧片段 120ms 淡出；同一片段重复触发直接重播。 */
  play(name: string, fade = FADE_SEC): void {
    const action = this.actions.get(name);
    if (!action || this.disposed) return;
    const prev = this.currentAction;
    this.current = name;
    this.setGear(this.armored && name !== 'Awaken');
    const once = name !== 'Idle';
    action.reset();
    action.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    action.clampWhenFinished = once;
    action.enabled = true;
    if (prev && prev !== action && fade > 0) {
      action.play();
      action.crossFadeFrom(prev, fade, false);
    } else {
      action.setEffectiveWeight(1);
      action.play();
    }
    this.currentAction = action;
  }

  attack(): void { if (!this.tipping) this.play('Attack'); }
  cast(): void { if (!this.tipping) this.play('Ultimate'); }
  hit(): void { if (!this.tipping) this.play('Hit'); }
  win(): void {
    if (this.tipping) return;
    this.armored = false;
    this.play('Victory');
  }
  idle(): void { if (!this.tipping) this.play('Idle'); }

  /** 倒地：优先播 Ko 片段（末帧保持）；没有 Ko 的老模型从脚底向后倒，由 update 逐帧补间。 */
  tipOver(): void {
    const hadArmor = this.armored;
    this.tipping = true;
    this.armored = false;
    if (hadArmor) this.setGear(false);
    if (this.actions.has('Ko')) {
      this.play('Ko');
      return;
    }
    this.setGear(false);
  }

  /** 连对光环与守护/冰盾：有环才显示，发光时更亮更大。 */
  setAura(ring: boolean, glow: boolean, warded: boolean): void {
    this.ring.visible = ring || warded;
    if (!this.ring.visible) return;
    this.ringMaterial.color.set(warded ? '#8fd3ff' : this.auraColor);
    this.ringMaterial.opacity = warded ? 0.95 : glow ? 0.85 : 0.5;
    const grow = glow ? 1.12 : 1;
    this.ring.scale.set(1.05 * grow, 0.8 * grow, 1);
  }

  update(dt: number): void {
    // v4 的动作片段烘焙了全部骨骼轨道：除 Awaken 播放中由动画展示穿衣过程外，每帧按战甲状态校正，
    // 避免回到 Idle 时把已穿上的战甲又缩回去，或没觉醒就露出来。
    if (this.current !== 'Awaken') this.setGear(this.armored && !this.tipping);
    if (this.tipping && this.tip < 1 && !this.actions.has('Ko')) {
      this.tip = Math.min(1, this.tip + dt / TIP_TIME);
      const e = 1 - Math.pow(1 - this.tip, 2);
      this.pivot.rotation.z = TIP_ANGLE * e;
      this.pivot.position.y = this.baseY - 0.16 * e;
    }
    this.mixer.update(dt);
    this.pelvis.getWorldPosition(this.point);
    const height = Math.max(0, this.point.y - this.pelvisY);
    this.shadow.position.set(this.point.x, 0.019, this.point.z - 0.42);
    this.shadow.scale.set(2.1 + height * 1.5, 0.29 + height * 0.1, 1);
    this.shadowMaterial.opacity = Math.max(0.15, 1 - height * 2);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mixer.removeEventListener('finished', this.onFinished);
    this.mixer.stopAllAction();
    this.shadowMaterial.dispose();
    this.shadowTexture.dispose();
    this.ringMaterial.dispose();
    if (this.object.parent) this.object.parent.remove(this.object);
  }

  private setGear(on: boolean): void {
    for (const piece of this.gear) piece.scale.setScalar(on ? 1 : 0.001);
  }

}