import * as THREE from 'three';
import { lookFeatureFlags } from '../../../core/progression/hero-growth';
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
const MODEL_HEIGHT_UNITS = TARGET_HEIGHT_PX / PIXELS_PER_UNIT;
/** 面向镜头的偏转角：左侧略向右转，右侧镜像后略向左转。 */
const YAW = 0.52;
const TIP_TIME = 0.45;
const TIP_ANGLE = 1.22;
/** 动作交叉淡化时长（秒），与方案第四节的 120ms 对齐。 */
const FADE_SEC = 0.12;
const GEAR_NODES = ['Armor', 'Diadem', 'MantleL', 'MantleR'];
const RING_GEOMETRY = new THREE.TorusGeometry(0.92, 0.035, 8, 56);
const AURORA_RING_GEO = new THREE.TorusGeometry(1.06, 0.026, 8, 64);
const ENTRY_RING_GEO = new THREE.TorusGeometry(1.18, 0.03, 8, 64);
const TRAIL_ARC_GEO = new THREE.TorusGeometry(0.96, 0.032, 8, 48, Math.PI * 1.15);
const STAR_MOTE_GEO = new THREE.OctahedronGeometry(0.085, 0);
const CROWN_BAND_GEO = new THREE.TorusGeometry(0.32, 0.045, 8, 24);
const CROWN_SPIKE_GEO = new THREE.ConeGeometry(0.068, 0.2, 4);
const CROWN_HALO_GEO = new THREE.TorusGeometry(0.56, 0.016, 8, 48);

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
  /** 收藏室英雄熟练度等级（1～20），同步 3D 升级外观（星芒/跳跃/流星/极光/星环/星耀桂冠）。 */
  lookLevel?: number;
  lowFx: boolean;
  /** 短绒绘制比例（双人同台 0.44，与样板一致）。 */
  density: number;
  auraColor: string;
}

/**
 * 一个 3D 角色实例：GLB 克隆体 + 骨架动画 + 短绒 + 脚下阴影 + 连对光环 + 收藏室升级挂件。
 * 动作名沿用 GLB 的八段：Idle / Run / Attack / Hit / Victory / Awaken / Ultimate / Ko。
 * 动作之间交叉淡化 120ms；有 Ko 片段的模型倒地时播 Ko，老模型仍用枢轴倒下兜底。
 */
export class ThreeActor {
  readonly side: PlayerId;
  /** 场景挂载点：包含倒地枢轴、光环、阴影与收藏室升级挂件。 */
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
  private readonly lowFx: boolean;
  private readonly lookFlags: ReturnType<typeof lookFeatureFlags>;
  private readonly extraMaterials: THREE.Material[] = [];
  private starGroup: THREE.Group | null = null;
  private starMat: THREE.MeshBasicMaterial | null = null;
  private trailMesh: THREE.Mesh | null = null;
  private trailMat: THREE.MeshBasicMaterial | null = null;
  private auroraGroup: THREE.Group | null = null;
  private entryMesh: THREE.Mesh | null = null;
  private entryMat: THREE.MeshBasicMaterial | null = null;
  private royalGroup: THREE.Group | null = null;
  private royalHalo: THREE.Mesh | null = null;
  private elapsed = 0;
  private entryTimer = 0;
  private burstTimer = 0;
  private hopTimer = 0;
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
    this.lowFx = opts.lowFx;
    this.lookFlags = lookFeatureFlags(opts.lookLevel ?? 1);
    const t = opts.template;
    const scale = MODEL_HEIGHT_UNITS / t.height;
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
    this.buildLookUpgrades();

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

  /** 构建与 2D 收藏室同源的 3D 升级挂件（Lv.3 星芒 / Lv.8 流星 / Lv.10 极光 / Lv.15 星环 / Lv.20 星耀桂冠）。 */
  private buildLookUpgrades(): void {
    const px = this.pivot.position.x;
    const topY = this.baseY + MODEL_HEIGHT_UNITS;

    if (this.lookFlags.smile && !this.lowFx) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfff2b2, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      this.extraMaterials.push(mat);
      this.starMat = mat;
      const group = new THREE.Group();
      group.position.set(px, this.baseY + MODEL_HEIGHT_UNITS * 0.78, 0.12);
      for (let i = 0; i < 3; i++) {
        const mote = new THREE.Mesh(STAR_MOTE_GEO, mat);
        const angle = (i * Math.PI * 2) / 3;
        mote.position.set(Math.cos(angle) * 0.78, Math.sin(angle) * 0.24, Math.sin(angle) * 0.32);
        mote.scale.setScalar(i === 0 ? 1.15 : 0.78);
        group.add(mote);
      }
      this.starGroup = group;
      this.object.add(group);
    }

    if (this.lookFlags.trail && !this.lowFx) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x9cf7ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      this.extraMaterials.push(mat);
      this.trailMat = mat;
      const mesh = new THREE.Mesh(TRAIL_ARC_GEO, mat);
      mesh.position.set(px, this.baseY + MODEL_HEIGHT_UNITS * 0.52, -0.08);
      mesh.rotation.x = Math.PI * 0.36;
      mesh.visible = false;
      this.trailMesh = mesh;
      this.object.add(mesh);
    }

    if (this.lookFlags.tint) {
      const group = new THREE.Group();
      group.position.set(px, this.baseY + MODEL_HEIGHT_UNITS * 0.44, -0.34);
      const cyan = new THREE.MeshBasicMaterial({
        color: 0x7ef8ef, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const violet = new THREE.MeshBasicMaterial({
        color: 0xc996ff, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      this.extraMaterials.push(cyan, violet);
      const r1 = new THREE.Mesh(AURORA_RING_GEO, cyan);
      r1.rotation.set(0.32, 0.18, 0);
      const r2 = new THREE.Mesh(AURORA_RING_GEO, violet);
      r2.rotation.set(-0.28, -0.22, 0.5);
      r2.scale.setScalar(0.92);
      group.add(r1, r2);
      this.auroraGroup = group;
      this.object.add(group);
    }

    if (this.lookFlags.entry && !this.lowFx) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xc6fbff, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      this.extraMaterials.push(mat);
      this.entryMat = mat;
      const mesh = new THREE.Mesh(ENTRY_RING_GEO, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(px, this.baseY + 0.12, 0);
      mesh.scale.setScalar(0.25);
      this.entryMesh = mesh;
      this.entryTimer = 1.25;
      this.object.add(mesh);
    }

    if (this.lookFlags.royal) {
      const group = new THREE.Group();
      group.position.set(px, topY + 0.22, 0.04);
      const gold = new THREE.MeshStandardMaterial({
        color: 0xf7c852, metalness: 0.72, roughness: 0.24, emissive: 0x5c3606, emissiveIntensity: 0.45,
      });
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xffe799, transparent: true, opacity: 0.62, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      this.extraMaterials.push(gold, haloMat);
      const band = new THREE.Mesh(CROWN_BAND_GEO, gold);
      band.rotation.x = Math.PI / 2;
      group.add(band);
      for (let i = 0; i < 5; i++) {
        const angle = (i * Math.PI * 2) / 5;
        const spike = new THREE.Mesh(CROWN_SPIKE_GEO, gold);
        spike.position.set(Math.cos(angle) * 0.28, 0.12, Math.sin(angle) * 0.28);
        spike.scale.setScalar(i === 0 ? 1.2 : 0.92);
        group.add(spike);
      }
      const halo = new THREE.Mesh(CROWN_HALO_GEO, haloMat);
      halo.rotation.x = Math.PI / 2 - 0.18;
      halo.position.y = -0.02;
      group.add(halo);
      this.royalHalo = halo;
      this.royalGroup = group;
      this.object.add(group);
    }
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

  attack(): void {
    if (this.tipping) return;
    this.burstTimer = 0.56;
    this.play('Attack');
  }
  cast(): void {
    if (this.tipping) return;
    this.burstTimer = 0.85;
    this.play('Ultimate');
  }
  hit(): void { if (!this.tipping) this.play('Hit'); }
  win(): void {
    if (this.tipping) return;
    this.armored = false;
    if (this.lookFlags.jump && !this.lowFx) this.hopTimer = 0.85;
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
    this.elapsed += dt;
    // v4 的动作片段烘焙了全部骨骼轨道：除 Awaken 播放中由动画展示穿衣过程外，每帧按战甲状态校正，
    // 避免回到 Idle 时把已穿上的战甲又缩回去，或没觉醒就露出来。
    if (this.current !== 'Awaken') this.setGear(this.armored && !this.tipping);
    if (this.tipping && this.tip < 1 && !this.actions.has('Ko')) {
      this.tip = Math.min(1, this.tip + dt / TIP_TIME);
      const e = 1 - Math.pow(1 - this.tip, 2);
      this.pivot.rotation.z = TIP_ANGLE * e;
      this.pivot.position.y = this.baseY - 0.16 * e;
    } else if (this.hopTimer > 0) {
      this.hopTimer = Math.max(0, this.hopTimer - dt);
      const t = 1 - this.hopTimer / 0.85;
      this.pivot.position.y = this.baseY + Math.sin(t * Math.PI) * 0.24;
    } else if (!this.tipping) {
      this.pivot.position.y = this.baseY;
    }

    this.updateLookUpgrades(dt);
    this.mixer.update(dt);
    this.pelvis.getWorldPosition(this.point);
    const height = Math.max(0, this.point.y - this.pelvisY);
    this.shadow.position.set(this.point.x, 0.019, this.point.z - 0.42);
    this.shadow.scale.set(2.1 + height * 1.5, 0.29 + height * 0.1, 1);
    this.shadowMaterial.opacity = Math.max(0.15, 1 - height * 2);
  }

  private updateLookUpgrades(dt: number): void {
    if (this.burstTimer > 0) this.burstTimer = Math.max(0, this.burstTimer - dt);
    if (this.starGroup && this.starMat) {
      this.starGroup.rotation.y += dt * (this.burstTimer > 0 ? 5.6 : 1.1);
      this.starMat.opacity = this.burstTimer > 0 ? Math.min(0.95, this.burstTimer * 2.2) : 0;
    }
    if (this.trailMesh && this.trailMat) {
      const on = this.burstTimer > 0;
      this.trailMesh.visible = on;
      if (on) {
        this.trailMesh.rotation.z += dt * (this.side === 'p1' ? -7.5 : 7.5);
        this.trailMat.opacity = Math.min(0.85, this.burstTimer * 1.9);
      }
    }
    if (this.auroraGroup && !this.lowFx) {
      this.auroraGroup.rotation.z = Math.sin(this.elapsed * 0.9) * 0.18;
      const pulse = 1 + Math.sin(this.elapsed * 1.6) * 0.035;
      this.auroraGroup.scale.setScalar(pulse);
    }
    if (this.entryMesh && this.entryMat && this.entryTimer > 0) {
      this.entryTimer = Math.max(0, this.entryTimer - dt);
      const p = 1 - this.entryTimer / 1.25;
      this.entryMesh.scale.setScalar(0.25 + p * 1.15);
      this.entryMesh.position.y = this.baseY + 0.12 + p * 0.45;
      this.entryMat.opacity = (1 - p) * 0.85;
      if (this.entryTimer <= 0) this.entryMesh.visible = false;
    }
    if (this.royalGroup) {
      this.royalGroup.visible = !this.tipping;
      if (!this.lowFx) {
        this.royalGroup.position.y = this.baseY + MODEL_HEIGHT_UNITS + 0.22 + Math.sin(this.elapsed * 2.2) * 0.045;
        this.royalGroup.rotation.y = this.elapsed * 0.65;
        if (this.royalHalo) this.royalHalo.rotation.z = -this.elapsed * 0.9;
      }
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mixer.removeEventListener('finished', this.onFinished);
    this.mixer.stopAllAction();
    this.shadowMaterial.dispose();
    this.shadowTexture.dispose();
    this.ringMaterial.dispose();
    for (const mat of this.extraMaterials) mat.dispose();
    if (this.object.parent) this.object.parent.remove(this.object);
  }

  private setGear(on: boolean): void {
    for (const piece of this.gear) piece.scale.setScalar(on ? 1 : 0.001);
  }

}
