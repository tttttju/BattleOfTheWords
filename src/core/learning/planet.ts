import { isDue, starState, type MasteryProfile } from './mastery';
import type { ChoiceEntry, ChoiceSubject, Subject } from '../types';
import { choicePacksForSubject } from '../../data/choice-packs';

export const PLANET_STEPS = [1, 3, 6, 10] as const;
export const REGIONS = {
  english: ['星光林', '松树', '小树林', '花丛', '小狐狸'],
  math: ['彩虹湾', '木桩', '拱桥', '桥灯', '帆船'],
  chinese: ['藏书阁', '石阶', '书屋', '红屋檐', '灯笼'],
  science: ['观星台', '石台', '大屋顶', '望远镜', '星座'],
} as const;
export const PLANET_SUBJECTS = Object.keys(REGIONS) as Subject[];

export interface Region {
  count: number;
  mastered: number;
  level: number;
  due: string[];
}

export type Planet = Record<Subject, Region>;

// 旧档里多个学科都从 1 编号，按与掌握度一致的题干和答案找回学科。
function identity(entry: ChoiceEntry) {
  return JSON.stringify([entry.prompt.trim(), entry.answer.trim()]);
}

export function planetCatalog() {
  const subjects = new Map<string, ChoiceSubject>();
  for (const subject of ['math', 'chinese', 'science'] as const) {
    for (const pack of choicePacksForSubject(subject)) {
      for (const entry of pack.questions) subjects.set(identity(entry), subject);
    }
  }
  return subjects;
}

export function buildPlanet(profile: MasteryProfile | undefined, catalog: ReturnType<typeof planetCatalog>, now = Date.now()): Planet {
  const world = {} as Planet;
  for (const subject of PLANET_SUBJECTS) world[subject] = { count: 0, mastered: 0, level: 0, due: [] };
  if (!profile) return world;
  for (const key of Object.keys(profile.items)) {
    const item = profile.items[key];
    const subject = item.e ? catalog.get(identity(item.e)) : item.en ? 'english' : undefined;
    if (!subject) continue;
    const region = world[subject];
    if (item.r > 0 || item.vr) region.count++;
    if (starState(item) === 'lit') region.mastered++;
    if (isDue(item, now)) region.due.push(key);
  }
  for (const subject of PLANET_SUBJECTS) {
    const region = world[subject];
    region.level = PLANET_STEPS.filter(step => region.count >= step).length;
    region.due.sort((a, b) => profile.items[a].d - profile.items[b].d);
  }
  return world;
}
