import { loadLists } from '../platform/storage';
import type { ChoiceSubject, Settings, WordList } from '../types';
import { CAMBRIDGE_LEVELS, cambridgeLevelToWordList, cambridgeTopicToWordList } from '../../data/cambridge';
import { CHOICE_PACKS, choicePackById, studyGradesFor } from '../../data/choice-packs';
import { ENGLISH_STUDY_GRADES } from '../../data/english-grades';

// 开局和每日修炼从同一份设置还原题源，包括动态生成的年级、剑桥和多选词表。
export function englishSelection(settings: Settings) {
  const lists = loadLists();
  const byId = new Map<string, WordList>(lists.map(list => [list.id, list] as const));
  for (let i = 0; i < CAMBRIDGE_LEVELS.length; i++) {
    const lv = CAMBRIDGE_LEVELS[i];
    for (const newOnly of [false, true]) {
      const full = cambridgeLevelToWordList(lv, newOnly);
      byId.set(full.id, full);
      for (let j = 0; j < lv.topics.length; j++) {
        const tl = cambridgeTopicToWordList(lv, lv.topics[j], newOnly);
        byId.set(tl.id, tl);
      }
    }
  }
  const englishLists: WordList[] = [];
  for (let i = 0; i < ENGLISH_STUDY_GRADES.length; i++) {
    const grade = ENGLISH_STUDY_GRADES[i];
    englishLists.push(grade.list);
    for (let t = 0; t < grade.terms.length; t++) {
      const term = grade.terms[t];
      englishLists.push(term.list);
      for (let j = 0; j < term.topics.length; j++) englishLists.push(term.topics[j].list);
    }
  }
  for (let i = 0; i < englishLists.length; i++) byId.set(englishLists[i].id, englishLists[i]);
  const savedIds = settings.selectedListIds;
  const multi = savedIds !== undefined;
  let selected: WordList[] = [];
  for (const id of new Set(savedIds || [settings.lastListId])) {
    const list = id && byId.get(id);
    if (list) selected.push(list);
  }
  if (!selected.length && !multi && lists.length) selected = [lists[0]];

  return { lists, byId, selected };
}

export function selectedPack(subject: ChoiceSubject, saved?: string) {
  const pack = saved ? choicePackById(saved) : null;
  if (pack?.subject === subject) return pack;
  return studyGradesFor(subject)[0]?.terms[0].pack ?? CHOICE_PACKS[subject].pack;
}
