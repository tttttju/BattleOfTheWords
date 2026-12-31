import { choicePackById } from '../../data/choice-packs';
import { ENGLISH_GRADE_LISTS } from '../../data/english-grades';
import { SAMPLE_LISTS } from '../../data/samples';
import { MASTERED_BOX, dayKey, isDue, type MasteryItem, type MasteryProfile } from './mastery';
import type { ChoiceSubject, WordEntry } from '../types';
import { diagnoseErrorCause } from './variants';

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
  skill: string;
  causeTag: string;
  word?: WordEntry;
}

export interface WeeklyActionAdvice {
  kind: 'solid' | 'confused' | 'tomorrow';
  title: '已经稳固' | '正在混淆' | '明天做什么';
  player: string;
  items: string[];
  skills: string[];
  text: string;
}

export interface WeeklyReport {
  playerName: string;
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
  /** N08：三条可执行家长行动建议（已经稳固 / 正在混淆 / 明天做什么），每条都可回到具体玩家、知识与技能 */
  actionAdvice: [WeeklyActionAdvice, WeeklyActionAdvice, WeeklyActionAdvice];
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

const LIST_NAME_BY_ID: Record<string, string> = {};
for (let i = 0; i < SAMPLE_LISTS.length; i++) LIST_NAME_BY_ID[SAMPLE_LISTS[i].id] = SAMPLE_LISTS[i].name;
for (let i = 0; i < ENGLISH_GRADE_LISTS.length; i++) LIST_NAME_BY_ID[ENGLISH_GRADE_LISTS[i].id] = ENGLISH_GRADE_LISTS[i].name;

function inferSubjectFromItem(key: string, item: MasteryItem): ChoiceSubject | 'english' {
  if (key.indexOf('w:') === 0 || item.en) return 'english';
  const src = item.src || '';
  if (src) {
    const pack = choicePackById(src);
    if (pack) return pack.subject;
    if (src.indexOf('math') >= 0) return 'math';
    if (src.indexOf('chinese') >= 0) return 'chinese';
    if (src.indexOf('science') >= 0) return 'science';
  }
  const qid = (item.e?.id || '').toLowerCase();
  if (qid.indexOf('math') === 0) return 'math';
  if (qid.indexOf('zh') === 0) return 'chinese';
  if (qid.indexOf('builtin-science') === 0) return 'science';
  return 'math';
}

function skillLabelForItem(key: string, item: MasteryItem): string {
  const src = item.src || '';
  if (src) {
    const pack = choicePackById(src);
    if (pack) return pack.name;
    if (LIST_NAME_BY_ID[src]) return LIST_NAME_BY_ID[src];
    if (src.indexOf('builtin-cambridge-') === 0) return '剑桥英语';
  }
  const subj = inferSubjectFromItem(key, item);
  if (subj === 'english') return '英语词汇';
  return diagnoseErrorCause(subj, { prompt: item.e?.prompt, answer: item.e?.answer, id: item.e?.id }).tag;
}

function causeTagForItem(key: string, item: MasteryItem): string {
  if (item.vr?.cause) return item.vr.cause;
  const subj = inferSubjectFromItem(key, item);
  return diagnoseErrorCause(subj, {
    en: item.en,
    zh: item.zh,
    prompt: item.e?.prompt,
    answer: item.e?.answer,
    id: item.e?.id,
  }).tag;
}

function shortLabelForItem(item: MasteryItem): string {
  if (item.en) return item.en;
  if (item.e) {
    const p = item.e.prompt.trim();
    return p.length > 16 ? p.slice(0, 16) + '…' : p;
  }
  return '';
}

function uniqueStrings(list: readonly string[], limit: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < list.length && out.length < limit; i++) {
    const s = list[i].trim();
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

function toBrief(key: string, item: MasteryItem): MissedItemBrief | null {
  const skill = skillLabelForItem(key, item);
  const causeTag = causeTagForItem(key, item);
  if (item.en && item.zh) {
    return {
      key,
      label: item.en,
      sub: item.zh,
      wrong: item.w,
      right: item.r,
      skill,
      causeTag,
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
      skill,
      causeTag,
    };
  }
  return null;
}

export function weeklyReport(
  profile: MasteryProfile | undefined,
  now = Date.now(),
  playerName = '',
): WeeklyReport {
  const displayPlayer = playerName.trim() || '孩子';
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
  const solidEntries: Array<{ label: string; skill: string; score: number }> = [];
  const tomorrowEntries: Array<{ label: string; skill: string; score: number }> = [];
  const tomorrowEnd = now + 2 * 86400000;

  if (profile) {
    const itemKeys = Object.keys(profile.items);
    for (let i = 0; i < itemKeys.length; i++) {
      const k = itemKeys[i];
      const item = profile.items[k];
      const label = shortLabelForItem(item);
      const skill = skillLabelForItem(k, item);
      if (item.b >= MASTERED_BOX) masteredTotal++;
      if (isDue(item, now)) dueNow++;
      if (label && (item.l7?.ok || item.b >= MASTERED_BOX - 1)) {
        const solidScore = (item.l7?.ok ? 20 : 0) + item.b * 3 + item.r;
        solidEntries.push({ label, skill, score: solidScore });
      }
      if (label && (item.d <= tomorrowEnd || item.w > 0)) {
        const dueScore = (item.d <= now ? 12 : item.d <= tomorrowEnd ? 6 : 0) + item.w * 3 + (MASTERED_BOX - item.b);
        tomorrowEntries.push({ label, skill, score: dueScore });
      }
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
  solidEntries.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));
  tomorrowEntries.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));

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

  // N08：生成三条回到具体玩家、知识和技能的行动建议
  const solidItems = uniqueStrings(solidEntries.map((x) => x.label), 3);
  const solidSkills = uniqueStrings(solidEntries.map((x) => x.skill), 2);
  const solidAdvice: WeeklyActionAdvice = {
    kind: 'solid',
    title: '已经稳固',
    player: displayPlayer,
    items: solidItems,
    skills: solidSkills.length ? solidSkills : ['基础积累'],
    text: solidItems.length
      ? `${displayPlayer}已经记牢 ${solidEntries.length} 项（如 ${solidItems.join('、')}），集中在「${solidSkills.join(' / ')}」，本周新掌握 ${thisWeek.newlyMastered} 项。`
      : `${displayPlayer}本周已练 ${thisWeek.answered} 题，正在建立第一批稳固记忆，先保持每天练一小会儿。`,
  };

  const confusedTop = picked.slice(0, 3);
  const confusedItems = uniqueStrings(confusedTop.map((m) => (m.label.length > 16 ? m.label.slice(0, 16) + '…' : m.label)), 3);
  const confusedSkills = uniqueStrings(confusedTop.map((m) => (m.skill === m.causeTag ? m.skill : `${m.skill}·${m.causeTag}`)), 2);
  const confusedAdvice: WeeklyActionAdvice = {
    kind: 'confused',
    title: '正在混淆',
    player: displayPlayer,
    items: confusedItems,
    skills: confusedSkills.length ? confusedSkills : ['错题清零'],
    text: confusedItems.length
      ? `${displayPlayer}易混淆「${confusedItems.join('、')}」（${confusedSkills.join('；')}），建议每局结束后先练完 1～2 道同类巩固题。`
      : `${displayPlayer}本周暂无高频错题，可继续按节奏推进或在家长中心适当调高一点难度。`,
  };

  const tomorrowTop = tomorrowEntries.slice(0, 3);
  const tomorrowItems = uniqueStrings(tomorrowTop.map((x) => x.label), 3);
  const tomorrowSkills = uniqueStrings(tomorrowTop.map((x) => x.skill), 2);
  const tomorrowAdvice: WeeklyActionAdvice = {
    kind: 'tomorrow',
    title: '明天做什么',
    player: displayPlayer,
    items: tomorrowItems,
    skills: tomorrowSkills.length ? tomorrowSkills : ['今日修炼'],
    text: tomorrowItems.length
      ? `明天请${displayPlayer}点首页「继续今日修炼」，优先复习「${tomorrowSkills.join(' / ')}」中的 ${tomorrowItems.join('、')}（8～12 分钟）。`
      : `明天请${displayPlayer}点首页「继续今日修炼」，完成 3 题点亮星章并打 1 局巩固新内容。`,
  };

  return {
    playerName: displayPlayer,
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
    actionAdvice: [solidAdvice, confusedAdvice, tomorrowAdvice],
  };
}
