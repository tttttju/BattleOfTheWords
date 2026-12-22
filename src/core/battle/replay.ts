// N09：战斗确定性回放（M4）——固定种子 + 虚拟时钟 + 舞台事件日志，覆盖经典/进阶/觉醒/合作反击与中途 3D→2D 回退。
import { createCoopBattle, type CoopEvent } from './coop';
import { createBattle } from './engine';
import { hashString } from '../analytics/install';
import { mulberry32 } from '../rng';
import type {
  BattleConfig,
  BattleEvent,
  BattleSummary,
  CoopSummary,
  PlayerId,
  WordEntry,
} from '../types';

export type DuelReplayAction =
  | { atMs: number; type: 'answer'; player: PlayerId; correct: boolean; optionIndex?: number }
  | { atMs: number; type: 'super' | 'guard' | 'boost' | 'skip'; player: PlayerId }
  | { atMs: number; type: 'tick' }
  | { atMs: number; type: 'fallback2d'; reason: string };

export type CoopReplayAction =
  | { atMs: number; type: 'answer'; player: PlayerId; correct: boolean; optionIndex?: number }
  | { atMs: number; type: 'smash' | 'joinHands' | 'skip'; player: PlayerId }
  | { atMs: number; type: 'tick' }
  | { atMs: number; type: 'fallback2d'; reason: string };

export interface DuelReplaySpec {
  seed: number;
  words: readonly WordEntry[];
  config: BattleConfig;
  initialRender?: '2d' | '3d';
  actions: readonly DuelReplayAction[];
}

export interface CoopReplaySpec {
  seed: number;
  words: readonly WordEntry[];
  config: BattleConfig;
  solo?: boolean;
  targetHits?: number;
  initialRender?: '2d' | '3d';
  actions: readonly CoopReplayAction[];
}

export interface StageLogEntry {
  atMs: number;
  backend: '2d' | '3d';
  kind: string;
}

export interface DuelReplayResult {
  summary: BattleSummary;
  events: BattleEvent[];
  stageLog: StageLogEntry[];
  renderTransitions: Array<{ atMs: number; from: '2d' | '3d'; to: '2d' | '3d'; reason: string }>;
  /** 纯战斗状态与关键事件哈希（与渲染后端无关，用于校验 3D→2D 回退不改变战斗结果） */
  battleHash: string;
}

export interface CoopReplayResult {
  summary: CoopSummary;
  events: CoopEvent[];
  stageLog: StageLogEntry[];
  renderTransitions: Array<{ atMs: number; from: '2d' | '3d'; to: '2d' | '3d'; reason: string }>;
  battleHash: string;
}

function summarizeBattleEvents(events: readonly BattleEvent[]): unknown[] {
  return events.map((ev) => {
    if (ev.type === 'question') {
      return { type: ev.type, player: ev.player, id: ev.question.id, prompt: ev.question.prompt };
    }
    return ev;
  });
}

function summarizeCoopEvents(events: readonly CoopEvent[]): unknown[] {
  return events.map((ev) => {
    if (ev.type === 'question') {
      return { type: ev.type, player: ev.player, id: ev.question.id, prompt: ev.question.prompt };
    }
    return ev;
  });
}

export function runDuelReplay(spec: DuelReplaySpec): DuelReplayResult {
  const rng = mulberry32(spec.seed);
  const engine = createBattle(spec.words.slice(), spec.config, rng);
  const baseMs = 1000;
  let backend: '2d' | '3d' = spec.initialRender ?? '2d';
  const allEvents: BattleEvent[] = [];
  const stageLog: StageLogEntry[] = [];
  const renderTransitions: DuelReplayResult['renderTransitions'] = [];

  const pushEvents = (atMs: number, evs: BattleEvent[]) => {
    for (let i = 0; i < evs.length; i++) {
      const ev = evs[i];
      allEvents.push(ev);
      if (
        ev.type === 'attack' ||
        ev.type === 'super' ||
        ev.type === 'guard' ||
        ev.type === 'boost' ||
        ev.type === 'ko'
      ) {
        stageLog.push({ atMs, backend, kind: ev.type });
      }
    }
  };

  pushEvents(0, engine.start(baseMs));

  const sorted = spec.actions.slice().sort((a, b) => a.atMs - b.atMs);
  for (let i = 0; i < sorted.length; i++) {
    const act = sorted[i];
    const now = baseMs + act.atMs;
    if (act.type === 'fallback2d') {
      if (backend !== '2d') {
        renderTransitions.push({ atMs: act.atMs, from: backend, to: '2d', reason: act.reason });
        backend = '2d';
        stageLog.push({ atMs: act.atMs, backend, kind: 'fallback2d' });
      }
      continue;
    }
    if (act.type === 'tick') {
      pushEvents(act.atMs, engine.update(now));
      continue;
    }
    pushEvents(act.atMs, engine.update(now));
    if (engine.state.endedAt !== null) break;
    if (act.type === 'answer') {
      const q = engine.state.players[act.player].question;
      if (!q) continue;
      const opt =
        act.optionIndex !== undefined
          ? act.optionIndex
          : act.correct
            ? q.answerIndex
            : (q.answerIndex + 1) % q.options.length;
      pushEvents(act.atMs, engine.answer(act.player, opt, now));
    } else if (act.type === 'super') {
      pushEvents(act.atMs, engine.releaseSuper(act.player, now));
    } else if (act.type === 'guard') {
      pushEvents(act.atMs, engine.releaseGuard(act.player, now));
    } else if (act.type === 'boost') {
      pushEvents(act.atMs, engine.releaseBoost(act.player, now));
    } else if (act.type === 'skip') {
      pushEvents(act.atMs, engine.skip(act.player, now));
    }
  }

  const summary = engine.summary();
  const battleHash = hashString(
    JSON.stringify({
      summary,
      events: summarizeBattleEvents(allEvents),
    }),
  );

  return {
    summary,
    events: allEvents,
    stageLog,
    renderTransitions,
    battleHash,
  };
}

export function runCoopReplay(spec: CoopReplaySpec): CoopReplayResult {
  const rng = mulberry32(spec.seed);
  const engine = createCoopBattle(spec.words.slice(), spec.config, rng, spec.targetHits);
  const baseMs = 1000;
  let backend: '2d' | '3d' = spec.initialRender ?? '2d';
  const allEvents: CoopEvent[] = [];
  const stageLog: StageLogEntry[] = [];
  const renderTransitions: CoopReplayResult['renderTransitions'] = [];

  const pushEvents = (atMs: number, evs: CoopEvent[]) => {
    for (let i = 0; i < evs.length; i++) {
      const ev = evs[i];
      allEvents.push(ev);
      if (
        ev.type === 'hit' ||
        ev.type === 'smash' ||
        ev.type === 'demonAttack' ||
        ev.type === 'ambush' ||
        ev.type === 'enrage' ||
        ev.type === 'assist' ||
        ev.type === 'end'
      ) {
        stageLog.push({ atMs, backend, kind: ev.type });
      }
    }
  };

  pushEvents(0, engine.start(baseMs));

  const sorted = spec.actions.slice().sort((a, b) => a.atMs - b.atMs);
  for (let i = 0; i < sorted.length; i++) {
    const act = sorted[i];
    const now = baseMs + act.atMs;
    if (act.type === 'fallback2d') {
      if (backend !== '2d') {
        renderTransitions.push({ atMs: act.atMs, from: backend, to: '2d', reason: act.reason });
        backend = '2d';
        stageLog.push({ atMs: act.atMs, backend, kind: 'fallback2d' });
      }
      continue;
    }
    if (act.type === 'tick') {
      pushEvents(act.atMs, engine.update(now));
      continue;
    }
    pushEvents(act.atMs, engine.update(now));
    if (engine.state.endedAt !== null) break;
    if (act.type === 'answer') {
      const q = engine.state.players[act.player].question;
      if (!q) continue;
      const opt =
        act.optionIndex !== undefined
          ? act.optionIndex
          : act.correct
            ? q.answerIndex
            : (q.answerIndex + 1) % q.options.length;
      pushEvents(act.atMs, engine.answer(act.player, opt, now));
    } else if (act.type === 'smash') {
      pushEvents(act.atMs, engine.smash(act.player, now));
    } else if (act.type === 'joinHands') {
      pushEvents(act.atMs, engine.joinHands(act.player, now));
    } else if (act.type === 'skip') {
      pushEvents(act.atMs, engine.skip(act.player, now));
    }
  }

  const summary = engine.summary();
  const battleHash = hashString(
    JSON.stringify({
      summary,
      events: summarizeCoopEvents(allEvents),
    }),
  );

  return {
    summary,
    events: allEvents,
    stageLog,
    renderTransitions,
    battleHash,
  };
}
