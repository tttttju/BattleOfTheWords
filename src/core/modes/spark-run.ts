// =====================================================================
// 星火奇遇 · 轻肉鸽 5 分钟大冒险（W 段核心状态机与纯离线存储）
// 设计稿：docs/design/gameplay/spark-run.md
// 独立存储键 wordarena.sparkrun.v1，按玩家隔离，不修改任何旧档。
// =====================================================================

import { WORLDS } from '../progression/festival';
import { available } from '../progression/guardians';
import { growthStage } from '../battle/awakening';
import { profileKey } from '../progression/collection';
import { dayKey, loadMastery } from '../learning/mastery';
import { readKey, writeKey } from '../platform/kv';
import { mulberry32 } from '../rng';
import { AI_PROFILES } from '../battle/ai';
import { quickBattle } from '../battle/quick';
import { CHOICE_PACKS, choicePackById } from '../../data/choice-packs';
import { getUnlockProfile } from '../progression/unlocks';
import { COOP_MAX_HP, type BattleParams, type ChoiceEntry, type CoopSummary, type PlayerId, type Settings, type Subject, type WordEntry } from '../types';
import { petExtraTimeSec, petRainbowMothBonusSparks, type ActiveSparkPet } from './spark-run-pets';

export const SPARK_RUN_KEY = 'wordarena.sparkrun.v1';
export const WEEKLY_STAMP_GOAL = 4;
export const WEEKLY_CHEST_SPARKS = 80;
export const WEEKLY_CHEST_FULL_SPARKS = 150;

export type BlessingId =
  | 'cocoon_crit' | 'error_shield' | 'insight_eye'
  | 'chain_bolt' | 'slow_clock' | 'ember_echo'
  | 'hard_charge' | 'super_nova' | 'pet_rush'
  | 'twin_bond' | 'cotton_guard' | 'chest_magnet';

export type BlessingCategory = 'learn' | 'combo' | 'super' | 'pet' | 'guard';

export interface BlessingDef {
  readonly id: BlessingId;
  readonly category: BlessingCategory;
  readonly categoryLabel: string;
  readonly name: string;
  readonly shortDesc: string;
  readonly tier2Desc: string;
  readonly color: string;
  readonly icon: 'sparkle' | 'shield' | 'compass' | 'dailyFlame' | 'clock' | 'swords' | 'trophy' | 'coopHands' | 'crown' | 'reviewLoop';
}

export const BLESSINGS: readonly BlessingDef[] = [
  {
    id: 'cocoon_crit', category: 'learn', categoryLabel: '破茧学习',
    name: '破茧暴击', shortDesc: '错题再答对，伤害翻倍！', tier2Desc: '错题再答对多打 3 下并 +4 星火！',
    color: '#ff8a4c', icon: 'reviewLoop',
  },
  {
    id: 'error_shield', category: 'learn', categoryLabel: '破茧学习',
    name: '知错化盾', shortDesc: '答对错题，立刻回一大口血', tier2Desc: '答对错题回半血，再送一层护盾！',
    color: '#4be0a8', icon: 'shield',
  },
  {
    id: 'insight_eye', category: 'learn', categoryLabel: '破茧学习',
    name: '灵感之眼', shortDesc: '每关帮你划掉 1 个错答案', tier2Desc: '每关可划掉 2 个错答案！',
    color: '#6ecbff', icon: 'compass',
  },
  {
    id: 'chain_bolt', category: 'combo', categoryLabel: '连击追击',
    name: '闪电追击', shortDesc: '连对 2 题额外劈下一道雷', tier2Desc: '连对 2 题起每题都劈雷追击！',
    color: '#ffd64f', icon: 'dailyFlame',
  },
  {
    id: 'slow_clock', category: 'guard', categoryLabel: '稳健守护',
    name: '慢放时钟', shortDesc: '每题思考时间多 3 秒', tier2Desc: '每题多 5 秒，开局送护盾！',
    color: '#73d4ff', icon: 'clock',
  },
  {
    id: 'ember_echo', category: 'combo', categoryLabel: '连击追击',
    name: '火星连发', shortDesc: '每次答对多飞一颗火星加伤害', tier2Desc: '每答对 2 题火星爆发多打 1 下！',
    color: '#ff6e54', icon: 'swords',
  },
  {
    id: 'hard_charge', category: 'super', categoryLabel: '大招爆发',
    name: '极速聚能', shortDesc: '答对难题，能量双倍涨', tier2Desc: '答对难题，直接涨满一半能量！',
    color: '#c78cff', icon: 'sparkle',
  },
  {
    id: 'super_nova', category: 'super', categoryLabel: '大招爆发',
    name: '超级重击', shortDesc: '重击与联手威力大增', tier2Desc: '重击与联手多打 3 下并回血！',
    color: '#ff96d0', icon: 'crown',
  },
  {
    id: 'pet_rush', category: 'pet', categoryLabel: '星灵伙伴',
    name: '星灵出击', shortDesc: '你的星灵亲自出击助攻！', tier2Desc: '星灵每答对 2 题就出手助攻！',
    color: '#5ce8b8', icon: 'sparkle',
  },
  {
    id: 'twin_bond', category: 'pet', categoryLabel: '星灵伙伴',
    name: '双星联手', shortDesc: '联手能量攒得更快！', tier2Desc: '联手更快且双方同时回血！',
    color: '#ffca64', icon: 'coopHands',
  },
  {
    id: 'cotton_guard', category: 'guard', categoryLabel: '稳健守护',
    name: '棉花护盾', shortDesc: '每关免费挡掉 1 次扣血', tier2Desc: '每关开局免费挡掉 2 次扣血！',
    color: '#93e5ff', icon: 'shield',
  },
  {
    id: 'chest_magnet', category: 'super', categoryLabel: '大招爆发',
    name: '星火磁铁', shortDesc: '通关多拿 1 个星火宝箱！', tier2Desc: '通关多拿 1 个宝箱 + 25 星火！',
    color: '#ffe070', icon: 'trophy',
  },
];

export const BLESSING_BY_ID: Readonly<Record<BlessingId, BlessingDef>> = BLESSINGS.reduce((acc, b) => {
  acc[b.id] = b;
  return acc;
}, {} as Record<BlessingId, BlessingDef>);

export type ClimateId = 'thunder' | 'cocoon' | 'pet' | 'camp' | 'chest' | 'dragon' | 'star';

export interface DailyClimate {
  readonly id: ClimateId;
  readonly weekday: number; // 0=周日, 1..6=周一..周六
  readonly name: string;
  readonly shortHint: string;
  readonly color: string;
  readonly boostCategory?: BlessingCategory;
}

export const DAILY_CLIMATES: readonly DailyClimate[] = [
  { id: 'star', weekday: 0, name: '全星闪耀日', shortHint: '选祝福可免费换一批！', color: '#ffe078' },
  { id: 'thunder', weekday: 1, name: '雷电狂欢日', shortHint: '连击与大招祝福更常出现！', color: '#ffd24d', boostCategory: 'combo' },
  { id: 'cocoon', weekday: 2, name: '破茧成长日', shortHint: '必出「破茧学习」祝福，答对错题双倍星火！', color: '#ff8e53', boostCategory: 'learn' },
  { id: 'pet', weekday: 3, name: '星灵派对日', shortHint: '星灵帮手威力大增，频频出手助攻！', color: '#5be3b8', boostCategory: 'pet' },
  { id: 'camp', weekday: 4, name: '神秘营地日', shortHint: '星灵营地直接送金色强化祝福！', color: '#78d2ff', boostCategory: 'guard' },
  { id: 'chest', weekday: 5, name: '宝箱奇袭日', shortHint: '通关额外赠 1 个星火宝箱！', color: '#ffcf5c', boostCategory: 'super' },
  { id: 'dragon', weekday: 6, name: '巨龙挑战日', shortHint: '第 3 关必遇云海巨龙，联手威力加倍！', color: '#c48eff', boostCategory: 'pet' },
];

export type BossTraitId = 'pudding' | 'lava' | 'frost' | 'octopus' | 'rex' | 'mech' | 'dragon';

export interface BossTraitDef {
  readonly id: BossTraitId;
  readonly worldIndex: number;
  readonly bossName: string;
  readonly worldName: string;
  readonly traitName: string;
  readonly hint: string;
  readonly counterHint: string;
}

export const BOSS_TRAITS: readonly BossTraitDef[] = [
  { id: 'pudding', worldIndex: 0, bossName: WORLDS[0].boss, worldName: WORLDS[0].name, traitName: '弹弹布丁', hint: '连对 3 题会掉回血糖果！', counterHint: '推荐连击祝福 / 小火狐' },
  { id: 'lava', worldIndex: 1, bossName: WORLDS[1].boss, worldName: WORLDS[1].name, traitName: '滚烫外壳', hint: '反击更疼，但最怕重击和联手！', counterHint: '推荐棉花护盾 / 超级重击' },
  { id: 'frost', worldIndex: 2, bossName: WORLDS[2].boss, worldName: WORLDS[2].name, traitName: '冰壳护体', hint: '开局带 2 层冰盾，连续答对就能破！', counterHint: '推荐闪电追击 / 超级重击' },
  { id: 'octopus', worldIndex: 3, bossName: WORLDS[3].boss, worldName: WORLDS[3].name, traitName: '墨汁捣蛋', hint: '有个错答案会轻轻晃动，别点错！', counterHint: '推荐灵感之眼 / 慢放时钟' },
  { id: 'rex', worldIndex: 4, bossName: WORLDS[4].boss, worldName: WORLDS[4].name, traitName: '远古吼叫', hint: '血量少于一半会发怒加速，击败多 +10 星火！', counterHint: '推荐慢放时钟 / 齿轮猫头鹰' },
  { id: 'mech', worldIndex: 5, bossName: WORLDS[5].boss, worldName: WORLDS[5].name, traitName: '过载核心', hint: '答对错题或难题会让 Boss 晕过去！', counterHint: '推荐破茧暴击 / 极速聚能' },
  { id: 'dragon', worldIndex: 6, bossName: WORLDS[6].boss, worldName: WORLDS[6].name, traitName: '终极星核', hint: '分四步破盾点亮巨龙，双人联手决胜！', counterHint: '推荐双星联手 / 星尘龙' },
];

export interface ActiveBlessing {
  id: BlessingId;
  tier: 1 | 2;
  owner: 'shared' | 'p1' | 'p2';
}

export interface SparkRunBattleMods {
  stage: 1 | 2 | 3;
  nodeKind: 'guard' | 'camp' | 'chest' | 'boss';
  bossIndex: number;
  bossTraitId?: BossTraitId;
  blessings: ActiveBlessing[];
  climateId: ClimateId;
  resonance?: BlessingCategory;
  pets: Partial<Record<PlayerId, ActiveSparkPet>>;
  initialHpRatio: { p1: number; p2: number };
  weakKeys: string[];
}

export interface SparkRunSave {
  version: 1;
  playerKey: string;
  dateKey: string;
  seed: number;
  solo: boolean;
  subject: Subject;
  listId: string;
  stage: 1 | 2 | 3;
  phase: 'hub' | 'battle' | 'pick' | 'fork' | 'report';
  forkChoice?: 'camp' | 'chest';
  bossIndex: number;
  hpRatio: { p1: number; p2: number };
  blessings: ActiveBlessing[];
  draftOffer?: BlessingId[];
  rerollsLeft: number;
  outcome?: 'cleared' | 'defeated';
  stampAwarded?: boolean;
  bonusSparksAwarded?: number;
  bonusChestsAwarded?: number;
  upgradedBlessingId?: BlessingId;
  stats: {
    answered: number;
    correct: number;
    mistakesFixed: number;
    bonusChests: number;
    bonusSparks: number;
  };
  updatedAt: number;
}

export interface SparkRunWeeklyProgress {
  weekKey: string;
  stampDays: string[];
  weeklyChestClaimed: boolean;
}

interface SparkRunPlayerRecord {
  active: SparkRunSave | null;
  weekly: SparkRunWeeklyProgress;
  totalClears: number;
}

interface SparkRunStore {
  v: 1;
  players: Record<string, SparkRunPlayerRecord>;
}

/** ISO 周键（以周一为每周第一天，纯本地日历计算）。 */
export function isoWeekKey(now = Date.now()): string {
  const d = new Date(now);
  const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((utc.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function dailyClimate(now = Date.now()): DailyClimate {
  const wd = new Date(now).getDay();
  return DAILY_CLIMATES.find(c => c.weekday === wd) || DAILY_CLIMATES[0];
}

export function hashDateSeed(dateStr: string, salt = 0): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < dateStr.length; i++) {
    h ^= dateStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

function emptyRecord(now: number): SparkRunPlayerRecord {
  return {
    active: null,
    weekly: { weekKey: isoWeekKey(now), stampDays: [], weeklyChestClaimed: false },
    totalClears: 0,
  };
}

function loadStore(): SparkRunStore {
  const raw = readKey(SPARK_RUN_KEY);
  if (!raw) return { v: 1, players: {} };
  try {
    const parsed = JSON.parse(raw);
    if (parsed && parsed.v === 1 && parsed.players && typeof parsed.players === 'object') {
      return parsed as SparkRunStore;
    }
  } catch { /* ignore */ }
  return { v: 1, players: {} };
}

function saveStore(store: SparkRunStore): boolean {
  return writeKey(SPARK_RUN_KEY, JSON.stringify(store));
}

function ensureRecord(store: SparkRunStore, playerKey: string, now: number): SparkRunPlayerRecord {
  const wk = isoWeekKey(now);
  let rec = store.players[playerKey];
  if (!rec) {
    rec = emptyRecord(now);
    store.players[playerKey] = rec;
  }
  if (!rec.weekly || rec.weekly.weekKey !== wk) {
    rec.weekly = { weekKey: wk, stampDays: [], weeklyChestClaimed: false };
  }
  return rec;
}

export function loadSparkRun(playerKey: string, now = Date.now()): SparkRunSave | null {
  const store = loadStore();
  const rec = store.players[playerKey];
  if (!rec || !rec.active) return null;
  if (rec.active.phase === 'report') return null;
  return rec.active;
}

export function saveSparkRun(run: SparkRunSave, now = Date.now()): boolean {
  const store = loadStore();
  const rec = ensureRecord(store, run.playerKey, now);
  rec.active = { ...run, updatedAt: now };
  return saveStore(store);
}

export function clearSparkRun(playerKey: string, now = Date.now()): boolean {
  const store = loadStore();
  const rec = ensureRecord(store, playerKey, now);
  rec.active = null;
  return saveStore(store);
}

export function loadSparkWeekly(playerKey: string, now = Date.now()): SparkRunWeeklyProgress {
  const store = loadStore();
  const rec = ensureRecord(store, playerKey, now);
  return {
    weekKey: rec.weekly.weekKey,
    stampDays: rec.weekly.stampDays.slice(),
    weeklyChestClaimed: rec.weekly.weeklyChestClaimed,
  };
}

export function sparkTotalClears(playerKey: string, now = Date.now()): number {
  const store = loadStore();
  return ensureRecord(store, playerKey, now).totalClears || 0;
}

export function recordSparkStamp(playerKey: string, now = Date.now()): { added: boolean; weekly: SparkRunWeeklyProgress } {
  const store = loadStore();
  const rec = ensureRecord(store, playerKey, now);
  const today = dayKey(now);
  let added = false;
  if (!rec.weekly.stampDays.includes(today)) {
    rec.weekly.stampDays.push(today);
    added = true;
  }
  rec.totalClears = (rec.totalClears || 0) + 1;
  saveStore(store);
  return {
    added,
    weekly: {
      weekKey: rec.weekly.weekKey,
      stampDays: rec.weekly.stampDays.slice(),
      weeklyChestClaimed: rec.weekly.weeklyChestClaimed,
    },
  };
}

export function markWeeklyChestClaimed(playerKey: string, now = Date.now()): boolean {
  const store = loadStore();
  const rec = ensureRecord(store, playerKey, now);
  if (rec.weekly.weeklyChestClaimed || rec.weekly.stampDays.length < WEEKLY_STAMP_GOAL) return false;
  rec.weekly.weeklyChestClaimed = true;
  saveStore(store);
  return true;
}

/** 检测流派共鸣：任意流派持有 ≥ 2 张祝福即激活共鸣！ */
export function detectResonance(blessings: readonly ActiveBlessing[]): BlessingCategory | undefined {
  const counts: Partial<Record<BlessingCategory, number>> = {};
  for (let i = 0; i < blessings.length; i++) {
    const def = BLESSING_BY_ID[blessings[i].id];
    if (!def) continue;
    counts[def.category] = (counts[def.category] || 0) + 1;
    if ((counts[def.category] || 0) >= 2) return def.category;
  }
  return undefined;
}

export function hasBlessing(blessings: readonly ActiveBlessing[], id: BlessingId): ActiveBlessing | undefined {
  for (let i = 0; i < blessings.length; i++) {
    if (blessings[i].id === id) return blessings[i];
  }
  return undefined;
}

/** 创建一轮新的 3 关星火奇遇。 */
export function createSparkRun(
  playerKey: string,
  opts: { solo: boolean; subject: Subject; listId: string },
  now = Date.now(),
): SparkRunSave {
  const dKey = dayKey(now);
  const climate = dailyClimate(now);
  const seed = hashDateSeed(dKey, Math.floor(now / 1000) % 9973 + 17);
  const rng = mulberry32(seed);
  // 周六「巨龙共斗日」必遇天空巨龙（index 6），其余日子随机抽取 0..6
  const bossIndex = climate.id === 'dragon' ? 6 : Math.floor(rng() * WORLDS.length);
  return {
    version: 1,
    playerKey,
    dateKey: dKey,
    seed,
    solo: opts.solo,
    subject: opts.subject,
    listId: opts.listId,
    stage: 1,
    phase: 'hub',
    bossIndex,
    hpRatio: { p1: 1, p2: 1 },
    blessings: [],
    rerollsLeft: climate.id === 'star' ? 1 : 0,
    stats: { answered: 0, correct: 0, mistakesFixed: 0, bonusChests: 0, bonusSparks: 0 },
    updatedAt: now,
  };
}

/** 为翻牌三选一生成 3 张不重复且未持有的祝福卡（受当日星火气候加权）。 */
export function draftBlessingOffer(run: SparkRunSave, salt = 0): BlessingId[] {
  const owned = new Set(run.blessings.map(b => b.id));
  const pool = BLESSINGS.filter(b => !owned.has(b.id));
  if (pool.length <= 3) return pool.map(b => b.id);
  const rng = mulberry32((run.seed + run.stage * 97 + salt * 313) >>> 0);
  const climate = dailyClimate(run.updatedAt);
  const picked: BlessingId[] = [];

  // 周二破茧成长日：第一张保底出学习反脆弱祝福
  if (climate.id === 'cocoon') {
    const learnPool = pool.filter(b => b.category === 'learn');
    if (learnPool.length) {
      picked.push(learnPool[Math.floor(rng() * learnPool.length)].id);
    }
  }

  while (picked.length < 3) {
    const candidates = pool.filter(b => !picked.includes(b.id));
    if (!candidates.length) break;
    // 构建加权数组：受当日气候偏向的流派权重 ×2
    const weighted: BlessingDef[] = [];
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      weighted.push(c);
      if (climate.boostCategory && c.category === climate.boostCategory) weighted.push(c);
    }
    const chosen = weighted[Math.floor(rng() * weighted.length)];
    picked.push(chosen.id);
  }
  return picked;
}

export function applyBlessingPick(run: SparkRunSave, id: BlessingId, owner: 'shared' | 'p1' | 'p2' = 'shared'): SparkRunSave {
  if (!BLESSING_BY_ID[id]) return run;
  const already = run.blessings.some(b => b.id === id);
  const nextBlessings = already
    ? run.blessings.map(b => (b.id === id ? { ...b, tier: 2 as const } : b))
    : [...run.blessings, { id, tier: 1 as const, owner }];
  // 第 1 关选完进入第 2 关岔路；第 2 关选完准备第 3 关大首领
  if (run.stage === 1) {
    return {
      ...run,
      stage: 2,
      phase: 'fork',
      blessings: nextBlessings,
      draftOffer: undefined,
    };
  }
  return {
    ...run,
    stage: 3,
    phase: 'hub',
    blessings: nextBlessings,
    draftOffer: undefined,
  };
}

export function rerollBlessingOffer(run: SparkRunSave): SparkRunSave {
  if (run.rerollsLeft <= 0) return run;
  const nextOffer = draftBlessingOffer(run, run.rerollsLeft + 19);
  return {
    ...run,
    rerollsLeft: run.rerollsLeft - 1,
    draftOffer: nextOffer,
  };
}

export function applyForkChoice(run: SparkRunSave, choice: 'camp' | 'chest'): SparkRunSave {
  return {
    ...run,
    stage: 2,
    forkChoice: choice,
    phase: 'battle',
  };
}

export function upgradeOneBlessing(run: SparkRunSave): { run: SparkRunSave; upgradedId?: BlessingId } {
  const target = run.blessings.find(b => b.tier === 1);
  if (!target) return { run };
  return {
    upgradedId: target.id,
    run: {
      ...run,
      upgradedBlessingId: target.id,
      blessings: run.blessings.map(b => (b.id === target.id ? { ...b, tier: 2 as const } : b)),
    },
  };
}

/** 收集玩家历史错题/低 Box 薄弱词条键（供破茧暴击与机械巨人短路判定）。 */
export function collectWeakKeys(playerName: string): string[] {
  const store = loadMastery();
  const profile = store.players[playerName || ''];
  if (!profile) return [];
  const out: string[] = [];
  const keys = Object.keys(profile.items);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const rec = profile.items[k];
    if (rec && (rec.w > 0 || rec.b <= 1)) {
      out.push(k);
    }
  }
  return out;
}

/** 根据当前奇遇节点构建可直接交给 battle 页面的 BattleParams。 */
export function buildSparkRunBattle(run: SparkRunSave, settings: Settings, now = Date.now()): BattleParams {
  const base = quickBattle(settings, run.solo ? 1 : 2, settings);
  const ai = run.solo ? null : (settings.ai || null);
  const names = {
    p1: (settings.names.p1 || base.names.p1 || '').trim(),
    p2: ai ? AI_PROFILES[ai].label : (settings.names.p2 || base.names.p2 || '').trim(),
  };
  const chars = { ...base.chars };
  const seats = { names, ai };
  for (const side of ['p1', 'p2'] as const) {
    if (side === 'p2' && run.solo) continue;
    const glory = getUnlockProfile(profileKey(seats, side)).glory.total;
    if (!available(chars[side], glory)) {
      chars[side] = side === 'p1' ? 'blaze' : 'frost';
    }
  }

  const p1Key = profileKey(seats, 'p1');
  const p2Key = profileKey(seats, 'p2');
  const p1Ul = getUnlockProfile(p1Key, now);
  const p2Ul = getUnlockProfile(p2Key, now);
  const climate = dailyClimate(now);
  const petBoosted = Boolean(hasBlessing(run.blessings, 'pet_rush')) || climate.id === 'pet';

  const pets: Partial<Record<PlayerId, ActiveSparkPet>> = {};
  if (p1Ul.equipped.pet) {
    pets.p1 = { id: p1Ul.equipped.pet, stage: growthStage(p1Ul.counters.totalCorrect) };
  } else if (hasBlessing(run.blessings, 'pet_rush')) {
    pets.p1 = { id: 'fire-fox', stage: 1 };
  }
  if (!run.solo && p2Ul.equipped.pet) {
    pets.p2 = { id: p2Ul.equipped.pet, stage: growthStage(p2Ul.counters.totalCorrect) };
  }

  const nodeKind: SparkRunBattleMods['nodeKind'] =
    run.stage === 1 ? 'guard'
      : run.stage === 2 ? (run.forkChoice === 'chest' ? 'chest' : 'camp')
        : 'boss';

  const bossTrait = nodeKind === 'boss' ? BOSS_TRAITS[run.bossIndex] : undefined;
  const isDragon = bossTrait?.id === 'dragon';

  // 按节点计算目标击数与反击伤害（保证单轮 3 关合计 ~12–15 题、4–6 分钟）
  let targetHits = run.solo ? 5 : 7;
  let demonDamage = 190;
  if (nodeKind === 'camp') {
    targetHits = run.solo ? 3 : 4;
    demonDamage = 150;
  } else if (nodeKind === 'chest') {
    targetHits = run.solo ? 4 : 6;
    demonDamage = 0; // 黄金宝箱怪零反击
  } else if (nodeKind === 'boss') {
    targetHits = run.solo ? 8 : 11;
    if (bossTrait?.id === 'frost') targetHits += 2; // 冰壳护体 +2 冰盾层
    demonDamage = bossTrait?.id === 'lava' ? 300 : 240;
  }

  // 慢放时钟 + 齿轮鸮时间加成
  const baseSec = settings.config.timePerQuestion > 0 ? settings.config.timePerQuestion : 12;
  const slow = hasBlessing(run.blessings, 'slow_clock');
  const slowAdd = slow ? (slow.tier === 2 ? 5 : 3) : 0;
  const owlP1 = petExtraTimeSec(pets.p1, petBoosted);
  const owlP2 = petExtraTimeSec(pets.p2, petBoosted);
  const p1Sec = baseSec + slowAdd + owlP1;
  const p2Sec = baseSec + slowAdd + owlP2;

  // 棉花护盾 + 慢放时钟 ★2 护盾
  const cotton = hasBlessing(run.blessings, 'cotton_guard');
  const shields = (cotton ? (cotton.tier === 2 ? 2 : 1) : 0) + (slow && slow.tier === 2 ? 1 : 0);

  const weakKeys = Array.from(new Set([
    ...collectWeakKeys(names.p1 || ''),
    ...(run.solo ? [] : collectWeakKeys(names.p2 || '')),
  ]));

  // 若玩家在奇遇页直接切换学科（数学/语文/科学）而此前未在开局页选过题包，自动加载该学科默认内置题包
  const activeChoicePack = run.subject === 'english'
    ? undefined
    : (base.choicePack && base.choicePack.subject === run.subject
      ? base.choicePack
      : CHOICE_PACKS[run.subject].pack);

  // 第 2 关「星灵营地」：定向抽取本玩家错题/低 Box 薄弱题；无错题时优雅降级为高阶挑战题！
  let curatedWords = base.words;
  let curatedOptionWords = base.optionWords;
  let curatedChoicePack = activeChoicePack;
  if (nodeKind === 'camp') {
    const weakSet = new Set(weakKeys.map(k => k.toLowerCase()));
    if (activeChoicePack) {
      const fullPack = choicePackById(activeChoicePack.id) || activeChoicePack;
      const allQs = fullPack.questions;
      const weakQs = allQs.filter(q => weakSet.has(`c:${q.id.toLowerCase()}`) || weakSet.has(q.id.toLowerCase()));
      const challengeQs = allQs.filter(q => q.difficulty === 'challenge');
      const interQs = allQs.filter(q => q.difficulty === 'intermediate');
      let picked: ChoiceEntry[];
      if (weakQs.length >= 4) {
        picked = weakQs;
      } else if (weakQs.length > 0) {
        const seen = new Set(weakQs.map(q => q.id));
        const fill = [...challengeQs, ...interQs, ...allQs].filter(q => !seen.has(q.id));
        picked = [...weakQs, ...fill.slice(0, Math.max(4, 6 - weakQs.length))];
      } else if (challengeQs.length >= 4) {
        picked = challengeQs;
      } else if (challengeQs.length + interQs.length >= 4) {
        picked = [...challengeQs, ...interQs];
      } else {
        picked = allQs.slice();
      }
      curatedChoicePack = { ...fullPack, questions: picked };
    } else if (base.words.length >= 4) {
      const weakWs: WordEntry[] = [];
      const seenEn = new Set<string>();
      for (let i = 0; i < base.words.length; i++) {
        const w = base.words[i];
        const low = w.en.trim().toLowerCase();
        if (weakSet.has(`w:${low}`) || weakSet.has(low)) {
          if (!seenEn.has(low)) {
            seenEn.add(low);
            weakWs.push(w);
          }
        }
      }
      const harder = base.words.slice().sort((a, b) => b.en.length - a.en.length);
      if (weakWs.length >= 4) {
        curatedWords = weakWs;
        curatedOptionWords = base.words;
      } else if (weakWs.length > 0) {
        const fill = harder.filter(w => !seenEn.has(w.en.trim().toLowerCase()));
        curatedWords = [...weakWs, ...fill.slice(0, Math.max(4, 6 - weakWs.length))];
        curatedOptionWords = base.words;
      } else {
        curatedWords = harder.slice(0, Math.min(8, harder.length));
        curatedOptionWords = base.words;
      }
    }
  }

  const mods: SparkRunBattleMods = {
    stage: run.stage,
    nodeKind,
    bossIndex: run.bossIndex,
    bossTraitId: bossTrait?.id,
    blessings: run.blessings.slice(),
    climateId: climate.id,
    resonance: detectResonance(run.blessings),
    pets,
    initialHpRatio: { ...run.hpRatio },
    weakKeys,
  };

  return {
    ...base,
    listId: curatedChoicePack ? curatedChoicePack.id : base.listId,
    listName: curatedChoicePack ? curatedChoicePack.name : base.listName,
    words: curatedWords,
    ...(curatedOptionWords ? { optionWords: curatedOptionWords } : {}),
    choicePack: curatedChoicePack,
    chars,
    names,
    ai,
    playMode: 'coop',
    coopTargetHits: targetHits,
    fairPlay: false,
    quick: undefined,
    sparkRun: { runId: run.seed, stage: run.stage, nodeKind, bossIndex: run.bossIndex },
    config: {
      ...base.config,
      solo: run.solo || undefined,
      maxHp: COOP_MAX_HP,
      suddenDeathSec: 0,
      demonDamage,
      shields,
      timePerQuestion: p1Sec,
      timePerQuestionByPlayer: run.solo ? undefined : { p1: p1Sec, p2: p2Sec },
      dragon: isDragon ? 'short' : undefined,
      dragonHarmony: isDragon && (run.solo ? chars.p1 === 'chime' : chars.p1 === 'chime' || chars.p2 === 'chime'),
      sparkRun: mods,
    },
  };
}

/** 单关结算推进：更新血量、统计、营地强化、宝箱/星火奖励与周印章。 */
export function settleSparkRunStage(
  run: SparkRunSave,
  summary: CoopSummary,
  extra: { mistakesFixed?: number; bonusSparks?: number } = {},
  now = Date.now(),
): {
  run: SparkRunSave;
  bonusSparks: number;
  bonusChests: number;
  stampAdded: boolean;
  upgradedId?: BlessingId;
} {
  const p1 = summary.players.p1;
  const p2 = summary.players.p2;
  const answered = run.solo ? p1.answered : p1.answered + p2.answered;
  const correct = run.solo ? p1.correct : p1.correct + p2.correct;
  const cleared = summary.outcome === 'cleared';
  const climate = dailyClimate(now);

  let nextHp = {
    p1: Math.max(0.2, p1.maxHp > 0 ? p1.hpLeft / p1.maxHp : 1),
    p2: run.solo ? 1 : Math.max(0.2, p2.maxHp > 0 ? p2.hpLeft / p2.maxHp : 1),
  };

  let nextRun: SparkRunSave = {
    ...run,
    hpRatio: nextHp,
    stats: {
      answered: run.stats.answered + answered,
      correct: run.stats.correct + correct,
      mistakesFixed: run.stats.mistakesFixed + (extra.mistakesFixed || 0),
      bonusChests: run.stats.bonusChests,
      bonusSparks: run.stats.bonusSparks + (extra.bonusSparks || 0),
    },
    updatedAt: now,
  };

  let bonusSparks = extra.bonusSparks || 0;
  let bonusChests = 0;
  let stampAdded = false;
  let upgradedId: BlessingId | undefined;

  if (!cleared) {
    // 第 2 关宝箱怪题数用完不算团灭，仍可继续选第 2 张祝福进入第 3 关！
    if (run.stage === 2 && run.forkChoice === 'chest') {
      nextRun = {
        ...nextRun,
        phase: 'pick',
        draftOffer: draftBlessingOffer(nextRun, 2),
      };
      return { run: nextRun, bonusSparks, bonusChests, stampAdded };
    }
    nextRun = {
      ...nextRun,
      phase: 'report',
      outcome: 'defeated',
    };
    return { run: nextRun, bonusSparks, bonusChests, stampAdded };
  }

  if (run.stage === 1) {
    nextRun = {
      ...nextRun,
      phase: 'pick',
      draftOffer: draftBlessingOffer(nextRun, 1),
    };
    return { run: nextRun, bonusSparks, bonusChests, stampAdded };
  }

  if (run.stage === 2) {
    if (run.forkChoice === 'camp') {
      // 星灵营地：全员回满血 + 强化 1 张祝福至金色 ★2
      nextHp = { p1: 1, p2: 1 };
      const up = upgradeOneBlessing({ ...nextRun, hpRatio: nextHp });
      nextRun = up.run;
      upgradedId = up.upgradedId;
      // 周四神秘营地日：再额外强化一张或送 +20 星火
      if (climate.id === 'camp') {
        const up2 = upgradeOneBlessing(nextRun);
        if (up2.upgradedId) nextRun = up2.run;
        else bonusSparks += 20;
      }
    } else if (run.forkChoice === 'chest') {
      // 黄金宝箱怪通关：直接额外 +1 星火宝箱
      bonusChests += 1;
    }
    nextRun = {
      ...nextRun,
      phase: 'pick',
      draftOffer: draftBlessingOffer(nextRun, 2),
      stats: {
        ...nextRun.stats,
        bonusChests: nextRun.stats.bonusChests + bonusChests,
        bonusSparks: nextRun.stats.bonusSparks + bonusSparks,
      },
    };
    return { run: nextRun, bonusSparks, bonusChests, stampAdded, upgradedId };
  }

  // 第 3 关首领通关！结算全部通关奖励与周印章
  bonusChests += 1; // 通关基础大宝箱
  const magnet = hasBlessing(nextRun.blessings, 'chest_magnet');
  if (magnet) {
    bonusChests += 1;
    if (magnet.tier === 2) bonusSparks += 25;
  }
  if (climate.id === 'chest') bonusChests += 1;
  if (BOSS_TRAITS[nextRun.bossIndex]?.id === 'rex') bonusSparks += 10;

  // 彩虹蝶星灵通关加成
  const p1Ul = getUnlockProfile(run.playerKey, now);
  if (p1Ul.equipped.pet === 'rainbow-moth') {
    const petBoosted = Boolean(hasBlessing(nextRun.blessings, 'pet_rush')) || climate.id === 'pet';
    bonusSparks += petRainbowMothBonusSparks({ id: 'rainbow-moth', stage: growthStage(p1Ul.counters.totalCorrect) }, petBoosted);
  }

  // 至少答对 8 题才盖今日印章（防刷空局）
  if (nextRun.stats.correct >= 8) {
    const stampRes = recordSparkStamp(run.playerKey, now);
    stampAdded = stampRes.added;
  }

  nextRun = {
    ...nextRun,
    phase: 'report',
    outcome: 'cleared',
    stampAwarded: stampAdded,
    bonusSparksAwarded: bonusSparks,
    bonusChestsAwarded: bonusChests,
    stats: {
      ...nextRun.stats,
      bonusChests: nextRun.stats.bonusChests + bonusChests,
      bonusSparks: nextRun.stats.bonusSparks + bonusSparks,
    },
  };
  return { run: nextRun, bonusSparks, bonusChests, stampAdded };
}
