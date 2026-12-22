import { CHEST_LIMIT, FOREST, SOLO_CHEST_LIMIT } from '../modes/forest';
// =====================================================================
// 双人合作挑战 · 联手击败恶魔
// 设计稿 docs/archive/specs/2026-12-10-coop-demon-design.md
// 纯规则逻辑：维护中央恶魔的目标命中数、双方剩余题量与能量。复用对战
// 引擎的题库、反馈阶段与错题收集；不触碰对战的扣血、回血和击倒逻辑。
//
// 计数口径：答对一次普攻记 1 击；双方各攒 1 枚能量自动合击，再记 1 击；
// 连对攒满战意后可由玩家主动「重击」，一次打 2 击。普攻先结算，若已达目标就
// 立即结束，不再扣能量、不再追加合击。
// =====================================================================

import { createDragon, dragonStep, type Dragon } from './dragon';
import { ChoiceDeck } from '../questions/choice-questions';
import { getTimeLimit } from './engine';
import { QuestionDeck } from '../questions/questions';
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
} from '../types';
import { other, PLAYERS } from '../types';

export const COOP_TARGET_HITS_DEFAULT = 9; // 默认目标：双方各答对 3 题
export const COOP_TARGET_HITS_MIN = 1;
/** 目标击数上限。恶魔会反击后失败条件变成「血尽倒地」，题量不再封顶，目标可以放得很长。 */
export const COOP_TARGET_HITS_MAX = 99;
/** 侧栏能量格数，纯显示用。 */
export const COOP_ENERGY_CELLS = 6;
export const COOP_DEMON_DAMAGE_DEFAULT = 250; // 恶魔反击伤害：默认 8 下打倒一人（2000 血）
export const COOP_ENRAGE_RATIO = 1 / 3; // 剩余击数 ≤ 目标的三分之一时进入狂暴
export const COOP_ENRAGE_MULTIPLIER = 1.5;
/** 恶魔主动偷袭：开局蓄力，狂暴加速（按基础反击伤害，不放大）。 */
export const COOP_AMBUSH_INTERVAL_MS = 6000;
export const COOP_ENRAGED_INTERVAL_MS = 4000;
/** 主动攻击「重击」：连对攒满 4 格战意，自己点按钮打 2 击。 */
export const COOP_RAGE_MAX = 4;
export const COOP_SMASH_HITS = 2;

/** 目标次数上限：固定 99，与题量无关（题量已不封顶）。 */
export function coopTargetHitsMax(): number {
  return COOP_TARGET_HITS_MAX;
}

/**
 * 统一校验：缺失、非数值、非整数回退默认 9；有效整数越界钳制到 1～99。
 * 旧存档里的 1～18 原样保留。第二个参数只为兼容旧调用点，已不再参与计算。
 */
export function normalizeCoopTargetHits(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.floor(value) !== value) {
    return COOP_TARGET_HITS_DEFAULT;
  }
  if (value < COOP_TARGET_HITS_MIN) return COOP_TARGET_HITS_MIN;
  if (value > COOP_TARGET_HITS_MAX) return COOP_TARGET_HITS_MAX;
  return value;
}

export type CoopPhase = PlayerPhase | 'done' | 'down';
export const FUSION_COST = 2;
export const FUSION_HITS = 2;
export type CoopHitKind = 'normal' | 'combo' | 'smash' | 'fusion';

export interface CoopPlayerState<Q extends BattleQuestion = BattleQuestion> {
  id: PlayerId;
  answered: number; // 已消耗题量（答对 + 答错 + 超时 + 跳过），题量不设上限
  correct: number;
  wrong: number;
  timeouts: number;
  streak: number; // 当前连对数，答错/超时归零
  maxCombo: number;
  energy: number; // 答对攒能量，多余保留到本局结束
  rage: number; // 战意：答对 +1 到 COOP_RAGE_MAX，答错/超时/跳过清零；满格可主动重击
  hp: number;
  maxHp: number;
  shields: number;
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
  targetHits: number; // 本局目标命中数，1..COOP_TARGET_HITS_MAX
  hitsLanded: number; // 已命中次数，始终 0..targetHits
  fusionCharge: number;
  hand: PlayerId | null;
  comboStrikes: number;
  smashStrikes: number; // 全队主动重击次数
  dragon?: Dragon;
  chestLeft?: number;
  ambushes: number; // 恶魔主动偷袭次数
  ambushAt: number; // 下一次偷袭的到点时刻（ms）；0 表示尚未进入偷袭阶段
  enraged: boolean; // 恶魔是否已进入狂暴（整局一次）
  players: Record<PlayerId, CoopPlayerState<Q>>;
  config: BattleConfig;
}

/**
 * 合作事件序列，UI 按顺序播放动画/音效。典型顺序：
 *  答对：correct → hit(普通) →（双方能量 ≥ 1 且尚未达标）hit(合击) →（达标）end
 *  答错：wrong/timeout/skip → demonAttack →（血尽）playerDown →（双方倒地）end(defeated)
 *  剩余击数进入目标三分之一：hit → enrage
 */
export type CoopEvent =
  | { type: 'assist'; player: PlayerId; target: PlayerId; amount: number; hpAfter: number }
  | { type: 'stage'; stage: number }
  | { type: 'heal'; player: PlayerId; amount: number; hpAfter: number }
  | { type: 'start' }
  | { type: 'question'; player: PlayerId; question: BattleQuestion }
  | { type: 'correct'; player: PlayerId; chosen: number; combo: number }
  | { type: 'wrong'; player: PlayerId; chosen: number; answerIndex: number }
  | { type: 'timeout'; player: PlayerId; answerIndex: number }
  | { type: 'skip'; player: PlayerId; answerIndex: number }
  | { type: 'smash'; player: PlayerId; hits: number; hitsLanded: number; targetHits: number; comboStrikes: number }
  | {
      type: 'hit';
      from: PlayerId;
      partner?: PlayerId;
      kind: CoopHitKind; // normal 普攻；combo 双方能量配对后的合击
      hitsLanded: number;
      targetHits: number;
      comboStrikes: number;
    }
  | { type: 'demonAttack'; target: PlayerId; damage: number; hpAfter: number; shielded: boolean; enraged: boolean }
  | { type: 'ambush'; target: PlayerId; damage: number; hpAfter: number; shielded: boolean }
  | { type: 'playerDown'; player: PlayerId }
  | { type: 'enrage'; remaining: number; targetHits: number; damage: number }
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
      smashStrikes: number;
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

function makeCoopPlayer<Q extends BattleQuestion>(id: PlayerId, config: BattleConfig): CoopPlayerState<Q> {
  return {
    id,
    answered: 0,
    correct: 0,
    wrong: 0,
    timeouts: 0,
    streak: 0,
    maxCombo: 0,
    energy: 0,
    rage: 0,
    hp: config.maxHp,
    maxHp: config.maxHp,
    shields: config.shields,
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

/** 恶魔反击伤害：0 或非法值表示恶魔不还手。 */
function demonDamage(config: BattleConfig): number {
  const raw = config.demonDamage;
  const value = typeof raw === 'number' && Number.isFinite(raw) ? raw : COOP_DEMON_DAMAGE_DEFAULT;
  return value > 0 ? Math.floor(value) : 0;
}

/**
 * 侧栏题号：作答阶段显示正在做的题序，反馈阶段保持刚答完的那一题，
 * 倒地与完成各有自己的文案。题量不再封顶，因此只显示序号、不显示分母。
 */
export function coopProgressLabel(p: { phase: CoopPhase; answered: number }): string {
  if (p.phase === 'down') return '倒地';
  if (p.phase === 'done') return '已完成';
  const shown = p.phase === 'feedback' ? p.answered : p.answered + 1;
  return `第 ${shown} 题`;
}

/** 战意是否已攒满、可以主动重击。倒地的人不能出手。 */
export function coopSmashReady(p: { rage: number; phase: CoopPhase }): boolean {
  return p.rage >= COOP_RAGE_MAX && p.phase !== 'down' && p.phase !== 'done';
}

/**
 * 「答对就能合击」提示可见性：本局进行中（含暂停）、自己没倒地、队友没倒地且已攒能量时显示。
 * 倒地队友的能量用不掉，不能拿来提示。
 */
export function coopComboHintVisible(
  status: CoopState['status'],
  self: { phase: CoopPhase },
  partner: { phase: CoopPhase; energy: number },
): boolean {
  const live = status === 'fighting' || status === 'paused';
  return live && self.phase !== 'down' && partner.phase !== 'down' && partner.energy >= 1;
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
  ) {
    const cfg = copyConfig(config);
    const solo = Boolean(cfg.solo);
    const dragon = cfg.dragon ? createDragon(cfg.dragon, solo) : undefined;
    this.state = {
      status: 'ready',
      outcome: null,
      startedAt: 0,
      endedAt: null,
      dragon,
      chestLeft: cfg.forest !== undefined && FOREST[cfg.forest]?.kind === 'chest'
        ? (solo ? SOLO_CHEST_LIMIT : CHEST_LIMIT)
        : undefined,
      targetHits: dragon?.target ?? normalizeCoopTargetHits(targetHits),
      hitsLanded: 0,
      fusionCharge: 0, hand: null,
      comboStrikes: 0,
      smashStrikes: 0,
      ambushes: 0,
      ambushAt: 0,
      enraged: false,
      players: {
        p1: makeCoopPlayer<Q>('p1', cfg),
        p2: makeCoopPlayer<Q>('p2', cfg),
      },
      config: cfg,
    };
  }

  private isSolo(): boolean {
    return Boolean(this.state.config.solo);
  }

  private activePlayers(): readonly PlayerId[] {
    return this.isSolo() ? ['p1'] : PLAYERS;
  }

  /** 开局：双人各发一题，单人只给 P1 发题。 */
  start(now: number): CoopEvent[] {
    this.lastNow = now;
    if (this.state.status !== 'ready') return [];
    this.state.status = 'fighting';
    this.state.startedAt = now;
    this.chargeAmbush(now);
    const events: CoopEvent[] = [{ type: 'start' }];
    events.push(this.dealQuestion('p1', now, undefined));
    if (this.isSolo()) {
      this.state.players.p2.phase = 'done';
    } else {
      events.push(this.dealQuestion('p2', now, questionKey(this.state.players.p1.question)));
    }
    return events;
  }

  /** 玩家作答。不在 answering 阶段、已暂停或已结束时返回 []（同题重复提交只会生效一次）。 */
  answer(player: PlayerId, optionIndex: number, now: number): CoopEvent[] {
    this.lastNow = now;
    if (this.state.status !== 'fighting') return [];
    if (this.isSolo() && player === 'p2') return [];
    const p = this.state.players[player];
    if (p.phase !== 'answering') return [];
    if (optionIndex < 0 || optionIndex > 3) return [];
    const q = p.question;
    if (!q) return [];

    const events: CoopEvent[] = [];
    if (optionIndex === q.answerIndex) this.onCorrect(player, optionIndex, now, events);
    else this.onMiss(player, 'wrong', optionIndex, events);
    // 作答后一律转入反馈阶段：提前达标、或恶魔反击把双方都打倒时保持终局状态。
    this.enterFeedback(player, now, this.state.config.feedbackMs, events);
    return events;
  }

  /** 作答后进入反馈：仅在仍在进行、且没有被恶魔打倒时生效。 */
  private enterFeedback(player: PlayerId, now: number, ms: number, events: CoopEvent[]): void {
    if (this.state.chestLeft !== undefined) {
      this.state.chestLeft--;
      if (this.state.chestLeft === 0 && this.state.status === 'fighting') this.finish('defeated', now, events);
    }
    if (this.state.status !== 'fighting') return;
    const p = this.state.players[player];
    if ((p.phase as CoopPhase) === 'down') return;
    p.phase = 'feedback';
    p.feedbackUntil = now + ms;
  }

  /** 首播完成时开放该题作答，忽略过期或重复回调。 */
  openQuestion(player: PlayerId, id: number, now: number): boolean {
    const p = this.state.players[player];
    if (this.state.status !== 'fighting' || p.phase !== 'listening' || p.question?.id !== id) return false;
    p.phase = 'answering';
    p.questionStartedAt = now;
    return true;
  }

  /** 跳过：记一次错过并招来恶魔反击，命中数与已攒能量维持当前值。 */
  skip(player: PlayerId, now: number): CoopEvent[] {
    this.lastNow = now;
    if (this.state.status !== 'fighting') return [];
    if (this.isSolo() && player === 'p2') return [];
    const p = this.state.players[player];
    if (p.phase !== 'answering' || !p.question) return [];
    const events: CoopEvent[] = [];
    this.onMiss(player, 'skip', -1, events);
    this.enterFeedback(player, now, 450, events);
    return events;
  }

  /**
   * 主动攻击「重击」：战意满格时由玩家自己点按钮发动，消耗全部战意打 2 击。
   * 只在自己答题阶段可用；不消耗题目、不进入反馈，打完继续答当前题。
   */
  smash(player: PlayerId, now: number): CoopEvent[] {
    this.lastNow = now;
    if (this.state.status !== 'fighting') return [];
    if (this.isSolo() && player === 'p2') return [];
    const p = this.state.players[player];
    if (this.state.dragon || p.phase !== 'answering' || !coopSmashReady(p)) return [];
    p.rage = 0;
    this.state.smashStrikes += 1;
    this.chargeAmbush(now); // 重击打断蓄力
    const events: CoopEvent[] = [];
    events.push({
      type: 'smash',
      player,
      hits: COOP_SMASH_HITS,
      hitsLanded: this.state.hitsLanded,
      targetHits: this.state.targetHits,
      comboStrikes: this.state.comboStrikes,
    });
    for (let i = 0; i < COOP_SMASH_HITS; i += 1) {
      this.registerHit(player, 'smash', events);
      if (this.state.hitsLanded >= this.state.targetHits) {
        this.finish('cleared', now, events);
        break;
      }
    }
    return events;
  }

  fusionReady(): boolean {
    const s = this.state;
    return !this.isSolo() && s.status === 'fighting' && !s.dragon && s.config.forest === undefined &&
      s.fusionCharge >= FUSION_COST && PLAYERS.every(id => s.players[id].phase !== 'down');
  }

  joinHands(side: PlayerId, now: number): CoopEvent[] {
    const s = this.state;
    if (!this.fusionReady() || s.hand === side) return [];
    if (!s.hand) {
      s.hand = side;
      return [];
    }
    this.lastNow = now;
    s.hand = null;
    s.fusionCharge = 0;
    const events: CoopEvent[] = [];
    for (let i = 0; i < FUSION_HITS && s.hitsLanded < s.targetHits; i++) {
      this.registerHit(side, 'fusion', events, other(side));
    }
    if (s.hitsLanded === s.targetHits) this.finish('cleared', now, events);
    return events;
  }

  /** 每帧调用：处理超时、feedback 结束后发下一题或标记完成。 */
  update(now: number): CoopEvent[] {
    if (this.state.status !== 'fighting') return [];
    this.lastNow = now;
    const events: CoopEvent[] = [];
    const active = this.activePlayers();
    for (let i = 0; i < active.length; i++) {
      if (this.state.status !== 'fighting') break;
      const pid = active[i];
      const p = this.state.players[pid];
      const limit = getTimeLimit(this.state.config, pid);
      if (p.phase === 'answering' && limit > 0 && now - p.questionStartedAt >= limit * 1000) {
        this.onMiss(pid, 'timeout', -1, events);
        this.enterFeedback(pid, now, this.state.config.feedbackMs, events);
      }
      if (this.state.status === 'fighting' && p.phase === 'feedback' && now >= p.feedbackUntil) {
        this.advance(pid, now, events);
      }
    }
    if (this.state.status === 'fighting') this.ambushDue(now, events);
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
    if (this.state.ambushAt > 0) this.state.ambushAt += d;
    this.state.status = 'fighting';
    return [{ type: 'resume' }];
  }

  summary(): CoopSummary {
    const ended = this.state.endedAt !== null
      ? this.state.endedAt
      : this.state.status === 'paused'
        ? this.pausedAt
        : this.lastNow;
    const durationMs = this.state.startedAt > 0 ? ended - this.state.startedAt - this.pausedTotal : 0;
    return {
      outcome: this.state.outcome ?? 'defeated',
      ...(this.state.dragon ? { dragon: {
        assists: this.state.dragon.assists, left: this.state.dragon.left, stage: this.state.dragon.stage,
      } } : {}),
      targetHits: this.state.targetHits,
      hitsLanded: this.state.hitsLanded,
      comboStrikes: this.state.comboStrikes,
      smashStrikes: this.state.smashStrikes,
      ambushes: this.state.ambushes,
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
      hpLeft: p.hp,
      maxHp: p.maxHp,
      down: p.phase === 'down',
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
    events.push({ type: 'correct', player, chosen, combo: p.streak });
    const dragon = this.state.dragon;
    if (dragon) {
      const solo = this.isSolo();
      const step = dragonStep(dragon, player, solo);
      if (step === 'assist') {
        const friend = this.state.players[other(player)];
        const amount = Math.min(friend.maxHp - friend.hp, dragon.support[player] ? 120 : 240);
        friend.hp += amount;
        this.chargeAmbush(now);
        events.push({ type: 'assist', player, target: friend.id, amount, hpAfter: friend.hp });
        return;
      }
      if (step === 'finish') {
        if (solo) {
          this.registerHit(player, 'smash', events);
        } else {
          this.state.comboStrikes++;
          this.registerHit(player, 'combo', events, other(player));
        }
        this.finish('cleared', now, events);
      } else {
        this.registerHit(player, 'normal', events);
        if (step === 'next') {
          if (dragon.stage === 2 && this.state.config.dragonHarmony) {
            for (const id of this.activePlayers()) {
              const ally = this.state.players[id];
              const amount = Math.min(ally.maxHp - ally.hp, 150);
              ally.hp += amount;
              if (amount) events.push({ type: 'heal', player: id, amount, hpAfter: ally.hp });
            }
          }
          events.push({ type: 'stage', stage: dragon.stage });
        }
      }
      return;
    }
    p.energy += 1;
    if (p.rage < COOP_RAGE_MAX) p.rage += 1;

    this.registerHit(player, 'normal', events);
    const level = this.state.config.forest;
    if (level !== undefined && FOREST[level]?.kind === 'chain' && p.streak % 3 === 0 &&
        this.state.hitsLanded < this.state.targetHits) {
      this.registerHit(player, 'normal', events);
    }
    if (this.state.hitsLanded >= this.state.targetHits) {
      this.finish('cleared', now, events);
      return;
    }
    if (this.isSolo()) return;

    // 倒地的人不再参与合击，但仍可以为队友攒能量（他答不了题，能量停在原地）。
    const partner = this.state.players[other(player)];
    if (p.energy >= 1 && partner.energy >= 1 && partner.phase !== 'down') {
      p.energy -= 1;
      partner.energy -= 1;
      this.state.comboStrikes += 1;
      if (level === undefined) this.state.fusionCharge = Math.min(FUSION_COST, this.state.fusionCharge + 1);
      this.registerHit(player, 'combo', events, partner.id);
      if (this.state.hitsLanded >= this.state.targetHits) {
        this.finish('cleared', now, events);
      }
    }
  }

  /** 唯一命中入口：推进累计值、检查狂暴阈值，并派发带来源、类型和当前计数的 hit 事件。 */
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
    if (this.state.chestLeft === undefined) this.checkEnrage(events);
  }

  /** 剩余击数进入目标三分之一时进入狂暴，整局只触发一次。 */
  private checkEnrage(events: CoopEvent[]): void {
    if (this.state.enraged) return;
    const remaining = this.state.targetHits - this.state.hitsLanded;
    if (remaining > Math.ceil(this.state.targetHits * COOP_ENRAGE_RATIO)) return;
    if (remaining <= 0) return; // 已达标，不再进入狂暴
    this.state.enraged = true;
    this.state.ambushAt = Math.min(this.state.ambushAt, this.lastNow + this.ambushInterval());
    events.push({
      type: 'enrage',
      remaining,
      targetHits: this.state.targetHits,
      damage: this.enragedDamage(),
    });
  }

  private enragedDamage(): number {
    const base = demonDamage(this.state.config);
    if (base <= 0) return 0;
    const raw = this.state.config.demonEnrageMultiplier;
    const multiplier = typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : COOP_ENRAGE_MULTIPLIER;
    return Math.floor(base * multiplier);
  }

  /**
   * 恶魔反击：答错、超时、跳过的唯一后果。
   * 护盾挡下致命一击留 1 血；血量归零则倒地，双方都倒地就结束本局（defeated）。
   */
  private demonStrike(player: PlayerId, now: number, events: CoopEvent[]): void {
    const damage = this.state.enraged ? this.enragedDamage() : demonDamage(this.state.config);
    this.damagePlayer(player, damage, now, events, 'demonAttack');
  }

  private ambushInterval(): number {
    const base = this.state.enraged ? COOP_ENRAGED_INTERVAL_MS : COOP_AMBUSH_INTERVAL_MS;
    return this.isSolo() ? Math.round(base * 1.5) : base;
  }

  private chargeAmbush(now: number): void {
    this.state.ambushAt = demonDamage(this.state.config) > 0 ? now + this.ambushInterval() : 0;
  }

  /**
   * 优先扑血量高的一侧，血量相同则左右轮流，避免集火把同一个人打穿。
   */
  private ambushDue(now: number, events: CoopEvent[]): void {
    if (this.state.ambushAt <= 0 || now < this.state.ambushAt) return;
    this.chargeAmbush(now);
    const damage = demonDamage(this.state.config);
    if (damage <= 0) return;
    const target = this.ambushTarget();
    if (!target) return;
    this.state.ambushes += 1;
    this.damagePlayer(target, damage, now, events, 'ambush');
  }

  private ambushTarget(): PlayerId | null {
    const live: PlayerId[] = [];
    const active = this.activePlayers();
    for (let i = 0; i < active.length; i += 1) {
      if (this.state.players[active[i]].phase !== 'down') live.push(active[i]);
    }
    if (live.length === 0) return null;
    if (live.length === 1) return live[0];
    const first = this.state.players[live[0]];
    const second = this.state.players[live[1]];
    if (first.hp === second.hp) return this.state.ambushes % 2 === 0 ? live[0] : live[1];
    return first.hp > second.hp ? live[0] : live[1];
  }

  /** 扣血唯一入口：护盾挡致命一击、归零倒地、双方倒地收局。 */
  private damagePlayer(
    player: PlayerId,
    damage: number,
    now: number,
    events: CoopEvent[],
    kind: 'demonAttack' | 'ambush',
  ): void {
    const p = this.state.players[player];
    if (p.phase === 'down' || damage <= 0) return;

    if (p.hp - damage <= 0 && p.shields > 0) {
      const actual = Math.max(0, p.hp - 1);
      p.hp = 1;
      p.shields -= 1;
      if (kind === 'ambush') {
        events.push({ type: 'ambush', target: player, damage: actual, hpAfter: 1, shielded: true });
      } else {
        events.push({
          type: 'demonAttack',
          target: player,
          damage: actual,
          hpAfter: 1,
          shielded: true,
          enraged: this.state.enraged,
        });
      }
      return;
    }

    const before = p.hp;
    p.hp = Math.max(0, p.hp - damage);
    if (kind === 'ambush') {
      events.push({ type: 'ambush', target: player, damage: before - p.hp, hpAfter: p.hp, shielded: false });
    } else {
      events.push({
        type: 'demonAttack',
        target: player,
        damage: before - p.hp,
        hpAfter: p.hp,
        shielded: false,
        enraged: this.state.enraged,
      });
    }
    if (p.hp > 0) return;

    p.phase = 'down';
    p.question = null;
    events.push({ type: 'playerDown', player });
    if (this.isSolo() || this.state.dragon || this.state.players[other(player)].phase === 'down') {
      this.finish('defeated', now, events);
    }
  }

  /** 答错/超时/跳过共用：记入复习清单，随后由恶魔反击扣血。 */
  private onMiss(
    player: PlayerId,
    kind: 'wrong' | 'timeout' | 'skip',
    chosen: number,
    events: CoopEvent[],
  ): void {
    const p = this.state.players[player];
    const q = p.question;
    p.answered += 1;
    p.streak = 0;
    p.rage = 0;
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
    const dragon = this.state.dragon;
    if (dragon) dragon.left--;
    this.demonStrike(player, this.lastNow, events);
    if (dragon && dragon.left < this.state.targetHits - this.state.hitsLanded) {
      this.finish('defeated', this.lastNow, events);
    }
  }

  /** feedback 结束：没倒地就一直续题；倒地的人不再接题。 */
  private advance(player: PlayerId, now: number, events: CoopEvent[]): void {
    const p = this.state.players[player];
    if (p.phase === 'down') return;
    const avoid = this.isSolo() ? questionKey(p.question) : questionKey(this.state.players[other(player)].question);
    events.push(this.dealQuestion(player, now, avoid));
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
      smashStrikes: this.state.smashStrikes,
    });
  }
}

export function createCoopBattle(
  words: WordEntry[],
  config: BattleConfig,
  rng: () => number = Math.random,
  targetHits: number = COOP_TARGET_HITS_DEFAULT,
  selectors: Partial<Record<PlayerId, ItemSelector>> = {},
): CoopEngine<Question> {
  const makeDeck = (player: PlayerId): CoopDeck<Question> => {
    const deck = new QuestionDeck(words, config.mode, rng, selectors[player]);
    return { next: (avoid, id) => deck.next(avoid, id), markMissed: question => deck.markMissed(question.word) };
  };
  return new CoopEngine({ p1: makeDeck('p1'), p2: makeDeck('p2') }, config, targetHits);
}

export function createCoopChoiceBattle(
  entries: readonly ChoiceEntry[],
  config: BattleConfig,
  rng: () => number = Math.random,
  targetHits: number = COOP_TARGET_HITS_DEFAULT,
  selectors: Partial<Record<PlayerId, ItemSelector>> = {},
): CoopEngine<ChoiceQuestion> {
  const snapshot = entries.map<ChoiceEntry>(entry => ({ ...entry, distractors: [...entry.distractors] }));
  return new CoopEngine(
    { p1: new ChoiceDeck(snapshot, rng, selectors.p1), p2: new ChoiceDeck(snapshot, rng, selectors.p2) },
    { ...config, mode: 'en2zh' },
    targetHits,
  );
}
