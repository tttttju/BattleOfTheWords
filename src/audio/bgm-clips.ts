// 完整版：内嵌 AI 生成的原创场景配乐与结算短乐句（由 scripts/audio/build-bgm.mjs 产出）。
import type { BgmScene, StingerName } from './types';

export interface BgmClipSet {
  scenes: Partial<Record<BgmScene, string>>;
  stingers: Partial<Record<StingerName, string>>;
}

const files = import.meta.glob<string>('../assets/bgm/*.{mp3,ogg,wav,m4a}', {
  eager: true,
  import: 'default',
});

const scenes: Partial<Record<BgmScene, string>> = {};
const stingers: Partial<Record<StingerName, string>> = {};
for (const path in files) {
  if (!Object.prototype.hasOwnProperty.call(files, path)) continue;
  const slash = path.lastIndexOf('/');
  const file = slash >= 0 ? path.slice(slash + 1) : path;
  const dot = file.lastIndexOf('.');
  const stem = dot > 0 ? file.slice(0, dot) : file;
  if (stem.indexOf('bgm-') === 0) {
    const scene = stem.slice(4) as BgmScene;
    if (scene === 'lobby' || scene === 'battle' || scene === 'boss' || scene === 'study') scenes[scene] = files[path];
  } else if (stem.indexOf('stinger-') === 0) {
    const name = stem.slice(8) as StingerName;
    if (name === 'win' || name === 'lose') stingers[name] = files[path];
  }
}

export const BGM_CLIPS: BgmClipSet = { scenes, stingers };
export const HAS_BUNDLED_BGM = Object.keys(scenes).length > 0 || Object.keys(stingers).length > 0;
