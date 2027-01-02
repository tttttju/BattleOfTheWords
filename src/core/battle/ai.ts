import type { CoopState } from './coop';
import { coopSmashReady } from './coop';
import { getTimeLimit } from './engine';
import { questionCharLength } from './pacing';
import { dayKey, type MasteryProfile } from '../learning/mastery';
import type { AiDifficulty, BattleState, QuestionMode } from '../types';

export interface AiProfile {
  label: string;
  minMs: number;
  maxMs: number;
  accuracy: number;
  superDelayMs: number;
}

export const AI_PROFILES: Record<AiDifficulty, AiProfile> = {
  easy: { label: 'AI 新手', minMs: 3200, maxMs: 5500, accuracy: 0.68, superDelayMs: 1400 },
  normal: { label: 'AI 标准', minMs: 2000, maxMs: 3600, accuracy: 0.82, superDelayMs: 900 },
  hard: { label: 'AI 学霸', minMs: 1200, maxMs: 2400, accuracy: 0.93, superDelayMs: 500 },
};

export interface AiScaleQuestion {
  mode?: string;
  prompt?: string;
  options?: readonly string[];
  entry?: { clock?: unknown };
}

const SHORT_PROMPT_MAX = 10;
const LONG_PROMPT_MIN = 20;
const LONG_TOTAL_MIN = 25;
const LONG_TOTAL_MAX = 35;
const LONG_SCALE_MIN = 1.15;
const LONG_SCALE_MAX = 1.25;
const SHORT_SCALE_BY_DIFF: Record<AiDifficulty, number> = {
  easy: 0.75,
  normal: 0.78,
  hard: 0.72,
};

/**
 * 按题干与选项长度及题型校准 AI 反应延时系数：
 * - 听力题（listen）、钟面题保持 1.0，不误伤英语听力与看表题；
 * - 中文四选一长题（题干 + 选项总字数 ≥ 25）同步上浮至 1.15x ～ 1.25x，避免长阅读题被 AI 秒杀；
 * - 极短题干（≤10 字符，如口算/短词/拼音声调）缩短至 0.72～0.78，贴合熟练孩子手速；
 * - 11～19 字符线性过渡到 1.0，20～24 字符保持 1.0。
 */
export function aiDelayScaleForQuestion(
  q: AiScaleQuestion | null | undefined,
  configMode?: QuestionMode,
  difficulty?: AiDifficulty,
): number {
  if (!q) return 1;
  if (q.mode === 'listen' || (configMode === 'listen' && q.mode !== 'choice')) return 1;
  if (q.mode === 'choice' && q.entry && q.entry.clock) return 1;
  const isEnglishVocab = q.mode === 'en2zh' || q.mode === 'zh2en' || q.mode === 'pic2en';
  if (!isEnglishVocab) {
    const totalChars = questionCharLength(q);
    if (totalChars >= LONG_TOTAL_MIN) {
      if (totalChars >= LONG_TOTAL_MAX) return LONG_SCALE_MAX;
      const ratio = (totalChars - LONG_TOTAL_MIN) / (LONG_TOTAL_MAX - LONG_TOTAL_MIN);
      return LONG_SCALE_MIN + (LONG_SCALE_MAX - LONG_SCALE_MIN) * ratio;
    }
  }
  const len = typeof q.prompt === 'string' ? q.prompt.trim().length : 0;
  if (len === 0 || len >= LONG_PROMPT_MIN) return 1;
  const shortScale = difficulty ? SHORT_SCALE_BY_DIFF[difficulty] : 0.76;
  if (len <= SHORT_PROMPT_MAX) return shortScale;
  const ratio = (len - SHORT_PROMPT_MAX) / (LONG_PROMPT_MIN - SHORT_PROMPT_MAX);
  return shortScale + (1 - shortScale) * ratio;
}

export const COOP_AI_TAKEOVER_DELAY_MS = 18000;
export const COOP_AI_TAKEOVER_MIN_P1_ANSWERS = 2;

/** 合作关 P2 零操作 AI 托管兜底触发判断（纯函数）。 */
export function shouldOfferCoopAiTakeover(opts: {
  isCoop: boolean;
  isSolo: boolean;
  aiControlled: boolean;
  status: CoopState['status'];
  elapsedMs: number;
  p1Answered: number;
  p2Answered: number;
  p2Phase: CoopState['players']['p2']['phase'];
}): boolean {
  return (
    opts.isCoop &&
    !opts.isSolo &&
    !opts.aiControlled &&
    opts.status === 'fighting' &&
    opts.elapsedMs >= COOP_AI_TAKEOVER_DELAY_MS &&
    opts.p1Answered >= COOP_AI_TAKEOVER_MIN_P1_ANSWERS &&
    opts.p2Answered === 0 &&
    opts.p2Phase !== 'down' &&
    opts.p2Phase !== 'done'
  );
}

/** 结合近 7 天正确率估算自适应 AI 难度，样本不足回退 normal，目标让新学正确率保持在 75%～85%。 */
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

export type AiAction =
  | { type: 'answer'; index: number }
  | { type: 'guard' }
  | { type: 'boost' }
  | { type: 'super' };

export interface AiController {
  step(state: BattleState, now: number): AiAction | null;
}

/**
 * 驱动 P2 的轻量 AI 陪练控制器。
 * 答题延时相对 `p2.questionStartedAt` 计算，因此暂停/恢复时会自动顺延。
 */
export function createAiPlayer(
  difficulty: AiDifficulty,
  rng: () => number = Math.random,
): AiController {
  const profile = AI_PROFILES[difficulty];
  let plannedQid = -1;
  let plannedDelay = 0;
  let plannedChoice = 0;
  let superReadyAt = 0;

  return {
    step(state: BattleState, now: number): AiAction | null {
      if (state.status !== 'fighting') return null;
      const p2 = state.players.p2;

      if (p2.superReady) {
        if (!superReadyAt) {
          superReadyAt = now + profile.superDelayMs;
          return null;
        }
        if (now >= superReadyAt) {
          superReadyAt = 0;
          const foe = state.players.p1;
          if (p2.talent && foe.hp > state.config.superDamage) {
            if (foe.superReady && p2.hp <= p2.maxHp / 2 && now >= p2.talent.until) return { type: 'guard' };
            if (p2.combo >= 3 && !p2.boostLeft && foe.hp > 900 && (state.config.boostMultiplier ?? 1) > 1
              && (state.config.boostQuestions ?? 0) > 0) return { type: 'boost' };
          }
          return { type: 'super' };
        }
        return null;
      }
      superReadyAt = 0;

      if (p2.phase !== 'answering' || !p2.question) return null;
      const q = p2.question;
      if (plannedQid !== q.id) {
        plannedQid = q.id;
        const scale = aiDelayScaleForQuestion(q, state.config.mode, difficulty);
        plannedDelay = (profile.minMs + rng() * (profile.maxMs - profile.minMs)) * scale;
        const right = rng() < profile.accuracy;
        plannedChoice = right
          ? q.answerIndex
          : (q.answerIndex + 1 + Math.floor(rng() * 3)) % 4;
      }

      if (now - p2.questionStartedAt >= plannedDelay) {
        plannedQid = -1;
        return { type: 'answer', index: plannedChoice };
      }
      return null;
    },
  };
}

/** 合作局的 AI 队友：按时作答，战意攒满后主动重击；血量、倒地、合击都交给引擎。 */
export type CoopAiAction =
  | { type: 'answer'; index: number }
  | { type: 'smash' };

export interface CoopAiPlayer {
  step(state: CoopState, now: number): CoopAiAction | null;
}

export function createCoopAiPlayer(
  difficulty: AiDifficulty,
  rng: () => number = Math.random,
): CoopAiPlayer {
  const profile = AI_PROFILES[difficulty];
  let plannedQid = -1;
  let plannedDelay = 0;
  let plannedChoice = 0;

  return {
    step(state: CoopState, now: number): CoopAiAction | null {
      if (state.status !== 'fighting') return null;
      const me = state.players.p2;
      // 倒地后不再接题，引擎也会把 question 清空，这里双重保险。
      if (me.phase !== 'answering' || !me.question) return null;
      // 战意满格先放重击：留 500ms 让玩家看清是 AI 出的手，再继续答题（巨龙战无重击）。
      if (!state.dragon && coopSmashReady(me) && now - me.questionStartedAt >= 500) return { type: 'smash' };
      const q = me.question;
      if (plannedQid !== q.id) {
        plannedQid = q.id;
        const scale = aiDelayScaleForQuestion(q, state.config.mode, difficulty);
        plannedDelay = (profile.minMs + rng() * (profile.maxMs - profile.minMs)) * (scale > 1 ? scale : 1);
        // 开了限时（含亲子时间差与长题宽限）时，AI 要在铃响前出手，留 600ms 余量。
        const limitMs = getTimeLimit(state.config, 'p2', q) * 1000;
        if (limitMs > 0) plannedDelay = Math.min(plannedDelay, Math.max(600, limitMs - 600));
        const right = rng() < profile.accuracy;
        plannedChoice = right
          ? q.answerIndex
          : (q.answerIndex + 1 + Math.floor(rng() * 3)) % 4;
      }
      if (now - me.questionStartedAt >= plannedDelay) {
        plannedQid = -1;
        return { type: 'answer', index: plannedChoice };
      }
      return null;
    },
  };
}
