import type { RenderMode } from '../types';

/** 画面风格的展示顺序与文案。家长中心弹窗、新手指引和测试都读这里。 */
export const RENDER_MODES: RenderMode[] = ['auto', '3d', '2d'];
export const RENDER_MODE_LABELS: Record<RenderMode, string> = {
  auto: '自动',
  '3d': '3D 立体',
  '2d': '2D 精灵',
};
export const RENDER_MODE_HINTS: Record<RenderMode, string> = {
  auto: '设备支持就进 3D，否则用 2D',
  '3d': '优先三维舞台；不可用时自动回到 2D',
  '2d': '一直用现有姿势图，最稳、最省电',
};
export const RENDER_MODE_DEFAULT: RenderMode = 'auto';

export function renderModeOf(value: unknown): RenderMode {
  return value === '2d' || value === '3d' || value === 'auto' ? value : RENDER_MODE_DEFAULT;
}

export function renderModeLabel(mode: unknown): string {
  return RENDER_MODE_LABELS[renderModeOf(mode)];
}