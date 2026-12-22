import type { BattleParams, PlayerId } from '../types';

export function rosterNames(text: string): string[] {
  return Array.from(new Set(text.split(/[\n\r\t]+/).map(name => name.trim().slice(0, 8)).filter(Boolean)));
}

export function drawPair(names: string[], random = Math.random): string[] {
  if (names.length < 2) return [];
  const pool = names.slice();
  const first = pool.splice(Math.floor(random() * pool.length), 1)[0];
  return [first, pool[Math.floor(random() * pool.length)]];
}

export function winningStreak(battle: BattleParams, winner: PlayerId): number {
  return battle.defender?.side === winner ? battle.defender.wins + 1 : 1;
}

export function nextChallenge(battle: BattleParams, winner: PlayerId, name: string): BattleParams {
  const challenger = winner === 'p1' ? 'p2' : 'p1';
  return { ...battle, names: { ...battle.names, [challenger]: name },
    defender: { side: winner, wins: winningStreak(battle, winner) } };
}
