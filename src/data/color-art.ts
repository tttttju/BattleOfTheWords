import { COLOR_LEVELS } from '../core/progression/collection';

const artwork = import.meta.glob<string>('../assets/coloring/*.webp', { eager: true, import: 'default' });

export function colorArt(key: string, index: number): string {
  return artwork[`../assets/coloring/${key}-${COLOR_LEVELS[index]}.webp`];
}
