import type { CharacterDef } from '../../../characters';
import { FEAT_3D } from '../../../core/platform/features';
import type { PlayerId, RenderMode } from '../../../core/types';
import { SpriteStage, type StageSchedule } from './sprite-stage';
import { WebGLStage } from './webgl-stage';
import type { StageKind, StageRenderer } from './types';

export type { ActorSetup, EnergyAnchor, StageAction, StageKind, StageRenderer, StageSide } from './types';
export { STAGE_HEAVY_HIT_MS, STAGE_HIT_MS } from './types';
export { SpriteStage } from './sprite-stage';
export { WebGLStage } from './webgl-stage';
export { MODEL_BY_CHAR, modelForCharacter } from './model-source';

/** WebGL2 是否可用。只做能力探测，不创建渲染上下文供正式使用。 */
export function webgl2Available(): boolean {
  try {
    if (typeof document === 'undefined') return false;
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

/** P1 起 3D 舞台可用（受编译开关 FEAT_3D 控制）：有 3D 模型的角色走 WebGL，其余角色仍用精灵，同一场对局可并存。 */
export const WEBGL_STAGE_READY = FEAT_3D;

export interface StageCaps {
  webgl2: boolean;
  webglStage: boolean;
}

/** 按玩家设置与设备能力决定后端。 */
export function resolveStageKind(mode: RenderMode, caps: StageCaps): StageKind {
  if (mode === '2d') return 'sprite';
  return caps.webglStage && caps.webgl2 ? 'webgl' : 'sprite';
}

export interface StageOptions {
  mode: RenderMode;
  chars: Record<PlayerId, CharacterDef>;
  star: boolean;
  schedule: StageSchedule;
  /** 低特效：3D 不生成短绒、减少动态细节。 */
  lowFx?: boolean;
  caps?: StageCaps;
}

export function createStage(opts: StageOptions): StageRenderer {
  const kind = resolveStageKind(opts.mode, opts.caps || { webgl2: webgl2Available(), webglStage: WEBGL_STAGE_READY });
  if (FEAT_3D && kind === 'webgl') {
    try {
      return new WebGLStage({ mode: opts.mode, chars: opts.chars, star: opts.star, schedule: opts.schedule, lowFx: opts.lowFx });
    } catch {
      // 创建失败（极端老设备/内存不足）直接回落到精灵舞台。
    }
  }
  return new SpriteStage({ chars: opts.chars, star: opts.star, schedule: opts.schedule });
}