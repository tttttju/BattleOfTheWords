import type { ChoiceDifficulty, ChoiceEntry, ChoicePack, ChoiceSubject } from '../core/types';
import { getCustomChoicePack, loadCustomChoicePacks } from '../core/platform/storage';
import { CHINESE_PACK } from './chinese';
import { CHINESE_GRADE_PACKS, CHINESE_STUDY_GRADES, chineseStudyForPack } from './chinese-grade-packs';
import { MATH_PACK } from './math';
import { MATH_GRADE_PACKS, MATH_STUDY_GRADES, mathStudyForPack } from './math-grade-packs';
import { ADD_SUB_PACK, MUL_DIV_PACK } from './math-packs';
import { CLOCK_PACK } from './clock-questions';
import { NUMBER_LINE_PACK } from './visual-math-numberline';
import { FRACTION_GRID_PACK } from './visual-math-geometry';
import { MATH_LIFE_PACK } from './visual-math-life';
import { SCIENCE_PACK } from './science';
import { SCIENCE_EXTRA_PACKS, SCIENCE_STUDY_GRADES, scienceStudyForPack } from './science-packs';
import type { StudyGrade, StudySelection } from './study-catalog';

export const CHOICE_PACKS: Record<ChoiceSubject, {
  pack: ChoicePack;
  additionalPacks?: readonly ChoicePack[];
  skills: Record<ChoiceDifficulty, string>;
}> = {
  math: {
    pack: MATH_PACK,
    additionalPacks: [
      ADD_SUB_PACK,
      MUL_DIV_PACK,
      CLOCK_PACK,
      NUMBER_LINE_PACK,
      FRACTION_GRID_PACK,
      MATH_LIFE_PACK,
      ...MATH_GRADE_PACKS,
    ],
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
    skills: { basic: '认识常见现象', intermediate: '讲清生活道理', challenge: '动手实验推理' },
  },
};

const STUDY_GRADES: Partial<Record<ChoiceSubject, readonly StudyGrade[]>> = {
  math: MATH_STUDY_GRADES,
  chinese: CHINESE_STUDY_GRADES,
  science: SCIENCE_STUDY_GRADES,
};

export function studyGradesFor(subject: ChoiceSubject): readonly StudyGrade[] {
  return STUDY_GRADES[subject] ?? [];
}

export function studyForPack(id: string): StudySelection | undefined {
  return mathStudyForPack(id) ?? chineseStudyForPack(id) ?? scienceStudyForPack(id);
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

export const MIN_PLAYABLE_POOL = 20;
export const TARGET_PLAYABLE_POOL = 24;

function padFromAdjacent(
  questions: readonly ChoiceEntry[],
  difficulty: ChoiceDifficulty,
  needed: number,
): ChoiceEntry[] {
  if (needed <= 0) return [];
  const basic: ChoiceEntry[] = [];
  const intermediate: ChoiceEntry[] = [];
  const challenge: ChoiceEntry[] = [];
  for (let i = 0; i < questions.length; i++) {
    const entry = questions[i];
    if (entry.difficulty === 'basic') basic.push(entry);
    else if (entry.difficulty === 'intermediate') intermediate.push(entry);
    else challenge.push(entry);
  }
  const extra: ChoiceEntry[] = [];
  if (difficulty === 'basic') {
    for (let i = 0; i < intermediate.length && extra.length < needed; i++) extra.push(intermediate[i]);
    for (let i = 0; i < challenge.length && extra.length < needed; i++) extra.push(challenge[i]);
  } else if (difficulty === 'challenge') {
    for (let i = 0; i < intermediate.length && extra.length < needed; i++) extra.push(intermediate[i]);
    for (let i = 0; i < basic.length && extra.length < needed; i++) extra.push(basic[i]);
  } else {
    const maxLen = Math.max(basic.length, challenge.length);
    for (let i = 0; i < maxLen && extra.length < needed; i++) {
      if (i < basic.length) extra.push(basic[i]);
      if (extra.length < needed && i < challenge.length) extra.push(challenge[i]);
    }
  }
  return extra;
}

/** 按难度筛选并保障最小安全出题池：筛选不足 20 题时保留全部目标题并按相邻难度稳定补齐至至少 24 题。 */
export function selectPlayableQuestions(
  questions: readonly ChoiceEntry[],
  difficulty: ChoiceDifficulty,
): ChoiceEntry[] {
  const primary = questions.filter(entry => entry.difficulty === difficulty);
  if (primary.length >= MIN_PLAYABLE_POOL || questions.length <= primary.length) return primary;
  const targetSize = Math.min(TARGET_PLAYABLE_POOL, questions.length);
  return primary.concat(padFromAdjacent(questions, difficulty, targetSize - primary.length));
}

/** 册别、知识点与自建题包整包使用；全年和内置专项按难度筛选并保障最小安全题池。 */
export function choicePackFor(
  subject: ChoiceSubject,
  difficulty: ChoiceDifficulty,
  packId?: string,
): ChoicePack {
  const selected = packId ? choicePackById(packId) : null;
  const pack = selected && selected.subject === subject ? selected : CHOICE_PACKS[subject].pack;
  if (!isBuiltinChoicePack(pack) || pack.packGroup === 'stage' || studyForPack(pack.id)?.term) return pack;
  return { ...pack, questions: selectPlayableQuestions(pack.questions, difficulty) };
}
