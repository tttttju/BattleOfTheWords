import { CHARACTER_PRESETS, LEGACY_PRESETS, type CharacterPreset, type CharacterPresetId } from '../../data/character-presets';
import type { BuiltinCharacterId, CustomCharacterId, PlayerId } from '../types';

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

/**
 * 收藏室「自定义」组里该查看对象应看到的自定义位：
 * 自己座位对应的自定义位、座位档案本身，或自己用过的自定义位；别人的自定义位不显示（避免套用错档案等级）。
 */
export function visibleCustomSlots(
  viewKey: string,
  seats: Record<PlayerId, string>,
  isConfigured: (id: CustomCharacterId) => boolean,
  usedIds: readonly string[],
): CustomCharacterId[] {
  const slots: CustomCharacterId[] = ['pet-p1', 'pet-p2'];
  const out: CustomCharacterId[] = [];
  for (let i = 0; i < slots.length; i++) {
    const id = slots[i];
    if (!isConfigured(id)) continue;
    const owner = id === 'pet-p1' ? seats.p1 : seats.p2;
    if (viewKey === owner || viewKey === id || usedIds.indexOf(id) >= 0) out.push(id);
  }
  return out;
}
