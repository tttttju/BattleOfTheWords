import type { CustomCharacter } from '../core/progression/custom-character';
import duneIdle from '../assets/chars/presets/dune-idle.webp';
import duneAttack from '../assets/chars/presets/dune-attack.webp';
import duneHit from '../assets/chars/presets/dune-hit.webp';
import duneWin from '../assets/chars/presets/dune-win.webp';
import dunePortrait from '../assets/chars/presets/dune-portrait.webp';
import inkIdle from '../assets/chars/presets/ink-idle.webp';
import inkAttack from '../assets/chars/presets/ink-attack.webp';
import inkHit from '../assets/chars/presets/ink-hit.webp';
import inkWin from '../assets/chars/presets/ink-win.webp';
import inkPortrait from '../assets/chars/presets/ink-portrait.webp';
import chimeIdle from '../assets/chars/presets/chime-idle.webp';
import chimeAttack from '../assets/chars/presets/chime-attack.webp';
import chimeHit from '../assets/chars/presets/chime-hit.webp';
import chimeWin from '../assets/chars/presets/chime-win.webp';
import chimePortrait from '../assets/chars/presets/chime-portrait.webp';
import lunaIdle from '../assets/chars/presets/luna-idle.webp';
import lunaAttack from '../assets/chars/presets/luna-attack.webp';
import lunaHit from '../assets/chars/presets/luna-hit.webp';
import lunaWin from '../assets/chars/presets/luna-win.webp';
import lunaPortrait from '../assets/chars/presets/luna-portrait.webp';

import catIdle from '../assets/chars/presets/tang-cat-idle.webp';
import catAttack from '../assets/chars/presets/tang-cat-attack.webp';
import catHit from '../assets/chars/presets/tang-cat-hit.webp';
import catWin from '../assets/chars/presets/tang-cat-win.webp';
import catPortrait from '../assets/chars/presets/tang-cat-portrait.webp';

export type CharacterPresetId = 'tang-cat' | 'dune' | 'ink' | 'chime' | 'luna';

export interface CharacterPreset extends CustomCharacter {
  id: CharacterPresetId;
  title: string;
  portrait: string;
  moveName: string;
}

export const CHARACTER_PRESETS: readonly CharacterPreset[] = [
  {
    id: 'tang-cat', name: '糖糖', title: '金渐层小猫', base: 'nova', moveName: '星星肉垫拳',
    image: catIdle, attack: catAttack, hit: catHit, win: catWin, portrait: catPortrait,
  },
];

// 这四位已迁入免费阵容，仅用于读取旧存档。
export const LEGACY_PRESETS: readonly CharacterPreset[] = [
  {
    id: 'dune', name: '砂', title: '沙丘穿山甲', base: 'titan', moveName: '流砂回旋',
    image: duneIdle, attack: duneAttack, hit: duneHit, win: duneWin, portrait: dunePortrait,
  },
  {
    id: 'ink', name: '墨', title: '墨池小乌贼', base: 'nova', moveName: '墨潮翻卷',
    image: inkIdle, attack: inkAttack, hit: inkHit, win: inkWin, portrait: inkPortrait,
  },
  {
    id: 'chime', name: '音', title: '铜铃小熊猫', base: 'volt', moveName: '金铃回响',
    image: chimeIdle, attack: chimeAttack, hit: chimeHit, win: chimeWin, portrait: chimePortrait,
  },
  {
    id: 'luna', name: '月', title: '提灯月光兔', base: 'frost', moveName: '月华流萤',
    image: lunaIdle, attack: lunaAttack, hit: lunaHit, win: lunaWin, portrait: lunaPortrait,
  },
];
