import {
  choiceKey, choiceArchiveKeys,
  dueWordEntries,
  loadMastery,
  reviewDoneToday,
  wordKey,
  type MasteryStore,
} from '../../core/learning/mastery';
import { REVIEW_MIN } from '../../core/battle/modes';
import { dueChoiceEntries, usableChoiceEntries } from '../../core/learning/today-plan';
import { averageLevel, boxAccuracy, fairTargets, type SelectableItem } from '../../core/questions/selection';
import { selectedPack } from '../../core/questions/study';
import { loadLists } from '../../core/platform/storage';
import { CAMBRIDGE_LEVELS, cambridgeLevelToWordList, cambridgeTopicToWordList } from '../../data/cambridge';
import {
  CHOICE_SUBJECTS,
  SUBJECT_LABELS,
  type BattleConfig,
  type BattleParams,
  type ChoiceEntry,
  type ChoicePack,
  type ChoiceSubject,
  type ItemSelector,
  type PlayerId,
  type Settings,
  type WordEntry,
} from '../../core/types';

export interface BattleSelectors {
  selectors: Partial<Record<PlayerId, ItemSelector>>;
  fair: boolean;
  weak: PlayerId | null;
}

export function wordSelectables(words: readonly WordEntry[]): SelectableItem[] {
  return words.map(word => ({ key: wordKey(word.en), kind: 'word' as const }));
}

export function choiceSelectables(entries: readonly ChoiceEntry[]): SelectableItem[] {
  return entries.map(entry => ({
    key: choiceKey(entry.id),
    kind: 'choice' as const,
    difficulty: entry.difficulty,
  }));
}

/**
 * 按两位玩家的档案生成引擎选择器。公平目标只在 fair=true 且水平差 ≥0.05 时给出；
 * 合作局、AI 局或关闭开关时只保留跨局到期层。
 */
export function buildBattleSelectors(
  store: MasteryStore,
  names: Record<PlayerId, string>,
  items: readonly SelectableItem[],
  fair: boolean,
  entries?: readonly ChoiceEntry[],
): BattleSelectors {
  const base = (name: string): ItemSelector => {
    const profile = store.players[name];
    const keys = new Map<string, string>();
    if (entries && profile) {
      const resolve = choiceArchiveKeys(profile);
      for (const entry of entries) keys.set(choiceKey(entry.id), resolve(entry));
    }
    const find = (key: string) => profile?.items[keys.get(key) ?? key];
    return {
      predict(key) {
        const item = find(key);
        return item ? boxAccuracy(item.b) : undefined;
      },
      isDue(key) {
        const item = find(key);
        return !!item && item.d <= Date.now();
      },
    };
  };
  const p1Name = names.p1 || '';
  const p2Name = names.p2 || '';
  const p1Base = base(p1Name);
  const p2Base = base(p2Name);
  if (!fair) {
    return { selectors: { p1: p1Base, p2: p2Base }, fair: false, weak: null };
  }
  const targets = fairTargets(averageLevel(items, p1Base), averageLevel(items, p2Base));
  if (!targets) {
    return { selectors: { p1: p1Base, p2: p2Base }, fair: false, weak: null };
  }
  return {
    selectors: {
      p1: { ...p1Base, target: targets.p1 },
      p2: { ...p2Base, target: targets.p2 },
    },
    fair: true,
    weak: targets.weak,
  };
}

function copyConfig(config: BattleConfig, mode: BattleConfig['mode']): BattleConfig {
  return {
    ...config,
    mode,
    damageLadder: config.damageLadder.slice(),
    ...(config.timePerQuestionByPlayer ? { timePerQuestionByPlayer: { ...config.timePerQuestionByPlayer } } : {}),
  };
}

/**
 * 今日复习只保留英文和中文都互不重复的词。四选一要求 4 个不同英文、4 个不同释义，
 * 否则会在引擎构造时抛错，把孩子卡在错误遮罩上。
 */
export function usableReviewWords(due: readonly WordEntry[]): WordEntry[] {
  const ens = new Set<string>();
  const zhs = new Set<string>();
  const out: WordEntry[] = [];
  for (let i = 0; i < due.length; i++) {
    const word = due[i];
    const en = word.en.trim();
    const zh = word.zh.trim();
    if (!en || !zh) continue;
    const key = en.toLowerCase();
    if (ens.has(key) || zhs.has(zh)) continue;
    ens.add(key);
    zhs.add(zh);
    out.push({ ...word, en, zh });
  }
  return out;
}

export function reviewOptionWords(due: readonly WordEntry[]): WordEntry[] {
  const lists = loadLists();
  const byId: Record<string, WordEntry[]> = {};
  for (let i = 0; i < lists.length; i++) byId[lists[i].id] = lists[i].words;
  // 剑桥分级词表是运行时构造的，不在 loadLists 里；按 id 还原来源，避免回退到无关词表。
  for (let i = 0; i < CAMBRIDGE_LEVELS.length; i++) {
    const level = CAMBRIDGE_LEVELS[i];
    byId['builtin-cambridge-' + level.id + '-all'] = cambridgeLevelToWordList(level, false).words;
    byId['builtin-cambridge-' + level.id + '-all:new'] = cambridgeLevelToWordList(level, true).words;
    for (let j = 0; j < level.topics.length; j++) {
      const topic = level.topics[j];
      byId[topic.id] = cambridgeTopicToWordList(level, topic, false).words;
      byId[topic.id + ':new'] = cambridgeTopicToWordList(level, topic, true).words;
    }
  }
  const seen = new Set<string>();
  for (let i = 0; i < due.length; i++) seen.add(due[i].en.toLowerCase());
  const out: WordEntry[] = [];
  const add = (word: WordEntry) => {
    const key = word.en.toLowerCase();
    if (seen.has(key) || out.length >= 30) return;
    seen.add(key);
    out.push({ en: word.en, zh: word.zh });
  };
  for (let i = 0; i < due.length; i++) {
    const src = due[i].src;
    const words = src ? byId[src] : undefined;
    if (!words) continue;
    for (let j = 0; j < words.length; j++) add(words[j]);
  }
  // 来源词表已删除时，仍保证四选一能凑够选项。
  if (out.length < 3) {
    for (let i = 0; i < lists.length && out.length < 30; i++) {
      for (let j = 0; j < lists[i].words.length; j++) add(lists[i].words[j]);
    }
  }
  return out;
}

/** 今日复习局：两人共用全部到期单词，固定混合题型，干扰词只进选项。 */
export function buildReviewBattle(settings: Settings, due: readonly WordEntry[]): BattleParams {
  const names = settings.names;
  const words = usableReviewWords(due);
  return {
    listId: 'review-today',
    listName: '今日复习',
    words,
    optionWords: reviewOptionWords(words),
    config: copyConfig(settings.config, 'mixed'),
    chars: { p1: settings.chars.p1, p2: settings.chars.p2 },
    names: { p1: names.p1, p2: names.p2 },
    ai: null,
    playMode: 'duel',
    fairPlay: false,
    review: true,
  };
}

/** 非英语学科今日复习局：用该学科到期选择题构造完整四选一题包（不足 REVIEW_MIN 时从当前学科题包补足防空包）。 */
export function buildChoiceReviewBattle(
  settings: Settings,
  subject: ChoiceSubject,
  due: readonly ChoiceEntry[],
): BattleParams {
  const fallbackPack = selectedPack(subject, settings.choicePackIds?.[subject]);
  let questions = usableChoiceEntries(due);
  if (questions.length < REVIEW_MIN) {
    questions = usableChoiceEntries(questions.concat(fallbackPack.questions)).slice(
      0,
      Math.max(REVIEW_MIN, questions.length),
    );
  }
  const label = SUBJECT_LABELS[subject] || '专项';
  const packName = `今日${label}复习`;
  const choicePack: ChoicePack = {
    id: `review-today-${subject}`,
    subject,
    name: packName,
    grade: fallbackPack.grade,
    questions,
    builtin: false,
  };
  return {
    listId: choicePack.id,
    listName: packName,
    words: [],
    choicePack,
    config: copyConfig(settings.config, settings.config.mode),
    chars: { p1: settings.chars.p1, p2: settings.chars.p2 },
    names: { p1: settings.names.p1, p2: settings.names.p2 },
    ai: null,
    playMode: 'duel',
    fairPlay: false,
    review: true,
  };
}

export function reviewStatus(settings: Settings): { due: WordEntry[]; done: boolean } {
  const store = loadMastery();
  const names: [string, string] = [settings.names.p1 || '', settings.names.p2 || ''];
  return {
    due: usableReviewWords(dueWordEntries(store, names)),
    done: reviewDoneToday(store, names),
  };
}

export type SubjectReviewStatus =
  | { kind: 'english'; subject: 'english'; due: WordEntry[]; done: boolean }
  | { kind: 'choice'; subject: ChoiceSubject; due: ChoiceEntry[]; done: boolean };

/** 按当前选中学科（settings.subject）查询今日可复习题目与完成状态。 */
export function subjectReviewStatus(
  settings: Settings,
  store: MasteryStore = loadMastery(),
  now = Date.now(),
): SubjectReviewStatus {
  const names: [string, string] = [settings.names.p1 || '', settings.names.p2 || ''];
  const done = reviewDoneToday(store, names, now);
  const subject = settings.subject || 'english';
  if (subject !== 'english' && CHOICE_SUBJECTS.includes(subject)) {
    return {
      kind: 'choice',
      subject,
      due: dueChoiceEntries(store, names, subject, settings, now),
      done,
    };
  }
  return {
    kind: 'english',
    subject: 'english',
    due: usableReviewWords(dueWordEntries(store, names, now)),
    done,
  };
}
