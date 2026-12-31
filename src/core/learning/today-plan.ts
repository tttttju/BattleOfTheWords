// N06：今日修炼统一编排（M1）——把现有到期复习、每日修炼与实战对战编成唯一推荐主行动，不新增玩法。
import { adaptiveAiFromProfile } from '../battle/ai';
import {
  DAILY_GOAL,
  MASTERED_BOX,
  dailyProgress,
  dayKey,
  dueWordEntries,
  isDue,
  loadMastery,
  reviewDoneToday,
  starState,
  type MasteryItem,
  type MasteryProfile,
  type MasteryStore,
} from './mastery';
import { planetCatalog } from './planet';
import { REVIEW_MIN } from '../battle/modes';
import { quickBattle } from '../battle/quick';
import { choicePackById } from '../../data/choice-packs';
import {
  CHOICE_SUBJECTS,
  SUBJECT_LABELS,
  type AiDifficulty,
  type BattleParams,
  type ChoiceEntry,
  type ChoiceSubject,
  type Settings,
  type Subject,
  type WordEntry,
} from '../types';

export { adaptiveAiFromProfile };

export type TodayPlanStage = 'review' | 'daily' | 'battle' | 'done';

export interface TodayPlan {
  stage: TodayPlanStage;
  /** 本次推荐对应的学科（跟随 settings.subject） */
  subject: Subject;
  playerName: string;
  /** 首页唯一推荐按钮主标题 */
  title: string;
  /** 首页唯一推荐按钮副标题（简短游戏口吻） */
  subtitle: string;
  /** 预计时长提示（8～12 分钟） */
  durationLabel: string;
  /** 本日当前学科到期旧知识数 */
  dueCount: number;
  /** 可直接开复习局的英语到期词 */
  dueWords: WordEntry[];
  /** 可直接开复习局的当前学科到期选择题（数学/语文/科学） */
  dueChoices: ChoiceEntry[];
  /** 今日修炼星章进度 */
  dailyCount: number;
  dailyGoal: number;
  dailyEarned: boolean;
  /** 今日累计答题 / 答对 */
  todayAnswered: number;
  todayRight: number;
  /** 根据近期表现推荐的自适应 AI 难度（目标正确率 75%～85%） */
  recommendedAi: AiDifficulty;
  /** 面向家长的一句可执行建议 */
  parentSummary: string;
  /** 明天优先复习的示例知识词条 */
  tomorrowFocus: string[];
}

export type TodayPlanLaunch =
  | { kind: 'daily' }
  | { kind: 'review'; dueWords: WordEntry[] }
  | { kind: 'choice-review'; subject: ChoiceSubject; dueChoices: ChoiceEntry[] }
  | { kind: 'battle'; params: BattleParams };

function choiceIdentity(entry: ChoiceEntry): string {
  return JSON.stringify([entry.prompt.trim(), entry.answer.trim()]);
}

function usableWords(words: readonly WordEntry[]): WordEntry[] {
  const ens = new Set<string>();
  const zhs = new Set<string>();
  const out: WordEntry[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const en = w.en.trim();
    const zh = w.zh.trim();
    if (!en || !zh) continue;
    const lk = en.toLowerCase();
    if (ens.has(lk) || zhs.has(zh)) continue;
    ens.add(lk);
    zhs.add(zh);
    out.push({ ...w, en, zh });
  }
  return out;
}

/** 过滤可用于四选一复习局的选择题：确保题干、正确答案和 3 个干扰项非空且 4 项互不重复，并保证 id 唯一。 */
export function usableChoiceEntries(entries: readonly ChoiceEntry[]): ChoiceEntry[] {
  const seenIdentity = new Set<string>();
  const seenIds = new Set<string>();
  const out: ChoiceEntry[] = [];
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (!entry) continue;
    const prompt = (entry.prompt || '').trim();
    const answer = (entry.answer || '').trim();
    if (!prompt || !answer || !Array.isArray(entry.distractors) || entry.distractors.length !== 3) continue;
    const d0 = String(entry.distractors[0] || '').trim();
    const d1 = String(entry.distractors[1] || '').trim();
    const d2 = String(entry.distractors[2] || '').trim();
    if (!d0 || !d1 || !d2) continue;
    if (new Set([answer, d0, d1, d2]).size !== 4) continue;
    const identity = JSON.stringify([prompt, answer]);
    if (seenIdentity.has(identity)) continue;
    seenIdentity.add(identity);
    const rawId = (entry.id || '').trim() || ('q' + (out.length + 1));
    const id = seenIds.has(rawId) ? rawId + '#' + (out.length + 1) : rawId;
    seenIds.add(id);
    out.push({
      ...entry,
      id,
      prompt,
      answer,
      distractors: [d0, d1, d2],
    });
  }
  return out;
}

function subjectOfChoiceItem(
  item: MasteryItem,
  catalog: Map<string, ChoiceSubject>,
  selectedSubject?: ChoiceSubject,
  selectedIdentities?: Set<string>,
): ChoiceSubject | undefined {
  if (!item.e) return undefined;
  const idKey = choiceIdentity(item.e);
  if (selectedSubject && selectedIdentities && selectedIdentities.has(idKey)) return selectedSubject;
  const fromCatalog = catalog.get(idKey);
  if (fromCatalog) return fromCatalog;
  if (item.src) {
    const pack = choicePackById(item.src);
    if (pack) return pack.subject;
  }
  if (item.e.clock) return 'math';
  return undefined;
}

/** 从掌握度档案提取指定非英语学科（数学/语文/科学）的到期选择题，按错题/到期早晚排序并过滤可用项。 */
export function dueChoiceEntries(
  store: MasteryStore,
  names: [string, string],
  subject: ChoiceSubject,
  settings?: Settings,
  now = Date.now(),
): ChoiceEntry[] {
  const catalog = planetCatalog();
  const selectedId = settings?.choicePackIds?.[subject];
  const selectedPack = selectedId ? choicePackById(selectedId) : null;
  let selectedIdentities: Set<string> | undefined;
  if (selectedPack && selectedPack.subject === subject) {
    selectedIdentities = new Set<string>();
    for (let i = 0; i < selectedPack.questions.length; i++) {
      selectedIdentities.add(choiceIdentity(selectedPack.questions[i]));
    }
  }

  const uniqueNames = names[0] === names[1] ? [names[0]] : [names[0], names[1]];
  const candidates: Array<{ item: MasteryItem; entry: ChoiceEntry }> = [];
  for (let i = 0; i < uniqueNames.length; i++) {
    const profile = store.players[uniqueNames[i]];
    if (!profile) continue;
    const keys = Object.keys(profile.items);
    for (let j = 0; j < keys.length; j++) {
      const item = profile.items[keys[j]];
      if (!item || !item.e || !isDue(item, now)) continue;
      const matched = subjectOfChoiceItem(item, catalog, subject, selectedIdentities);
      if (matched !== subject) continue;
      candidates.push({ item, entry: item.e });
    }
  }
  candidates.sort((a, b) =>
    Number(starState(b.item) === 'dim') - Number(starState(a.item) === 'dim')
    || a.item.d - b.item.d
    || a.entry.id.localeCompare(b.entry.id),
  );
  return usableChoiceEntries(candidates.map((c) => c.entry));
}

function collectTomorrowFocus(
  profile: MasteryProfile | undefined,
  now: number,
  subject: Subject,
  catalog: Map<string, ChoiceSubject>,
): string[] {
  if (!profile) return [];
  const tomorrowEnd = now + 2 * 86400000;
  const preferred: Array<{ label: string; score: number }> = [];
  const fallback: Array<{ label: string; score: number }> = [];
  const keys = Object.keys(profile.items);
  for (let i = 0; i < keys.length; i++) {
    const item = profile.items[keys[i]];
    if (!item) continue;
    if (item.d > tomorrowEnd && item.w === 0) continue;
    const label = item.en || (item.e ? item.e.prompt.slice(0, 14) : '');
    if (!label) continue;
    const dueBonus = item.d <= now ? 10 : item.d <= tomorrowEnd ? 5 : 0;
    const weakBonus = item.w * 3 + (MASTERED_BOX - item.b);
    const entry = { label, score: dueBonus + weakBonus };
    const itemSubject: Subject | undefined = item.en
      ? 'english'
      : subjectOfChoiceItem(item, catalog);
    if (itemSubject === subject) preferred.push(entry);
    else fallback.push(entry);
  }
  const list = preferred.length ? preferred : fallback;
  list.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));
  const out: string[] = [];
  for (let i = 0; i < list.length && out.length < 3; i++) {
    if (!out.includes(list[i].label)) out.push(list[i].label);
  }
  return out;
}

export function buildTodayPlan(
  settings: Settings,
  store: MasteryStore = loadMastery(),
  now = Date.now(),
): TodayPlan {
  const playerName = (settings.names?.p1 || '').trim();
  const profile = store.players[playerName];
  const today = dayKey(now);
  const progress = dailyProgress(profile, now);
  const aggRow = profile?.agg?.[today];
  const todayAnswered = aggRow ? aggRow[0] : 0;
  const todayRight = aggRow ? aggRow[1] : 0;

  const subject: Subject = settings.subject || 'english';
  const isChoiceSubject = subject !== 'english' && CHOICE_SUBJECTS.includes(subject);
  const subjectLabel = SUBJECT_LABELS[subject] || '英语';
  const catalog = planetCatalog();

  const dueWords = usableWords(dueWordEntries(store, [playerName, playerName], now));
  const dueChoices = isChoiceSubject
    ? dueChoiceEntries(store, [playerName, playerName], subject, settings, now)
    : [];
  const dueCount = isChoiceSubject ? dueChoices.length : dueWords.length;
  const revDone = reviewDoneToday(store, [playerName, playerName], now);
  const recommendedAi = adaptiveAiFromProfile(profile, now);
  const tomorrowFocus = collectTomorrowFocus(profile, now, subject, catalog);

  let stage: TodayPlanStage;
  let title: string;
  let subtitle: string;
  if (!revDone && isChoiceSubject && dueChoices.length >= REVIEW_MIN) {
    stage = 'review';
    title = '继续今日修炼';
    subtitle = `先温习 ${Math.min(dueChoices.length, 6)} 道${subjectLabel}题 · 约 10 分钟`;
  } else if (!revDone && !isChoiceSubject && dueWords.length >= REVIEW_MIN) {
    stage = 'review';
    title = '继续今日修炼';
    subtitle = `先温习 ${Math.min(dueWords.length, 6)} 个英语词 · 约 10 分钟`;
  } else if (!progress.earned) {
    stage = 'daily';
    title = '继续今日修炼';
    const left = Math.max(1, DAILY_GOAL - progress.count);
    subtitle = dueCount > 0
      ? `再复习 ${left} 道${subjectLabel}题 · 点亮今日星章`
      : `练 ${left} 道${subjectLabel}题 · 点亮今日星章`;
  } else if (todayAnswered < 8) {
    stage = 'battle';
    title = '继续今日修炼';
    subtitle = `星章已亮 · 再打 1 局${subjectLabel}对战巩固`;
  } else {
    stage = 'done';
    title = '今日修炼已达标';
    subtitle = `今天已答对 ${todayRight} 题 · 点此自由再战`;
  }

  const who = playerName || '孩子';
  let parentSummary: string;
  if (todayAnswered > 0) {
    const focusText = tomorrowFocus.length ? `，明天先复习 ${tomorrowFocus.slice(0, 2).join(' / ')}` : '';
    parentSummary = `${who}今天已练 ${todayAnswered} 题、答对 ${todayRight} 题${focusText}。`;
  } else if (dueCount > 0) {
    const focusText = tomorrowFocus.length ? `（如 ${tomorrowFocus.slice(0, 2).join(' / ')}）` : '';
    const dueUnit = isChoiceSubject ? `道${subjectLabel}题` : '个英语词';
    parentSummary = `${who}今天有 ${dueCount} ${dueUnit}待复习${focusText}，点「继续今日修炼」即可开始。`;
  } else {
    parentSummary = `${who}今天还没开练，点「继续今日修炼」完成 ${DAILY_GOAL} 题即可点亮星章。`;
  }

  return {
    stage,
    subject,
    playerName,
    title,
    subtitle,
    durationLabel: '8～12 分钟',
    dueCount,
    dueWords,
    dueChoices,
    dailyCount: progress.count,
    dailyGoal: DAILY_GOAL,
    dailyEarned: progress.earned,
    todayAnswered,
    todayRight,
    recommendedAi,
    parentSummary,
    tomorrowFocus,
  };
}

/** 把今日修炼计划解析为可复用的既有玩法入口（不新增第七种玩法）。 */
export function resolveTodayPlanLaunch(plan: TodayPlan, settings: Settings): TodayPlanLaunch {
  if (plan.stage === 'review') {
    if (plan.subject !== 'english' && plan.dueChoices.length >= REVIEW_MIN) {
      return { kind: 'choice-review', subject: plan.subject, dueChoices: plan.dueChoices };
    }
    if (plan.dueWords.length >= REVIEW_MIN) {
      return { kind: 'review', dueWords: plan.dueWords };
    }
  }
  if (plan.stage === 'daily') {
    return { kind: 'daily' };
  }
  const battle = quickBattle(settings, 1, settings);
  return {
    kind: 'battle',
    params: {
      ...battle,
      ai: plan.recommendedAi,
    },
  };
}
