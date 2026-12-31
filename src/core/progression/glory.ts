import { GUARDIANS } from './guardians';
import { FOREST, stageStars } from '../modes/forest';
import { dayKey, loadMastery } from '../learning/mastery';
import type { BattleParams, BattleSummary, CoopSummary, PlayerId, Subject } from '../types';
import {
  AI_GLORY_MULTIPLIER,
  TIER_BASE_POINTS,
  TIER_BREAKTHROUGH_POINTS,
  battlePackKey,
  battleSubject,
  computePeakTiersBySubject,
  downgradeMultiplier,
  graduatedGameMultiplier,
  isBattlePackGraduated,
  tierForBattle,
  type PeakTiersBySubject,
  type QuestionTier,
} from '../learning/tier';

export const POINTS = {
  correct: 2, finish: 5, victory: 5, perfect: 10, combos: [3, 5, 10],
  review: 3, clear: 20, stars: 30, daily: 15, dragon: 15,
};

export interface DayPlays {
  day: string;
  packs: Record<string, number>;
}

export interface Glory {
  v: 1;
  total: number;
  stamp: string;
  stages: number[];
  /** 玩家已达全科最高能力阶梯（兼容旧读取），默认 1 */
  peakTier?: QuestionTier;
  /** 按学科分算的最高能力阶梯（A1：跨科学习不互相触发降维衰减） */
  peakTiers?: PeakTiersBySubject;
  /** 已领取过跃级突破奖励的阶梯（位掩码，bit 2/3/4 对应 T2/T3/T4） */
  tierCleared?: number;
  /** 当日各题包已完赛次数，跨天自动清零 */
  dayPlays?: DayPlays;
}

export interface Participation {
  skips: number;
  reviewed: number;
  stamp?: string;
  /** 本局有效答题原始分（基础分 × 单题倍率的浮点累计） */
  scoredPoints?: number;
  /** 计入每 10 题宝箱的答对数（排除 0 分熟题） */
  effectiveCorrect?: number;
  /** b=5 且未到期的重复答对次数 */
  masteredRepeats?: number;
  /** 新题/到期复习的原始分（含 duePoints） */
  newPoints?: number;
  /** 初步熟悉/高度熟练（b=3/4）的原始分 */
  practicePoints?: number;
  /** 到期复习豁免衰减部分的原始分 */
  duePoints?: number;
  /** b=3/4 熟题答对数（用于提示熟题占比） */
  practiceCorrect?: number;
  /** 开局前该题包是否已毕业（避免「刚好达标毕业」这一局被提前衰减） */
  graduatedBefore?: boolean;
}

export interface GloryBreakdown {
  tier: QuestionTier;
  newPoints: number;
  practicePoints: number;
  masteredRepeats: number;
  repeatRatio: number;
  breakthrough: number;
  answerPoints: number;
  gamePoints: number;
  reviewedPoints: number;
  graduated: boolean;
  downgraded: boolean;
  decayed: boolean;
  aiMultiplier: number;
  graduatedMultiplier: number;
  downgradeMultiplier: number;
}

function validDayPlays(raw: any): DayPlays {
  const out: DayPlays = { day: '', packs: {} };
  if (!raw || typeof raw !== 'object' || typeof raw.day !== 'string' || !raw.packs || typeof raw.packs !== 'object') return out;
  out.day = raw.day;
  const keys = Object.keys(raw.packs);
  for (let i = 0; i < keys.length; i++) {
    const n = raw.packs[keys[i]];
    if (typeof n === 'number' && Number.isFinite(n) && n >= 0) out.packs[keys[i]] = Math.floor(n);
  }
  return out;
}

function validPeakTiers(raw: any): PeakTiersBySubject | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: PeakTiersBySubject = {};
  let any = false;
  for (const subj of ['english', 'math', 'chinese', 'science'] as const) {
    const v = raw[subj];
    if (typeof v === 'number' && Number.isFinite(v)) {
      out[subj] = Math.max(1, Math.min(4, Math.floor(v))) as QuestionTier;
      any = true;
    }
  }
  return any ? out : undefined;
}

export function readGlory(raw?: {
  v?: number; total?: number; stages?: number[]; stamp?: string;
  peakTier?: number; peakTiers?: unknown; tierCleared?: number; dayPlays?: unknown;
}, correct = 0, games = 0): Glory {
  const migrated = raw?.v === 1;
  const stored = raw?.total ?? 0;
  const total = migrated ? Math.max(0, Number.isSafeInteger(stored) ? stored : 0)
    : correct * POINTS.correct + games * POINTS.finish;
  const rawPeak = raw?.peakTier;
  const peakTier: QuestionTier = typeof rawPeak === 'number' && Number.isFinite(rawPeak)
    ? (Math.max(1, Math.min(4, Math.floor(rawPeak))) as QuestionTier)
    : 1;
  const peakTiers = validPeakTiers(raw?.peakTiers);
  const rawCleared = raw?.tierCleared;
  const tierCleared = typeof rawCleared === 'number' && Number.isFinite(rawCleared)
    ? Math.max(0, Math.floor(rawCleared)) & 0b11100
    : 0;
  return {
    v: 1, total, stamp: typeof raw?.stamp === 'string' ? raw.stamp : '',
    stages: FOREST.map((_, i) => (raw?.stages?.[i] ?? 0) & 7),
    peakTier,
    ...(peakTiers ? { peakTiers } : {}),
    tierCleared,
    dayPlays: validDayPlays(raw?.dayPlays),
  };
}

export interface GloryGain {
  before: number;
  total: number;
  items: string[];
  heroes: (typeof GUARDIANS)[number][];
  breakdown?: GloryBreakdown;
}

export function awardGlory(state: Glory, battle: BattleParams, result: BattleSummary | CoopSummary,
  side: PlayerId, play: Participation = { skips: 0, reviewed: 0 }, now = Date.now()): GloryGain | undefined {
  const p = result.players[side];
  if (battle.trial || (side === 'p2' && (battle.ai || battle.config.solo)) ||
    p.correct + p.wrong <= play.skips) return;
  const before = state.total;
  const items: string[] = [];
  function add(label: string, points: number) {
    if (points <= 0) return;
    state.total += points;
    items.push(label + ' +' + points);
  }

  const tier = tierForBattle(battle);
  const today = dayKey(now);
  if (!state.dayPlays || state.dayPlays.day !== today) {
    state.dayPlays = { day: today, packs: {} };
  }
  const packs = state.dayPlays.packs;
  const packKey = battlePackKey(battle);
  const dayPlayIndex = (packs[packKey] || 0) + 1;

  const profileName = battle.names[side] || '';
  const masteryProfile = loadMastery().players[profileName];
  const masteryItems = (masteryProfile?.items || {}) as Record<string, { b?: number; src?: string; e?: { difficulty?: any } } | undefined>;
  const hasMastery = Object.keys(masteryItems).length > 0;
  const subject: Subject = battleSubject(battle);
  const computedBySubj = computePeakTiersBySubject(masteryItems);
  const prevGlobalPeak = typeof state.peakTier === 'number' && state.peakTier >= 1 && state.peakTier <= 4 ? state.peakTier : 1;
  if (!state.peakTiers) {
    // 旧档迁移（A1）：有掌握记录时按学科重算各科真实峰值，立刻解除历史跨科误伤；无掌握记录时仅对本学科沿用旧值。
    state.peakTiers = hasMastery
      ? { ...computedBySubj }
      : { english: 1, math: 1, chinese: 1, science: 1, [subject]: prevGlobalPeak };
  }
  const peakTiers = state.peakTiers;
  for (const subj of ['english', 'math', 'chinese', 'science'] as const) {
    const prev = peakTiers[subj] ?? 1;
    const next = computedBySubj[subj] > prev ? computedBySubj[subj] : prev;
    peakTiers[subj] = next;
  }
  const subjectPeakTier: QuestionTier = peakTiers[subject] ?? 1;
  state.peakTier = Math.max(
    peakTiers.english ?? 1,
    peakTiers.math ?? 1,
    peakTiers.chinese ?? 1,
    peakTiers.science ?? 1,
  ) as QuestionTier;

  const forestIndex = battle.config.forest;
  const forestMask = forestIndex !== undefined ? (state.stages[forestIndex] ?? 0) : undefined;
  const graduated = !battle.review && (
    typeof play.graduatedBefore === 'boolean'
      ? play.graduatedBefore
      : isBattlePackGraduated(battle, masteryItems, forestMask)
  );
  const graduatedMult = graduated ? graduatedGameMultiplier(tier, dayPlayIndex) : 1;
  const downgraded = !battle.review && tier <= subjectPeakTier - 2;
  const downgradeMult = downgraded ? downgradeMultiplier(dayPlayIndex) : 1;
  const aiMult = battle.ai ? (AI_GLORY_MULTIPLIER[battle.ai] ?? 1) : 1;
  if (!battle.review) packs[packKey] = dayPlayIndex;

  // —— 单题答题分：按单题倍率浮点累计，统一取整；到期复习与纠错豁免衰减 ——
  const hasPart = typeof play.scoredPoints === 'number';
  let rawNewTotal: number;
  let rawPractice: number;
  let rawDue: number;
  let effectiveCorrect: number;
  let masteredRepeats: number;
  let practiceCorrect: number;
  if (hasPart) {
    const newAll = Math.max(0, play.newPoints || 0);
    rawDue = Math.min(newAll, Math.max(0, play.duePoints || 0));
    rawNewTotal = Math.max(0, newAll - rawDue);
    rawPractice = Math.max(0, play.practicePoints || 0);
    effectiveCorrect = typeof play.effectiveCorrect === 'number' ? play.effectiveCorrect : p.correct;
    masteredRepeats = Math.max(0, play.masteredRepeats || 0);
    practiceCorrect = Math.max(0, play.practiceCorrect || 0);
  } else {
    const fallback = p.correct * TIER_BASE_POINTS[tier];
    rawDue = 0;
    rawNewTotal = fallback;
    rawPractice = 0;
    effectiveCorrect = p.correct;
    masteredRepeats = 0;
    practiceCorrect = 0;
  }
  const nonDueNewRaw = rawNewTotal;
  const scaledDue = rawDue * aiMult;
  const scaledNew = nonDueNewRaw * downgradeMult * aiMult;
  const scaledPractice = rawPractice * downgradeMult * aiMult;
  const totalRawAnswer = rawDue + nonDueNewRaw + rawPractice;
  const scaledAnswer = scaledDue + scaledNew + scaledPractice;
  let answerPoints = 0;
  if (totalRawAnswer > 0 && scaledAnswer > 0) answerPoints = Math.max(1, Math.round(scaledAnswer));
  let newPoints = 0;
  let practicePoints = 0;
  if (answerPoints > 0) {
    if (scaledPractice <= 0 || scaledDue + scaledNew <= 0) {
      if (scaledPractice > 0) practicePoints = answerPoints;
      else newPoints = answerPoints;
    } else {
      const newShare = Math.round((answerPoints * (scaledDue + scaledNew)) / scaledAnswer);
      newPoints = Math.max(0, Math.min(answerPoints, newShare));
      practicePoints = answerPoints - newPoints;
    }
  }
  add('新题与复习', newPoints);
  add('熟题巩固', practicePoints);

  // —— 局奖：完赛 / 胜利 / 连击 / 完美 受毕业连刷、降维与 AI 倍率影响 ——
  const comboBase = POINTS.combos.reduce((n, c) => n + (p.maxCombo >= c ? c : 0), 0);
  const finishBase = POINTS.finish;
  let victoryBase = 0;
  let perfectBase = 0;
  if ('outcome' in result) {
    if (result.outcome === 'cleared') {
      victoryBase = POINTS.victory;
      const index = battle.config.forest;
      if (index !== undefined && FOREST[index]) {
        const { stars } = stageStars(index, result, battle.config.solo);
        const old = state.stages[index];
        const best = stars.reduce((mask, star, i) => mask | (star ? 1 << i : 0), old);
        if (!old && best) add('首次通关', POINTS.clear);
        if (old !== 7 && best === 7) add('三星通关', POINTS.stars);
        state.stages[index] = best;
      }
    }
  } else if (result.winner === side) {
    victoryBase = POINTS.victory;
    if (p.hpLeft >= battle.config.maxHp) perfectBase = POINTS.perfect;
  }
  const gameBases: [string, number][] = [
    ['连击', comboBase], ['完成本局', finishBase], ['胜利', victoryBase], ['满血获胜', perfectBase],
  ];
  const rawGame = gameBases.reduce((n, [, b]) => n + b, 0);
  const gameScale = graduatedMult * downgradeMult * aiMult;
  let gamePoints = 0;
  if (rawGame > 0 && rawGame * gameScale > 0) gamePoints = Math.max(1, Math.round(rawGame * gameScale));
  if (gamePoints > 0) {
    const active = gameBases.filter(([, b]) => b > 0);
    const parts = active.map(([label, base]) => {
      const exact = (gamePoints * base) / rawGame;
      return { label, base, pts: Math.floor(exact), frac: exact - Math.floor(exact) };
    });
    let allocated = parts.reduce((n, part) => n + part.pts, 0);
    const order = parts.map((part, idx) => ({ idx, frac: part.frac })).sort((a, b) => b.frac - a.frac);
    for (let i = 0; i < order.length && allocated < gamePoints; i++) {
      parts[order[i].idx].pts += 1;
      allocated += 1;
    }
    for (let i = 0; i < parts.length; i++) add(parts[i].label, parts[i].pts);
  }

  const reviewedPoints = play.reviewed * POINTS.review;
  add('错题订正', reviewedPoints);
  if (play.stamp && state.stamp !== play.stamp) {
    state.stamp = play.stamp;
    add('每日修炼', POINTS.daily);
  }
  if ('outcome' in result) {
    if (result.outcome === 'cleared' && result.dragon) add('击败巨龙', POINTS.dragon);
  }

  // —— 首次跃级突破：首次在高阶梯完成有效正式局且正确率 ≥ 70% ——
  const answered = typeof p.answered === 'number' && p.answered > 0
    ? p.answered
    : p.correct + p.wrong + p.timeouts;
  const accuracy = answered > 0 ? p.correct / answered : 0;
  let breakthrough = 0;
  if (!battle.trial && !battle.review && tier >= 2 && tier <= 4 && p.correct > 0 && accuracy >= 0.7) {
    const bit = 1 << tier;
    const cleared = state.tierCleared || 0;
    if (!(cleared & bit)) {
      state.tierCleared = cleared | bit;
      breakthrough = TIER_BREAKTHROUGH_POINTS[tier as 2 | 3 | 4];
      add('高难度突破', breakthrough);
    }
  }

  const breakdown: GloryBreakdown = {
    tier,
    newPoints, practicePoints, masteredRepeats,
    repeatRatio: p.correct > 0 ? Math.min(1, (masteredRepeats + practiceCorrect) / p.correct) : 0,
    breakthrough,
    answerPoints,
    gamePoints,
    reviewedPoints,
    graduated,
    downgraded,
    decayed: graduatedMult < 1 || downgradeMult < 1,
    aiMultiplier: aiMult,
    graduatedMultiplier: graduatedMult,
    downgradeMultiplier: downgradeMult,
  };

  return {
    before, total: state.total, items,
    heroes: GUARDIANS.filter(g => g.score > before && g.score <= state.total),
    breakdown,
  };
}
