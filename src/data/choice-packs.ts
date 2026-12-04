import type { ChoiceDifficulty, ChoicePack, ChoiceSubject } from '../core/types';
import { getCustomChoicePack, loadCustomChoicePacks } from '../core/storage';
import { CHINESE_PACK } from './chinese';
import { MATH_PACK } from './math';
import { SCIENCE_PACK } from './science';

export const CHOICE_PACKS: Record<ChoiceSubject, {
  pack: ChoicePack;
  skills: Record<ChoiceDifficulty, string>;
}> = {
  math: {
    pack: MATH_PACK,
    skills: { basic: '两位数减一位数', intermediate: '两位数减两位数', challenge: '三位数连续退位' },
  },
  chinese: {
    pack: CHINESE_PACK,
    skills: { basic: '辨析多音字', intermediate: '在句中选词', challenge: '理解古诗字句' },
  },
  science: {
    pack: SCIENCE_PACK,
    skills: { basic: '辨认水的形态变化', intermediate: '解释生活现象', challenge: '推理与实验比较' },
  },
};

export function isBuiltinChoicePack(pack: ChoicePack): boolean {
  return pack.builtin !== false && pack.id.indexOf('builtin-') === 0;
}

/** 某学科可用的题包：内置在前，自建按最近更新排序。 */
export function choicePacksForSubject(subject: ChoiceSubject): ChoicePack[] {
  const builtin = CHOICE_PACKS[subject].pack;
  const customs = loadCustomChoicePacks().filter(function (pack) {
    return pack.subject === subject;
  });
  return [builtin].concat(customs);
}

export function choicePackById(id: string): ChoicePack | null {
  for (const subject of Object.keys(CHOICE_PACKS) as ChoiceSubject[]) {
    if (CHOICE_PACKS[subject].pack.id === id) return CHOICE_PACKS[subject].pack;
  }
  return getCustomChoicePack(id);
}

/** 取开局题包：自建题包整包使用；内置题包按难度筛选。 */
export function choicePackFor(
  subject: ChoiceSubject,
  difficulty: ChoiceDifficulty,
  packId?: string,
): ChoicePack {
  const selected = packId ? choicePackById(packId) : null;
  if (selected && selected.subject === subject && !isBuiltinChoicePack(selected)) return selected;
  const { pack } = CHOICE_PACKS[subject];
  return { ...pack, questions: pack.questions.filter(entry => entry.difficulty === difficulty) };
}
