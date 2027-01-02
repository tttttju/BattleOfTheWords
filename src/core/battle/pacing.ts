// =====================================================================
// Q06 战斗体验纯函数：长题动态思考宽限、低龄题干自动朗读判定与错题解析精简
// =====================================================================
import type { BattleQuestion, PlayerId } from '../types';

export interface PacingQuestionLike {
  readonly mode?: string;
  readonly prompt?: string;
  readonly options?: readonly string[];
}

export const LONG_QUESTION_MID_CHARS = 17;
export const LONG_QUESTION_HIGH_CHARS = 29;
export const MISS_EXPLANATION_MAX_CHARS = 28;

function compactCharCount(text: string | undefined): number {
  return typeof text === 'string' ? text.replace(/\s+/g, '').length : 0;
}

function isEnglishVocabMode(mode: string | undefined): boolean {
  return mode === 'en2zh' || mode === 'zh2en' || mode === 'pic2en' || mode === 'listen';
}

/** 计算题干 + 4 个选项去空白后的总字符数。 */
export function questionCharLength(q: BattleQuestion | PacingQuestionLike | null | undefined): number {
  if (!q) return 0;
  let total = compactCharCount(q.prompt);
  if (Array.isArray(q.options)) {
    for (let i = 0; i < q.options.length; i++) {
      total += compactCharCount(q.options[i]);
    }
  }
  return total;
}

/**
 * 长题动态思考宽限（秒）：
 * - 总字数 ≤ 16：0 秒；
 * - 17 ～ 28：+2 秒；
 * - ≥ 29：+4 秒。
 * 英文词条对译/听写/看图题按单词字母数偏长，不计入中文长题宽限，保持既有英语节奏不变。
 */
export function extraSecondsForQuestion(q: BattleQuestion | PacingQuestionLike | null | undefined): number {
  if (!q) return 0;
  if (isEnglishVocabMode(q.mode)) return 0;
  const len = questionCharLength(q);
  if (len >= LONG_QUESTION_HIGH_CHARS) return 4;
  if (len >= LONG_QUESTION_MID_CHARS) return 2;
  return 0;
}

/** 计算本题最终限时（秒）：不限时局（base <= 0）恒为 0，限时局叠加长题宽限。 */
export function effectiveTimeLimit(
  baseSeconds: number,
  q: BattleQuestion | PacingQuestionLike | null | undefined,
): number {
  if (!Number.isFinite(baseSeconds) || baseSeconds <= 0) return 0;
  return baseSeconds + extraSecondsForQuestion(q);
}

export interface AutoReadPromptInput {
  readonly autoReadPrompt?: boolean;
  readonly muted?: boolean;
  readonly question: BattleQuestion | null | undefined;
  readonly player: PlayerId;
  readonly isAiP2?: boolean;
  readonly isSolo?: boolean;
  readonly listening?: boolean;
}

/**
 * 判断当前出题是否应自动朗读中文题干：
 * - 仅当 settings.autoReadPrompt 为 true、未静音、非英语听力模式；
 * - 仅四选一中文题干（语文、数学文字题、科学），排除英文词条听力冲突；
 * - 排除 AI 控制的 P2 与单人局未出场的 P2。
 */
export function shouldAutoReadPrompt(input: AutoReadPromptInput): boolean {
  if (!input.autoReadPrompt || input.muted || input.listening) return false;
  if (input.player === 'p2' && (input.isAiP2 || input.isSolo)) return false;
  const q = input.question;
  if (!q || q.mode !== 'choice') return false;
  return q.prompt.trim().length > 0;
}

/** 将结算页错题直览卡的 explanation 精简为单行提示（≤28 字，超出自动加省略号）。 */
export function formatExplanationSnippet(
  explanation: string | null | undefined,
  maxChars: number = MISS_EXPLANATION_MAX_CHARS,
): string {
  if (typeof explanation !== 'string') return '';
  const clean = explanation.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const limit = Math.max(1, Math.floor(maxChars));
  if (clean.length <= limit) return '💡 ' + clean;
  return '💡 ' + clean.slice(0, limit - 1) + '…';
}
