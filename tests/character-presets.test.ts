import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCharacterPreset, loadCustomCharacter, loadUploadedCharacter, saveCustomCharacter, selectCharacterPreset } from '../src/core/custom-character';
import type { CustomCharacter } from '../src/core/custom-character';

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

  it('支持音与月两套新定格木偶预设及各自招式名', () => {
    selectCharacterPreset('pet-p1', 'chime');
    selectCharacterPreset('pet-p2', 'luna');
    expect(loadCustomCharacter('pet-p1')).toMatchObject({ name: '音', base: 'volt', moveName: '金铃回响' });
    expect(loadCustomCharacter('pet-p2')).toMatchObject({ name: '月', base: 'frost', moveName: '月华流萤' });
  });
});
