// 3D 舞台关闭时的空实现：实际创建由 stage/index.ts 走 SpriteStage，不引入 Three.js。
import type { RenderMode } from '../../../core/types';
import { SpriteStage, type SpriteStageOptions } from './sprite-stage';

export interface WebGLStageStubOptions extends SpriteStageOptions {
  mode?: RenderMode;
  lowFx?: boolean;
}

export class WebGLStage extends SpriteStage {
  constructor(opts: WebGLStageStubOptions) {
    super(opts);
  }
}
