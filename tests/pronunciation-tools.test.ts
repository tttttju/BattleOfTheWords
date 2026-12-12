import { describe, expect, it } from 'vitest';
import type { WordList } from '../src/core/types';
import { CAMBRIDGE_LEVELS, cambridgeTopicToWordList } from '../src/data/cambridge';
import { ENGLISH_GRADE_LISTS } from '../src/data/english-grades';
import { SAMPLE_LISTS } from '../src/data/samples';
import {
  PROMPT_VERSION,
  SAMPLE_WORDS,
  TTS_INSTRUCTION,
  buildBlindSheet,
  buildManifest,
  buildPrompt,
  normalizeKey,
  shuffled,
  toCsv,
} from '../scripts/pronunciation/lib.mjs';

// 与 src/audio/word-clips.ts 相同的索引方式：按文件名取词键。
const clips = import.meta.glob<string>('../src/assets/voice/*/*.mp3', {
  eager: true,
  import: 'default',
  query: '?url',
});
const fileKeys = Object.keys(clips).map((p) => normalizeKey(p.slice(p.lastIndexOf('/') + 1, -4)));
const cambridgeLists: WordList[] = [];
for (const level of CAMBRIDGE_LEVELS) {
  for (const topic of level.topics) cambridgeLists.push(cambridgeTopicToWordList(level, topic, false));
}
const manifest = buildManifest([...SAMPLE_LISTS, ...ENGLISH_GRADE_LISTS, ...cambridgeLists], fileKeys);

describe('发音升级词表提取（§3.1）', () => {
  it('所有内置音频都有词表释义且全局词键唯一', () => {
    expect(manifest.duplicates).toEqual([]);
    expect(manifest.uncovered).toEqual([]);
    expect(manifest.entries).toHaveLength(fileKeys.length);
    expect(new Set(manifest.entries.map((entry) => entry.key)).size).toBe(fileKeys.length);
  });

  it('十个样词全部在册并带样词标记', () => {
    const keys = new Set(manifest.entries.map((entry) => entry.key));
    for (const word of SAMPLE_WORDS) expect(keys.has(word)).toBe(true);
    expect(manifest.entries.filter((entry) => entry.sample).map((entry) => entry.key).sort()).toEqual(
      [...SAMPLE_WORDS].sort(),
    );
  });

  it('词条释义来自内置词表，同键多释义单独登记为冲突', () => {
    const byKey = new Map(manifest.entries.map((entry) => [entry.key, entry]));
    expect(byKey.get('apple')!.zh).toEqual(['苹果']);
    expect(byKey.get('apple')!.ambiguous).toBe(false);
    for (const entry of manifest.conflicts) {
      expect(entry.ambiguous).toBe(true);
      expect(entry.zh.length).toBeGreaterThan(1);
    }
    expect(manifest.conflicts).toEqual(
      manifest.entries.filter((entry) => entry.zh.length > 1),
    );
  });

  it('未收录词条会被标记，提示补释义', () => {
    const synthetic = buildManifest(
      [{ id: 'x', name: 'x', words: [{ en: 'cat', zh: '猫' }] }],
      ['cat', 'zzz-unlisted'],
    );
    expect(synthetic.uncovered.map((entry) => entry.key)).toEqual(['zzz-unlisted']);
    expect(synthetic.entries[1].zh).toEqual([]);
  });
});

describe('单词生成输入（§3.2）', () => {
  it('正文只传目标英文词，指令为锁定模板', () => {
    const prompt = buildPrompt({ key: 'Apple', zh: ['苹果'], lists: ['x'], sample: false, ambiguous: false });
    expect(prompt).toEqual({
      key: 'apple',
      text: 'apple',
      instruction: TTS_INSTRUCTION,
      promptVersion: PROMPT_VERSION,
      ambiguous: false,
      hint: '苹果',
    });
    expect(prompt.text).not.toMatch(/只读|请读|词义/);
  });

  it('多释义词把释义放进指令字段，提示待评审', () => {
    const prompt = buildPrompt({ key: 'orange', zh: ['橙色', '橙子'], lists: ['a', 'b'], sample: false, ambiguous: true });
    expect(prompt.ambiguous).toBe(true);
    expect(prompt.instruction).toContain('橙色');
    expect(prompt.instruction).toContain('橙子');
  });
});

describe('盲听清单（§2）', () => {
  const samples = [
    { word: 'apple', source: 'old', file: 'a.mp3' },
    { word: 'apple', source: 'voiceA', file: 'b.mp3' },
    { word: 'apple', source: 'voiceB', file: 'c.mp3' },
    { word: 'desk', source: 'old', file: 'd.mp3' },
    { word: 'desk', source: 'voiceA', file: 'e.mp3' },
    { word: 'desk', source: 'voiceB', file: 'f.mp3' },
  ];

  it('打乱后仍覆盖全部样本，中性文件名一一对应答案表', () => {
    const sheet = buildBlindSheet(samples, 20261208);
    expect(sheet.rows).toHaveLength(6);
    expect(sheet.key).toHaveLength(6);
    expect(new Set(sheet.rows.map((row) => row.file))).toEqual(
      new Set(['t01.mp3', 't02.mp3', 't03.mp3', 't04.mp3', 't05.mp3', 't06.mp3']),
    );
    const byFile = new Map(sheet.key.map((row) => [row.file, row]));
    for (const row of sheet.rows) {
      const answer = byFile.get(row.file)!;
      expect(samples.some((s) => s.word === answer.word && s.source === answer.source)).toBe(true);
    }
    // 每词三个样本都保留
    const counts = new Map<string, number>();
    for (const row of sheet.key) counts.set(row.word, (counts.get(row.word) || 0) + 1);
    expect([...counts.values()]).toEqual([3, 3]);
  });

  it('同种子可复现，换种子会换序', () => {
    const a = buildBlindSheet(samples, 20261208);
    const b = buildBlindSheet(samples, 20261208);
    const c = buildBlindSheet(samples, 7);
    expect(a).toEqual(b);
    expect(a.key).not.toEqual(c.key);
  });
});

describe('工具杂项', () => {
  it('normalizeKey 去首尾空格并转小写，与播放器索引一致', () => {
    expect(normalizeKey('  HYPOTHESIS ')).toBe('hypothesis');
    expect(normalizeKey('')).toBe('');
    expect(normalizeKey(undefined)).toBe('');
  });

  it('shuffled 是纯函数且可复现', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    const once = shuffled(items, 42);
    expect(shuffled(items, 42)).toEqual(once);
    expect(items).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('CSV 按需加引号并转义', () => {
    expect(toCsv([['a', 'b,c', 'say "hi"', 'line\nbreak']])).toBe('a,"b,c","say ""hi""","line\nbreak"\r\n');
  });
});
