import { MASTERED_BOX, dayKey, isDue, type MasteryItem, type MasteryProfile } from './mastery';
import type { WordEntry } from './types';

export interface WeekTotals {
  days: number;
  answered: number;
  right: number;
  accuracy: number | null;
  newlyMastered: number;
}

export interface MissedItemBrief {
  key: string;
  label: string;
  sub: string;
  wrong: number;
  right: number;
  word?: WordEntry;
}

export interface WeeklyReport {
  weekStartDay: string;
  weekEndDay: string;
  thisWeek: WeekTotals;
  lastWeek: WeekTotals;
  delta: {
    days: number;
    answered: number;
    newlyMastered: number;
    accuracyPt: number | null;
  };
  dueNow: number;
  masteredTotal: number;
  topMissed: MissedItemBrief[];
  reviewWords: WordEntry[];
}

/** 返回 now 所在自然周（周一至周日）的周一本地 0 点时间戳。 */
export function startOfWeek(now = Date.now()): number {
  const d = new Date(now);
  const dow = d.getDay(); // 0=周日, 1=周一, ... 6=周六
  const offset = dow === 0 ? 6 : dow - 1;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset).getTime();
}

function weekDayKeys(mondayStart: number): string[] {
  const out: string[] = [];
  const base = new Date(mondayStart);
  for (let i = 0; i < 7; i++) {
    const cur = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
    out.push(dayKey(cur.getTime()));
  }
  return out;
}

function sumWeek(profile: MasteryProfile | undefined, keys: readonly string[]): WeekTotals {
  if (!profile) {
    return { days: 0, answered: 0, right: 0, accuracy: null, newlyMastered: 0 };
  }
  const agg = profile.agg;
  const active = new Set<string>();
  let answered = 0;
  let right = 0;
  let newlyMastered = 0;

  for (let i = 0; i < keys.length; i++) {
    const dk = keys[i];
    if (profile.days.includes(dk)) active.add(dk);
    const row = agg && agg[dk];
    if (row) {
      if (row[0] > 0) active.add(dk);
      answered += row[0];
      right += row[1];
      newlyMastered += row[2];
    }
  }

  return {
    days: active.size,
    answered,
    right,
    accuracy: answered > 0 ? right / answered : null,
    newlyMastered,
  };
}

function toBrief(key: string, item: MasteryItem): MissedItemBrief | null {
  if (item.en && item.zh) {
    return {
      key,
      label: item.en,
      sub: item.zh,
      wrong: item.w,
      right: item.r,
      word: { en: item.en, zh: item.zh, ...(item.src ? { src: item.src } : {}) },
    };
  }
  if (item.e) {
    return {
      key,
      label: item.e.prompt,
      sub: item.e.answer,
      wrong: item.w,
      right: item.r,
    };
  }
  return null;
}

export function weeklyReport(profile: MasteryProfile | undefined, now = Date.now()): WeeklyReport {
  const thisMon = startOfWeek(now);
  const lastMonDate = new Date(thisMon);
  const lastMon = new Date(
    lastMonDate.getFullYear(),
    lastMonDate.getMonth(),
    lastMonDate.getDate() - 7,
  ).getTime();

  const thisKeys = weekDayKeys(thisMon);
  const lastKeys = weekDayKeys(lastMon);

  const thisWeek = sumWeek(profile, thisKeys);
  const lastWeek = sumWeek(profile, lastKeys);

  const accuracyPt =
    thisWeek.accuracy !== null && lastWeek.accuracy !== null
      ? Math.round((thisWeek.accuracy - lastWeek.accuracy) * 100)
      : null;

  let dueNow = 0;
  let masteredTotal = 0;
  const weekMissed: MissedItemBrief[] = [];
  const allMissed: MissedItemBrief[] = [];

  if (profile) {
    const itemKeys = Object.keys(profile.items);
    for (let i = 0; i < itemKeys.length; i++) {
      const k = itemKeys[i];
      const item = profile.items[k];
      if (item.b >= MASTERED_BOX) masteredTotal++;
      if (isDue(item, now)) dueNow++;
      if (item.w > 0) {
        const brief = toBrief(k, item);
        if (brief) {
          allMissed.push(brief);
          if (item.l >= thisMon) weekMissed.push(brief);
        }
      }
    }
  }

  const sortMissed = (arr: MissedItemBrief[]) =>
    arr.sort((a, b) => b.wrong - a.wrong || a.right - b.right || a.label.localeCompare(b.label));

  sortMissed(weekMissed);
  sortMissed(allMissed);

  const picked = weekMissed.length ? weekMissed.slice(0, 5) : allMissed.slice(0, 5);
  const reviewWords: WordEntry[] = [];
  const seen = new Set<string>();
  const wordPool = weekMissed.concat(allMissed);
  for (let i = 0; i < wordPool.length; i++) {
    const w = wordPool[i].word;
    if (!w) continue;
    const lk = w.en.toLowerCase();
    if (seen.has(lk)) continue;
    seen.add(lk);
    reviewWords.push(w);
  }

  return {
    weekStartDay: thisKeys[0],
    weekEndDay: thisKeys[6],
    thisWeek,
    lastWeek,
    delta: {
      days: thisWeek.days - lastWeek.days,
      answered: thisWeek.answered - lastWeek.answered,
      newlyMastered: thisWeek.newlyMastered - lastWeek.newlyMastered,
      accuracyPt,
    },
    dueNow,
    masteredTotal,
    topMissed: picked,
    reviewWords,
  };
}
