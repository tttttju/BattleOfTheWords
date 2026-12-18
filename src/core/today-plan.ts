// N06：今日修炼统一编排（M1）——把现有到期复习、每日修炼与实战对战编成唯一推荐主行动，不新增玩法。
import { DAILY_GOAL, MASTERED_BOX, dailyProgress, dayKey, dueWordEntries, isDue, loadMastery, reviewDoneToday, type MasteryProfile, type MasteryStore } from './mastery';
import { REVIEW_MIN } from './modes';
import { quickBattle } from './quick';
import { SUBJECT_LABELS, type AiDifficulty, type BattleParams, type Settings, type WordEntry } from './types';

export type TodayPlanStage = 'review' | 'daily' | 'battle' | 'done';

export interface TodayPlan {
  stage: TodayPlanStage;
  playerName: string;
  /** 首页唯一推荐按钮主标题 */
  title: string;
  /** 首页唯一推荐按钮副标题（简短游戏口吻） */
  subtitle: string;
  /** 预计时长提示（8～12 分钟） */
  durationLabel: string;
  /** 本日到期旧知识数 */
  dueCount: number;
  /** 可直接开复习局的英语到期词 */
  dueWords: WordEntry[];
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
  | { kind: 'battle'; params: BattleParams };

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

/** 结合近 7 天正确率估算自适应 AI 难度，目标让新学正确率保持在 75%～85%。 */
export function adaptiveAiFromProfile(profile: MasteryProfile | undefined, now = Date.now()): AiDifficulty {
  if (!profile || !profile.agg) return 'normal';
  const DAY_MS = 86400000;
  const minDay = dayKey(now - 6 * DAY_MS);
  const maxDay = dayKey(now);
  let answered = 0;
  let right = 0;
  const keys = Object.keys(profile.agg);
  for (let i = 0; i < keys.length; i++) {
    const dk = keys[i];
    if (dk < minDay || dk > maxDay) continue;
    const row = profile.agg[dk];
    if (!row) continue;
    answered += row[0] || 0;
    right += row[1] || 0;
  }
  if (answered < 6) return 'normal';
  const acc = right / answered;
  if (acc < 0.72) return 'easy';
  if (acc > 0.88) return 'hard';
  return 'normal';
}

function collectTomorrowFocus(profile: MasteryProfile | undefined, now: number): string[] {
  if (!profile) return [];
  const tomorrowEnd = now + 2 * 86400000;
  const candidates: Array<{ label: string; score: number }> = [];
  const keys = Object.keys(profile.items);
  for (let i = 0; i < keys.length; i++) {
    const item = profile.items[keys[i]];
    if (!item) continue;
    if (item.d > tomorrowEnd && item.w === 0) continue;
    const label = item.en || (item.e ? item.e.prompt.slice(0, 14) : '');
    if (!label) continue;
    const dueBonus = item.d <= now ? 10 : item.d <= tomorrowEnd ? 5 : 0;
    const weakBonus = item.w * 3 + (MASTERED_BOX - item.b);
    candidates.push({ label, score: dueBonus + weakBonus });
  }
  candidates.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label));
  const out: string[] = [];
  for (let i = 0; i < candidates.length && out.length < 3; i++) {
    if (!out.includes(candidates[i].label)) out.push(candidates[i].label);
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

  let dueCount = 0;
  if (profile) {
    const keys = Object.keys(profile.items);
    for (let i = 0; i < keys.length; i++) {
      if (isDue(profile.items[keys[i]], now)) dueCount += 1;
    }
  }
  const dueWords = usableWords(dueWordEntries(store, [playerName, playerName], now));
  const revDone = reviewDoneToday(store, [playerName, playerName], now);
  const recommendedAi = adaptiveAiFromProfile(profile, now);
  const tomorrowFocus = collectTomorrowFocus(profile, now);
  const subjectLabel = SUBJECT_LABELS[settings.subject || 'english'] || '英语';

  let stage: TodayPlanStage;
  let title: string;
  let subtitle: string;
  if (dueWords.length >= REVIEW_MIN && !revDone) {
    stage = 'review';
    title = '继续今日修炼';
    subtitle = `先复习 ${Math.min(dueWords.length, 6)} 个到期词 · 8～12 分钟`;
  } else if (!progress.earned) {
    stage = 'daily';
    title = '继续今日修炼';
    const left = Math.max(1, DAILY_GOAL - progress.count);
    subtitle = dueCount > 0
      ? `再练 ${left} 题到期旧知识 · 点亮今日星章`
      : `练 ${left} 题点亮今日星章 · 8～12 分钟`;
  } else if (todayAnswered < 8) {
    stage = 'battle';
    title = '继续今日修炼';
    subtitle = `星章已亮 · 再来 1 局${subjectLabel}实战巩固`;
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
    parentSummary = `${who}今天有 ${dueCount} 项到期复习${focusText}，点「继续今日修炼」即可开始。`;
  } else {
    parentSummary = `${who}今天还没开练，点「继续今日修炼」完成 ${DAILY_GOAL} 题即可点亮星章。`;
  }

  return {
    stage,
    playerName,
    title,
    subtitle,
    durationLabel: '8～12 分钟',
    dueCount,
    dueWords,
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
  if (plan.stage === 'review' && plan.dueWords.length >= REVIEW_MIN) {
    return { kind: 'review', dueWords: plan.dueWords };
  }
  if (plan.stage === 'daily') {
    return { kind: 'daily' };
  }
  const battle = quickBattle(settings, 1);
  return {
    kind: 'battle',
    params: {
      ...battle,
      ai: plan.recommendedAi,
    },
  };
}
