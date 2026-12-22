import { describe, expect, it } from 'vitest';
import { LESSONS } from '../src/core/guide/guide';
import { RENDER_MODES, RENDER_MODE_LABELS, renderModeLabel, renderModeOf } from '../src/core/platform/render-mode';
import { parseSettings } from '../src/core/platform/storage';
import { resolveStageKind } from '../src/ui/battle/stage';

describe('双渲染模式 · 画面风格设置（P0）', () => {
  it('旧存档没有 renderMode 时默认自动，只接受三种值', () => {
    expect(parseSettings(null).renderMode).toBe('auto');
    expect(parseSettings(JSON.stringify({ lowFx: true })).renderMode).toBe('auto');
    expect(parseSettings(JSON.stringify({ renderMode: '2d' })).renderMode).toBe('2d');
    expect(parseSettings(JSON.stringify({ renderMode: '3d' })).renderMode).toBe('3d');
    expect(parseSettings(JSON.stringify({ renderMode: 'auto' })).renderMode).toBe('auto');
    expect(parseSettings(JSON.stringify({ renderMode: 'webgpu' })).renderMode).toBe('auto');
    expect(parseSettings(JSON.stringify({ renderMode: 3 })).renderMode).toBe('auto');
  });

  it('展示文案与容错读取一致', () => {
    expect(RENDER_MODES).toEqual(['auto', '3d', '2d']);
    expect(renderModeOf(undefined)).toBe('auto');
    expect(renderModeOf('2d')).toBe('2d');
    expect(renderModeLabel('3d')).toBe(RENDER_MODE_LABELS['3d']);
    expect(renderModeLabel('nope')).toBe(RENDER_MODE_LABELS.auto);
  });

  it('选择 2D 永远走精灵舞台；自动和 3D 需 WebGL2 与已接入的 3D 舞台', () => {
    expect(resolveStageKind('2d', { webgl2: true, webglStage: true })).toBe('sprite');
    expect(resolveStageKind('2d', { webgl2: false, webglStage: false })).toBe('sprite');
    expect(resolveStageKind('3d', { webgl2: true, webglStage: false })).toBe('sprite');
    expect(resolveStageKind('auto', { webgl2: true, webglStage: false })).toBe('sprite');
    expect(resolveStageKind('3d', { webgl2: false, webglStage: true })).toBe('sprite');
    expect(resolveStageKind('auto', { webgl2: false, webglStage: true })).toBe('sprite');
    expect(resolveStageKind('3d', { webgl2: true, webglStage: true })).toBe('webgl');
    expect(resolveStageKind('auto', { webgl2: true, webglStage: true })).toBe('webgl');
  });

  it('家长与工具指引写明画面风格的三个选项', () => {
    const card = LESSONS.teacher.cards.find(c => c.name === '画面风格');
    expect(card).toBeTruthy();
    for (const mode of RENDER_MODES) expect(card!.text).toContain(RENDER_MODE_LABELS[mode]);
    expect(card!.text).toContain('家长中心');
  });
});