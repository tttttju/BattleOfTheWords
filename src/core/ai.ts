import type { CoopState } from './coop';
import { coopSmashReady } from './coop';
import { getTimeLimit } from './engine';
import type { AiDifficulty, BattleState } from './types';

export interface AiProfile {
  label: string;
  minMs: number;
  maxMs: number;
  accuracy: number;
  superDelayMs: number;
}

export const AI_PROFILES: Record<AiDifficulty, AiProfile> = {
  easy: { label: 'AI 萌新', minMs: 3200, maxMs: 5500, accuracy: 0.68, superDelayMs: 1400 },
  normal: { label: 'AI 标准', minMs: 2000, maxMs: 3600, accuracy: 0.82, superDelayMs: 900 },
  hard: { label: 'AI 学霸', minMs: 1200, maxMs: 2400, accuracy: 0.93, superDelayMs: 500 },
};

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
        plannedDelay = profile.minMs + rng() * (profile.maxMs - profile.minMs);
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
      // 战意满格先放重击：留 500ms 让玩家看清是 AI 出的手，再继续答题。
      if (coopSmashReady(me) && now - me.questionStartedAt >= 500) return { type: 'smash' };
      const q = me.question;
      if (plannedQid !== q.id) {
        plannedQid = q.id;
        plannedDelay = profile.minMs + rng() * (profile.maxMs - profile.minMs);
        // 开了限时（含亲子时间差）时，AI 要在铃响前出手，留 600ms 余量。
        const limitMs = getTimeLimit(state.config, 'p2') * 1000;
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
