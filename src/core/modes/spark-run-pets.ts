// 星火奇遇 · 6 只陪伴星灵局内专属参战技（仅在星火奇遇模式生效，不影响经典对战公平性）。
import type { PetId } from '../../data/unlock-catalog';

export interface SparkPetSkillDef {
  readonly id: PetId;
  readonly name: string;
  readonly role: string;
  readonly summary: string;
  readonly legendBonus: string;
}

export const SPARK_PET_SKILLS: Readonly<Record<PetId, SparkPetSkillDef>> = {
  'fire-fox': {
    id: 'fire-fox',
    name: '火花追击',
    role: '连击助攻',
    summary: '每连对 3 题喷火多打 1 下',
    legendBonus: '传说级多打 2 下星火',
  },
  'cloud-cat': {
    id: 'cloud-cat',
    name: '云朵治愈',
    role: '暖心回血',
    summary: '血量偏低时答对回一小口血',
    legendBonus: '传说级还能帮忙挡伤害',
  },
  'gear-owl': {
    id: 'gear-owl',
    name: '时钟助教',
    role: '思考助教',
    summary: '每题倒计时自动多 2 秒',
    legendBonus: '传说级额外多 3 秒',
  },
  'ink-rabbit': {
    id: 'ink-rabbit',
    name: '墨水遮错',
    role: '去错帮手',
    summary: '每关送 1 次划掉 1 个错答案',
    legendBonus: '传说级首领关送 2 次',
  },
  'star-dragon': {
    id: 'star-dragon',
    name: '星尘流星',
    role: '大招搭档',
    summary: '重击或联手多打 1 下星雨',
    legendBonus: '传说级多打 2 下星雨',
  },
  'rainbow-moth': {
    id: 'rainbow-moth',
    name: '彩蝶寻宝',
    role: '幸运收集',
    summary: '通关额外收获 +15 星火',
    legendBonus: '传说级额外 +25 星火',
  },
};

export interface ActiveSparkPet {
  readonly id: PetId;
  readonly stage: number; // 0=幼年 1=成长 2=幻彩 3=传说
}

export function petExtraTimeSec(pet: ActiveSparkPet | undefined, boosted: boolean): number {
  if (!pet || pet.id !== 'gear-owl') return 0;
  const base = pet.stage >= 3 ? 3 : 2;
  return boosted ? base + 1 : base;
}

export function petEliminateCharges(pet: ActiveSparkPet | undefined, stage: 1 | 2 | 3, boosted: boolean): number {
  if (!pet || pet.id !== 'ink-rabbit') return 0;
  const base = pet.stage >= 3 && stage === 3 ? 2 : 1;
  return boosted ? base + 1 : base;
}

export function petFireFoxBonusHits(pet: ActiveSparkPet | undefined, combo: number, boosted: boolean): number {
  if (!pet || pet.id !== 'fire-fox' || combo <= 0) return 0;
  const every = boosted ? 2 : 3;
  if (combo % every !== 0) return 0;
  return pet.stage >= 3 ? 2 : 1;
}

export function petCloudCatHealRatio(pet: ActiveSparkPet | undefined, hpRatio: number, boosted: boolean): number {
  if (!pet || pet.id !== 'cloud-cat' || hpRatio >= 0.6) return 0;
  return boosted ? 0.22 : 0.15;
}

export function petStarDragonBonusHits(pet: ActiveSparkPet | undefined, boosted: boolean): number {
  if (!pet || pet.id !== 'star-dragon') return 0;
  const base = pet.stage >= 3 ? 2 : 1;
  return boosted ? base + 1 : base;
}

export function petRainbowMothBonusSparks(pet: ActiveSparkPet | undefined, boosted: boolean): number {
  if (!pet || pet.id !== 'rainbow-moth') return 0;
  const base = pet.stage >= 3 ? 25 : 15;
  return boosted ? base + 10 : base;
}
