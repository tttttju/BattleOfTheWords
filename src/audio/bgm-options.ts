import type { AudioSlot, BgmCustomSlot, BgmScene, BgmTrackId, BgmTrackMap } from './types';

export const BGM_SCENES: readonly BgmScene[] = ['lobby', 'battle', 'boss', 'study', 'explore'];
export const BGM_EXTRA_TRACKS: readonly BgmTrackId[] = ['lobby-alt-a', 'lobby-alt-b', 'battle-alt-a', 'battle-alt-b'];

/** 场景名称：说明音乐何时响起。 */
export const BGM_SCENE_LABELS: Record<BgmScene, string> = {
  lobby: '大厅待机',
  battle: '热血对战',
  boss: '首领决战',
  study: '学习修炼',
  explore: '星野探索',
};

/** 曲目完整名称：5 首默认场景曲 + 4 首大厅/对战扩展曲。 */
export const BGM_TRACK_LABELS: Record<BgmTrackId, string> = {
  lobby: '大厅主旋律',
  battle: '对战进行曲',
  boss: '首领决战曲',
  study: '专注修炼曲',
  explore: '星野探索曲',
  'lobby-alt-a': '轻快校园曲',
  'lobby-alt-b': '星夜八音盒曲',
  'battle-alt-a': '铜管律动曲',
  'battle-alt-b': '复古街机曲',
};

/** 卡片内曲目短标签。 */
export const BGM_TRACK_SHORT: Record<BgmTrackId, string> = {
  lobby: '大厅曲',
  battle: '对战曲',
  boss: '首领曲',
  study: '修炼曲',
  explore: '探索曲',
  'lobby-alt-a': '轻快曲',
  'lobby-alt-b': '星夜曲',
  'battle-alt-a': '铜管曲',
  'battle-alt-b': '街机曲',
};

/** 每张场景卡片上展示的曲目选项（扩展曲挂在其所属场景卡片下，同时支持跨场景选用 5 首基础曲）。 */
export const BGM_TRACK_OPTIONS_BY_SCENE: Record<BgmScene, readonly BgmTrackId[]> = {
  lobby: [...BGM_SCENES, 'lobby-alt-a', 'lobby-alt-b'],
  battle: [...BGM_SCENES, 'battle-alt-a', 'battle-alt-b'],
  boss: BGM_SCENES,
  study: BGM_SCENES,
  explore: BGM_SCENES,
};

export function isBgmScene(value: unknown): value is BgmScene {
  return typeof value === 'string' && BGM_SCENES.indexOf(value as BgmScene) >= 0;
}

export function isBgmTrackId(value: unknown): value is BgmTrackId {
  if (isBgmScene(value)) return true;
  return typeof value === 'string' && BGM_EXTRA_TRACKS.indexOf(value as BgmTrackId) >= 0;
}

/** 扩展曲目属于哪个基础场景（用于精简版合成兜底音色与基础风格）。 */
export function baseSceneOfTrack(track: BgmTrackId): BgmScene {
  if (isBgmScene(track)) return track;
  return track.indexOf('lobby-') === 0 ? 'lobby' : 'battle';
}

/** 规范化持久化的内置曲目映射：剔除非法值、自映射与空键。 */
export function normalizeBgmTracks(input: unknown): BgmTrackMap {
  const out: BgmTrackMap = {};
  if (!input || typeof input !== 'object') return out;
  const rec = input as Record<string, unknown>;
  for (let i = 0; i < BGM_SCENES.length; i++) {
    const scene = BGM_SCENES[i];
    const target = rec[scene];
    if (isBgmTrackId(target) && target !== scene) out[scene] = target;
  }
  return out;
}

export function mappedBgmTrack(scene: BgmScene, map?: BgmTrackMap): BgmTrackId {
  const target = map && map[scene];
  return isBgmTrackId(target) ? target : scene;
}

export function bgmCustomSlot(scene: BgmScene): BgmCustomSlot {
  return ('bgm-scene-' + scene) as BgmCustomSlot;
}

export function bgmSceneFromCustomSlot(slot: AudioSlot): BgmScene | null {
  const prefix = 'bgm-scene-';
  if (typeof slot !== 'string' || slot.indexOf(prefix) !== 0) return null;
  const scene = slot.slice(prefix.length);
  return isBgmScene(scene) ? scene : null;
}

export function isBgmAudioSlot(slot: AudioSlot): boolean {
  return slot === 'bgm' || bgmSceneFromCustomSlot(slot) !== null;
}

/** 该场景是否被自定义音频接管（单场景自定义 > 旧版全局自定义）。 */
export function hasCustomOverrideFor(
  scene: BgmScene,
  hasSlotCustom: (slot: AudioSlot) => boolean,
): boolean {
  return hasSlotCustom(bgmCustomSlot(scene)) || hasSlotCustom('bgm');
}

export type BgmChoiceKind = 'scene-custom' | 'global-custom' | 'variant' | 'clip' | 'synth';

/** 纯函数选曲优先级：单场景自定义 > 旧版全局自定义/打包 bgm 槽 > 所选曲目的紧张变奏 > 所选基础曲 > 合成兜底。 */
export function resolveBgmChoice(flags: {
  track: BgmTrackId;
  sceneCustom: boolean;
  globalCustom: boolean;
  lowFx: boolean;
  intense: boolean;
  variantAvailable: boolean;
  clipAvailable: boolean;
}): { kind: BgmChoiceKind; track: BgmTrackId; baseScene: BgmScene; usingIntenseVariant: boolean } {
  const track = flags.track;
  const baseScene = baseSceneOfTrack(track);
  if (flags.sceneCustom) return { kind: 'scene-custom', track, baseScene, usingIntenseVariant: false };
  if (flags.globalCustom) return { kind: 'global-custom', track, baseScene, usingIntenseVariant: false };
  if (!flags.lowFx && flags.intense && flags.variantAvailable) {
    return { kind: 'variant', track, baseScene, usingIntenseVariant: true };
  }
  if (flags.clipAvailable) return { kind: 'clip', track, baseScene, usingIntenseVariant: false };
  return { kind: 'synth', track, baseScene, usingIntenseVariant: false };
}
