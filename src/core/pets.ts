import type { BuiltinCharacterId, PetId } from './types';

export interface Pet {
  name: string;
  base: BuiltinCharacterId;
  image: string;
  attack?: string;
}

function photo(value: unknown): boolean {
  return typeof value === 'string' && /^data:image\/(webp|png);base64,/.test(value);
}

export function loadPet(id: PetId): Pet | null {
  try {
    const raw = localStorage.getItem('wordarena.' + id);
    if (!raw) return null;
    const pet = JSON.parse(raw);
    if (!pet || typeof pet.name !== 'string' || !pet.name.trim() || !photo(pet.image)
      || (pet.attack && !photo(pet.attack))
      || !['blaze', 'frost', 'volt', 'titan', 'sprout', 'nova'].includes(pet.base)) return null;
    return pet;
  } catch {
    return null;
  }
}

export function savePet(id: PetId, pet: Pet): void {
  localStorage.setItem('wordarena.' + id, JSON.stringify(pet));
}
