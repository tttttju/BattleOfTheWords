// 完整版：内嵌 AI 生成的原创场景配乐、决胜变奏轨与结算短乐句（由 scripts/audio/build-bgm.mjs 产出）。
import type { BgmScene, StingerName } from './types';

export interface BgmClipSet {
  scenes: Partial<Record<BgmScene, string>>;
  variants: Partial<Record<BgmScene, string>>;
  stingers: Partial<Record<StingerName, string>>;
  /** 备选曲目（文件名 bgm-track-<id>.m4a）→ 内嵌资源地址。 */
  tracks: Record<string, string>;
}

const files = import.meta.glob<string>('../assets/bgm/*.{m4a,mp3,ogg,wav}', {
  eager: true,
  import: 'default',
});

const scenes: Partial<Record<BgmScene, string>> = {};
const variants: Partial<Record<BgmScene, string>> = {};
const stingers: Partial<Record<StingerName, string>> = {};
const tracks: Record<string, string> = {};

function isBgmScene(s: string): s is BgmScene {
  return s === 'lobby' || s === 'battle' || s === 'boss' || s === 'study' || s === 'explore';
}

for (const path in files) {
  if (!Object.prototype.hasOwnProperty.call(files, path)) continue;
  const slash = path.lastIndexOf('/');
  const file = slash >= 0 ? path.slice(slash + 1) : path;
  const dot = file.lastIndexOf('.');
  const stem = dot > 0 ? file.slice(0, dot) : file;
  if (stem.indexOf('bgm-') === 0) {
    const rest = stem.slice(4);
    if (rest.indexOf('track-') === 0 && rest.length > 6) {
      tracks[rest.slice(6)] = files[path];
    } else if (rest.slice(-8) === '-intense') {
      const baseScene = rest.slice(0, -8);
      if (isBgmScene(baseScene)) variants[baseScene] = files[path];
    } else if (isBgmScene(rest)) {
      scenes[rest] = files[path];
    }
  } else if (stem.indexOf('stinger-') === 0) {
    const name = stem.slice(8) as StingerName;
    if (name === 'win' || name === 'lose') stingers[name] = files[path];
  }
}

export const BGM_CLIPS: BgmClipSet = { scenes, variants, stingers, tracks };
export const HAS_BUNDLED_BGM = Object.keys(scenes).length > 0 || Object.keys(variants).length > 0 || Object.keys(stingers).length > 0;
