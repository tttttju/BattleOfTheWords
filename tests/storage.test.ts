import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  deleteList,
  exportListsJson,
  getList,
  importListsJson,
  loadLists,
  loadSettings,
  saveList,
  saveSettings,
} from '../src/core/platform/storage';
import { loadCustomCharacter, saveCustomCharacter } from '../src/core/progression/custom-character';
import { COOP_TARGET_HITS_DEFAULT, COOP_TARGET_HITS_MAX } from '../src/core/battle/coop';
import { DEFAULT_CONFIG, type WordList } from '../src/core/types';

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    getItem(key: string) {
      return m.has(key) ? m.get(key)! : null;
    },
    setItem(key: string, value: string) {
      m.set(String(key), String(value));
    },
    removeItem(key: string) {
      m.delete(String(key));
    },
    clear() {
      m.clear();
    },
    key(i: number) {
      return Array.from(m.keys())[i] || null;
    },
    get length() {
      return m.size;
    },
  } as Storage;
}

function ls(): Storage {
  return (globalThis as any).localStorage as Storage;
}

describe('storage', () => {
  beforeEach(() => {
    (globalThis as any).localStorage = memoryStorage();
  });

  afterEach(() => {
    delete (globalThis as any).localStorage;
  });

  it('restores independent custom slots and ignores a damaged portrait', () => {
    const custom = { name: '栗子', base: 'sprout' as const, image: 'data:image/webp;base64,YQ==' };
    saveCustomCharacter('pet-p1', custom);
    saveCustomCharacter('pet-p2', { ...custom, name: '米粒', attack: 'data:image/png;base64,Yg==' });
    const settings = loadSettings();
    settings.chars = { p1: 'pet-p1', p2: 'pet-p2' };
    saveSettings(settings);
    expect(loadSettings().chars).toEqual(settings.chars);
    expect(loadCustomCharacter('pet-p1')).toEqual(custom);
    expect(loadCustomCharacter('pet-p2')?.attack).toBe('data:image/png;base64,Yg==');
    ls().setItem('wordarena.pet-p1', '{"image":"broken"}');
    expect(loadCustomCharacter('pet-p1')).toBeNull();
    expect(loadCustomCharacter('pet-p2')?.name).toBe('米粒');
  });

  it('restores sunset and falls back to night for unknown worlds', () => {
    saveSettings({ ...loadSettings(), theme: 'sunset' });
    expect(loadSettings().theme).toBe('sunset');
    ls().setItem('wordarena.settings.v1', JSON.stringify({ theme: 'old-world' }));
    expect(loadSettings().theme).toBe('night');
  });

  it('merges missing settings fields with defaults', () => {
    ls().setItem(
      'wordarena.settings.v1',
      JSON.stringify({ muted: true, config: { maxHp: 1000 }, chars: { p1: 'nope', p2: 'volt' } }),
    );
    const s = loadSettings();
    expect(s.theme).toBe('night');
    expect(s.muted).toBe(true);
    expect(s.bgm).toBe(true);
    expect(s.names).toEqual({ p1: '', p2: '' });
    expect(s.coopTargetHits).toBe(COOP_TARGET_HITS_DEFAULT);
    expect(s.lastListId).toBeNull();
    expect(s.config.maxHp).toBe(1000);
    expect(s.config.timePerQuestion).toBe(DEFAULT_CONFIG.timePerQuestion);
    expect(s.config.damageLadder).toEqual(DEFAULT_CONFIG.damageLadder);
    expect(s.config.mode).toBe('en2zh');
    expect(s.chars).toEqual({ p1: 'blaze', p2: 'volt' });
  });

  it('公平出题默认开启，缺失或非法值回退为开', () => {
    expect(loadSettings().fairPlay).toBe(true);
    ls().setItem('wordarena.settings.v1', JSON.stringify({ fairPlay: 'off' }));
    expect(loadSettings().fairPlay).toBe(true);
    ls().setItem('wordarena.settings.v1', JSON.stringify({ fairPlay: false }));
    expect(loadSettings().fairPlay).toBe(false);
    const settings = loadSettings();
    settings.fairPlay = true;
    saveSettings(settings);
    expect(loadSettings().fairPlay).toBe(true);
  });

  it('巨龙档位与快玩分开保存，异常档位回到快玩', () => {
    saveSettings({ ...loadSettings(), playMode: 'coop', dragonMode: 'long', coopTargetHits: 50 });
    expect(loadSettings()).toMatchObject({ dragonMode: 'long', coopTargetHits: 50 });
    ls().setItem('wordarena.settings.v1', JSON.stringify({ playMode: 'coop', dragonMode: 'bad' }));
    expect(loadSettings().dragonMode).toBeUndefined();
  });

  it('validates and persists the co-op target hits', () => {
    expect(loadSettings().coopTargetHits).toBe(COOP_TARGET_HITS_DEFAULT);
    const cases: Array<[unknown, number]> = [
      [undefined, COOP_TARGET_HITS_DEFAULT],
      [null, COOP_TARGET_HITS_DEFAULT],
      ['7', COOP_TARGET_HITS_DEFAULT],
      [3.5, COOP_TARGET_HITS_DEFAULT],
      [0, 1],
      [-4, 1],
      [19, 19],
      [100, COOP_TARGET_HITS_MAX],
      [7, 7],
    ];
    for (const [value, expected] of cases) {
      ls().setItem('wordarena.settings.v1', JSON.stringify({ coopTargetHits: value }));
      expect(loadSettings().coopTargetHits).toBe(expected);
    }
    const settings = loadSettings();
    settings.coopTargetHits = 7;
    saveSettings(settings);
    expect(loadSettings().coopTargetHits).toBe(7);
  });

  it('restores academy, sunset and both new partners after saving settings', () => {
    const settings = loadSettings();
    settings.theme = 'academy';
    settings.soundStyle = 'playful';
    settings.ai = 'normal';
    settings.chars = { p1: 'sprout', p2: 'nova' };
    settings.config.timePerQuestionByPlayer = { p1: 15, p2: 5 };
    saveSettings(settings);
    expect(loadSettings()).toEqual(settings);

    settings.theme = 'sunset';
    saveSettings(settings);
    expect(loadSettings().theme).toBe('sunset');

    settings.chars = { p1: 'tieshan', p2: 'erlang' };
    saveSettings(settings);
    expect(loadSettings().chars).toEqual({ p1: 'tieshan', p2: 'erlang' });
    saveCustomCharacter('pet-p1', { name: '小浪', base: 'bullking', image: 'data:image/webp;base64,YQ==' });
    expect(loadCustomCharacter('pet-p1')?.base).toBe('bullking');

    // Legacy preset slot migrates seamlessly to direct builtin character ID
    ls().setItem('wordarena.preset.pet-p1', 'dune');
    ls().setItem('wordarena.preset.pet-p2', 'ink');
    ls().setItem('wordarena.settings.v1', JSON.stringify({ ...settings, chars: { p1: 'pet-p1', p2: 'pet-p2' } }));
    expect(loadSettings().chars).toEqual({ p1: 'dune', p2: 'ink' });
    ls().removeItem('wordarena.preset.pet-p1');
    ls().removeItem('wordarena.preset.pet-p2');

    ls().setItem('wordarena.settings.v1', JSON.stringify({ ...settings, theme: 'unknown-world' }));
    expect(loadSettings().theme).toBe('night');
  });

  it('migrates math difficulty and restores independent settings for each subject', () => {
    expect(loadSettings().choiceDifficulties).toBeUndefined();
    ls().setItem('wordarena.settings.v1', JSON.stringify({
      mathDifficulty: 'challenge',
      subject: 'math',
      config: { mode: 'listen' },
    }));
    const settings = loadSettings();
    expect(settings.choiceDifficulties).toEqual({ math: 'challenge' });
    expect(settings.subject).toBe('math');
    settings.subject = 'chinese';
    settings.choiceDifficulties = { math: 'challenge', chinese: 'basic', science: 'intermediate' };
    saveSettings(settings);
    expect(loadSettings()).toEqual(settings);
    ls().setItem('wordarena.settings.v1', JSON.stringify({
      ...settings,
      mathDifficulty: 'basic',
      choiceDifficulties: { math: 'challenge', science: 'unknown' },
    }));
    expect(loadSettings().choiceDifficulties).toEqual({ math: 'challenge' });
    expect(loadSettings().config.mode).toBe('listen');
  });

  it('round-trips export then import, and remaps conflicting ids', () => {
    const sample = getList('builtin-animals')!;
    const json = exportListsJson([sample]);
    const payload = JSON.parse(json);
    expect(payload.app).toBe('word-arena');
    expect(payload.version).toBe(1);
    expect(typeof payload.exportedAt).toBe('number');
    expect(payload.lists[0].builtin).toBe(false);
    expect(payload.lists[0].id).toBe('builtin-animals');

    const r = importListsJson(json);
    expect(r.error).toBeNull();
    expect(r.added).toBe(1);
    expect(r.skipped).toBe(0);
    const imported = loadLists().filter((l) => !l.builtin);
    expect(imported).toHaveLength(1);
    expect(imported[0].id).not.toBe('builtin-animals');
    expect(imported[0].name).toBe(sample.name);
    expect(imported[0].words).toEqual(sample.words);
    expect(imported[0].builtin).toBe(false);
  });

  it('accepts a raw array and skips invalid lists', () => {
    const good: WordList = {
      id: 'user-1',
      name: '我的表',
      grade: '小学',
      unit: '',
      builtin: true,
      createdAt: 1,
      updatedAt: 2,
      words: [{ en: 'hi', zh: '嗨' }],
    };
    const r = importListsJson(
      JSON.stringify([
        good,
        { name: '', words: [{ en: 'a', zh: '一' }] },
        { name: '坏', words: [{ en: 'a', zh: '' }] },
        { name: '也坏', words: 'nope' },
      ]),
    );
    expect(r.added).toBe(1);
    expect(r.skipped).toBe(3);
    expect(r.error).toBeNull();
    const got = getList('user-1')!;
    expect(got.builtin).toBe(false);
    expect(got.words).toEqual([{ en: 'hi', zh: '嗨' }]);
  });

  it('returns a chinese error for bad json', () => {
    const r = importListsJson('{not json');
    expect(r.added).toBe(0);
    expect(r.skipped).toBe(0);
    expect(r.error).toBe('这份词表文件格式不对，请确认是从星火学院导出的词表文件');
  });

  it('ignores saving and deleting builtin lists', () => {
    const before = loadLists().length;
    saveList(getList('builtin-animals')!);
    deleteList('builtin-animals');
    expect(loadLists().length).toBe(before);
    expect(getList('builtin-animals')!.builtin).toBe(true);
  });

  it('saves user lists and sorts them by updatedAt desc', () => {
    saveList({
      id: 'u-old',
      name: '旧',
      grade: '其他',
      unit: '',
      builtin: false,
      createdAt: 1,
      updatedAt: 1,
      words: [{ en: 'old', zh: '旧' }],
    });
    const raw = JSON.parse(ls().getItem('wordarena.lists.v1') || '[]');
    raw[0].updatedAt = 1;
    ls().setItem('wordarena.lists.v1', JSON.stringify(raw));
    saveList({
      id: 'u-new',
      name: '新',
      grade: '其他',
      unit: '',
      builtin: false,
      createdAt: 1,
      updatedAt: 1,
      words: [{ en: 'new', zh: '新' }],
    });
    const users = loadLists().filter((l) => !l.builtin);
    expect(users[0].id).toBe('u-new');
    expect(users[1].id).toBe('u-old');
    expect(users[0].updatedAt).toBeGreaterThan(users[1].updatedAt);
  });
});
