import { describe, expect, it } from 'vitest';
import { CAMBRIDGE_LEVELS } from '../src/data/cambridge';
import { SAMPLE_LISTS } from '../src/data/samples';
import { wordClip } from '../src/audio/word-clips';

describe('研究与论证离线音频样包', () => {
  it('覆盖整份词表、自建词可复用、未收录词回退', () => {
    const list = SAMPLE_LISTS.find(item => item.id === 'builtin-inquiry')!;
    const files = list.words.map(word => wordClip(word.en));
    expect(files.every(Boolean)).toBe(true);
    expect(new Set(files).size).toBe(14);
    expect(wordClip('  HYPOTHESIS ')).toBe(wordClip('hypothesis'));
    expect(wordClip('unlisted example')).toBeUndefined();
  });
});

it('小学八个主题的每个词都有离线发音，同词共用一份音频', () => {
  const lists = SAMPLE_LISTS.filter(list => list.grade === '小学');
  expect(lists).toHaveLength(8);
  const words = lists.reduce<string[]>((all, list) => all.concat(list.words.map(word => word.en)), []);
  expect(words).toHaveLength(128);
  expect(words.every(word => Boolean(wordClip(word)))).toBe(true);
  expect(new Set(words.map(wordClip)).size).toBe(127);
  expect(wordClip(' APPLE ')).toBe(wordClip('apple'));
});

it('剑桥各级的每个主题都有完整离线发音', () => {
  for (const level of CAMBRIDGE_LEVELS) {
    for (const topic of level.topics) {
      const missing = topic.words.filter(word => !wordClip(word.en)).map(word => word.en);
      expect(missing, level.name + ' · ' + topic.name).toEqual([]);
    }
  }
});
