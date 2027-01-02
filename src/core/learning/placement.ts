import {
  CHOICE_DIFFICULTY_LABELS,
  SUBJECT_LABELS,
  type AiDifficulty,
  type ChoiceDifficulty,
  type ChoiceEntry,
  type ChoicePack,
  type Subject,
  type WordList,
} from '../types';
import { CHINESE_GRADE_PACKS } from '../../data/chinese-grade-packs';
import { ENGLISH_CLOZE_PACK } from '../../data/english-cloze';
import { ENGLISH_GRADE_LISTS } from '../../data/english-grades';
import { ENGLISH_PHONICS_PACK, type EnglishChoiceEntry } from '../../data/english-phonics';
import { MATH_GRADE_PACKS } from '../../data/math-grade-packs';
import { SCIENCE_PACK } from '../../data/science';
import {
  SCIENCE_BODY_PACK,
  SCIENCE_ELECTRIC_PACK,
  SCIENCE_FORCE_PACK,
  SCIENCE_LIFE_PACK,
  SCIENCE_LIGHT_SOUND_PACK,
  SCIENCE_MATERIAL_PACK,
  SCIENCE_SPACE_PACK,
  SCIENCE_WEATHER_PACK,
} from '../../data/science-packs';

export const PLACEMENT_TOTAL = 5;
export const PLACEMENT_MIN_GRADE = 1;
export const PLACEMENT_MAX_GRADE = 6;

export type PlacementGrade = 1 | 2 | 3 | 4 | 5 | 6;

export interface PlacementQuestion {
  readonly id: string;
  readonly subject: Subject;
  readonly grade: PlacementGrade;
  readonly difficulty: ChoiceDifficulty;
  readonly prompt: string;
  readonly options: readonly [string, string, string, string];
  readonly answerIndex: number;
  readonly answer: string;
  readonly explanation?: string;
  /** 可选英文朗读词条（仅在不剧透答案时附带，用于摸底弹窗听音辅助）。 */
  readonly audioText?: string;
}

export interface PlacementRecord {
  readonly question: PlacementQuestion;
  readonly chosenIndex: number;
  readonly correct: boolean;
  readonly levelBefore: number;
  readonly levelAfter: number;
}

export interface PlacementResult {
  readonly subject: Subject;
  readonly recommendedGrade: PlacementGrade;
  readonly recommendedPackId: string;
  readonly recommendedPackName: string;
  readonly recommendedDifficulty: ChoiceDifficulty;
  readonly recommendedAi: AiDifficulty;
  readonly correctCount: number;
  readonly total: number;
  readonly summary: string;
}

export type PlacementPoolByGrade = Readonly<Record<PlacementGrade, readonly PlacementQuestion[]>>;

export interface PlacementOptions {
  readonly subject: Subject;
  /** 初始探级年级（1～6，默认 3）。 */
  readonly initialGrade?: number;
  /** 可选随机种子，传入时出题与选项顺序完全确定。 */
  readonly seed?: number;
  /** 可选自定义摸底题池（按 1～6 年级分桶），缺省时使用内置学科题库。 */
  readonly pool?: PlacementPoolByGrade;
}

export interface PlacementState {
  readonly subject: Subject;
  readonly initialGrade: PlacementGrade;
  /** 当前自适应档位，支持 0.5 半档，范围 [1.0, 6.0]。 */
  readonly level: number;
  /** 当前连续答对次数（连对额外 +0.5 加速升档）。 */
  readonly streak: number;
  /** 已作答题数（0..5）。 */
  readonly step: number;
  readonly total: number;
  readonly currentQuestion: PlacementQuestion | null;
  readonly history: readonly PlacementRecord[];
  readonly usedIds: readonly string[];
  readonly finished: boolean;
  readonly result: PlacementResult | null;
  readonly seed: number;
}

const AI_LABELS: Record<AiDifficulty, string> = {
  easy: '入门陪练',
  normal: '标准陪练',
  hard: '挑战陪练',
};

const GRADE_CN: Record<PlacementGrade, string> = {
  1: '一年级',
  2: '二年级',
  3: '三年级',
  4: '四年级',
  5: '五年级',
  6: '六年级',
};

const SCIENCE_PACK_BY_GRADE: Record<PlacementGrade, ChoicePack> = {
  1: SCIENCE_LIFE_PACK,
  2: SCIENCE_WEATHER_PACK,
  3: SCIENCE_PACK,
  4: SCIENCE_BODY_PACK,
  5: SCIENCE_FORCE_PACK,
  6: SCIENCE_ELECTRIC_PACK,
};

const SCIENCE_POOL_PACKS_BY_GRADE: Record<PlacementGrade, readonly ChoicePack[]> = {
  1: [SCIENCE_LIFE_PACK, SCIENCE_WEATHER_PACK],
  2: [SCIENCE_WEATHER_PACK, SCIENCE_LIFE_PACK, SCIENCE_PACK],
  3: [SCIENCE_PACK, SCIENCE_BODY_PACK, SCIENCE_LIGHT_SOUND_PACK],
  4: [SCIENCE_BODY_PACK, SCIENCE_LIGHT_SOUND_PACK, SCIENCE_SPACE_PACK],
  5: [SCIENCE_FORCE_PACK, SCIENCE_SPACE_PACK, SCIENCE_MATERIAL_PACK],
  6: [SCIENCE_ELECTRIC_PACK, SCIENCE_MATERIAL_PACK, SCIENCE_FORCE_PACK],
};

function createRng(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return function next(): number {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

export function clampLevel(level: number): number {
  if (!Number.isFinite(level)) return 3;
  const snapped = Math.round(level * 2) / 2;
  if (snapped < PLACEMENT_MIN_GRADE) return PLACEMENT_MIN_GRADE;
  if (snapped > PLACEMENT_MAX_GRADE) return PLACEMENT_MAX_GRADE;
  return snapped;
}

export function clampGrade(grade: number): PlacementGrade {
  if (!Number.isFinite(grade)) return 3;
  const rounded = Math.round(grade);
  if (rounded <= 1) return 1;
  if (rounded >= 6) return 6;
  return rounded as PlacementGrade;
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function isSelfContainedTextEntry(entry: ChoiceEntry): boolean {
  if (entry.visual) return false;
  if (entry.clock && (entry.clock.faces.length > 0 || Boolean(entry.clock.optionFaces))) {
    return false;
  }
  return true;
}

function toPlacementQuestion(
  entry: ChoiceEntry | EnglishChoiceEntry,
  subject: Subject,
  grade: PlacementGrade,
  rng: () => number,
): PlacementQuestion {
  const rawOpts = [entry.answer, entry.distractors[0], entry.distractors[1], entry.distractors[2]];
  const shuffled = shuffleWithRng(rawOpts, rng);
  const answerIndex = shuffled.indexOf(entry.answer);
  let audioText: string | undefined;
  const maybeAudio = (entry as EnglishChoiceEntry).audioWord;
  if (maybeAudio && entry.prompt.toLowerCase().indexOf(maybeAudio.toLowerCase()) !== -1) {
    audioText = maybeAudio;
  }
  return {
    id: entry.id,
    subject,
    grade,
    difficulty: entry.difficulty,
    prompt: entry.prompt,
    options: [shuffled[0], shuffled[1], shuffled[2], shuffled[3]],
    answerIndex: answerIndex >= 0 ? answerIndex : 0,
    answer: entry.answer,
    explanation: entry.explanation,
    audioText,
  };
}

function wordListToPlacementQuestions(
  list: WordList,
  grade: PlacementGrade,
  difficulty: ChoiceDifficulty,
  rng: () => number,
): PlacementQuestion[] {
  const uniqueWords: { en: string; zh: string }[] = [];
  const seenEn = new Set<string>();
  const seenZh = new Set<string>();
  for (let i = 0; i < list.words.length; i++) {
    const w = list.words[i];
    const en = w.en.trim();
    const zh = w.zh.trim();
    if (!en || !zh) continue;
    const enKey = en.toLowerCase();
    if (seenEn.has(enKey) || seenZh.has(zh)) continue;
    seenEn.add(enKey);
    seenZh.add(zh);
    uniqueWords.push({ en, zh });
  }
  if (uniqueWords.length < 4) return [];

  const ordered = shuffleWithRng(uniqueWords, rng);
  const out: PlacementQuestion[] = [];
  for (let i = 0; i < ordered.length; i++) {
    const target = ordered[i];
    const distractors: string[] = [];
    for (let k = 1; k < ordered.length && distractors.length < 3; k++) {
      const cand = ordered[(i + k * 7) % ordered.length];
      if (cand.zh !== target.zh && distractors.indexOf(cand.zh) === -1) {
        distractors.push(cand.zh);
      }
    }
    if (distractors.length < 3) continue;
    const shuffled = shuffleWithRng([target.zh, distractors[0], distractors[1], distractors[2]], rng);
    out.push({
      id: `en-word-g${grade}-${target.en.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      subject: 'english',
      grade,
      difficulty,
      prompt: `「${target.en}」是什么意思？`,
      options: [shuffled[0], shuffled[1], shuffled[2], shuffled[3]],
      answerIndex: shuffled.indexOf(target.zh),
      answer: target.zh,
      explanation: `${target.en} 的中文意思是「${target.zh}」。`,
      audioText: target.en,
    });
  }
  return out;
}

function buildMathPool(rng: () => number): PlacementPoolByGrade {
  const pool: Record<PlacementGrade, PlacementQuestion[]> = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  for (let g = 1; g <= 6; g++) {
    const grade = g as PlacementGrade;
    const pack = MATH_GRADE_PACKS[g - 1];
    if (!pack) continue;
    const filtered = pack.questions.filter(isSelfContainedTextEntry);
    pool[grade] = shuffleWithRng(filtered, rng).map(entry => toPlacementQuestion(entry, 'math', grade, rng));
  }
  return pool;
}

function buildChinesePool(rng: () => number): PlacementPoolByGrade {
  const pool: Record<PlacementGrade, PlacementQuestion[]> = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  for (let g = 1; g <= 6; g++) {
    const grade = g as PlacementGrade;
    const pack = CHINESE_GRADE_PACKS[g - 1];
    if (!pack) continue;
    pool[grade] = shuffleWithRng(pack.questions, rng).map(entry => toPlacementQuestion(entry, 'chinese', grade, rng));
  }
  return pool;
}

function buildSciencePool(rng: () => number): PlacementPoolByGrade {
  const pool: Record<PlacementGrade, PlacementQuestion[]> = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  const diffForGrade: Record<PlacementGrade, ChoiceDifficulty> = {
    1: 'basic',
    2: 'basic',
    3: 'intermediate',
    4: 'intermediate',
    5: 'challenge',
    6: 'challenge',
  };
  for (let g = 1; g <= 6; g++) {
    const grade = g as PlacementGrade;
    const targetDiff = diffForGrade[grade];
    const packs = SCIENCE_POOL_PACKS_BY_GRADE[grade];
    const preferred: ChoiceEntry[] = [];
    const fallback: ChoiceEntry[] = [];
    const seen = new Set<string>();
    for (let p = 0; p < packs.length; p++) {
      const qs = packs[p].questions;
      for (let i = 0; i < qs.length; i++) {
        const entry = qs[i];
        if (seen.has(entry.id)) continue;
        seen.add(entry.id);
        if (entry.difficulty === targetDiff) preferred.push(entry);
        else fallback.push(entry);
      }
    }
    const merged = shuffleWithRng(preferred, rng).concat(shuffleWithRng(fallback, rng));
    pool[grade] = merged.map(entry => toPlacementQuestion(entry, 'science', grade, rng));
  }
  return pool;
}

function buildEnglishPool(rng: () => number): PlacementPoolByGrade {
  const pool: Record<PlacementGrade, PlacementQuestion[]> = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  const listByGrade = new Map<number, WordList>();
  for (let i = 0; i < ENGLISH_GRADE_LISTS.length; i++) {
    const list = ENGLISH_GRADE_LISTS[i];
    const m = list.id.match(/builtin-english-grade-(\d+)$/);
    if (m) listByGrade.set(Number(m[1]), list);
  }

  const phonicsBasic = ENGLISH_PHONICS_PACK.questions.filter(q => q.difficulty === 'basic');
  const phonicsInter = ENGLISH_PHONICS_PACK.questions.filter(q => q.difficulty === 'intermediate');
  const phonicsChal = ENGLISH_PHONICS_PACK.questions.filter(q => q.difficulty === 'challenge');
  const clozeBasic = ENGLISH_CLOZE_PACK.questions.filter(q => q.difficulty === 'basic');
  const clozeInter = ENGLISH_CLOZE_PACK.questions.filter(q => q.difficulty === 'intermediate');
  const clozeChal = ENGLISH_CLOZE_PACK.questions.filter(q => q.difficulty === 'challenge');

  const addChoices = (grade: PlacementGrade, entries: readonly EnglishChoiceEntry[]) =>
    shuffleWithRng(entries, rng).map(entry => toPlacementQuestion(entry, 'english', grade, rng));

  const g1List = listByGrade.get(1);
  const g2List = listByGrade.get(2);
  const g3List = listByGrade.get(3);
  const g4List = listByGrade.get(4);
  const g5List = listByGrade.get(5);
  const g6List = listByGrade.get(6);

  pool[1] = shuffleWithRng(
    (g1List ? wordListToPlacementQuestions(g1List, 1, 'basic', rng) : []).concat(addChoices(1, phonicsBasic)),
    rng,
  );
  pool[2] = shuffleWithRng(
    (g2List ? wordListToPlacementQuestions(g2List, 2, 'basic', rng) : []).concat(addChoices(2, phonicsInter)),
    rng,
  );
  pool[3] = shuffleWithRng(
    (g3List ? wordListToPlacementQuestions(g3List, 3, 'intermediate', rng) : []).concat(
      addChoices(3, phonicsInter),
      addChoices(3, clozeBasic),
    ),
    rng,
  );
  pool[4] = shuffleWithRng(
    (g4List ? wordListToPlacementQuestions(g4List, 4, 'intermediate', rng) : []).concat(
      addChoices(4, phonicsChal),
      addChoices(4, clozeInter),
    ),
    rng,
  );
  pool[5] = shuffleWithRng(
    (g5List ? wordListToPlacementQuestions(g5List, 5, 'challenge', rng) : []).concat(addChoices(5, clozeInter)),
    rng,
  );
  pool[6] = shuffleWithRng(
    (g6List ? wordListToPlacementQuestions(g6List, 6, 'challenge', rng) : []).concat(addChoices(6, clozeChal)),
    rng,
  );

  return pool;
}

/** 按学科构建内置摸底题池（按 1～6 年级分桶）。纯函数、可传 seed 保证确定性。 */
export function buildDefaultPlacementPool(subject: Subject, seed = 202701): PlacementPoolByGrade {
  const rng = createRng(seed ^ hashSeed(subject));
  if (subject === 'math') return buildMathPool(rng);
  if (subject === 'chinese') return buildChinesePool(rng);
  if (subject === 'science') return buildSciencePool(rng);
  return buildEnglishPool(rng);
}

function desiredDifficultyFor(level: number, streak: number): ChoiceDifficulty {
  if (streak >= 2 || level >= 5.5) return 'challenge';
  if (level <= 1.5) return 'basic';
  return level % 1 >= 0.5 ? 'challenge' : 'intermediate';
}

function pickNextQuestion(
  pool: PlacementPoolByGrade,
  level: number,
  streak: number,
  usedIds: readonly string[],
  step: number,
  seed: number,
): PlacementQuestion | null {
  const used = new Set(usedIds);
  const centerGrade = clampGrade(level);
  const preferredDiff = desiredDifficultyFor(level, streak);
  const gradeOrder: PlacementGrade[] = [centerGrade];
  for (let offset = 1; offset <= 5; offset++) {
    if (centerGrade + offset <= 6) gradeOrder.push((centerGrade + offset) as PlacementGrade);
    if (centerGrade - offset >= 1) gradeOrder.push((centerGrade - offset) as PlacementGrade);
  }

  for (let i = 0; i < gradeOrder.length; i++) {
    const bucket = pool[gradeOrder[i]] || [];
    const available = bucket.filter(q => !used.has(q.id));
    if (!available.length) continue;
    const sameDiff = available.filter(q => q.difficulty === preferredDiff);
    const candidates = sameDiff.length ? sameDiff : available;
    const idx = Math.abs(seed + step * 31) % candidates.length;
    return candidates[idx];
  }
  return null;
}

/** 按学科与推荐年级映射真实存在的内置题包 / 词表 ID 与名称。 */
export function recommendedPackFor(subject: Subject, grade: PlacementGrade): { id: string; name: string } {
  if (subject === 'math') {
    const pack = MATH_GRADE_PACKS[grade - 1] || MATH_GRADE_PACKS[0];
    return { id: pack.id, name: `数学 · ${pack.name}` };
  }
  if (subject === 'chinese') {
    const pack = CHINESE_GRADE_PACKS[grade - 1] || CHINESE_GRADE_PACKS[0];
    return { id: pack.id, name: `语文 · ${pack.name}` };
  }
  if (subject === 'science') {
    const pack = SCIENCE_PACK_BY_GRADE[grade] || SCIENCE_PACK;
    return { id: pack.id, name: `科学 · ${pack.name}` };
  }
  // english：优先匹配对应年级词表；六年级词表若尚未挂载则推荐「句中选词 Cloze」内置专题包
  const targetId = `builtin-english-grade-${grade}`;
  const found = ENGLISH_GRADE_LISTS.find(list => list.id === targetId);
  if (found) {
    return { id: found.id, name: `英语 · ${found.name}` };
  }
  return { id: ENGLISH_CLOZE_PACK.id, name: `英语 · ${ENGLISH_CLOZE_PACK.name}` };
}

export function recommendedDifficultyFor(
  level: number,
  correctCount: number,
  total = PLACEMENT_TOTAL,
): ChoiceDifficulty {
  const ratio = total > 0 ? correctCount / total : 0;
  if (ratio >= 0.8) return 'challenge';
  if (ratio >= 0.6) return level % 1 >= 0.5 ? 'challenge' : 'intermediate';
  if (ratio >= 0.4) return 'intermediate';
  return 'basic';
}

export function recommendedAiFor(correctCount: number, total = PLACEMENT_TOTAL): AiDifficulty {
  const ratio = total > 0 ? correctCount / total : 0;
  if (ratio >= 0.8) return 'hard';
  if (ratio >= 0.6) return 'normal';
  return 'easy';
}

export function computePlacementResult(state: PlacementState): PlacementResult {
  const correctCount = state.history.reduce((sum, rec) => sum + (rec.correct ? 1 : 0), 0);
  const recommendedGrade = clampGrade(state.level);
  const pack = recommendedPackFor(state.subject, recommendedGrade);
  const recommendedDifficulty = recommendedDifficultyFor(state.level, correctCount, state.total);
  const recommendedAi = recommendedAiFor(correctCount, state.total);
  const subjectLabel = SUBJECT_LABELS[state.subject];
  const diffLabel = CHOICE_DIFFICULTY_LABELS[recommendedDifficulty];
  const aiLabel = AI_LABELS[recommendedAi];
  const summary =
    `${state.total} 题答对 ${correctCount} 题！${subjectLabel}建议从「${pack.name}」（${GRADE_CN[recommendedGrade]} · ${diffLabel}）开练，搭配${aiLabel}。`;

  return {
    subject: state.subject,
    recommendedGrade,
    recommendedPackId: pack.id,
    recommendedPackName: pack.name,
    recommendedDifficulty,
    recommendedAi,
    correctCount,
    total: state.total,
    summary,
  };
}

/** 创建 5 题快速摸底状态机初始状态。 */
export function createPlacement(opts: PlacementOptions): PlacementState {
  const initialGrade = clampGrade(opts.initialGrade === undefined ? 3 : opts.initialGrade);
  const seed = opts.seed === undefined ? 202701 : opts.seed;
  const pool = opts.pool || buildDefaultPlacementPool(opts.subject, seed);
  const firstQuestion = pickNextQuestion(pool, initialGrade, 0, [], 0, seed);

  const base: PlacementState = {
    subject: opts.subject,
    initialGrade,
    level: initialGrade,
    streak: 0,
    step: 0,
    total: PLACEMENT_TOTAL,
    currentQuestion: firstQuestion,
    history: [],
    usedIds: firstQuestion ? [firstQuestion.id] : [],
    finished: !firstQuestion,
    result: null,
    seed,
  };

  if (base.finished) {
    return { ...base, result: computePlacementResult(base) };
  }
  return base;
}

/**
 * 提交当前摸底题作答并返回新状态（纯函数，不修改原 state）。
 * 升降规则：答对 +0.5 档（连续答对额外 +0.5 加速），答错 -0.5 档，始终钳制在 [1.0, 6.0]。
 */
export function answerPlacement(
  state: PlacementState,
  chosenIndex: number,
  customPool?: PlacementPoolByGrade,
): PlacementState {
  if (state.finished || !state.currentQuestion) return state;

  const question = state.currentQuestion;
  const correct = chosenIndex === question.answerIndex;
  const nextStreak = correct ? state.streak + 1 : 0;
  const delta = correct ? (nextStreak >= 2 ? 1.0 : 0.5) : -0.5;
  const nextLevel = clampLevel(state.level + delta);
  const nextStep = state.step + 1;
  const record: PlacementRecord = {
    question,
    chosenIndex,
    correct,
    levelBefore: state.level,
    levelAfter: nextLevel,
  };
  const nextHistory = state.history.concat(record);

  if (nextStep >= state.total) {
    const doneState: PlacementState = {
      ...state,
      level: nextLevel,
      streak: nextStreak,
      step: nextStep,
      currentQuestion: null,
      history: nextHistory,
      finished: true,
      result: null,
    };
    return {
      ...doneState,
      result: computePlacementResult(doneState),
    };
  }

  const pool = customPool || buildDefaultPlacementPool(state.subject, state.seed);
  const nextQuestion = pickNextQuestion(pool, nextLevel, nextStreak, state.usedIds, nextStep, state.seed);
  const nextUsed = nextQuestion ? state.usedIds.concat(nextQuestion.id) : state.usedIds;

  const nextState: PlacementState = {
    ...state,
    level: nextLevel,
    streak: nextStreak,
    step: nextStep,
    currentQuestion: nextQuestion,
    history: nextHistory,
    usedIds: nextUsed,
    finished: !nextQuestion,
    result: null,
  };

  if (nextState.finished) {
    return { ...nextState, result: computePlacementResult(nextState) };
  }
  return nextState;
}
