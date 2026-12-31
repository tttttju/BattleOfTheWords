import type { RenderMode } from '../types';

/** 画面风格的展示顺序与文案。家长中心弹窗、新手指引和测试都读这里。 */
export const RENDER_MODES: RenderMode[] = ['auto', '3d', '2d'];
export const RENDER_MODE_LABELS: Record<RenderMode, string> = {
  auto: '自动选择',
  '3d': '立体画风（3D）',
  '2d': '平面画风（2D）',
};
export const RENDER_MODE_HINTS: Record<RenderMode, string> = {
  auto: '根据设备性能自动选择，兼顾效果与流畅',
  '3d': '优先使用立体画风；设备不支持时自动切回平面',
  '2d': '始终使用平面画风，老平板最稳、最省电',
};
export const RENDER_MODE_DEFAULT: RenderMode = 'auto';

export function renderModeOf(value: unknown): RenderMode {
  return value === '2d' || value === '3d' || value === 'auto' ? value : RENDER_MODE_DEFAULT;
}

export function renderModeLabel(mode: unknown): string {
  return RENDER_MODE_LABELS[renderModeOf(mode)];
}