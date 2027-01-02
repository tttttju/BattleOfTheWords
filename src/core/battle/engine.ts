import { absorb, createTalent, GUARD_HP, GUARD_MS, loseCombo, strikeBonus } from './heroes';
import { effectiveTimeLimit } from './pacing';
import { QuestionDeck } from '../questions/questions';
import { ChoiceDeck } from '../questions/choice-questions';
import type {
  BattleConfig,
  BattleEvent,
  BattleQuestion,
  BattleState,
  BattleSummary,
  ChoiceEntry,
  ChoiceQuestion,
  HitTier,
  IBattleEngine,
  ItemSelector,
  PlayerId,
  PlayerState,
  PlayerSummary,
  Question,
  WordEntry,
} from '../types';
import { other, PLAYERS } from '../types';

function copyConfig(config: BattleConfig): BattleConfig {
  const byPlayer = config.timePerQuestionByPlayer;
  const copiedByPlayer: Partial<Record<PlayerId, number>> | undefined = byPlayer
    ? {
        ...(typeof byPlayer.p1 === 'number' ? { p1: byPlayer.p1 } : {}),
        ...(typeof byPlayer.p2 === 'number' ? { p2: byPlayer.p2 } : {}),
      }
    : undefined;
  return {
    ...(config.heroes ? { heroes: { ...config.heroes } } : {}),
    maxHp: config.maxHp,
    timePerQuestion: config.timePerQuestion,
    ...(copiedByPlayer && (copiedByPlayer.p1 !== undefined || copiedByPlayer.p2 !== undefined)
      ? { timePerQuestionByPlayer: copiedByPlayer }
      : {}),
    damageLadder: config.damageLadder.slice(),
    wrongHeal: config.wrongHeal,
    superCharge: config.superCharge,
    superDamage: config.superDamage,
    ...(typeof config.autoSuper === 'boolean' ? { autoSuper: config.autoSuper } : {}),
    shields: config.shields,
    feedbackMs: config.feedbackMs,
    mode: config.mode,
    ...(typeof config.victimChargeEvery === 'number' ? { victimChargeEvery: config.victimChargeEvery } : {}),
    ...(typeof config.redHpRatio === 'number' ? { redHpRatio: config.redHpRatio } : {}),
    ...(typeof config.redSuperDamage === 'number' ? { redSuperDamage: config.redSuperDamage } : {}),
    ...(typeof config.boostMultiplier === 'number' ? { boostMultiplier: config.boostMultiplier } : {}),
    ...(typeof config.boostQuestions === 'number' ? { boostQuestions: config.boostQuestions } : {}),
    ...(typeof config.suddenDeathSec === 'number' ? { suddenDeathSec: config.suddenDeathSec } : {}),
    ...(typeof config.suddenMultiplier === 'number' ? { suddenMultiplier: config.suddenMultiplier } : {}),
  };
}

/** 受击攒气的间隔；缺省或非法值表示关闭（保持老行为）。 */
function victimChargeEvery(config: BattleConfig): number {
  const every = config.victimChargeEvery;
  return typeof every === 'number' && Number.isFinite(every) && every > 0 ? Math.floor(every) : 0;
}

/** 红血阈值；缺省或非法值表示关闭红血增强。 */
function redHpRatio(config: BattleConfig): number {
  const ratio = config.redHpRatio;
  return typeof ratio === 'number' && Number.isFinite(ratio) && ratio > 0 ? ratio : 0;
}

/** 强化倍率；≤1 视为关闭。 */
function boostMultiplier(config: BattleConfig): number {
  const m = config.boostMultiplier;
  return typeof m === 'number' && Number.isFinite(m) && m > 1 ? m : 1;
}

/** 决胜时刻的起点（秒）；缺省或非法值表示关闭。 */
function suddenDeathSec(config: BattleConfig): number {
  const sec = config.suddenDeathSec;
  return typeof sec === 'number' && Number.isFinite(sec) && sec > 0 ? sec : 0;
}

/** 决胜时刻的伤害倍率；缺省按 2 倍，≤1 视为关闭。 */
function suddenMultiplier(config: BattleConfig): number {
  const m = config.suddenMultiplier;
  return typeof m === 'number' && Number.isFinite(m) ? m : 2;
}

/** 经典规则下能量满即自动放大招；进阶规则的三选一仍由玩家手动决定。 */
export function autoSuperEnabled(config: BattleConfig): boolean {
  return config.autoSuper !== false && !config.heroes;
}

export function getTimeLimit(
  config: BattleConfig,
  player: PlayerId,
  question?: BattleQuestion | null,
): number {
  const byPlayer = config.timePerQuestionByPlayer;
  const base =
    byPlayer && typeof byPlayer[player] === 'number' && byPlayer[player]! >= 0
      ? byPlayer[player]!
      : config.timePerQuestion;
  return effectiveTimeLimit(base, question);
}

function makePlayer<Q extends BattleQuestion>(id: PlayerId, config: BattleConfig): PlayerState<Q> {
  return {
    id,
    hp: config.maxHp,
    maxHp: config.maxHp,
    combo: 0,
    maxCombo: 0,
    charge: 0,
    superReady: false,
    hitsTaken: 0,
    redSuperUsed: false,
    ...(config.heroes ? { talent: createTalent(config.heroes[id]) } : {}),
    boostLeft: 0,
    shields: config.shields,
    correct: 0,
    wrong: 0,
    timeouts: 0,
    damageDealt: 0,
    phase: 'answering',
    question: null,
    questionStartedAt: 0,
    feedbackUntil: 0,
    missedWords: [],
  };
}

function noteMissed(p: PlayerState, word: WordEntry): void {
  const key = word.en.toLowerCase();
  for (let i = 0; i < p.missedWords.length; i++) {
    if (p.missedWords[i].en.toLowerCase() === key) return;
  }
  p.missedWords.push({ en: word.en, zh: word.zh });
}

interface BattleDeck<Q extends BattleQuestion> {
  next(avoid: string | undefined, id: number): Q;
  markMissed(question: Q): void;
}

function questionKey(question: BattleQuestion | null): string | undefined {
  if (!question) return undefined;
  return question.mode === 'choice' ? question.entry.id : question.word.en;
}

export const SKIP_COST = 40;

class BattleEngine<Q extends BattleQuestion> implements IBattleEngine<Q> {
  readonly state: BattleState<Q>;
  private qid = 1;
  private lastNow = 0;
  private pausedAt = 0;
  private pausedTotal = 0;
  private suddenDone = false;

  constructor(private readonly decks: Record<PlayerId, BattleDeck<Q>>, config: BattleConfig) {
    const cfg = copyConfig(config);
    this.state = {
      status: 'ready',
      startedAt: 0,
      endedAt: null,
      winner: null,
      players: {
        p1: makePlayer('p1', cfg),
        p2: makePlayer('p2', cfg),
      },
      config: cfg,
    };
  }

  start(now: number): BattleEvent[] {
    this.lastNow = now;
    if (this.state.status !== 'ready') return [];
    this.state.status = 'fighting';
    this.state.startedAt = now;
    const events: BattleEvent[] = [{ type: 'start' }];
    events.push(this.dealQuestion('p1', now, undefined));
    events.push(this.dealQuestion('p2', now, questionKey(this.state.players.p1.question)));
    return events;
  }

  skip(player: PlayerId, now: number): BattleEvent[] {
    const p = this.state.players[player];
    if (this.state.status !== 'fighting' || p.phase !== 'answering' || !p.question) return [];
    this.lastNow = now;
    this.recordMiss(p, p.question);
    p.wrong += 1;
    p.hp = Math.max(0, p.hp - SKIP_COST);
    const events: BattleEvent[] = [];
    loseCombo(p, events);
    if (p.hp === 0) this.applyKo(other(player), now, events);
    else {
      p.phase = 'feedback';
      p.feedbackUntil = now + 450;
    }
    return events;
  }

  answer(player: PlayerId, optionIndex: number, now: number): BattleEvent[] {
    this.lastNow = now;
    if (this.state.status !== 'fighting') return [];
    const p = this.state.players[player];
    if (p.phase !== 'answering') return [];
    if (optionIndex < 0 || optionIndex > 3) return [];
    const q = p.question;
    if (!q) return [];

    const events: BattleEvent[] = [];
    if (optionIndex === q.answerIndex) {
      this.onCorrect(player, optionIndex, now, events);
    } else {
      this.onWrong(player, optionIndex, now, events);
    }
    p.phase = 'feedback';
    p.feedbackUntil = now + this.state.config.feedbackMs;
    return events;
  }

  openQuestion(player: PlayerId, id: number, now: number): boolean {
    const p = this.state.players[player];
    if (this.state.status !== 'fighting' || p.phase !== 'listening' || p.question?.id !== id) return false;
    p.phase = 'answering';
    p.questionStartedAt = now;
    return true;
  }

  releaseSuper(player: PlayerId, now: number): BattleEvent[] {
    this.lastNow = now;
    if (this.state.status !== 'fighting') return [];
    const p = this.state.players[player];
    if (!p.superReady) return [];
    const cfg = this.state.config;
    const foe = this.state.players[other(player)];
    // 红血超必杀：血量 ≤ 满血 × 阈值时伤害更高，每人每局一次。
    const ratio = redHpRatio(cfg);
    const enhanced = !p.redSuperUsed && ratio > 0 && p.maxHp > 0 && p.hp <= p.maxHp * ratio;
    if (enhanced) p.redSuperUsed = true;
    const base = enhanced ? (cfg.redSuperDamage ?? cfg.superDamage) : cfg.superDamage;
    this.spend(p);
    const events: BattleEvent[] = [];
    const before = foe.hp;
    const bonus = p.talent?.hero === 'chime' ? 50 : 0;
    if (bonus) events.push({ type: 'talent', player, label: '大招 +50' });
    foe.hp = Math.max(0, foe.hp - absorb(foe, base + bonus, now, events, p));
    const actual = before - foe.hp;
    p.damageDealt += actual;
    events.push(
      { type: 'super', from: player, to: foe.id, damage: actual, hpAfter: foe.hp, enhanced },
    );
    this.noteVictimHit(foe, events);
    if (foe.hp <= 0) this.applyKo(player, now, events);
    return events;
  }

  private spend(p: PlayerState) {
    p.charge = Math.min(p.talent?.reserve ?? 0, this.state.config.superCharge - 1);
    if (p.talent) p.talent.reserve = 0;
    p.superReady = false;
  }

  releaseGuard(player: PlayerId, now: number): BattleEvent[] {
    const p = this.state.players[player];
    if (this.state.status !== 'fighting' || !p.superReady || !p.talent) return [];
    this.lastNow = now;
    this.spend(p);
    p.talent.barrier = GUARD_HP;
    p.talent.until = now + GUARD_MS;
    return [
      { type: 'charge', player, charge: p.charge, ready: false },
      { type: 'talent', player, label: '护罩 +' + GUARD_HP },
    ];
  }

  releaseBoost(player: PlayerId, now: number): BattleEvent[] {
    this.lastNow = now;
    if (this.state.status !== 'fighting') return [];
    const p = this.state.players[player];
    if (!p.superReady) return [];
    const cfg = this.state.config;
    const multiplier = boostMultiplier(cfg);
    const questions = typeof cfg.boostQuestions === 'number' && cfg.boostQuestions > 0
      ? Math.floor(cfg.boostQuestions)
      : 0;
    if (multiplier <= 1 || questions <= 0) return [];
    this.spend(p);
    p.boostLeft = questions;
    if (p.talent) return [
      { type: 'charge', player, charge: p.charge, ready: false },
      { type: 'boost', player, questionsLeft: questions, multiplier },
    ];
    return [{ type: 'boost', player, questionsLeft: p.boostLeft, multiplier }];
  }

  update(now: number): BattleEvent[] {
    if (this.state.status !== 'fighting') return [];
    this.lastNow = now;
    const events: BattleEvent[] = [];
    this.armSuddenDeath(now, events);
    if (autoSuperEnabled(this.state.config)) {
      for (let i = 0; i < PLAYERS.length; i++) {
        if (this.state.status !== 'fighting') break;
        const pid = PLAYERS[i];
        if (this.state.players[pid].superReady) events.push(...this.releaseSuper(pid, now));
      }
    }
    for (let i = 0; i < PLAYERS.length; i++) {
      if (this.state.status !== 'fighting') break;
      const pid = PLAYERS[i];
      const p = this.state.players[pid];
      const limit = getTimeLimit(this.state.config, pid, p.question);
      if (
        p.phase === 'answering' &&
        limit > 0 &&
        now - p.questionStartedAt >= limit * 1000
      ) {
        this.onTimeout(pid, now, events);
      }
      if (p.phase === 'feedback' && now >= p.feedbackUntil) {
        const foe = this.state.players[other(pid)];
        events.push(this.dealQuestion(pid, now, questionKey(foe.question)));
      }
    }
    return events;
  }

  /** 决胜时刻：净用时到点后一次性翻倍伤害并关闭答错回血，每局只触发一次。 */
  private armSuddenDeath(now: number, events: BattleEvent[]): boolean {
    if (this.suddenDone) return false;
    const sec = suddenDeathSec(this.state.config);
    if (sec <= 0) return false;
    const elapsed = now - this.state.startedAt - this.pausedTotal;
    if (elapsed < sec * 1000) return false;
    const multiplier = suddenMultiplier(this.state.config);
    if (multiplier <= 1) return false;
    this.suddenDone = true;
    const cfg = this.state.config;
    cfg.damageLadder = cfg.damageLadder.map(v => Math.round(v * multiplier));
    cfg.superDamage = Math.round(cfg.superDamage * multiplier);
    if (typeof cfg.redSuperDamage === 'number') cfg.redSuperDamage = Math.round(cfg.redSuperDamage * multiplier);
    // 决胜阶段不再让答错的一方给对手回血，避免互相拖长。
    cfg.wrongHeal = 0;
    events.push({ type: 'sudden', seconds: sec, multiplier });
    return true;
  }

  pause(now: number): BattleEvent[] {
    this.lastNow = now;
    if (this.state.status !== 'fighting') return [];
    this.state.status = 'paused';
    this.pausedAt = now;
    return [{ type: 'pause' }];
  }

  resume(now: number): BattleEvent[] {
    this.lastNow = now;
    if (this.state.status !== 'paused') return [];
    const d = now - this.pausedAt;
    this.pausedTotal += d;
    for (let i = 0; i < PLAYERS.length; i++) {
      const p = this.state.players[PLAYERS[i]];
      p.questionStartedAt += d;
      p.feedbackUntil += d;
      if (p.talent && p.talent.until > this.pausedAt) p.talent.until += d;
    }
    this.state.status = 'fighting';
    return [{ type: 'resume' }];
  }

  summary(): BattleSummary {
    const ended = this.state.endedAt !== null
      ? this.state.endedAt
      : this.state.status === 'paused'
        ? this.pausedAt
        : this.lastNow;
    const durationMs = this.state.startedAt > 0 ? ended - this.state.startedAt - this.pausedTotal : 0;
    return {
      winner: this.state.winner,
      durationMs: durationMs < 0 ? 0 : durationMs,
      players: {
        p1: this.summarize(this.state.players.p1),
        p2: this.summarize(this.state.players.p2),
      },
    };
  }

  private summarize(p: PlayerState): PlayerSummary {
    const answered = p.correct + p.wrong + p.timeouts;
    const missed: WordEntry[] = [];
    for (let i = 0; i < p.missedWords.length; i++) {
      missed.push({ en: p.missedWords[i].en, zh: p.missedWords[i].zh });
    }
    return {
      correct: p.correct,
      wrong: p.wrong,
      timeouts: p.timeouts,
      answered,
      accuracy: answered === 0 ? 0 : p.correct / answered,
      maxCombo: p.maxCombo,
      damageDealt: p.damageDealt,
      hpLeft: p.hp,
      missedWords: missed,
      ...(p.missedChoices ? { missedChoices: p.missedChoices.slice() } : {}),
    };
  }

  private dealQuestion(player: PlayerId, now: number, avoid: string | undefined): BattleEvent {
    const p = this.state.players[player];
    const q = this.decks[player].next(avoid, this.qid);
    this.qid += 1;
    p.question = q;
    p.phase = this.state.config.mode === 'listen' ? 'listening' : 'answering';
    p.questionStartedAt = now;
    return { type: 'question', player, question: q };
  }

  private onCorrect(player: PlayerId, chosen: number, now: number, events: BattleEvent[]): void {
    const p = this.state.players[player];
    const foe = this.state.players[other(player)];
    p.combo += 1;
    if (p.combo > p.maxCombo) p.maxCombo = p.combo;
    p.correct += 1;
    const cfg = this.state.config;
    const ladder = cfg.damageLadder;
    const idx = Math.min(p.combo, ladder.length) - 1;
    let damage = ladder[idx < 0 ? 0 : idx];
    const tier = Math.min(p.combo, 3) as HitTier;
    events.push({ type: 'correct', player, chosen, combo: p.combo, tier });
    // 强化期间答对：普攻放大，并且不攒珠；用完最后一次后恢复原伤害。
    const multiplier = boostMultiplier(cfg);
    const boosted = p.boostLeft > 0 && multiplier > 1;
    const bonus = strikeBonus(p, damage, boosted, events);
    if (boosted) {
      damage = Math.floor(damage * multiplier);
      p.boostLeft -= 1;
      events.push({ type: 'boost', player, questionsLeft: p.boostLeft, multiplier });
    }
    this.applyAttack(player, foe, absorb(foe, damage + bonus.damage, now, events, p), tier, events);
    if (!boosted) {
      p.charge = Math.min(p.charge + 1 + bonus.charge, cfg.superCharge);
      if (p.charge >= cfg.superCharge) p.superReady = true;
      events.push({ type: 'charge', player, charge: p.charge, ready: p.superReady });
    }
    if (foe.hp <= 0) this.applyKo(player, now, events);
  }

  /** 受击攒气：受击方累计受击次数，每达到间隔就给一颗珠（已满气不再重复给事件）。 */
  private noteVictimHit(foe: PlayerState, events: BattleEvent[]): void {
    foe.hitsTaken += 1;
    const every = victimChargeEvery(this.state.config);
    if (every <= 0) return;
    if (foe.hitsTaken % every !== 0) return;
    if (foe.superReady) {
      if (foe.talent?.hero === 'nova' && foe.talent.reserve < 2) {
        foe.talent.reserve++;
        events.push({ type: 'talent', player: foe.id, label: '多存能量 +' + foe.talent.reserve });
      }
      return;
    }
    foe.charge = Math.min(foe.charge + 1, this.state.config.superCharge);
    if (foe.charge >= this.state.config.superCharge) foe.superReady = true;
    events.push({ type: 'charge', player: foe.id, charge: foe.charge, ready: foe.superReady });
  }

  private applyAttack(
    from: PlayerId,
    foe: PlayerState,
    damage: number,
    tier: HitTier,
    events: BattleEvent[],
  ): void {
    const attacker = this.state.players[from];
    if (foe.hp - damage <= 0 && foe.shields > 0) {
      const actual = foe.hp - 1;
      foe.hp = 1;
      foe.shields -= 1;
      if (foe.talent?.hero === 'dune') foe.talent.counter = true;
      attacker.damageDealt += actual;
      events.push({ type: 'attack', from, to: foe.id, damage: actual, tier, hpAfter: 1 });
      events.push({
        type: 'guard',
        player: foe.id,
        from,
        hpAfter: 1,
        shieldsLeft: foe.shields,
      });
      // 护盾挡下的致命一击同样算一次受击。
      this.noteVictimHit(foe, events);
      return;
    }
    const before = foe.hp;
    foe.hp = Math.max(0, foe.hp - damage);
    const actual = before - foe.hp;
    attacker.damageDealt += actual;
    events.push({ type: 'attack', from, to: foe.id, damage: actual, tier, hpAfter: foe.hp });
    this.noteVictimHit(foe, events);
  }

  private onWrong(player: PlayerId, chosen: number, _now: number, events: BattleEvent[]): void {
    const p = this.state.players[player];
    const q = p.question!;
    loseCombo(p, events);
    p.wrong += 1;
    this.recordMiss(p, q);
    events.push({ type: 'wrong', player, chosen, answerIndex: q.answerIndex });
    this.healOpponent(player, events);
  }

  private onTimeout(player: PlayerId, now: number, events: BattleEvent[]): void {
    const p = this.state.players[player];
    const q = p.question;
    loseCombo(p, events);
    p.timeouts += 1;
    if (q) this.recordMiss(p, q);
    events.push({ type: 'timeout', player, answerIndex: q ? q.answerIndex : 0 });
    this.healOpponent(player, events);
    p.phase = 'feedback';
    p.feedbackUntil = now + this.state.config.feedbackMs;
  }

  private recordMiss(player: PlayerState<Q>, question: Q): void {
    if (question.mode === 'choice') {
      const missed = player.missedChoices || (player.missedChoices = []);
      if (!missed.some(entry => entry.id === question.entry.id)) missed.push(question.entry);
    } else {
      noteMissed(player, question.word);
    }
    this.decks[player.id].markMissed(question);
  }

  private healOpponent(player: PlayerId, events: BattleEvent[]): void {
    const foe = this.state.players[other(player)];
    const amount = Math.min(this.state.config.wrongHeal, foe.maxHp - foe.hp);
    if (amount > 0) {
      foe.hp += amount;
      events.push({ type: 'heal', player: foe.id, amount, hpAfter: foe.hp });
    }
  }

  private applyKo(winner: PlayerId, now: number, events: BattleEvent[]): void {
    if (this.state.status === 'ko') return;
    this.state.status = 'ko';
    this.state.endedAt = now;
    this.state.winner = winner;
    events.push({ type: 'ko', winner, loser: other(winner) });
  }
}

export function createBattle(
  words: WordEntry[],
  config: BattleConfig,
  rng: () => number = Math.random,
  selectors: Partial<Record<PlayerId, ItemSelector>> = {},
  optionWords: WordEntry[] = [],
): BattleEngine<Question> {
  const makeDeck = (player: PlayerId): BattleDeck<Question> => {
    const deck = new QuestionDeck(words, config.mode, rng, selectors[player], optionWords);
    return { next: (avoid, id) => deck.next(avoid, id), markMissed: question => deck.markMissed(question.word) };
  };
  return new BattleEngine({ p1: makeDeck('p1'), p2: makeDeck('p2') }, config);
}

export function createChoiceBattle(
  entries: readonly ChoiceEntry[],
  config: BattleConfig,
  rng: () => number = Math.random,
  selectors: Partial<Record<PlayerId, ItemSelector>> = {},
  preferredDifficulty?: import('../types').ChoiceDifficulty,
): BattleEngine<ChoiceQuestion> {
  const snapshot = entries.map<ChoiceEntry>(entry => ({ ...entry, distractors: [...entry.distractors] }));
  return new BattleEngine(
    {
      p1: new ChoiceDeck(snapshot, rng, selectors.p1, preferredDifficulty),
      p2: new ChoiceDeck(snapshot, rng, selectors.p2, preferredDifficulty),
    },
    { ...config, mode: 'en2zh' },
  );
}
