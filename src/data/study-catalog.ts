import type { ChoiceEntry, ChoicePack, ChoiceSubject } from '../core/types';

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
