import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAMBRIDGE_LEVELS } from '../src/data/cambridge';
import { ENGLISH_GRADE_LISTS, ENGLISH_STUDY_GRADES, englishStudyForList } from '../src/data/english-grades';
import { SAMPLE_LISTS } from '../src/data/samples';
import { loadLists } from '../src/core/platform/storage';
import { wordClip } from '../src/audio/word-clips';
import { wordPic } from '../src/data/word-pics';
import { auditContent } from '../scripts/content/audit-lib';

function collectStems(dir: string, ext: string): Set<string> {
  const out = new Set<string>();
  if (!existsSync(dir)) return out;
  const walk = (cur: string) => {
    for (const name of readdirSync(cur)) {
      if (name.endsWith(ext)) {
        out.add(name.slice(0, -ext.length).toLowerCase());
        continue;
      }
      const full = join(cur, name);
      try {
        walk(full);
      } catch {
        // 非目录忽略
      }
    }
  };
  walk(dir);
  return out;
}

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
  it('六个年级、各上册下册，一共整册列表可直接选用', () => {
    expect(ENGLISH_STUDY_GRADES).toHaveLength(6);
    expect(ENGLISH_GRADE_LISTS).toHaveLength(6);
    for (const grade of ENGLISH_STUDY_GRADES) {
      expect(grade.terms).toHaveLength(2);
      expect(grade.terms[0].name).toBe('上册');
      expect(grade.terms[1].name).toBe('下册');
      expect(grade.list.words.length).toBe(grade.terms[0].list.words.length + grade.terms[1].list.words.length);
    }
    expect(ENGLISH_STUDY_GRADES.map(grade => grade.list.name)).toEqual([
      '一年级',
      '二年级',
      '三年级',
      '四年级',
      '五年级',
      '六年级',
    ]);
  });

  it('六年级上下册包含 8 单元、80～96 词，且单元结构完整无重词', () => {
    const g6 = ENGLISH_STUDY_GRADES[5];
    expect(g6.list.id).toBe('builtin-english-grade-6');
    expect(g6.terms[0].topics.map(t => t.name)).toEqual(['交通出行', '兴趣爱好', '职业梦想', '情绪表达']);
    expect(g6.terms[1].topics.map(t => t.name)).toEqual(['比较与变化', '周末活动', '旅行经历', '毕业与中学']);
    const topics = [...g6.terms[0].topics, ...g6.terms[1].topics];
    expect(topics).toHaveLength(8);
    for (const item of topics) {
      expect(item.list.words.length, item.list.id).toBeGreaterThanOrEqual(10);
      expect(item.list.words.length, item.list.id).toBeLessThanOrEqual(12);
    }
    expect(g6.list.words.length).toBeGreaterThanOrEqual(80);
    expect(g6.list.words.length).toBeLessThanOrEqual(96);
    expect(distinct(g6.list.words, 'en')).toBe(g6.list.words.length);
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

  it('Q04：全库同词释义零冲突、音频零缺失、零括号语法注释', () => {
    const report = auditContent({
      choicePacks: [],
      englishLists: [...SAMPLE_LISTS, ...ENGLISH_GRADE_LISTS],
      voiceClipKeys: collectStems(resolve('src/assets/voice'), '.mp3'),
      wordPicKeys: collectStems(resolve('src/assets/word-pics'), '.webp'),
    });
    expect(report.issueCounts.word_meaning_conflict || 0).toBe(0);
    expect(report.issueCounts.word_clip_missing || 0).toBe(0);
    expect(report.totals.voiceCovered).toBe(report.totals.englishUniqueWords);

    const parenHits: string[] = [];
    for (const list of [...SAMPLE_LISTS, ...allLists()]) {
      for (const word of list.words) {
        if (/[（()）]/.test(word.zh)) {
          parenHits.push(`${list.id}:${word.en}=${word.zh}`);
        }
      }
    }
    expect(parenHits).toEqual([]);
  });

  it('Q04：词表分层元数据（grade / theme / advanced）与拓展学段标记完整', () => {
    for (const list of allLists()) {
      expect(list.listGroup, list.id).toBe('grade');
    }
    for (const list of ENGLISH_GRADE_LISTS) {
      expect(list.listGroup, list.id).toBe('grade');
    }
    const advancedIds = new Set(['builtin-environment', 'builtin-inquiry']);
    for (const list of SAMPLE_LISTS) {
      if (advancedIds.has(list.id)) {
        expect(list.grade, list.id).toBe('拓展');
        expect(list.listGroup, list.id).toBe('advanced');
      } else {
        expect(list.listGroup, list.id).toBe('theme');
      }
    }
  });
});
