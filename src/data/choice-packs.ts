import type { ChoiceDifficulty, ChoicePack, ChoiceSubject } from '../core/types';
import { getCustomChoicePack, loadCustomChoicePacks } from '../core/platform/storage';
import { CHINESE_PACK } from './chinese';
import { CHINESE_GRADE_PACKS, CHINESE_STUDY_GRADES, chineseStudyForPack } from './chinese-grade-packs';
import { MATH_PACK } from './math';
import { MATH_GRADE_PACKS, MATH_STUDY_GRADES, mathStudyForPack } from './math-grade-packs';
import { ADD_SUB_PACK, MUL_DIV_PACK } from './math-packs';
import { CLOCK_PACK } from './clock-questions';
import { SCIENCE_PACK } from './science';
import { SCIENCE_EXTRA_PACKS } from './science-packs';
import type { StudyGrade, StudySelection } from './study-catalog';

export const CHOICE_PACKS: Record<ChoiceSubject, {
  pack: ChoicePack;
  additionalPacks?: readonly ChoicePack[];
  skills: Record<ChoiceDifficulty, string>;
}> = {
  math: {
    pack: MATH_PACK,
    additionalPacks: [ADD_SUB_PACK, MUL_DIV_PACK, CLOCK_PACK, ...MATH_GRADE_PACKS],
    skills: { basic: '基本题型', intermediate: '熟练运用', challenge: '综合运用' },
  },
  chinese: {
    pack: CHINESE_PACK,
    additionalPacks: CHINESE_GRADE_PACKS,
    skills: { basic: '辨析多音字', intermediate: '在句中选词', challenge: '理解古诗字句' },
  },
  science: {
    pack: SCIENCE_PACK,
    additionalPacks: SCIENCE_EXTRA_PACKS,
    skills: { basic: '辨认核心现象', intermediate: '解释生活原理', challenge: '推理与实验比较' },
  },
};

const STUDY_GRADES: Partial<Record<ChoiceSubject, readonly StudyGrade[]>> = {
  math: MATH_STUDY_GRADES,
  chinese: CHINESE_STUDY_GRADES,
};

export function studyGradesFor(subject: ChoiceSubject): readonly StudyGrade[] {
  return STUDY_GRADES[subject] ?? [];
}

export function studyForPack(id: string): StudySelection | undefined {
  return mathStudyForPack(id) ?? chineseStudyForPack(id);
}

export function isBuiltinChoicePack(pack: ChoicePack): boolean {
  return pack.builtin !== false && pack.id.indexOf('builtin-') === 0;
}

function builtinPacksForSubject(subject: ChoiceSubject): ChoicePack[] {
  const { pack, additionalPacks = [] } = CHOICE_PACKS[subject];
  return [pack, ...additionalPacks];
}

/** 某学科可用的题包：内置在前，自建按最近更新排序。 */
export function choicePacksForSubject(subject: ChoiceSubject): ChoicePack[] {
  const customs = loadCustomChoicePacks().filter(function (pack) {
    return pack.subject === subject;
  });
  return builtinPacksForSubject(subject).concat(customs);
}

export function choicePackById(id: string): ChoicePack | null {
  const study = studyForPack(id);
  if (study) return study.topic?.pack ?? study.term?.pack ?? study.grade.pack;
  for (const subject of Object.keys(CHOICE_PACKS) as ChoiceSubject[]) {
    const pack = builtinPacksForSubject(subject).find(candidate => candidate.id === id);
    if (pack) return pack;
  }
  return getCustomChoicePack(id);
}

/** 册别、知识点与自建题包整包使用；全年和内置专项按难度筛选。 */
export function choicePackFor(
  subject: ChoiceSubject,
  difficulty: ChoiceDifficulty,
  packId?: string,
): ChoicePack {
  const selected = packId ? choicePackById(packId) : null;
  const pack = selected && selected.subject === subject ? selected : CHOICE_PACKS[subject].pack;
  if (!isBuiltinChoicePack(pack) || studyForPack(pack.id)?.term) return pack;
  return { ...pack, questions: pack.questions.filter(entry => entry.difficulty === difficulty) };
}
