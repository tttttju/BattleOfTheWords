// 精简版：不内嵌配乐 MP3，统一回退到升级后的 Web Audio 合成编曲。
import type { BgmScene, StingerName } from './types';

export interface BgmClipSet {
  scenes: Partial<Record<BgmScene, string>>;
  stingers: Partial<Record<StingerName, string>>;
}

export const BGM_CLIPS: BgmClipSet = { scenes: {}, stingers: {} };
export const HAS_BUNDLED_BGM = false;
