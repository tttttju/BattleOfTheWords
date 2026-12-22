import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS, CHARACTERS } from '../src/characters';
import { COLOR_LEVELS, coloringCards } from '../src/core/progression/coloring';
import { levelOf, XP_PER_LEVEL } from '../src/core/progression/collection';
import { selectCharacterPreset } from '../src/core/progression/custom-character';
import { CHARACTER_PRESETS } from '../src/data/character-presets';

describe('英雄涂色册', () => {
  it('按实际累计熟练度解锁，单局可连跨多个节点', () => {
    const cards = coloringCards('tuantuan');
    const unlocked = (xp: number) => cards.filter(card => card.level <= levelOf(xp));
    expect(COLOR_LEVELS).toEqual([3, 5, 10, 15, 20]);
    COLOR_LEVELS.forEach((level, index) => {
      const goal = (level - 1) * XP_PER_LEVEL;
      expect(unlocked(goal - 1)).toHaveLength(index);
      expect(unlocked(goal)).toHaveLength(index + 1);
    });
    expect(unlocked(1000)).toHaveLength(5);
  });

  it('每位内置英雄和预设都有五张不同画稿、标题和配词', () => {
    const images = new Set<string>();
    const ids = new Set<string>();
    function check(cards: ReturnType<typeof coloringCards>) {
      expect(cards.map(card => card.level)).toEqual(COLOR_LEVELS);
      expect(new Set(cards.map(card => card.title)).size).toBe(COLOR_LEVELS.length);
      for (const card of cards) {
        expect(card.title.trim()).toBeTruthy();
        expect(card.words.length).toBeGreaterThanOrEqual(2);
        for (const word of card.words) expect(word).toMatch(/^[a-z]+ [一-龥]+$/);
        expect(card.art, card.id).toBeTruthy();
        expect(images.has(card.art), card.id).toBe(false);
        expect(ids.has(card.id), card.id).toBe(false);
        images.add(card.art);
        ids.add(card.id);
      }
    }
    expect([...CHARACTER_IDS].sort()).toEqual(Object.keys(CHARACTERS).sort());
    for (const hero of CHARACTER_IDS) check(coloringCards(hero));
    try {
      for (const preset of CHARACTER_PRESETS) {
        selectCharacterPreset('pet-p1', preset.id);
        check(coloringCards('pet-p1'));
      }
    } finally {
      selectCharacterPreset('pet-p1', null);
    }
    expect(coloringCards('pet-p1')).toEqual([]);
  });
});
