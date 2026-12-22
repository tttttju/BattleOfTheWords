import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { choicePackForbiddenFieldError, choicePackFromMissed, parseChoicePackText } from '../src/core/questions/choice-pack';
import { deleteChoicePack, loadCustomChoicePacks, loadSettings, saveChoicePack, saveSettings } from '../src/core/platform/storage';
import type { ChoicePack } from '../src/core/types';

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

const SAMPLE = [
  '题干\t正确答案\t干扰项 1\t干扰项 2\t干扰项 3\t解析',
  '',
  '52 − 18 = ?\t34\t44\t36\t46\t个位借十后，12 减 8 得 4。',
  '「行」读什么？\tháng\txíng\thàng\txìng',
].join('\n');

describe('choice pack paste parser', () => {
  it('skips the header and blank lines, keeps optional explanations', () => {
    const result = parseChoicePackText(SAMPLE);
    expect(result.errors).toEqual([]);
    expect(result.entries).toHaveLength(2);
    expect(result.entries[0]).toMatchObject({
      id: 'q1',
      prompt: '52 − 18 = ?',
      answer: '34',
      distractors: ['44', '36', '46'],
      explanation: '个位借十后，12 减 8 得 4。',
    });
    expect(result.entries[1].id).toBe('q2');
    expect(result.entries[1].explanation).toBeUndefined();
  });

  it('reports row-level errors for missing columns, empty cells and duplicate options', () => {
    const result = parseChoicePackText([
      '只有题干\t答案',
      '\t34\t44\t36\t46',
      '题目\t34\t34\t36\t46',
      '题目\t34\t44\t48\t',
      '题目\t34\t44\t36\t46\t解析\t多余',
    ].join('\n'));
    expect(result.entries).toHaveLength(0);
    expect(result.errors.map(error => error.line)).toEqual([1, 2, 3, 4, 5]);
    expect(result.errors[0].reason).toContain('5 列');
    expect(result.errors[1].reason).toContain('题干');
    expect(result.errors[2].reason).toContain('重复');
    expect(result.errors[3].reason).toContain('干扰项 3');
    expect(result.errors[4].reason).toContain('最多 6 列');
  });

  it('keeps valid rows while flagging invalid ones', () => {
    const result = parseChoicePackText([
      '好题\tA\tB\tC\tD',
      '坏题\tA\tA\tC\tD',
      '也好\tE\tF\tG\tH\t解析',
    ].join('\n'));
    expect(result.entries.map(entry => entry.prompt)).toEqual(['好题', '也好']);
    expect(result.entries[1].id).toBe('q2');
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].line).toBe(2);
  });
});

function pack(id: string): ChoicePack {
  return {
    id,
    subject: 'math',
    name: '自建减法',
    grade: '小学',
    unit: '第一单元',
    questions: [
      { id: 'q1', difficulty: 'intermediate', prompt: '9 − 4 = ?', answer: '5', distractors: ['3', '4', '6'] },
    ],
    builtin: false,
    createdAt: 1,
    updatedAt: 1,
  };
}

describe('custom choice pack storage', () => {
  beforeEach(() => {
    (globalThis as any).localStorage = memoryStorage();
  });

  afterEach(() => {
    delete (globalThis as any).localStorage;
  });

  it('saves, updates and deletes custom packs, rejecting builtin ids', () => {
    saveChoicePack(pack('cp-1'));
    expect(loadCustomChoicePacks()).toHaveLength(1);
    saveChoicePack({ ...pack('cp-1'), name: '改过的名字' });
    const packs = loadCustomChoicePacks();
    expect(packs).toHaveLength(1);
    expect(packs[0].name).toBe('改过的名字');
    expect(packs[0].updatedAt).toBeGreaterThan(1);
    saveChoicePack({ ...pack('builtin-math-subtraction'), name: '不应写入' });
    expect(loadCustomChoicePacks()).toHaveLength(1);
    deleteChoicePack('builtin-math-subtraction');
    expect(loadCustomChoicePacks()).toHaveLength(1);
    deleteChoicePack('cp-1');
    expect(loadCustomChoicePacks()).toHaveLength(0);
  });

  it('drops malformed packs and questions when loading', () => {
    (globalThis as any).localStorage.setItem('wordarena.choicepacks.v1', JSON.stringify([
      { id: 'cp-bad', subject: 'math', name: '', questions: [] },
      { id: 'cp-ok', subject: 'chinese', name: '语文包', grade: '小学', questions: [
        { id: 'q1', difficulty: 'intermediate', prompt: '题', answer: '答', distractors: ['1', '2', '3'] },
        { id: 'q2', difficulty: 'intermediate', prompt: '坏题', answer: '答', distractors: ['1', '1', '3'] },
      ] },
    ]));
    const packs = loadCustomChoicePacks();
    expect(packs).toHaveLength(1);
    expect(packs[0].id).toBe('cp-ok');
    expect(packs[0].questions).toHaveLength(1);
  });

  it('rejects the structured clock field in self-made packs with a clear message, and keeps valid clock packs round-tripping', () => {
    const raw = [{ id: 'cp-clock', subject: 'math', name: '自建钟表', questions: [
      { id: 'q1', difficulty: 'basic', prompt: '钟面上是几时？', answer: '3时', distractors: ['4时', '5时', '6时'],
        clock: { skill: 'read-hour', faces: [{ hour: 3, minute: 0 }], kinds: ['a', 'b', 'c'] } },
    ] }];
    expect(choicePackForbiddenFieldError(raw)).toContain('clock');
    expect(choicePackForbiddenFieldError(pack('cp-plain'))).toBeNull();
    // 结构合法的钟面数据（来自内置专题的错题包）可以存档往返；损坏的 clock 整题丢弃
    (globalThis as any).localStorage.setItem('wordarena.choicepacks.v1', JSON.stringify([
      raw[0],
      { id: 'cp-broken', subject: 'math', name: '坏钟面', questions: [
        { id: 'q1', difficulty: 'basic', prompt: '钟面上是几时？', answer: '3时', distractors: ['4时', '5时', '6时'],
          clock: { skill: 'read-hour', faces: [{ hour: 13, minute: 0 }], kinds: ['a', 'b', 'c'] } },
      ] },
    ]));
    const loaded = loadCustomChoicePacks();
    expect(loaded.find(p => p.id === 'cp-clock')?.questions[0].clock?.faces[0]).toMatchObject({ hour: 3, minute: 0 });
    expect(loaded.find(p => p.id === 'cp-broken')).toBeUndefined();
  });

  it('persists the selected pack id per subject', () => {
    const settings = loadSettings();
    settings.choicePackIds = { math: 'cp-1', chinese: 'cp-2' };
    saveSettings(settings);
    expect(loadSettings().choicePackIds).toEqual({ math: 'cp-1', chinese: 'cp-2' });
  });
});

describe('choicePackFromMissed', () => {
  it('deduplicates missed entries and renumbers them for the new pack', () => {
    const source: ChoicePack = { ...pack('builtin-math-subtraction'), builtin: true };
    const missed = source.questions.concat(source.questions);
    const next = choicePackFromMissed(source, missed, 'cp-missed', 100);
    expect(next.id).toBe('cp-missed');
    expect(next.name).toBe('自建减法 · 错题');
    expect(next.questions).toHaveLength(1);
    expect(next.questions[0].id).toBe('q1');
    expect(next.builtin).toBe(false);
    expect(next.createdAt).toBe(100);
    expect(next.updatedAt).toBe(100);
  });
});
