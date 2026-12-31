import { readKey, writeKey } from '../platform/kv';
import { HERO_TRAITS } from '../battle/heroes';
import { DEFAULT_CONFIG, COOP_MAX_HP, PLAYERS, type BattleParams, type BattleSummary, type CharacterId,
  type CoopSummary, type PlayerId } from '../types';
import { SAMPLE_LISTS } from '../../data/samples';

export const TRIAL_STEPS = ['经典对战', '英雄技能战', '换边选英雄', '云海巨龙'];
export const CRITERIA = ['选英雄的想法', '出招选择', '怎么帮队友'];
export const RATINGS = ['还没看', '能说出来', '还不太明白'];
const KEY = 'wordarena.trial.v1';
type Pair<T> = Record<PlayerId, T>;
export type Actions = { burst: number; boost: number; ward: number; assist: number };
export function actionCounts(): Pair<Actions> {
  const side = () => ({ burst: 0, boost: 0, ward: 0, assist: 0 });
  return { p1: side(), p2: side() };
}
interface Round {
  seconds: number;
  result: string;
  sides: Pair<{ participant: string; hero: CharacterId; correct: number; answered: number; actions: Actions }>;
}
export interface Trial {
  started: number;
  chars: Pair<CharacterId>;
  rounds: Round[];
  ratings: Pair<number[]>;
  notes: string;
}

export function newTrial(): Trial {
  return {
    started: Date.now(), chars: { p1: 'frost', p2: 'blaze' }, rounds: [],
    ratings: { p1: [0,0,0], p2: [0,0,0] }, notes: '',
  };
}

export function saveTrial(group: Trial) {
  return writeKey(KEY, JSON.stringify(group));
}

function validHero(id: CharacterId) {
  return Object.prototype.hasOwnProperty.call(HERO_TRAITS, id);
}

export function loadTrial(): Trial | null {
  try {
    const g: Trial = JSON.parse(readKey(KEY) || 'null');
    if (!g || !Number.isFinite(g.started) || typeof g.notes !== 'string' ||
      !Array.isArray(g.rounds) || g.rounds.length > 4) return null;
    for (const id of PLAYERS) {
      const ratings = g.ratings[id];
      if (!validHero(g.chars[id]) || !Array.isArray(ratings) || ratings.length !== CRITERIA.length ||
        !ratings.every(v => Number.isInteger(v) && Boolean(RATINGS[v]))) return null;
      for (const round of g.rounds) {
        const side = round.sides[id];
        if (!validHero(side.hero) || typeof round.result !== 'string' || !Number.isFinite(round.seconds) ||
          ![side.correct, side.answered, side.actions.burst, side.actions.boost, side.actions.ward, side.actions.assist]
            .every(n => Number.isInteger(n) && n >= 0)) return null;
      }
    }
    return g;
  } catch { return null; }
}

// 1号、2号是固定的参与者编号，第三局起交换屏幕位置。
export function participant(step: number, id: PlayerId) {
  return (step < 2) === (id === 'p1') ? '1号' : '2号';
}

export function trialBattle(group: Trial): BattleParams | null {
  const step = group.rounds.length;
  if (step >= TRIAL_STEPS.length) return null;
  const list = SAMPLE_LISTS.find(item => item.id === 'builtin-animals')!;
  const chars: Pair<CharacterId> = step < 2 ? { p1: 'blaze', p2: 'frost' } : { ...group.chars };
  const advanced = step === 1 || step === 2;
  return {
    trial: { started: group.started, step },
    listId: list.id, listName: list.name, words: list.words, chars,
    names: { p1: participant(step, 'p1'), p2: participant(step, 'p2') },
    playMode: step === 3 ? 'coop' : 'duel',
    config: {
      ...DEFAULT_CONFIG, mode: 'en2zh', timePerQuestion: 10,
      // 对战局用标准档（5000 血 + 决胜时刻），巨龙局按合作血量。
      maxHp: step === 3 ? COOP_MAX_HP : DEFAULT_CONFIG.maxHp,
      suddenDeathSec: step === 3 ? 0 : DEFAULT_CONFIG.suddenDeathSec,
      boostMultiplier: advanced ? DEFAULT_CONFIG.boostMultiplier : 1, boostQuestions: advanced ? DEFAULT_CONFIG.boostQuestions : 0,
      ...(advanced ? { heroes: chars } : {}),
      ...(step === 3 ? { dragon: 'short' as const, dragonHarmony: chars.p1 === 'chime' || chars.p2 === 'chime' } : {}),
    },
  };
}

export function finishTrial(params: BattleParams, summary: BattleSummary | CoopSummary, counts: Pair<Actions>) {
  const g = loadTrial();
  const trial = params.trial;
  if (!g || !trial || trial.started !== g.started || trial.step !== g.rounds.length || trial.step >= 4) return;
  function side(id: PlayerId) {
    const { correct, answered } = summary.players[id];
    return { participant: params.names[id], hero: params.chars[id], correct, answered, actions: { ...counts[id] } };
  }
  const result = 'outcome' in summary ? (summary.outcome === 'cleared' ? '合击成功' : '挑战失败')
    : summary.winner ? params.names[summary.winner] + '获胜' : '平局';
  g.rounds.push({ seconds: Math.round(summary.durationMs / 1000), result, sides: { p1: side('p1'), p2: side('p2') } });
  return saveTrial(g);
}
