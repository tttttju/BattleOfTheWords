// 精简版：不内嵌配乐音频，统一回退到升级后的 Web Audio 物理乐器拟真合成编曲。
import type { BgmScene, StingerName } from './types';

export interface BgmClipSet {
  scenes: Partial<Record<BgmScene, string>>;
  variants: Partial<Record<BgmScene, string>>;
  stingers: Partial<Record<StingerName, string>>;
  tracks: Record<string, string>;
}

export const BGM_CLIPS: BgmClipSet = { scenes: {}, variants: {}, stingers: {}, tracks: {} };
export const HAS_BUNDLED_BGM = false;
