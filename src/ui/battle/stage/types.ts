import type { CharacterDef } from '../../../characters';
import type { UnlockProfile } from '../../../core/progression/unlocks';
import type { PlayerId } from '../../../core/types';

/** 八段统一动作名：2D 用姿态图切换，3D 用动画片段，事件名一致。 */
export type StageAction = 'idle' | 'run' | 'attack' | 'hit' | 'win' | 'awaken' | 'ultimate' | 'ko';

export type StageSide = PlayerId;
export type StageKind = 'sprite' | 'webgl';

/** 受击姿态时长（毫秒），与样式表里的动画时长对齐；终局延迟也引用它。 */
export const STAGE_HIT_MS = 340;
export const STAGE_HEAVY_HIT_MS = 720;

/** 角色入场时的外观配置，两种后端共用。 */
export interface ActorSetup {
  char: CharacterDef;
  heroId: string;
  /** 收藏外观等级，0 起。 */
  lookLevel: number;
  /** 觉醒光环色。 */
  auraColor: string;
  /** 解锁档案：星灵伙伴光环与宠物。 */
  profile?: UnlockProfile;
  /** 觉醒战甲图片地址，没有时为 undefined。 */
  armor?: string;
  /** 装扮工坊外套节点（2D 专用 SVG）。 */
  costume?: HTMLElement | null;
  /** 命中特效颜色，未装备时为 undefined。 */
  fxColor?: string;
  /** 星光对决：启用专属出场与蓄力演出。 */
  star?: boolean;
}

/** 能量球飞到角色脚下所需的位置与颜色，使用未缩放的舞台坐标。 */
export interface EnergyAnchor {
  /** 角色脚下中心点。 */
  x: number;
  y: number;
  spark: string;
}

/**
 * 舞台渲染后端。battle.ts 只调用这些语义方法，不直接碰角色 DOM；
 * 伤害、连击与胜负仍由引擎判定，切换后端不改存档。
 */
export interface StageRenderer {
  readonly kind: StageKind;
  /** 把舞台节点插进竞技场，位于 before 元素之前；负责两侧角色的定位。 */
  mount(arena: HTMLElement, before?: Node | null): void;
  /** 初始化某侧的外观（收藏装饰、光环、战甲、装扮、特效色）。 */
  setup(side: StageSide, setup: ActorSetup): void;
  /** 角色锚点元素，供按坐标叠加的粒子或特效挂载。 */
  anchor(side: StageSide): HTMLElement;
  /** 能量球落点。 */
  energyAnchor(side: StageSide): EnergyAnchor;
  /** 连对光环与星灵摆动。 */
  streak(side: StageSide, value: number): void;
  /** 大招就绪的蓄力状态（仅星光对决显示）。 */
  charged(side: StageSide, ready: boolean): void;
  /** 守护或冰盾状态。 */
  warded(side: StageSide, on: boolean): void;
  /** 出招。返回是否真的播放（被受击/蓄力打断规则拦下时返回 false）。 */
  attack(side: StageSide, opts?: { durationMs?: number }): boolean;
  /** 蓄力放大招。 */
  cast(side: StageSide, opts?: { durationMs?: number }): void;
  /** 受击。重击不会被随后到达的普攻覆盖，普攻也不会打断重击。 */
  hit(side: StageSide, heavy: boolean, color: string): boolean;
  /** 收起初态动作（出招、受击、蓄力），用于终局整理。 */
  clear(side: StageSide): void;
  /** 胜利站定（合作通关时使用）。 */
  win(side: StageSide): void;
  /** 合作局倒地。 */
  down(side: StageSide): void;
  /** 终局结算姿势：胜者站定、败者倒地，带延迟的定格。 */
  settle(winner: StageSide, loser: StageSide, star: boolean): void;
  /** 卸载并清理计时器与 DOM。 */
  dispose(): void;
}