import { CHARACTER_PRESETS, LEGACY_PRESETS, type CharacterPreset, type CharacterPresetId } from '../../data/character-presets';
import type { BuiltinCharacterId, CustomCharacterId } from '../types';

export interface CustomCharacter {
  name: string;
  base: BuiltinCharacterId;
  image: string;
  attack?: string;
  hit?: string;
  win?: string;
  portrait?: string;
  moveName?: string;
}

function artwork(value: unknown): boolean {
  return typeof value === 'string' && /^data:image\/(webp|png);base64,/.test(value);
}

// 写入受限时，只在本次打开的页面记住所选预设。
const sessionSelections: Partial<Record<CustomCharacterId, CharacterPresetId | null>> = {};
const presetKey = (id: CustomCharacterId) => 'wordarena.preset.' + id;

export function loadCharacterPreset(id: CustomCharacterId): CharacterPreset | null {
  let selected: string | null | undefined = sessionSelections[id];
  if (selected === undefined) {
    try { selected = localStorage.getItem(presetKey(id)); } catch { return null; }
  }
  return CHARACTER_PRESETS.find(preset => preset.id === selected)
    ?? LEGACY_PRESETS.find(preset => preset.id === selected) ?? null;
}

export function selectCharacterPreset(id: CustomCharacterId, preset: CharacterPresetId | null): void {
  try {
    if (preset === null) localStorage.removeItem(presetKey(id));
    else localStorage.setItem(presetKey(id), preset);
    delete sessionSelections[id];
  } catch {
    sessionSelections[id] = preset;
  }
}

export function loadCustomCharacter(id: CustomCharacterId): CustomCharacter | null {
  return loadCharacterPreset(id) ?? loadUploadedCharacter(id);
}

export function loadUploadedCharacter(id: CustomCharacterId): CustomCharacter | null {
  try {
    const raw = localStorage.getItem('wordarena.' + id);
    if (!raw) return null;
    const custom = JSON.parse(raw);
    if (!custom || typeof custom.name !== 'string' || !custom.name.trim() || !artwork(custom.image)
      || [custom.attack, custom.hit, custom.win, custom.portrait].some(src => src != null && !artwork(src))
      || (custom.moveName != null && typeof custom.moveName !== 'string')
      || !['blaze', 'frost', 'volt', 'titan', 'sprout', 'nova', 'tide', 'breeze', 'dune', 'ink', 'chime', 'luna', 'wukong', 'bajie', 'wujing', 'bailong', 'tieshan', 'bullking', 'erlang', 'nezha', 'jingwei', 'kui', 'luwu', 'bifang', 'dijiang', 'bo', 'huan', 'luoyu'].includes(custom.base)) return null;
    return custom;
  } catch {
    return null;
  }
}

export function saveCustomCharacter(id: CustomCharacterId, custom: CustomCharacter): void {
  localStorage.setItem('wordarena.' + id, JSON.stringify(custom));
  selectCharacterPreset(id, null);
}
