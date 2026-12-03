import type { BuiltinCharacterId, CustomCharacterId } from './types';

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

export function loadCustomCharacter(id: CustomCharacterId): CustomCharacter | null {
  try {
    const raw = localStorage.getItem('wordarena.' + id);
    if (!raw) return null;
    const custom = JSON.parse(raw);
    if (!custom || typeof custom.name !== 'string' || !custom.name.trim() || !artwork(custom.image)
      || [custom.attack, custom.hit, custom.win, custom.portrait].some(src => src != null && !artwork(src))
      || (custom.moveName != null && typeof custom.moveName !== 'string')
      || !['blaze', 'frost', 'volt', 'titan', 'sprout', 'nova'].includes(custom.base)) return null;
    return custom;
  } catch {
    return null;
  }
}

export function saveCustomCharacter(id: CustomCharacterId, custom: CustomCharacter): void {
  localStorage.setItem('wordarena.' + id, JSON.stringify(custom));
}
