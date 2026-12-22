// 3D 舞台关闭时的空实现：阻止 Three.js 与 GLB 加载代码进入构建产物。
import type { CharacterId } from '../../../core/types';

export const MODEL_BY_CHAR: Partial<Record<CharacterId, string>> = {};

export function modelForCharacter(_id: CharacterId): string | null {
  return null;
}
