// =====================================================================
// 双人合作挑战 · 联手击败恶魔
// 设计稿 docs/superpowers/specs/2026-12-10-coop-demon-design.md
// 纯规则逻辑：维护中央恶魔的目标命中数、双方剩余题量与能量。复用对战
// 引擎的题库、反馈阶段与错题收集；不触碰对战的扣血、回血和击倒逻辑。
//
// 计数口径：答对一次普攻记 1 击；双方各攒 1 枚能量自动合击，再记 1 击。
// 普攻先结算，若已达目标就立即结束，不再扣能量、不再追加合击。
// =====================================================================

import { ChoiceDeck } from './choice-questions';
import { getTimeLimit } from './engine';
import { QuestionDeck } from './questions';
import type {
  BattleConfig,
  BattleQuestion,
  ChoiceEntry,
  ChoiceQuestion,
  CoopOutcome,
  CoopPlayerSummary,
  CoopSummary,
  ItemSelector,
  PlayerId,
  PlayerPhase,
  Question,
  WordEntry,
} from './types';
import { other, PLAYERS } from './types';

export const COOP_TARGET_HITS_DEFAULT = 9; // 默认目标：双方各答对 3 题
export const COOP_TARGET_HITS_MIN = 1;
export const COOP_MAX_MULTIPLIER = 3; // 每人 6 题时上限 18：每人的题都答对并全部配上合击
export const COOP_QUESTIONS_PER_PLAYER = 6; // 每人最多题量
export const COOP_TARGET_HITS_MAX = COOP_QUESTIONS_PER_PLAYER * COOP_MAX_MULTIPLIER;

/** 目标次数上限随每人题量变化（首版固定 6 题，上限 18）。 */
export function coopTargetHitsMax(questionsPerPlayer: number = COOP_QUESTIONS_PER_PLAYER): number {
  const per = Number.isFinite(questionsPerPlayer) && questionsPerPlayer >= 1
    ? Math.floor(questionsPerPlayer)
    : COOP_QUESTIONS_PER_PLAYER;
  return per * COOP_MAX_MULTIPLIER;
}

/**
 * 统一校验：缺失、非数值、非整数回退默认 9（题量不足时回退到可达上限）；
 * 有效整数越界钳制到 1～上限。旧存档、损坏存档、字符串和小数都从这里落回安全值。
 */
export function normalizeCoopTargetHits(
  value: unknown,
  questionsPerPlayer: number = COOP_QUESTIONS_PER_PLAYER,
): number {
  const max = coopTargetHitsMax(questionsPerPlayer);
  // 回退值也不能超过本题量下的理论上限：每人 1 题时最多只能打出 3 击。
  const fallback = Math.min(COOP_TARGET_HITS_DEFAULT, max);
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.floor(value) !== value) {
    return fallback;
  }
  if (value < COOP_TARGET_HITS_MIN) return COOP_TARGET_HITS_MIN;
  if (value > max) return max;
  return value;
}

export type CoopPhase = PlayerPhase | 'done';
export type CoopHitKind = 'normal' | 'combo';

export interface CoopPlayerState<Q extends BattleQuestion = BattleQuestion> {
  id: PlayerId;
  questionsLeft: number;
  answered: number; // 已消耗题量（答对 + 答错 + 超时 + 跳过）
  correct: number;
  wrong: number;
  timeouts: number;
  streak: number; // 当前连对数，答错/超时归零
  maxCombo: number;
  energy: number; // 答对攒能量，多余保留到本局结束
  phase: CoopPhase;
  question: Q | null;
  questionStartedAt: number; // ms（调用方传入的 now 时间轴）
  feedbackUntil: number; // ms
  missedWords: WordEntry[]; // 按 en 去重，保持首次出现顺序
  missedChoices?: ChoiceEntry[]; // 本局同一题包内按题目 ID 去重
}

export interface CoopState<Q extends BattleQuestion = BattleQuestion> {
  status: 'ready' | 'fighting' | 'paused' | 'ended';
  outcome: CoopOutcome | null;
  startedAt: number;
  endedAt: number | null;
  targetHits: number; // 本局目标命中数，1..coopTargetHitsMax()
  hitsLanded: number; // 已命中次数，始终 0..targetHits
  comboStrikes: number;
  players: Record<PlayerId, CoopPlayerState<Q>>;
  config: BattleConfig;
}

/**
 * 合作事件序列，UI 按顺序播放动画/音效。典型顺序：
 *  答对：correct → hit(普通) →（双方能量 ≥ 1 且尚未达标）hit(合击) →（达标）end
 *  答错/超时/跳过：wrong / timeout / skip →（feedback 结束后）question 或 done
 */
export type CoopEvent =
  | { type: 'start' }
  | { type: 'question'; player: PlayerId; question: BattleQuestion }
  | { type: 'correct'; player: PlayerId; chosen: number; combo: number }
  | { type: 'wrong'; player: PlayerId; chosen: number; answerIndex: number }
  | { type: 'timeout'; player: PlayerId; answerIndex: number }
  | { type: 'skip'; player: PlayerId; answerIndex: number }
  | {
      type: 'hit';
      from: PlayerId;
      partner?: PlayerId;
      kind: CoopHitKind; // normal 普攻；combo 双方能量配对后的合击
      hitsLanded: number;
      targetHits: number;
      comboStrikes: number;
    }
  | { type: 'done'; player: PlayerId }
  | { type: 'pause' }
  | { type: 'resume' }
  | {
      type: 'end';
      outcome: CoopOutcome;
      hitsLanded: number;
      targetHits: number;
      remaining: number;
      comboStrikes: number;
    };

interface CoopDeck<Q extends BattleQuestion> {
  next(avoid: string | undefined, id: number): Q;
  markMissed(question: Q): void;
}

function copyConfig(config: BattleConfig): BattleConfig {
  const byPlayer = config.timePerQuestionByPlayer;
  return {
    ...config,
    damageLadder: config.damageLadder.slice(),
    ...(byPlayer ? { timePerQuestionByPlayer: { ...byPlayer } } : {}),
  };
}

function makeCoopPlayer<Q extends BattleQuestion>(id: PlayerId, questions: number): CoopPlayerState<Q> {
  return {
    id,
    questionsLeft: questions,
    answered: 0,
    correct: 0,
    wrong: 0,
    timeouts: 0,
    streak: 0,
    maxCombo: 0,
    energy: 0,
    phase: 'answering',
    question: null,
    questionStartedAt: 0,
    feedbackUntil: 0,
    missedWords: [],
  };
}

function questionKey(question: BattleQuestion | null): string | undefined {
  if (!question) return undefined;
  return question.mode === 'choice' ? question.entry.id : question.word.en;
}

function safeQuestionsPerPlayer(questions: number): number {
  return Number.isFinite(questions) && questions >= 1
    ? Math.floor(questions)
    : COOP_QUESTIONS_PER_PLAYER;
}

/**
 * 侧栏题号：作答阶段显示当前题序，反馈阶段保持刚答完的那一题（题号 = 已答数），
 * 完成阶段显示「已完成」。已答数封顶在题量上限——第六题恰好达标、答题者
 * 仍处于作答阶段结束时，也不会出现「题 7/6」。
 */
export function coopProgressLabel(p: { phase: CoopPhase; answered: number }, perPlayer: number = COOP_QUESTIONS_PER_PLAYER): string {
  if (p.phase === 'done') return '已完成';
  const shown = Math.min(p.phase === 'feedback' ? p.answered : p.answered + 1, perPlayer);
  return `题 ${shown}/${perPlayer}`;
}

/**
 * 「答对就能合击」提示可见性：仅本局进行中（含暂停）、该玩家还有剩余题量、
 * 且队友已攒能量时显示。达标结算、题量用尽后的反馈期都不再亮提示。
 */
export function coopComboHintVisible(
  status: CoopState['status'],
  self: { questionsLeft: number },
  partner: { energy: number },
): boolean {
  const live = status === 'fighting' || status === 'paused';
  return live && partner.energy >= 1 && self.questionsLeft > 0;
}

export class CoopEngine<Q extends BattleQuestion> {
  readonly state: CoopState<Q>;
  private qid = 1;
  private lastNow = 0;
  private pausedAt = 0;
  private pausedTotal = 0;

  constructor(
    private readonly decks: Record<PlayerId, CoopDeck<Q>>,
    config: BattleConfig,
    targetHits: number = COOP_TARGET_HITS_DEFAULT,
    questionsPerPlayer: number = COOP_QUESTIONS_PER_PLAYER,
  ) {
    const perPlayer = safeQuestionsPerPlayer(questionsPerPlayer);
    this.state = {
      status: 'ready',
      outcome: null,
      startedAt: 0,
      endedAt: null,
      targetHits: normalizeCoopTargetHits(targetHits, perPlayer),
      hitsLanded: 0,
      comboStrikes: 0,
      players: {
        p1: makeCoopPlayer<Q>('p1', perPlayer),
        p2: makeCoopPlayer<Q>('p2', perPlayer),
      },
      config: copyConfig(config),
    };
  }

  /** 开局：两人各发一题。返回 [start, question(p1), question(p2)] */
  start(now: number): CoopEvent[] {
    this.lastNow = now;
    if (this.state.status !== 'ready') return [];
    this.state.status = 'fighting';
    this.state.startedAt = now;
    const events: CoopEvent[] = [{ type: 'start' }];
    events.push(this.dealQuestion('p1', now, undefined));
    events.push(this.dealQuestion('p2', now, questionKey(this.state.players.p1.question)));
    return events;
  }

  /** 玩家作答。不在 answering 阶段、已暂停或已结束时返回 []（同题重复提交只会生效一次）。 */
  answer(player: PlayerId, optionIndex: number, now: number): CoopEvent[] {
    this.lastNow = now;
    if (this.state.status !== 'fighting') return [];
    const p = this.state.players[player];
    if (p.phase !== 'answering') return [];
    if (optionIndex < 0 || optionIndex > 3) return [];
    const q = p.question;
    if (!q) return [];

    const events: CoopEvent[] = [];
    if (optionIndex === q.answerIndex) this.onCorrect(player, optionIndex, now, events);
    else this.onMiss(player, 'wrong', optionIndex, events);
    // 作答后一律转入反馈阶段：提前达标时命中方也要停在刚答完的那题，
    // 题号才不会指向一道从未发出的题（如 3+3 恰好达标时的「题 4/6」）。
    p.phase = 'feedback';
    if (this.state.status === 'fighting') {
      p.feedbackUntil = now + this.state.config.feedbackMs;
    }
    return events;
  }

  /** 首播完成时开放该题作答，忽略过期或重复回调。 */
  openQuestion(player: PlayerId, id: number, now: number): boolean {
    const p = this.state.players[player];
    if (this.state.status !== 'fighting' || p.phase !== 'listening' || p.question?.id !== id) return false;
    p.phase = 'answering';
    p.questionStartedAt = now;
    return true;
  }

  /** 跳过：消耗 1 题，命中数与已攒能量维持当前值。 */
  skip(player: PlayerId, now: number): CoopEvent[] {
    this.lastNow = now;
    if (this.state.status !== 'fighting') return [];
    const p = this.state.players[player];
    if (p.phase !== 'answering' || !p.question) return [];
    const events: CoopEvent[] = [];
    this.onMiss(player, 'skip', -1, events);
    if (this.state.status === 'fighting') {
      p.phase = 'feedback';
      p.feedbackUntil = now + 450;
    }
    return events;
  }

  /** 每帧调用：处理超时、feedback 结束后发下一题或标记完成。 */
  update(now: number): CoopEvent[] {
    this.lastNow = now;
    if (this.state.status !== 'fighting') return [];
    const events: CoopEvent[] = [];
    for (let i = 0; i < PLAYERS.length; i++) {
      if (this.state.status !== 'fighting') break;
      const pid = PLAYERS[i];
      const p = this.state.players[pid];
      const limit = getTimeLimit(this.state.config, pid);
      if (p.phase === 'answering' && limit > 0 && now - p.questionStartedAt >= limit * 1000) {
        this.onMiss(pid, 'timeout', -1, events);
        p.phase = 'feedback';
        p.feedbackUntil = now + this.state.config.feedbackMs;
      }
      if (this.state.status === 'fighting' && p.phase === 'feedback' && now >= p.feedbackUntil) {
        this.advance(pid, now, events);
      }
    }
    return events;
  }

  /** 暂停/继续：暂停期间计时冻结，继续时把各计时点顺延暂停时长。 */
  pause(now: number): CoopEvent[] {
    this.lastNow = now;
    if (this.state.status !== 'fighting') return [];
    this.state.status = 'paused';
    this.pausedAt = now;
    return [{ type: 'pause' }];
  }

  resume(now: number): CoopEvent[] {
    this.lastNow = now;
    if (this.state.status !== 'paused') return [];
    const d = now - this.pausedAt;
    this.pausedTotal += d;
    for (let i = 0; i < PLAYERS.length; i++) {
      const p = this.state.players[PLAYERS[i]];
      p.questionStartedAt += d;
      p.feedbackUntil += d;
    }
    this.state.status = 'fighting';
    return [{ type: 'resume' }];
  }

  summary(): CoopSummary {
    const ended = this.state.endedAt !== null ? this.state.endedAt : this.lastNow;
    const durationMs = ended - this.state.startedAt - this.pausedTotal;
    return {
      outcome: this.state.outcome ?? 'outOfQuestions',
      targetHits: this.state.targetHits,
      hitsLanded: this.state.hitsLanded,
      comboStrikes: this.state.comboStrikes,
      durationMs: durationMs < 0 ? 0 : durationMs,
      players: {
        p1: this.summarize(this.state.players.p1),
        p2: this.summarize(this.state.players.p2),
      },
    };
  }

  private summarize(p: CoopPlayerState<Q>): CoopPlayerSummary {
    const missed: WordEntry[] = [];
    for (let i = 0; i < p.missedWords.length; i++) {
      missed.push({ en: p.missedWords[i].en, zh: p.missedWords[i].zh });
    }
    return {
      correct: p.correct,
      wrong: p.wrong,
      timeouts: p.timeouts,
      answered: p.answered,
      questionsLeft: p.questionsLeft,
      accuracy: p.answered === 0 ? 0 : p.correct / p.answered,
      maxCombo: p.maxCombo,
      energyLeft: p.energy,
      missedWords: missed,
      ...(p.missedChoices ? { missedChoices: p.missedChoices.slice() } : {}),
    };
  }

  private dealQuestion(player: PlayerId, now: number, avoid: string | undefined): CoopEvent {
    const p = this.state.players[player];
    const q = this.decks[player].next(avoid, this.qid);
    this.qid += 1;
    p.question = q;
    p.phase = this.state.config.mode === 'listen' ? 'listening' : 'answering';
    p.questionStartedAt = now;
    return { type: 'question', player, question: q };
  }

  /**
   * 一次状态更新内完成：扣题量、登记普攻、能量配对，最后统一判定达标。
   * 顺序固定：普攻先记；普攻已达标就不再扣能量、不再追加合击统计。
   */
  private onCorrect(player: PlayerId, chosen: number, now: number, events: CoopEvent[]): void {
    const p = this.state.players[player];
    p.streak += 1;
    if (p.streak > p.maxCombo) p.maxCombo = p.streak;
    p.correct += 1;
    p.answered += 1;
    p.questionsLeft -= 1;
    p.energy += 1;
    events.push({ type: 'correct', player, chosen, combo: p.streak });

    this.registerHit(player, 'normal', events);
    if (this.state.hitsLanded >= this.state.targetHits) {
      this.finish('cleared', now, events);
      return;
    }

    const partner = this.state.players[other(player)];
    if (p.energy >= 1 && partner.energy >= 1) {
      p.energy -= 1;
      partner.energy -= 1;
      this.state.comboStrikes += 1;
      this.registerHit(player, 'combo', events, partner.id);
      if (this.state.hitsLanded >= this.state.targetHits) {
        this.finish('cleared', now, events);
      }
    }
  }

  /** 唯一命中入口：推进累计值并派发带来源、类型和当前计数的 hit 事件。 */
  private registerHit(
    from: PlayerId,
    kind: CoopHitKind,
    events: CoopEvent[],
    partner?: PlayerId,
  ): void {
    this.state.hitsLanded += 1;
    events.push({
      type: 'hit',
      from,
      ...(partner ? { partner } : {}),
      kind,
      hitsLanded: this.state.hitsLanded,
      targetHits: this.state.targetHits,
      comboStrikes: this.state.comboStrikes,
    });
  }

  /** 答错/超时/跳过共用：只消耗 1 题、记入复习清单，命中数与能量维持当前值。 */
  private onMiss(
    player: PlayerId,
    kind: 'wrong' | 'timeout' | 'skip',
    chosen: number,
    events: CoopEvent[],
  ): void {
    const p = this.state.players[player];
    const q = p.question;
    p.answered += 1;
    p.questionsLeft -= 1;
    p.streak = 0;
    const answerIndex = q ? q.answerIndex : 0;
    if (kind === 'wrong') {
      p.wrong += 1;
      events.push({ type: 'wrong', player, chosen, answerIndex });
    } else if (kind === 'timeout') {
      p.timeouts += 1;
      events.push({ type: 'timeout', player, answerIndex });
    } else {
      events.push({ type: 'skip', player, answerIndex });
    }
    if (q) this.recordMiss(p, q);
  }

  /** feedback 结束：还有题量就发下一题，否则该侧完成；双方都完成则结算。 */
  private advance(player: PlayerId, now: number, events: CoopEvent[]): void {
    const p = this.state.players[player];
    if (p.questionsLeft > 0) {
      events.push(this.dealQuestion(player, now, questionKey(this.state.players[other(player)].question)));
      return;
    }
    p.phase = 'done';
    events.push({ type: 'done', player });
    if (this.state.players[other(player)].phase === 'done') {
      this.finish('outOfQuestions', now, events);
    }
  }

  private recordMiss(player: CoopPlayerState<Q>, question: Q): void {
    if (question.mode === 'choice') {
      const missed = player.missedChoices || (player.missedChoices = []);
      if (!missed.some(entry => entry.id === question.entry.id)) missed.push(question.entry);
    } else {
      const key = question.word.en.toLowerCase();
      if (!player.missedWords.some(w => w.en.toLowerCase() === key)) {
        player.missedWords.push({ en: question.word.en, zh: question.word.zh });
      }
    }
    this.decks[player.id].markMissed(question);
  }

  /** 结束只触发一次：达标按通关，双方题量用尽仍未达标按挑战结束。 */
  private finish(outcome: CoopOutcome, now: number, events: CoopEvent[]): void {
    if (this.state.status === 'ended') return;
    this.state.status = 'ended';
    this.state.outcome = outcome;
    this.state.endedAt = now;
    events.push({
      type: 'end',
      outcome,
      hitsLanded: this.state.hitsLanded,
      targetHits: this.state.targetHits,
      remaining: Math.max(0, this.state.targetHits - this.state.hitsLanded),
      comboStrikes: this.state.comboStrikes,
    });
  }
}

export function createCoopBattle(
  words: WordEntry[],
  config: BattleConfig,
  rng: () => number = Math.random,
  targetHits: number = COOP_TARGET_HITS_DEFAULT,
  questionsPerPlayer: number = COOP_QUESTIONS_PER_PLAYER,
  selectors: Partial<Record<PlayerId, ItemSelector>> = {},
): CoopEngine<Question> {
  const makeDeck = (player: PlayerId): CoopDeck<Question> => {
    const deck = new QuestionDeck(words, config.mode, rng, selectors[player]);
    return { next: (avoid, id) => deck.next(avoid, id), markMissed: question => deck.markMissed(question.word) };
  };
  return new CoopEngine({ p1: makeDeck('p1'), p2: makeDeck('p2') }, config, targetHits, questionsPerPlayer);
}

export function createCoopChoiceBattle(
  entries: readonly ChoiceEntry[],
  config: BattleConfig,
  rng: () => number = Math.random,
  targetHits: number = COOP_TARGET_HITS_DEFAULT,
  questionsPerPlayer: number = COOP_QUESTIONS_PER_PLAYER,
  selectors: Partial<Record<PlayerId, ItemSelector>> = {},
): CoopEngine<ChoiceQuestion> {
  const snapshot = entries.map<ChoiceEntry>(entry => ({ ...entry, distractors: [...entry.distractors] }));
  return new CoopEngine(
    { p1: new ChoiceDeck(snapshot, rng, selectors.p1), p2: new ChoiceDeck(snapshot, rng, selectors.p2) },
    { ...config, mode: 'en2zh' },
    targetHits,
    questionsPerPlayer,
  );
}
