import { beforeEach, describe, expect, it } from 'vitest';
import { createAudio } from '../src/audio/audio';
import {
  BGM_SCENES,
  baseSceneOfTrack,
  bgmCustomSlot,
  bgmSceneFromCustomSlot,
  hasCustomOverrideFor,
  isBgmAudioSlot,
  mappedBgmTrack,
  normalizeBgmTracks,
  resolveBgmChoice,
} from '../src/audio/bgm-options';
import { BGM_CLIPS } from '../src/audio/bgm-clips';
import { clearCustomClips, loadAllCustomClips, saveCustomClip } from '../src/audio/store';
import { parseSettings } from '../src/core/platform/storage';

describe('主要背景音乐分场景替换', () => {
  beforeEach(async () => {
    await clearCustomClips();
  });

  it('内置场景曲映射规范化：剔非法值与自映射，缺省沿用本场景', () => {
    expect(normalizeBgmTracks(null)).toEqual({});
    expect(normalizeBgmTracks({ lobby: 'battle', battle: 'battle', study: 'space', foo: 'boss' })).toEqual({
      lobby: 'battle',
    });
    expect(mappedBgmTrack('lobby', { lobby: 'battle' })).toBe('battle');
    expect(mappedBgmTrack('lobby', {})).toBe('lobby');
    expect(mappedBgmTrack('study', {})).toBe('study');
  });

  it('4 首大厅/对战备选曲有独立 ID、归属场景和内嵌资源，且可作为场景映射目标', () => {
    expect(baseSceneOfTrack('lobby-alt-a')).toBe('lobby');
    expect(baseSceneOfTrack('lobby-alt-b')).toBe('lobby');
    expect(baseSceneOfTrack('battle-alt-a')).toBe('battle');
    expect(baseSceneOfTrack('battle-alt-b')).toBe('battle');
    const normalized = normalizeBgmTracks({
      lobby: 'lobby-alt-a', battle: 'battle-alt-b', boss: 'lobby-alt-b', study: 'lobby-alt-c',
    });
    expect(normalized).toEqual({ lobby: 'lobby-alt-a', battle: 'battle-alt-b', boss: 'lobby-alt-b' });
    for (const id of ['lobby-alt-a', 'lobby-alt-b', 'battle-alt-a', 'battle-alt-b']) {
      expect(BGM_CLIPS.tracks[id]).toBeTruthy();
    }
  });

  it('场景自定义槽标识与全局旧槽区分，互不串槽', () => {
    for (const scene of BGM_SCENES) {
      const slot = bgmCustomSlot(scene);
      expect(bgmSceneFromCustomSlot(slot)).toBe(scene);
      expect(isBgmAudioSlot(slot)).toBe(true);
    }
    expect(isBgmAudioSlot('bgm')).toBe(true);
    expect(isBgmAudioSlot('correct')).toBe(false);
    expect(bgmSceneFromCustomSlot('bgm')).toBeNull();
  });

  it('选曲优先级：单场景自定义 > 旧全局自定义 > 紧张变奏 > 基础曲 > 合成兜底', () => {
    const base = { track: 'battle' as const, lowFx: false, intense: true, variantAvailable: true, clipAvailable: true };
    expect(resolveBgmChoice({ ...base, sceneCustom: true, globalCustom: true }).kind).toBe('scene-custom');
    expect(resolveBgmChoice({ ...base, sceneCustom: false, globalCustom: true }).kind).toBe('global-custom');
    expect(resolveBgmChoice({ ...base, sceneCustom: false, globalCustom: false })).toMatchObject({
      kind: 'variant',
      track: 'battle',
      usingIntenseVariant: true,
    });
    expect(resolveBgmChoice({ ...base, sceneCustom: false, globalCustom: false, lowFx: true }).kind).toBe('clip');
    // study 无内嵌 mp3 时回退到所选曲目的合成风格
    expect(resolveBgmChoice({
      track: 'study', sceneCustom: false, globalCustom: false, lowFx: false, intense: false,
      variantAvailable: false, clipAvailable: false,
    })).toMatchObject({ kind: 'synth', baseScene: 'study' });
    // 映射到对战曲后，对战有紧张变奏可用
    expect(resolveBgmChoice({ ...base, track: 'battle', sceneCustom: false, globalCustom: false }).track).toBe('battle');
    // 备选曲无专属紧张变奏时保持原曲（变奏参数不串曲）
    expect(resolveBgmChoice({
      track: 'battle-alt-a', sceneCustom: false, globalCustom: false, lowFx: false, intense: true,
      variantAvailable: false, clipAvailable: true,
    })).toMatchObject({ kind: 'clip', track: 'battle-alt-a', baseScene: 'battle', usingIntenseVariant: false });
  });

  it('hasCustomOverrideFor 同时识别单场景槽和旧全局槽', () => {
    const customs = new Set(['bgm-scene-battle']);
    const has = (slot: any) => customs.has(slot);
    expect(hasCustomOverrideFor('battle', has)).toBe(true);
    expect(hasCustomOverrideFor('lobby', has)).toBe(false);
    customs.add('bgm');
    expect(hasCustomOverrideFor('lobby', has)).toBe(true);
  });

  it('parseSettings 兼容无 bgmTracks 旧存档并清洗非法映射', () => {
    expect(parseSettings(JSON.stringify({ bgm: true })).bgmTracks).toBeUndefined();
    expect(parseSettings(JSON.stringify({
      bgmTracks: { lobby: 'explore', battle: 'battle', boss: 'bad' },
    })).bgmTracks).toEqual({ lobby: 'explore' });
  });

  it('自定义音频存储与运行时接口支持分场景槽，且不影响其他场景', async () => {
    await saveCustomClip('bgm', new Uint8Array([1]).buffer, 'global.mp3');
    await saveCustomClip(bgmCustomSlot('battle'), new Uint8Array([2, 3]).buffer, 'battle-custom.mp3');
    await saveCustomClip(bgmCustomSlot('lobby'), new Uint8Array([4]).buffer, 'lobby-custom.mp3');
    const all = await loadAllCustomClips();
    expect(all).toHaveLength(3);

    const audio = createAudio();
    expect(audio.getBgmScene()).toBe('lobby');
    audio.startBgm('explore');
    expect(audio.getBgmScene()).toBe('explore');
    audio.startBgm();
    expect(audio.getBgmScene()).toBe('explore');

    expect(audio.getSourceKind(bgmCustomSlot('battle'))).not.toBe('custom');
    const prevWin = (globalThis as any).window;
    (globalThis as any).window = {};
    try {
      await audio.setCustomAudio(bgmCustomSlot('battle'), new Uint8Array([9, 9]).buffer, 'mine.wav');
    } finally {
      (globalThis as any).window = prevWin;
    }
    expect(audio.getSourceKind(bgmCustomSlot('battle'))).toBe('custom');
    expect(audio.getCustomLabel(bgmCustomSlot('battle'))).toBe('mine.wav');
    expect(audio.getSourceKind(bgmCustomSlot('boss'))).not.toBe('custom');

    expect(() => audio.setBgmTracks({ battle: 'explore', boss: 'boss' })).not.toThrow();
    expect(() => audio.getBgmScene()).not.toThrow();
    await audio.setCustomAudio(bgmCustomSlot('battle'), null);
    expect(audio.getSourceKind(bgmCustomSlot('battle'))).not.toBe('custom');
    const remaining = (await loadAllCustomClips()).map((c) => c.slot).sort();
    expect(remaining).toEqual([bgmCustomSlot('lobby'), 'bgm'].sort());
  });
});
