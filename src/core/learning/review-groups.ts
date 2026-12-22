import type { BattleParams, ChoiceEntry, PlayerId, WordEntry } from '../types';
import { wordKey } from './mastery';

interface Misses {
  missedWords?: WordEntry[];
  missedChoices?: ChoiceEntry[];
}

export interface ReviewGroup {
  side: PlayerId | null;
  owner: string | null;
  missed: WordEntry[];
  missedChoices: ChoiceEntry[];
}

export function reviewGroups(battle: BattleParams, players: Record<PlayerId, Misses>): ReviewGroup[] {
  const groups: ReviewGroup[] = [];
  const sides: PlayerId[] = battle.ai || battle.config.solo ? ['p1'] : ['p1', 'p2'];
  for (const side of sides) {
    const missed = Array.from(new Map((players[side].missedWords || []).map(w => [wordKey(w.en), w])).values());
    const missedChoices = Array.from(new Map((players[side].missedChoices || []).map(q => [q.id, q])).values());
    if (!(battle.choicePack ? missedChoices.length : missed.length)) continue;
    groups.push({ side, owner: battle.trial ? null : battle.names[side].trim(), missed, missedChoices });
  }
  if (groups.length === 2) {
    const [a, b] = groups;
    const words = new Set(b.missed.map(w => wordKey(w.en)));
    const ids = new Set(b.missedChoices.map(q => q.id));
    const missed = a.missed.filter(w => words.has(wordKey(w.en)));
    const missedChoices = a.missedChoices.filter(q => ids.has(q.id));
    if (battle.choicePack ? missedChoices.length : missed.length) {
      groups.push({ side: null, owner: null, missed, missedChoices });
    }
  }
  return groups;
}
