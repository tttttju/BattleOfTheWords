import type { ChoiceEntry, ChoicePack, ChoiceSubject, WordEntry, WordList } from '../core/types';

export type StudyTermId = 'upper' | 'lower';

export interface StudyTopicDefinition {
  id: string;
  name: string;
  questions: readonly ChoiceEntry[];
}

export interface StudyGradeDefinition {
  id: string;
  name: string;
  unit: string;
  upper: readonly StudyTopicDefinition[];
  lower: readonly StudyTopicDefinition[];
}

export interface StudyTopic {
  name: string;
  pack: ChoicePack;
}

export interface StudyTerm {
  name: string;
  pack: ChoicePack;
  topics: readonly StudyTopic[];
}

export interface StudyGrade {
  pack: ChoicePack;
  terms: readonly [StudyTerm, StudyTerm];
}

export interface StudySelection {
  grade: StudyGrade;
  term?: StudyTerm;
  topic?: StudyTopic;
}

export function createStudyCatalog(subject: ChoiceSubject, definitions: readonly StudyGradeDefinition[]) {
  const makePack = (id: string, name: string, unit: string, questions: readonly ChoiceEntry[]): ChoicePack =>
    ({ id, name, unit, questions, grade: '小学', subject, builtin: true });
  const grades = definitions.map((definition): StudyGrade => {
    const makeTerm = (id: StudyTermId, name: string): StudyTerm => {
      const termId = `${definition.id}-${id}`;
      const termName = definition.name + name;
      const topics = definition[id].map(topic => ({
        name: topic.name,
        pack: makePack(`${termId}-${topic.id}`, `${termName} · ${topic.name}`, topic.name, topic.questions),
      }));
      const questions = topics.reduce<ChoiceEntry[]>((entries, topic) => entries.concat(topic.pack.questions), []);
      return { name, topics, pack: makePack(termId, termName, topics.map(topic => topic.name).join('、'), questions) };
    };
    const upper = makeTerm('upper', '上册');
    const lower = makeTerm('lower', '下册');
    const pack = makePack(definition.id, definition.name, definition.unit, [...upper.pack.questions, ...lower.pack.questions]);
    return { pack, terms: [upper, lower] };
  });

  const byPackId = new Map<string, StudySelection>();
  for (const grade of grades) {
    byPackId.set(grade.pack.id, { grade });
    for (const term of grade.terms) {
      byPackId.set(term.pack.id, { grade, term });
      for (const topic of term.topics) byPackId.set(topic.pack.id, { grade, term, topic });
    }
  }
  return { grades, find: (id: string) => byPackId.get(id) };
}

// —— 词表版目录（英语年级）：结构对齐题包版，但产出的是 WordList ——

export interface WordTopicDefinition {
  id: string;
  name: string;
  words: readonly WordEntry[];
}

export interface WordGradeDefinition {
  id: string;
  name: string;
  unit: string;
  upper: readonly WordTopicDefinition[];
  lower: readonly WordTopicDefinition[];
}

export interface WordTopic {
  name: string;
  list: WordList;
}

export interface WordTerm {
  name: string;
  list: WordList;
  topics: readonly WordTopic[];
}

export interface WordGrade {
  list: WordList;
  terms: readonly [WordTerm, WordTerm];
}

export interface WordSelection {
  grade: WordGrade;
  term?: WordTerm;
  topic?: WordTopic;
}

export function createWordCatalog(definitions: readonly WordGradeDefinition[]) {
  const makeList = (id: string, name: string, unit: string, words: readonly WordEntry[]): WordList => ({
    id,
    name,
    unit,
    grade: '小学',
    words: words.map(word => ({ en: word.en, zh: word.zh, ...(word.src ? { src: word.src } : {}) })),
    builtin: true,
    createdAt: 0,
    updatedAt: 0,
  });
  const grades = definitions.map((definition): WordGrade => {
    const makeTerm = (id: StudyTermId, name: string): WordTerm => {
      const termId = `${definition.id}-${id}`;
      const termName = definition.name + name;
      const topics = definition[id].map(item => ({
        name: item.name,
        list: makeList(`${termId}-${item.id}`, `${termName} · ${item.name}`, item.name, item.words),
      }));
      const words = topics.reduce<WordEntry[]>((entries, topicItem) => entries.concat(topicItem.list.words), []);
      return { name, topics, list: makeList(termId, termName, topics.map(topicItem => topicItem.name).join('、'), words) };
    };
    const upper = makeTerm('upper', '上册');
    const lower = makeTerm('lower', '下册');
    return { list: makeList(definition.id, definition.name, definition.unit, [...upper.list.words, ...lower.list.words]), terms: [upper, lower] };
  });

  const byListId = new Map<string, WordSelection>();
  for (const grade of grades) {
    byListId.set(grade.list.id, { grade });
    for (const term of grade.terms) {
      byListId.set(term.list.id, { grade, term });
      for (const topicItem of term.topics) byListId.set(topicItem.list.id, { grade, term, topic: topicItem });
    }
  }
  return { grades, find: (id: string) => byListId.get(id) };
}
