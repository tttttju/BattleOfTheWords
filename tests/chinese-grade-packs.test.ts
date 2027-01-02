import { describe, expect, it } from 'vitest';
import { choicePackById, choicePackFor, choicePacksForSubject, studyForPack, studyGradesFor } from '../src/data/choice-packs';
import { CHINESE_PACK } from '../src/data/chinese';

describe('小学语文分册与知识点', () => {
  it('保留原有专项，并按年级、册别和知识点建立独立题池', () => {
    expect(choicePacksForSubject('chinese')[0]).toBe(CHINESE_PACK);
    expect(choicePackFor('chinese', 'basic').id).toBe(CHINESE_PACK.id);
    const grades = studyGradesFor('chinese');
    expect(grades.map(grade => grade.pack.name)).toEqual(['一年级', '二年级', '三年级', '四年级', '五年级', '六年级']);
    expect(studyGradesFor('science')).toHaveLength(3);
    for (const grade of grades) {
      expect(grade.terms.map(term => term.name)).toEqual(['上册', '下册']);
      expect(choicePackById(grade.pack.id)).toBe(grade.pack);
      for (const term of grade.terms) {
        expect(term.topics).toHaveLength(3);
        expect(studyForPack(term.pack.id)?.grade).toBe(grade);
        expect(choicePackFor('chinese', 'basic', term.pack.id)).toBe(term.pack);
        const children = term.topics.reduce<string[]>((ids, topic) => ids.concat(topic.pack.questions.map(entry => entry.id)), []);
        expect(new Set(term.pack.questions.map(entry => entry.id))).toEqual(new Set(children));
        for (const topic of term.topics) {
          expect(studyForPack(topic.pack.id)?.term).toBe(term);
          expect(choicePackFor('chinese', 'challenge', topic.pack.id)).toBe(topic.pack);
          expect(topic.pack.questions.length).toBeGreaterThanOrEqual(12);
        }
      }
      for (const level of ['basic', 'intermediate', 'challenge'] as const) {
        const pool = choicePackFor('chinese', level, grade.pack.id).questions;
        expect(pool.length).toBeGreaterThanOrEqual(24);
        expect(pool.every(entry => entry.difficulty === level)).toBe(true);
      }
    }
    expect(choicePackFor('math', 'basic', grades[0].terms[0].pack.id).subject).toBe('math');
  });

  it('逐题核对题号、题干、四个不同的选项和解析', () => {
    const prompts = new Set(CHINESE_PACK.questions.map(entry => entry.prompt));
    const ids = new Set<string>();
    for (const grade of studyGradesFor('chinese')) {
      for (const entry of grade.pack.questions) {
        const options = [entry.answer, ...entry.distractors];
        expect(entry.prompt.length, entry.prompt).toBeLessThanOrEqual(42);
        expect(options.every(option => option.trim() && option.length <= 14), entry.prompt).toBe(true);
        expect(new Set(options).size, entry.prompt).toBe(4);
        expect(entry.explanation?.trim(), entry.prompt).toBeTruthy();
        expect(ids.has(entry.id), entry.id).toBe(false);
        expect(prompts.has(entry.prompt), entry.prompt).toBe(false);
        prompts.add(entry.prompt);
        ids.add(entry.id);
      }
    }
    expect(ids.size).toBeGreaterThanOrEqual(432);
  });
});
