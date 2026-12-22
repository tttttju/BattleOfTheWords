import { describe, expect, it } from 'vitest';
import { CAMBRIDGE_LEVELS } from '../src/data/cambridge';
import { ENGLISH_GRADE_LISTS, ENGLISH_STUDY_GRADES, englishStudyForList } from '../src/data/english-grades';
import { loadLists } from '../src/core/platform/storage';
import { wordClip } from '../src/audio/word-clips';
import { wordPic } from '../src/data/word-pics';

function allLists() {
  const lists = [];
  for (const grade of ENGLISH_STUDY_GRADES) {
    lists.push(grade.list);
    for (const term of grade.terms) {
      lists.push(term.list);
      for (const topic of term.topics) lists.push(topic.list);
    }
  }
  return lists;
}

function distinct(words: readonly { en: string; zh: string }[], key: 'en' | 'zh'): number {
  return new Set(words.map(word => (key === 'en' ? word.en.toLowerCase() : word.zh))).size;
}

const cambridgeWords = new Set(
  CAMBRIDGE_LEVELS.slice(0, 2).reduce<string[]>((all, level) => all.concat(
    level.topics.reduce<string[]>((names, topic) => names.concat(topic.words.map(word => word.en.toLowerCase())), []),
  ), []),
);

describe('英语年级词表', () => {
  it('五个年级、各上册下册，一共整册列表可直接选用', () => {
    expect(ENGLISH_STUDY_GRADES).toHaveLength(5);
    expect(ENGLISH_GRADE_LISTS).toHaveLength(5);
    for (const grade of ENGLISH_STUDY_GRADES) {
      expect(grade.terms).toHaveLength(2);
      expect(grade.terms[0].name).toBe('上册');
      expect(grade.terms[1].name).toBe('下册');
      expect(grade.list.words.length).toBe(grade.terms[0].list.words.length + grade.terms[1].list.words.length);
    }
    expect(ENGLISH_STUDY_GRADES.map(grade => grade.list.name)).toEqual(['一年级', '二年级', '三年级', '四年级', '五年级']);
  });

  it('所有词表 id 唯一，且每份都够 4 选 1', () => {
    const lists = allLists();
    const ids = lists.map(list => list.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const list of lists) {
      expect(distinct(list.words, 'en'), list.id).toBeGreaterThanOrEqual(4);
      expect(distinct(list.words, 'zh'), list.id).toBeGreaterThanOrEqual(4);
    }
  });

  it('一、二年级词目全部来自现有剑桥词库，不新编词条', () => {
    for (const grade of ENGLISH_STUDY_GRADES.slice(0, 2)) {
      for (const term of grade.terms) {
        for (const topic of term.topics) {
          for (const word of topic.list.words) {
            expect(cambridgeWords.has(word.en.toLowerCase()), word.en).toBe(true);
          }
        }
      }
    }
  });

  it('所有年级上下册的每个词都能播放内置离线发音', () => {
    for (const grade of ENGLISH_STUDY_GRADES) {
      for (const term of grade.terms) {
        for (const topic of term.topics) {
          const missing = topic.list.words.filter(word => !wordClip(word.en)).map(word => word.en);
          expect(missing, topic.list.name).toEqual([]);
        }
      }
    }
  });

  it('一、二年级可复用现成的词图', () => {
    const words = ENGLISH_STUDY_GRADES.slice(0, 2).reduce<{ en: string; zh: string }[]>((all, grade) => all.concat(grade.list.words), []);
    const picRate = words.filter(word => wordPic(word.en)).length / words.length;
    expect(picRate).toBeGreaterThan(0.1);
  });

  it('年级、册、主题三级的 id 都能反查回目录', () => {
    const grade = ENGLISH_STUDY_GRADES[2];
    expect(englishStudyForList(grade.list.id)?.grade).toBe(grade);
    const term = grade.terms[0];
    const byTerm = englishStudyForList(term.list.id);
    expect(byTerm?.term).toBe(term);
    expect(byTerm?.topic).toBeUndefined();
    const topic = term.topics[1];
    const byTopic = englishStudyForList(topic.list.id);
    expect(byTopic?.topic).toBe(topic);
    expect(byTopic?.term).toBe(term);
    expect(englishStudyForList('builtin-english-grade-9')).toBeUndefined();
  });

  it('内置词表里能直接取到年级整册，册与主题走目录反查', () => {
    const lists = loadLists();
    const ids = new Set(lists.map(list => list.id));
    for (const grade of ENGLISH_STUDY_GRADES) {
      expect(ids.has(grade.list.id)).toBe(true);
      const term = grade.terms[0];
      const topic = term.topics[0];
      const byTerm = lists.find(list => list.id === term.list.id);
      expect(byTerm).toBeUndefined();
      expect(englishStudyForList(topic.list.id)?.topic?.list.words.length).toBe(topic.list.words.length);
      expect(englishStudyForList(topic.list.id)?.topic?.list.builtin).toBe(true);
    }
  });
});
