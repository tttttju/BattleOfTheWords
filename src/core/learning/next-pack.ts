// 结算页高正确率进阶题包温和推荐（纯函数，无副作用，无存储依赖）。
import type { BattleParams, ChoiceDifficulty, ChoicePack, ChoiceSubject, ClockMeta } from '../types';
import { CHOICE_SUBJECTS } from '../types';
import type { ReviewGroup } from './review-groups';
import { CHOICE_PACKS, choicePackFor, isBuiltinChoicePack, studyForPack, studyGradesFor } from '../../data/choice-packs';

export const NEXT_PACK_MIN_ACCURACY = 0.95;
export const NEXT_PACK_MIN_ANSWERED = 8;

export interface NextPackRecommendation {
  readonly pack: ChoicePack;
  readonly subject: ChoiceSubject;
  readonly packId: string;
  readonly name: string;
  readonly reason: string;
}

export interface NextPackPlayerStat {
  readonly answered: number;
  readonly accuracy: number;
}

export interface NextPackEligibilityInput {
  readonly completed: boolean;
  readonly pack: (Pick<ChoicePack, 'id' | 'builtin'> & { readonly subject: import('../types').Subject }) | null | undefined;
  readonly humanStats: readonly NextPackPlayerStat[];
  readonly isTrial?: boolean;
  readonly isForest?: boolean;
}

function toRecommendation(pack: ChoicePack, reason: string): NextPackRecommendation {
  return {
    pack,
    subject: pack.subject,
    packId: pack.id,
    name: pack.name,
    reason,
  };
}

function builtinSpecialtyPacks(subject: ChoiceSubject): ChoicePack[] {
  const entry = CHOICE_PACKS[subject];
  const all = [entry.pack, ...(entry.additionalPacks || [])];
  return all.filter(pack => isBuiltinChoicePack(pack) && !studyForPack(pack.id));
}

/**
 * 按同年级知识点 / 同科专题顺序，为内置四选一题包推荐一个温和的下一包。
 * 非内置包、未知 ID 或已到当前序列末尾时返回 null，不强推。
 */
export function recommendNextChoicePack(currentPackId: string): NextPackRecommendation | null {
  if (!currentPackId || currentPackId.indexOf('builtin-') !== 0) return null;

  const study = studyForPack(currentPackId);
  if (study) {
    const subject = study.grade.pack.subject;
    if (study.topic && study.term) {
      const topicIdx = study.term.topics.indexOf(study.topic);
      if (topicIdx >= 0 && topicIdx + 1 < study.term.topics.length) {
        return toRecommendation(study.term.topics[topicIdx + 1].pack, '同年级下一知识点');
      }
      const termIdx = study.grade.terms.indexOf(study.term);
      if (termIdx >= 0 && termIdx + 1 < study.grade.terms.length) {
        const nextTerm = study.grade.terms[termIdx + 1];
        if (nextTerm.topics.length > 0) {
          return toRecommendation(nextTerm.topics[0].pack, '同年级下册知识点');
        }
      }
      return null;
    }
    if (study.term) {
      const termIdx = study.grade.terms.indexOf(study.term);
      if (termIdx >= 0 && termIdx + 1 < study.grade.terms.length) {
        return toRecommendation(study.grade.terms[termIdx + 1].pack, '同年级下册');
      }
      return null;
    }
    const grades = studyGradesFor(subject);
    const gradeIdx = grades.indexOf(study.grade);
    if (gradeIdx >= 0 && gradeIdx + 1 < grades.length) {
      return toRecommendation(grades[gradeIdx + 1].pack, '下一学段专题');
    }
    return null;
  }

  for (let i = 0; i < CHOICE_SUBJECTS.length; i++) {
    const specialties = builtinSpecialtyPacks(CHOICE_SUBJECTS[i]);
    const idx = specialties.findIndex(pack => pack.id === currentPackId);
    if (idx >= 0) {
      if (idx + 1 < specialties.length) {
        return toRecommendation(specialties[idx + 1], '同科下一专题');
      }
      return null;
    }
  }

  return null;
}

/** 判定本局是否满足进阶题包温和推荐条件：内置四选一完赛且至少一位人类玩家作答 ≥8 题、正确率 ≥95%。 */
export function shouldRecommendNextPack(input: NextPackEligibilityInput): boolean {
  if (!input.completed || input.isTrial || input.isForest) return false;
  if (!input.pack || input.pack.builtin === false || input.pack.id.indexOf('builtin-') !== 0) return false;
  for (let i = 0; i < input.humanStats.length; i++) {
    const stat = input.humanStats[i];
    if (stat.answered >= NEXT_PACK_MIN_ANSWERED && stat.accuracy >= NEXT_PACK_MIN_ACCURACY) {
      return true;
    }
  }
  return false;
}

/** 结合本局表现与题包序列，返回可展示的温和推荐；不满足条件或已到末尾返回 null。 */
export function nextPackForResult(input: NextPackEligibilityInput): NextPackRecommendation | null {
  if (!shouldRecommendNextPack(input)) return null;
  return recommendNextChoicePack(input.pack!.id);
}

/** 构造用推荐题包直接开局的 BattleParams，保留当前角色、名字与玩法配置。 */
export function buildNextPackBattleParams(
  battle: BattleParams,
  rec: NextPackRecommendation,
  fallbackDifficulty: ChoiceDifficulty = 'intermediate',
): BattleParams {
  const needsDifficulty = isBuiltinChoicePack(rec.pack) && !studyForPack(rec.packId)?.term;
  const difficulty = needsDifficulty ? (battle.choiceDifficulty || fallbackDifficulty) : undefined;
  const filtered = difficulty ? choicePackFor(rec.subject, difficulty, rec.packId) : rec.pack;
  const useFiltered = Boolean(difficulty && filtered.questions.length >= 4);
  const choicePack = useFiltered ? filtered : rec.pack;
  return {
    ...battle,
    defender: undefined,
    progress: undefined,
    selectors: undefined,
    listId: choicePack.id,
    listName: choicePack.name,
    words: [],
    optionWords: undefined,
    choicePack,
    choiceDifficulty: useFiltered ? difficulty : undefined,
  };
}

export interface MissPreviewItem {
  readonly kind: 'choice' | 'word';
  readonly prompt: string;
  readonly answer: string;
  readonly clock?: ClockMeta;
  readonly group: ReviewGroup;
}

export interface MissPreviewCollection {
  readonly items: MissPreviewItem[];
  readonly total: number;
}

/** 从本局 reviewGroups 中提取去重后的错题/错词直览卡（最多 maxCount 张）。 */
export function collectMissPreviews(
  groups: readonly ReviewGroup[],
  isChoice: boolean,
  maxCount = 3,
): MissPreviewCollection {
  const seen = new Set<string>();
  const items: MissPreviewItem[] = [];
  let total = 0;
  for (let i = 0; i < groups.length; i++) {
    const group = groups[i];
    if (isChoice) {
      for (let j = 0; j < group.missedChoices.length; j++) {
        const entry = group.missedChoices[j];
        if (seen.has(entry.id)) continue;
        seen.add(entry.id);
        total++;
        if (items.length < maxCount) {
          items.push({
            kind: 'choice',
            prompt: entry.prompt,
            answer: entry.answer,
            clock: entry.clock,
            group,
          });
        }
      }
    } else {
      for (let j = 0; j < group.missed.length; j++) {
        const word = group.missed[j];
        const key = word.en.trim().toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        total++;
        if (items.length < maxCount) {
          items.push({
            kind: 'word',
            prompt: word.en,
            answer: word.zh,
            group,
          });
        }
      }
    }
  }
  return { items, total };
}
