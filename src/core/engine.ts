import { QuestionDeck } from './questions';
import { ChoiceDeck } from './choice-questions';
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
} from './types';
import { other, PLAYERS } from './types';

function copyConfig(config: BattleConfig): BattleConfig {
  const byPlayer = config.timePerQuestionByPlayer;
  const copiedByPlayer: Partial<Record<PlayerId, number>> | undefined = byPlayer
    ? {
        ...(typeof byPlayer.p1 === 'number' ? { p1: byPlayer.p1 } : {}),
        ...(typeof byPlayer.p2 === 'number' ? { p2: byPlayer.p2 } : {}),
      }
    : undefined;
  return {
    maxHp: config.maxHp,
    timePerQuestion: config.timePerQuestion,
    ...(copiedByPlayer && (copiedByPlayer.p1 !== undefined || copiedByPlayer.p2 !== undefined)
      ? { timePerQuestionByPlayer: copiedByPlayer }
      : {}),
    damageLadder: config.damageLadder.slice(),
    wrongHeal: config.wrongHeal,
    superCharge: config.superCharge,
    superDamage: config.superDamage,
    shields: config.shields,
    feedbackMs: config.feedbackMs,
    mode: config.mode,
  };
}

export function getTimeLimit(config: BattleConfig, player: PlayerId): number {
  const byPlayer = config.timePerQuestionByPlayer;
  if (byPlayer && typeof byPlayer[player] === 'number' && byPlayer[player]! >= 0) {
    return byPlayer[player]!;
  }
  return config.timePerQuestion;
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
    p.combo = 0;
    p.hp = Math.max(0, p.hp - SKIP_COST);
    const events: BattleEvent[] = [];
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
    const foe = this.state.players[other(player)];
    p.charge = 0;
    p.superReady = false;
    const before = foe.hp;
    foe.hp = Math.max(0, foe.hp - this.state.config.superDamage);
    const actual = before - foe.hp;
    p.damageDealt += actual;
    const events: BattleEvent[] = [
      { type: 'super', from: player, to: foe.id, damage: actual, hpAfter: foe.hp },
    ];
    if (foe.hp <= 0) this.applyKo(player, now, events);
    return events;
  }

  update(now: number): BattleEvent[] {
    this.lastNow = now;
    if (this.state.status !== 'fighting') return [];
    const events: BattleEvent[] = [];
    for (let i = 0; i < PLAYERS.length; i++) {
      if (this.state.status !== 'fighting') break;
      const pid = PLAYERS[i];
      const p = this.state.players[pid];
      const limit = getTimeLimit(this.state.config, pid);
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
    }
    this.state.status = 'fighting';
    return [{ type: 'resume' }];
  }

  summary(): BattleSummary {
    const ended = this.state.endedAt !== null ? this.state.endedAt : this.lastNow;
    const durationMs = ended - this.state.startedAt - this.pausedTotal;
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
    const ladder = this.state.config.damageLadder;
    const idx = Math.min(p.combo, ladder.length) - 1;
    const damage = ladder[idx < 0 ? 0 : idx];
    const tier = Math.min(p.combo, 3) as HitTier;
    events.push({ type: 'correct', player, chosen, combo: p.combo, tier });
    this.applyAttack(player, foe, damage, tier, events);
    p.charge = Math.min(p.charge + 1, this.state.config.superCharge);
    if (p.charge >= this.state.config.superCharge) p.superReady = true;
    events.push({ type: 'charge', player, charge: p.charge, ready: p.superReady });
    if (foe.hp <= 0) this.applyKo(player, now, events);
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
      attacker.damageDealt += actual;
      events.push({ type: 'attack', from, to: foe.id, damage: actual, tier, hpAfter: 1 });
      events.push({
        type: 'guard',
        player: foe.id,
        from,
        hpAfter: 1,
        shieldsLeft: foe.shields,
      });
      return;
    }
    const before = foe.hp;
    foe.hp = Math.max(0, foe.hp - damage);
    const actual = before - foe.hp;
    attacker.damageDealt += actual;
    events.push({ type: 'attack', from, to: foe.id, damage: actual, tier, hpAfter: foe.hp });
  }

  private onWrong(player: PlayerId, chosen: number, _now: number, events: BattleEvent[]): void {
    const p = this.state.players[player];
    const q = p.question!;
    p.combo = 0;
    p.wrong += 1;
    this.recordMiss(p, q);
    events.push({ type: 'wrong', player, chosen, answerIndex: q.answerIndex });
    this.healOpponent(player, events);
  }

  private onTimeout(player: PlayerId, now: number, events: BattleEvent[]): void {
    const p = this.state.players[player];
    const q = p.question;
    p.combo = 0;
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
): BattleEngine<ChoiceQuestion> {
  const snapshot = entries.map<ChoiceEntry>(entry => ({ ...entry, distractors: [...entry.distractors] }));
  return new BattleEngine(
    {
      p1: new ChoiceDeck(snapshot, rng, selectors.p1),
      p2: new ChoiceDeck(snapshot, rng, selectors.p2),
    },
    { ...config, mode: 'en2zh' },
  );
}
