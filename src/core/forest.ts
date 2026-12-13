import { readKey, writeKey } from './kv';
import { COOP_MAX_HP } from './types';
import type { BattleParams, CoopSummary } from './types';

interface ForestStage {
  name: string;
  kind: 'path' | 'chain' | 'elite' | 'chest' | 'dragon';
  goal: string;
  target: number;
  damage: number;
  challenge: string;
  bonus: (result: CoopSummary) => boolean;
}

export const FOREST_ACCURACY = 80;
export const CHEST_LIMIT = 10;
export const FOREST: readonly ForestStage[] = [
  { name: '萤火小径', kind: 'path', goal: '打出 6 击 · 各答对一题就合击', target: 6, damage: 180,
    challenge: '完成两次合击', bonus: r => r.comboStrikes >= 2 },
  { name: '风铃藤桥', kind: 'chain', goal: '打出 10 击 · 每三连对追加一击', target: 10, damage: 220,
    challenge: '两人都连对三题', bonus: r => r.players.p1.maxCombo >= 3 && r.players.p2.maxCombo >= 3 },
  { name: '荆棘守卫', kind: 'elite', goal: '打出 15 击 · 守卫反击更痛', target: 15, damage: 325,
    challenge: '连对四题后点重击', bonus: r => r.smashStrikes >= 1 },
  { name: '星光宝箱', kind: 'chest', goal: `全队 ${CHEST_LIMIT} 题内打出 9 击 · 宝箱不还手`, target: 9, damage: 0,
    challenge: '全队没有失误', bonus: r => r.players.p1.correct + r.players.p2.correct === r.players.p1.answered + r.players.p2.answered },
  { name: '云海巨龙', kind: 'dragon', goal: '聚能、破盾、蓄力、合击 · 共 18 题', target: 12, damage: 250,
    challenge: '先完成的一方支援一次', bonus: r => (r.dragon?.assists ?? 0) > 0 },
];

const KEY = 'wordarena.forest.v1';
export type Stars = [boolean, boolean, boolean];

export function forestProgress(): Stars[] {
  let data: unknown = null;
  try { data = JSON.parse(readKey(KEY) || 'null'); } catch { /* 恢复空地图 */ }
  const stages: Stars[] = [];
  for (let i = 0; i < FOREST.length; i++) {
    const row = Array.isArray(data) && data[i];
    const won = (i === 0 || stages[i - 1][0]) && Array.isArray(row) && row[0] === true;
    stages.push([won, won && row[1] === true, won && row[2] === true]);
  }
  return stages;
}

export function unlocked(index: number, progress = forestProgress()) {
  return Number.isInteger(index) && Boolean(FOREST[index]) && (index === 0 || progress[index-1][0]);
}

export function expedition(params: BattleParams, index: number): BattleParams {
  if (!unlocked(index)) throw Error('关卡尚未解锁');
  const stage = FOREST[index];
  const dragon = stage.kind === 'dragon';
  return {
    ...params, playMode: 'coop', coopTargetHits: stage.target, fairPlay: false,
    config: {
      ...params.config, forest: index, maxHp: COOP_MAX_HP, suddenDeathSec: 0, demonDamage: stage.damage,
      dragon: dragon ? 'short' : undefined,
      dragonHarmony: dragon && (params.chars.p1 === 'chime' || params.chars.p2 === 'chime'),
    },
  };
}

export function forestResult(index: number, result: CoopSummary) {
  const progress = forestProgress();
  if (!unlocked(index, progress)) return null;
  const stage = FOREST[index];
  const {p1,p2} = result.players;
  const correct = p1.correct + p2.correct;
  const answered = p1.answered + p2.answered;
  const won = result.outcome === 'cleared' && result.targetHits === stage.target && result.hitsLanded === stage.target;
  const stars: Stars = [won, won && answered > 0 && correct * 100 >= answered * FOREST_ACCURACY, won && stage.bonus(result)];
  // 分别保留每项成就，可以分次补齐。
  const best = progress[index];
  stars.forEach((earned,i) => { if (earned) best[i] = true; });
  const saved = !won || writeKey(KEY, JSON.stringify(progress));
  return { stage, stars, saved, correct, answered };
}
