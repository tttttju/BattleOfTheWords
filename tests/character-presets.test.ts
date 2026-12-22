import { characterFor } from '../src/characters';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCharacterPreset, loadCustomCharacter, loadUploadedCharacter, saveCustomCharacter, selectCharacterPreset, visibleCustomSlots } from '../src/core/progression/custom-character';
import type { CustomCharacter } from '../src/core/progression/custom-character';

const upload: CustomCharacter = { name: '自己画的龙', base: 'blaze', image: 'data:image/png;base64,AA==' };

describe('角色预设', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('小猫糖糖可双人同选，保留上传形象与同名守护者', () => {
    saveCustomCharacter('pet-p1', upload);
    for (const slot of ['pet-p1', 'pet-p2'] as const) {
      selectCharacterPreset(slot, 'tang-cat');
      const cat = characterFor(slot);
      expect(cat).toMatchObject({ id: slot, nameZh: '糖糖', superZh: '星星肉垫拳' });
      expect(new Set([cat.idle, cat.attack, cat.hit, cat.win, cat.portrait]).size).toBe(5);
    }
    expect(characterFor('tangtang').superZh).toBe('糖果大爆炸');
    selectCharacterPreset('pet-p1', null);
    expect(loadCustomCharacter('pet-p1')).toEqual(upload);
    expect(loadCharacterPreset('pet-p2')?.id).toBe('tang-cat');
  });

  it('糖糖换装覆盖五种素材，保留原招式，上传的同名角色不换装', () => {
    selectCharacterPreset('pet-p1', 'tang-cat');
    const look = (level: number) => characterFor('pet-p1', level);
    const base = look(4), pilot = look(5), knight = look(15);
    expect(look(1)).toEqual(base);
    expect(look(14)).toEqual(pilot);
    expect(look(20)).toEqual(knight);
    for (const key of ['idle', 'attack', 'hit', 'win', 'portrait'] as const) {
      const urls = [base[key], pilot[key], knight[key]];
      expect(urls.every(Boolean)).toBe(true);
      expect(new Set(urls).size).toBe(3);
    }
    expect(knight.superZh).toBe(base.superZh);
    saveCustomCharacter('pet-p1', { ...upload, name: '糖糖' });
    expect(look(20).idle).toBe(upload.image);
    expect(look(20).tangCat).toBeUndefined();
  });

  it('双方独立选用预设，切回时恢复各自的上传角色', () => {
    saveCustomCharacter('pet-p1', upload);
    selectCharacterPreset('pet-p1', 'dune');
    selectCharacterPreset('pet-p2', 'ink');
    expect(loadCustomCharacter('pet-p1')?.name).toBe('砂');
    expect(loadCustomCharacter('pet-p2')?.name).toBe('墨');
    expect(loadUploadedCharacter('pet-p1')).toEqual(upload);
    expect(loadUploadedCharacter('pet-p2')).toBeNull();
    selectCharacterPreset('pet-p1', null);
    expect(loadCustomCharacter('pet-p1')).toEqual(upload);
    expect(loadCharacterPreset('pet-p2')?.id).toBe('ink');
  });

  it('保存上传角色后切换到上传形象', () => {
    selectCharacterPreset('pet-p1', 'dune');
    saveCustomCharacter('pet-p1', upload);
    expect(loadCharacterPreset('pet-p1')).toBeNull();
    expect(loadCustomCharacter('pet-p1')).toEqual(upload);
  });

  it('本地存储只读时仍可在本次打开的页面选角', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => { throw new Error('read only'); },
    });
    selectCharacterPreset('pet-p2', 'ink');
    expect(loadCustomCharacter('pet-p2')?.name).toBe('墨');
    selectCharacterPreset('pet-p2', null);
    expect(loadCustomCharacter('pet-p2')).toBeNull();
  });

  it('收藏室只显示当前玩家自己的自定义位，不串用别人的槽位等级', () => {
    const seats = { p1: 'n:豆豆', p2: 'n:朵朵' };
    const all = () => true;
    // 各自座位：豆豆只看到 P1 位，朵朵只看到 P2 位
    expect(visibleCustomSlots('n:豆豆', seats, all, [])).toEqual(['pet-p1']);
    expect(visibleCustomSlots('n:朵朵', seats, all, [])).toEqual(['pet-p2']);
    // 自己用过的另一个自定义位仍保留
    expect(visibleCustomSlots('n:豆豆', seats, all, ['pet-p1', 'pet-p2'])).toEqual(['pet-p1', 'pet-p2']);
    // 座位档案按 p1 / p2 对应
    expect(visibleCustomSlots('p1', { p1: 'p1', p2: 'p2' }, all, [])).toEqual(['pet-p1']);
    expect(visibleCustomSlots('p2', { p1: 'p1', p2: 'p2' }, all, [])).toEqual(['pet-p2']);
    // 未配置该自定义位则不显示
    expect(visibleCustomSlots('n:豆豆', seats, id => id === 'pet-p2', [])).toEqual([]);
  });

  it('支持音与月两套新定格木偶预设及各自招式名', () => {
    selectCharacterPreset('pet-p1', 'chime');
    selectCharacterPreset('pet-p2', 'luna');
    expect(loadCustomCharacter('pet-p1')).toMatchObject({ name: '音', base: 'volt', moveName: '金铃回响' });
    expect(loadCustomCharacter('pet-p2')).toMatchObject({ name: '月', base: 'frost', moveName: '月华流萤' });
  });
});
