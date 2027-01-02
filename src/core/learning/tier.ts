// 阶梯积分与防刷激励：题目难度阶梯、单题/局奖倍率、毕业与降维判定、下一级推荐。
import type {
  AiDifficulty,
  BattleParams,
  BattleQuestion,
  ChoiceDifficulty,
  ChoicePack,
  ChoiceSubject,
  QuestionMode,
  Subject,
  WordList,
} from '../types';
import { CHOICE_DIFFICULTY_LABELS } from '../types';
import { choicePackById, choicePacksForSubject, studyForPack, studyGradesFor } from '../../data/choice-packs';
import { ENGLISH_STUDY_GRADES, englishStudyForList } from '../../data/english-grades';
import { CAMBRIDGE_LEVELS, cambridgeLevelToWordList } from '../../data/cambridge';
import { SAMPLE_LISTS } from '../../data/samples';

export type QuestionTier = 1 | 2 | 3 | 4;

export const TIER_BASE_POINTS: Record<QuestionTier, number> = { 1: 1, 2: 2, 3: 3, 4: 4 };
export const TIER_NAMES: Record<QuestionTier, string> = { 1: '启蒙', 2: '巩固', 3: '进阶', 4: '突破' };
export const PEAK_TIER_THRESHOLD = 30;
export const GRADUATED_MIN_RATIO = 0.8;
export const COMFORT_ZONE_MIN_ANSWERED = 8;
export const COMFORT_ZONE_MIN_ACC = 0.9;
export const TIER_BREAKTHROUGH_POINTS: Record<2 | 3 | 4, number> = { 2: 20, 3: 30, 4: 50 };
export const AI_GLORY_MULTIPLIER: Record<AiDifficulty, number> = { easy: 1, normal: 1.1, hard: 1.25 };

function clampTier(n: number): QuestionTier {
  if (!Number.isFinite(n)) return 1;
  const v = Math.floor(n);
  if (v <= 1) return 1;
  if (v === 2) return 2;
  if (v === 3) return 3;
  return 4;
}

export function tierForDifficulty(difficulty: ChoiceDifficulty): QuestionTier {
  if (difficulty === 'basic') return 1;
  if (difficulty === 'challenge') return 3;
  return 2;
}

const SAMPLE_IDS = new Set(SAMPLE_LISTS.map(list => list.id));

function knownTierForWordListId(id: string): QuestionTier | null {
  if (!id) return null;
  const grade = /^builtin-english-grade-(\d+)/.exec(id);
  if (grade) {
    const n = Number(grade[1]);
    if (n <= 3) return 1;
    if (n <= 6) return 2;
    if (n <= 9) return 3;
    return 4;
  }
  if (id.indexOf('builtin-cambridge-') === 0) {
    if (id.indexOf('-starters-') >= 0) return 1;
    if (id.indexOf('-movers-') >= 0 || id.indexOf('-flyers-') >= 0) return 2;
    if (id.indexOf('-ket-') >= 0 || id.indexOf('-pet-') >= 0) return 3;
    return 2;
  }
  if (SAMPLE_IDS.has(id)) return 1;
  return null;
}

export function tierForWordListId(id: string): QuestionTier {
  // 自建词表与未知内置词表统一按 T2 计分，防止自建题库套利。
  return knownTierForWordListId(id) ?? 2;
}

export function tierForWordList(list: Pick<WordList, 'id' | 'grade' | 'builtin'>): QuestionTier {
  if (!list.builtin) return 2;
  const byId = knownTierForWordListId(list.id);
  if (byId !== null) return byId;
  if (list.grade === '初中') return 3;
  if (list.grade === '高中') return 4;
  if (list.grade === '小学') return 1;
  return 2;
}

export function isCustomChoicePack(pack: Pick<ChoicePack, 'id' | 'builtin'>): boolean {
  return pack.builtin === false || pack.id.indexOf('builtin-') !== 0;
}

export function tierForChoiceEntry(pack: Pick<ChoicePack, 'id' | 'builtin'>, entry: { difficulty: ChoiceDifficulty }): QuestionTier {
  if (isCustomChoicePack(pack)) return 2;
  return tierForDifficulty(entry.difficulty);
}

export function tierForChoicePack(pack: Pick<ChoicePack, 'id' | 'builtin' | 'questions'>): QuestionTier {
  if (isCustomChoicePack(pack)) return 2;
  let max: QuestionTier = 1;
  let any = false;
  for (let i = 0; i < pack.questions.length; i++) {
    any = true;
    const t = tierForDifficulty(pack.questions[i].difficulty);
    if (t > max) max = t;
  }
  return any ? max : 2;
}

export function tierForChoicePackDifficulty(pack: Pick<ChoicePack, 'id' | 'builtin'>, difficulty: ChoiceDifficulty): QuestionTier {
  if (isCustomChoicePack(pack)) return 2;
  return tierForDifficulty(difficulty);
}

export function tierForBattleQuestion(battle: BattleParams, question: BattleQuestion): QuestionTier {
  if (question.mode === 'choice') {
    if (!battle.choicePack) return 2;
    return tierForChoiceEntry(battle.choicePack, question.entry);
  }
  const src = question.word.src || (battle.listId.indexOf('merged:') === 0 ? '' : battle.listId);
  return tierForWordListId(src || battle.listId);
}

function highestTierWordSources(battle: BattleParams): QuestionTier | null {
  let max: QuestionTier | null = null;
  for (let i = 0; i < battle.words.length; i++) {
    const src = battle.words[i].src;
    if (!src) continue;
    const t = tierForWordListId(src);
    if (max === null || t > max) max = t;
  }
  return max;
}

export function tierForBattle(battle: BattleParams): QuestionTier {
  if (battle.choicePack) return tierForChoicePack(battle.choicePack);
  const id = battle.listId || '';
  if (id.indexOf('merged:') === 0) {
    const fromWords = highestTierWordSources(battle);
    if (fromWords !== null) return fromWords;
    try {
      const ids = JSON.parse(id.slice(7));
      if (Array.isArray(ids) && ids.length) {
        let max: QuestionTier = 1;
        for (let i = 0; i < ids.length; i++) {
          const t = tierForWordListId(String(ids[i]));
          if (t > max) max = t;
        }
        return max;
      }
    } catch {
      // 损坏的合并 id 按默认阶梯处理
    }
  }
  if (id === 'review-today' || id === 'demo' || id === 'a') {
    const fromWords = highestTierWordSources(battle);
    if (fromWords !== null) return fromWords;
  }
  return tierForWordListId(id);
}

export interface QuestionScoreRule {
  multiplier: number;
  countsChest: boolean;
  kind: 'new' | 'practice' | 'mastered' | 'review';
}

/** 单题答题前掌握档位与到期状态决定倍率；到期复习豁免衰减。 */
export function scoreMultiplierFor(box: number, due: boolean): QuestionScoreRule {
  if (due) return { multiplier: 1, countsChest: true, kind: 'review' };
  if (box >= 5) return { multiplier: 0, countsChest: false, kind: 'mastered' };
  if (box === 4) return { multiplier: 0.25, countsChest: true, kind: 'practice' };
  if (box === 3) return { multiplier: 0.5, countsChest: true, kind: 'practice' };
  return { multiplier: 1, countsChest: true, kind: 'new' };
}

/** 已毕业题包当日第 n 局（1 起）的局奖倍率。T1 第 3 局起归零，T2～T4 第 4 局起归零。 */
export function graduatedGameMultiplier(tier: QuestionTier, dayPlayIndex: number): number {
  const n = Math.max(1, Math.floor(dayPlayIndex));
  if (n === 1) return 1;
  if (n === 2) return 0.5;
  if (tier === 1) return 0;
  return n === 3 ? 0.25 : 0;
}

/** 降维刷题温和缓冲：当日第 1 局 50%、第 2 局 25%、第 3 局起 0%。 */
export function downgradeMultiplier(dayPlayIndex: number): number {
  const n = Math.max(1, Math.floor(dayPlayIndex));
  if (n === 1) return 0.5;
  if (n === 2) return 0.25;
  return 0;
}

export function wordListKeys(list: Pick<WordList, 'words'>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < list.words.length; i++) {
    const key = 'w:' + list.words[i].en.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

export function choicePackKeys(pack: Pick<ChoicePack, 'questions'>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < pack.questions.length; i++) {
    const key = 'c:' + pack.questions[i].id;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

export function battlePackKeys(battle: BattleParams): string[] {
  if (battle.choicePack) return choicePackKeys(battle.choicePack);
  return wordListKeys({ words: battle.words });
}

export function packGraduated(items: Record<string, { b?: number } | undefined>, keys: readonly string[]): boolean {
  if (!keys.length) return false;
  let mastered = 0;
  for (let i = 0; i < keys.length; i++) {
    const item = items[keys[i]];
    if (item && typeof item.b === 'number' && item.b >= 4) mastered += 1;
  }
  return mastered / keys.length >= GRADUATED_MIN_RATIO;
}

export function isBattlePackGraduated(
  battle: BattleParams,
  items: Record<string, { b?: number } | undefined>,
  forestStarsMask?: number,
): boolean {
  if (battle.config.forest !== undefined) return forestStarsMask === 7;
  return packGraduated(items, battlePackKeys(battle));
}

export function battlePackKey(battle: BattleParams): string {
  if (battle.config.forest !== undefined) {
    return 'forest:' + battle.config.forest + ':' + (battle.config.solo ? 'solo' : 'coop');
  }
  if (battle.choicePack) return 'pack:' + battle.choicePack.id;
  return 'list:' + (battle.listId || 'unknown');
}

export function tierForMasteryItem(
  key: string,
  item: { src?: string; e?: { difficulty?: ChoiceDifficulty } } | undefined,
): QuestionTier {
  if (!item) return 2;
  if (key.indexOf('w:') === 0) {
    if (item.src) {
      const listTier = tierForWordListId(item.src);
      if (listTier !== 2 || item.src.indexOf('builtin-') === 0) return listTier;
    }
    return 2;
  }
  if (key.indexOf('c:') === 0) {
    if (item.e && (item.e.difficulty === 'basic' || item.e.difficulty === 'intermediate' || item.e.difficulty === 'challenge')) {
      return tierForDifficulty(item.e.difficulty);
    }
    return 2;
  }
  return 2;
}

export function battleSubject(battle: BattleParams): Subject {
  return battle.choicePack ? battle.choicePack.subject : 'english';
}

export function subjectForMasteryItem(
  key: string,
  item: { src?: string } | undefined,
): Subject {
  if (key.indexOf('w:') === 0) return 'english';
  const src = item?.src || '';
  if (src) {
    const pack = choicePackById(src);
    if (pack) return pack.subject;
    if (src.indexOf('math') >= 0) return 'math';
    if (src.indexOf('chinese') >= 0) return 'chinese';
    if (src.indexOf('science') >= 0) return 'science';
    if (src.indexOf('english') >= 0 || src.indexOf('cambridge') >= 0) return 'english';
  }
  if (key.indexOf('c:zh-') === 0 || key.indexOf('c:chinese-') === 0) return 'chinese';
  if (key.indexOf('c:sci-') === 0 || key.indexOf('c:science-') === 0) return 'science';
  if (key.indexOf('c:math-') === 0 || key.indexOf('c:clock-') === 0) return 'math';
  return 'math';
}

export type PeakTiersBySubject = Partial<Record<Subject, QuestionTier>>;

/** 按学科分别计算最高能力阶梯（A1）：某学科下某阶梯累计 ≥30 道题达到 b≥4 时晋升，互不串扰。 */
export function computePeakTiersBySubject(
  items: Record<string, { b?: number; src?: string; e?: { difficulty?: ChoiceDifficulty } } | undefined>,
): Record<Subject, QuestionTier> {
  const counts: Record<Subject, Record<QuestionTier, number>> = {
    english: { 1: 0, 2: 0, 3: 0, 4: 0 },
    math: { 1: 0, 2: 0, 3: 0, 4: 0 },
    chinese: { 1: 0, 2: 0, 3: 0, 4: 0 },
    science: { 1: 0, 2: 0, 3: 0, 4: 0 },
  };
  const keys = Object.keys(items);
  for (let i = 0; i < keys.length; i++) {
    const item = items[keys[i]];
    if (!item || typeof item.b !== 'number' || item.b < 4) continue;
    const subj = subjectForMasteryItem(keys[i], item);
    counts[subj][tierForMasteryItem(keys[i], item)] += 1;
  }
  const out: Record<Subject, QuestionTier> = { english: 1, math: 1, chinese: 1, science: 1 };
  for (const subj of ['english', 'math', 'chinese', 'science'] as const) {
    let peak: QuestionTier = 1;
    for (const t of [2, 3, 4] as const) {
      if (counts[subj][t] >= PEAK_TIER_THRESHOLD) peak = t;
    }
    out[subj] = peak;
  }
  return out;
}

/** 某阶梯累计 ≥30 道题达到 b≥4 时晋升 peakTier，只升不降（全科最大值，兼容旧口径）。 */
export function computePeakTier(items: Record<string, { b?: number; src?: string; e?: { difficulty?: ChoiceDifficulty } } | undefined>): QuestionTier {
  const bySubj = computePeakTiersBySubject(items);
  return Math.max(bySubj.english, bySubj.math, bySubj.chinese, bySubj.science) as QuestionTier;
}

export interface NextTierTarget {
  name: string;
  subject: Subject;
  listId?: string;
  packId?: string;
  difficulty?: ChoiceDifficulty;
}

export interface NextTierSignal {
  repeatRatio?: number;
  decayed?: boolean;
  graduated?: boolean;
  answered?: number;
  accuracy?: number;
}

/** 结算页触发「下一级」推荐：已练透衰减/毕业，或本局高正确率轻松过关（≥8 题且正确率 ≥90%）。 */
export function shouldSuggestNextTier(signals: readonly NextTierSignal[]): boolean {
  for (let i = 0; i < signals.length; i++) {
    const s = signals[i];
    if ((s.repeatRatio ?? 0) >= 0.5 || s.decayed || s.graduated) return true;
    if ((s.answered ?? 0) >= COMFORT_ZONE_MIN_ANSWERED && (s.accuracy ?? 0) >= COMFORT_ZONE_MIN_ACC) return true;
  }
  return false;
}

function choiceTargetFromPack(subject: Subject, pack: Pick<ChoicePack, 'id' | 'name'>, difficulty?: ChoiceDifficulty): NextTierTarget {
  return {
    name: pack.name + (difficulty ? ' · ' + CHOICE_DIFFICULTY_LABELS[difficulty] : ''),
    subject,
    packId: pack.id,
    difficulty,
  };
}

function nextChoiceTarget(battle: BattleParams): NextTierTarget | null {
  const pack = battle.choicePack!;
  if (pack.subject === 'english') return null;
  const subject: ChoiceSubject = pack.subject;
  if (isCustomChoicePack(pack)) return null;
  const study = studyForPack(pack.id);
  if (study) {
    const grades = studyGradesFor(subject);
    const gi = grades.indexOf(study.grade);
    if (study.topic && study.term) {
      const idx = study.term.topics.indexOf(study.topic);
      if (idx >= 0 && idx + 1 < study.term.topics.length) {
        return choiceTargetFromPack(subject, study.term.topics[idx + 1].pack);
      }
    }
    if (study.term) {
      const idx = study.grade.terms.indexOf(study.term);
      if (idx >= 0 && idx + 1 < study.grade.terms.length) {
        return choiceTargetFromPack(subject, study.grade.terms[idx + 1].pack);
      }
      if (gi >= 0 && gi + 1 < grades.length) {
        return choiceTargetFromPack(subject, grades[gi + 1].pack);
      }
      return null;
    }
    if (gi >= 0 && gi + 1 < grades.length) {
      return choiceTargetFromPack(subject, grades[gi + 1].pack);
    }
  }
  // 专项内置包：先升一档难度；已是挑战档则换同科下一个内置专项。
  if (!study) {
    const currentDifficulty = pack.questions[0]?.difficulty || 'intermediate';
    if (isBuiltinPack(pack)) {
      if (currentDifficulty === 'basic') return choiceTargetFromPack(subject, pack, 'intermediate');
      if (currentDifficulty === 'intermediate') return choiceTargetFromPack(subject, pack, 'challenge');
      const specialty = choicePacksForSubject(subject).filter(p => !studyForPack(p.id) && isBuiltinPack(p));
      const idx = specialty.findIndex(p => p.id === pack.id);
      if (idx >= 0 && idx + 1 < specialty.length) return choiceTargetFromPack(subject, specialty[idx + 1], 'intermediate');
    }
  }
  return null;
}

function isBuiltinPack(pack: Pick<ChoicePack, 'id' | 'builtin'>): boolean {
  return !isCustomChoicePack(pack);
}

function nextEnglishTarget(battle: BattleParams): NextTierTarget | null {
  let currentId = battle.listId || '';
  if (currentId.indexOf('merged:') === 0) {
    try {
      const ids = JSON.parse(currentId.slice(7));
      if (Array.isArray(ids) && ids.length) currentId = String(ids[ids.length - 1]);
    } catch {
      // ignore
    }
  }
  const study = englishStudyForList(currentId);
  if (study) {
    if (study.topic && study.term) {
      const idx = study.term.topics.indexOf(study.topic);
      if (idx >= 0 && idx + 1 < study.term.topics.length) {
        const next = study.term.topics[idx + 1].list;
        return { name: next.name, subject: 'english', listId: next.id };
      }
    }
    if (study.term) {
      const idx = study.grade.terms.indexOf(study.term);
      if (idx >= 0 && idx + 1 < study.grade.terms.length) {
        const next = study.grade.terms[idx + 1].list;
        return { name: next.name, subject: 'english', listId: next.id };
      }
    }
    const gi = ENGLISH_STUDY_GRADES.indexOf(study.grade);
    if (gi >= 0 && gi + 1 < ENGLISH_STUDY_GRADES.length) {
      const next = ENGLISH_STUDY_GRADES[gi + 1].list;
      return { name: next.name, subject: 'english', listId: next.id };
    }
  }
  if (currentId.indexOf('builtin-cambridge-') === 0) {
    const parts = currentId.replace(/:new$/, '').split('-');
    const levelId = parts[2];
    const lvIdx = CAMBRIDGE_LEVELS.findIndex(lv => lv.id === levelId);
    if (lvIdx >= 0 && lvIdx + 1 < CAMBRIDGE_LEVELS.length) {
      const next = cambridgeLevelToWordList(CAMBRIDGE_LEVELS[lvIdx + 1], false);
      return { name: next.name, subject: 'english', listId: next.id };
    }
    return null;
  }
  const sampleIdx = SAMPLE_LISTS.findIndex(l => l.id === currentId);
  if (sampleIdx >= 0) {
    const next = SAMPLE_LISTS[sampleIdx + 1];
    if (next) return { name: next.name, subject: 'english', listId: next.id };
    if (ENGLISH_STUDY_GRADES.length) {
      const first = ENGLISH_STUDY_GRADES[0].list;
      return { name: first.name, subject: 'english', listId: first.id };
    }
    return null;
  }
  // 自建词表：推荐一个更高阶梯的内置词表；没有更高阶梯则不显示。
  const currentTier = tierForWordListId(currentId);
  for (let i = 0; i < CAMBRIDGE_LEVELS.length; i++) {
    const list = cambridgeLevelToWordList(CAMBRIDGE_LEVELS[i], false);
    if (tierForWordListId(list.id) > currentTier) return { name: list.name, subject: 'english', listId: list.id };
  }
  for (let i = ENGLISH_STUDY_GRADES.length - 1; i >= 0; i--) {
    const list = ENGLISH_STUDY_GRADES[i].list;
    if (tierForWordListId(list.id) > currentTier) return { name: list.name, subject: 'english', listId: list.id };
  }
  return null;
}

/** 结算页「挑战下一级」推荐：同科下一单元或高一阶梯题包。 */
export function nextTierTarget(battle: BattleParams): NextTierTarget | null {
  if (battle.trial || battle.config.forest !== undefined) return null;
  if (battle.choicePack) {
    const target = nextChoiceTarget(battle);
    return target;
  }
  return nextEnglishTarget(battle);
}

export function tierMultiplierLabel(tier: QuestionTier): string {
  return tier > 1 ? (tier === 2 ? '双倍荣耀分' : tier + ' 倍荣耀分') : '';
}

export function modeLabelForTier(_mode: QuestionMode): string {
  return '';
}

export function nextDifficultyOf(d: ChoiceDifficulty): ChoiceDifficulty | null {
  if (d === 'basic') return 'intermediate';
  if (d === 'intermediate') return 'challenge';
  return null;
}

/** 记录作答时若调用方未显式传阶梯，按题面来源回退推断。 */
export function tierForRecordedQuestion(question: BattleQuestion, src?: string): QuestionTier {
  if (question.mode === 'choice') return tierForDifficulty(question.entry.difficulty);
  if (question.word.src) return tierForWordListId(question.word.src);
  if (src && src.indexOf('merged:') !== 0) return tierForWordListId(src);
  return 2;
}
