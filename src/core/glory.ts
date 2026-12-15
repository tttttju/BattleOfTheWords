import { GUARDIANS } from './guardians';
import { FOREST, stageStars } from './forest';
import type { BattleParams, BattleSummary, CoopSummary, PlayerId } from './types';

export const POINTS = {
  correct: 2, finish: 5, victory: 5, perfect: 10, combos: [3, 5, 10],
  review: 3, clear: 20, stars: 30, daily: 15, dragon: 15,
};

export function readGlory(raw?: { v?: number; total?: number; stages?: number[]; stamp?: string }, correct = 0, games = 0) {
  const migrated = raw?.v === 1;
  const stored = raw?.total ?? 0;
  const total = migrated ? Math.max(0, Number.isSafeInteger(stored) ? stored : 0)
    : correct * POINTS.correct + games * POINTS.finish;
  return {
    v: 1, total, stamp: typeof raw?.stamp === 'string' ? raw.stamp : '',
    stages: FOREST.map((_,i) => (raw?.stages?.[i] ?? 0) & 7),
  };
}

export type Glory = ReturnType<typeof readGlory>;
export interface Participation { skips: number; reviewed: number; stamp?: string }

export function awardGlory(state: Glory, battle: BattleParams, result: BattleSummary | CoopSummary,
  side: PlayerId, play: Participation = { skips: 0, reviewed: 0 }) {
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
  add('答题', p.correct * POINTS.correct);
  add('连击', POINTS.combos.reduce((n,c) => n + (p.maxCombo >= c ? c : 0), 0));
  add('完赛', POINTS.finish);
  add('纠错', play.reviewed * POINTS.review);
  if (play.stamp && state.stamp !== play.stamp) {
    state.stamp = play.stamp;
    add('修炼', POINTS.daily);
  }
  if ('outcome' in result) {
    if (result.outcome === 'cleared') {
      add('胜利', POINTS.victory);
      if (result.dragon) add('巨龙', POINTS.dragon);
      const index = battle.config.forest;
      if (index !== undefined && FOREST[index]) {
        const { stars } = stageStars(index, result, battle.config.solo);
        const old = state.stages[index];
        const best = stars.reduce((mask, star, i) => mask | (star ? 1 << i : 0), old);
        if (!old && best) add('首通', POINTS.clear);
        if (old !== 7 && best === 7) add('三星', POINTS.stars);
        state.stages[index] = best;
      }
    }
  } else if (result.winner === side) {
    add('胜利', POINTS.victory);
    if (p.hpLeft >= battle.config.maxHp) add('完美', POINTS.perfect);
  }
  return { before, total: state.total, items, heroes: GUARDIANS.filter(g => g.score > before && g.score <= state.total) };
}
