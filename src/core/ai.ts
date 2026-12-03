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
