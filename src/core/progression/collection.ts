import { pickPlayerBadge } from '../battle/badges';
import { readKey, writeKey } from '../platform/kv';
import { PLAYERS, type BattleParams, type BattleSummary, type BuiltinCharacterId, type CharacterId, type CoopSummary, type PlayerId } from '../types';

const KEY = 'wordarena.collection.v1';
export const XP_PER_LEVEL = 5;
export const REWARDS = [
  { level: 1, id: 'base', name: '初始造型', kind: '基础' },
  { level: 3, id: 'smile', name: '星芒闪耀', kind: '星芒' },
  { level: 5, id: 'jump', name: '欢呼跳跃', kind: '胜利动作' },
  { level: 8, id: 'trail', name: '流星穿梭', kind: '流星特效' },
  { level: 10, id: 'tint', name: '极光流彩', kind: '极光' },
  { level: 15, id: 'entry', name: '星环绽放', kind: '出场光环' },
  { level: 20, id: 'royal', name: '星光王冠', kind: '满级王冠' },
] as const;
export const MAX_LEVEL = REWARDS[REWARDS.length - 1].level;
export const COLOR_LEVELS = [3, 5, 10, 15, MAX_LEVEL] as const;
export type Reward = typeof REWARDS[number];
const CHAIN_GOAL = 5;
const PERFECT_GOAL = 5;
export const TROPHIES = [
  { id: 'start', name: '初露锋芒', goal: '首次答对一题' },
  { id: 'chain', name: '连击之星', goal: `单局连对 ${CHAIN_GOAL} 题` },
  { id: 'perfect', name: '百发百中', goal: `单局全对，至少 ${PERFECT_GOAL} 题` },
  { id: 'team', name: '默契搭档', goal: '答对题并合作通关' },
  { id: 'dragon', name: '云海勇者', goal: '答对题并击败巨龙' },
  { id: 'master', name: '星火大师', goal: '一位英雄达到 ' + MAX_LEVEL + ' 级' },
] as const;
type Trophy = typeof TROPHIES[number]['id'];
export interface Earned { at: number; hero: CharacterId; mode: string }
interface Figure { xp: number; original: boolean }
export interface Shelf {
  key: string;
  heroes: Partial<Record<CharacterId, Figure>>;
  badges: (Earned & { title: string; cheer: string })[];
  trophies: Partial<Record<Trophy, Earned>>;
}
export interface CollectionResult {
  saved: boolean;
  players: Partial<Record<PlayerId, { gained: number; before: number; level: number; unlocks: Reward[]; cups: Trophy[] }>>;
}

export function levelOf(xp: number): number {
  return Math.min(MAX_LEVEL, 1 + Math.floor(xp / XP_PER_LEVEL));
}

const DEFAULT_AVATAR_HEROES: readonly BuiltinCharacterId[] = [
  'blaze', 'frost', 'volt', 'titan', 'sprout', 'nova', 'tide', 'breeze', 'luna', 'chime',
];

/** 返回玩家最常用的内置英雄（用于选人卡片头像）；无记录时按名字稳定映射。 */
export function favoriteHeroFor(name: string): BuiltinCharacterId {
  const clean = name.trim();
  const shelf = shelfFor(clean ? 'n:' + clean : 'p1');
  let bestId: BuiltinCharacterId | null = null;
  let bestXp = -1;
  const keys = Object.keys(shelf.heroes) as CharacterId[];
  for (let i = 0; i < keys.length; i++) {
    const id = keys[i];
    if (id.indexOf('pet-') === 0) continue;
    const xp = shelf.heroes[id]?.xp ?? 0;
    if (xp > bestXp) {
      bestXp = xp;
      bestId = id as BuiltinCharacterId;
    }
  }
  if (bestId && bestXp > 0) return bestId;
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (Math.imul(hash, 31) + clean.charCodeAt(i)) | 0;
  }
  const idx = Math.abs(hash) % DEFAULT_AVATAR_HEROES.length;
  return DEFAULT_AVATAR_HEROES[idx];
}

// 名字随人换边。匿名玩家按座位分开，同名冲突时右侧使用右座档案。
export function profileKey(source: Pick<BattleParams, 'names' | 'ai'>, side: PlayerId) {
  const name = source.names[side].trim();
  if (!name || (side === 'p2' && (source.ai || name === source.names.p1.trim()))) return side;
  return 'n:' + name;
}
export function profileName(key: string) {
  return key === 'p1' ? '左座玩家' : key === 'p2' ? '右座玩家' : key.slice(2);
}

function load(): Shelf[] {
  try {
    const rows = JSON.parse(readKey(KEY) || '[]');
    if (!Array.isArray(rows)) return [];
    const shelves: Shelf[] = [];
    for (const row of rows) {
      if (typeof row?.key !== 'string' || !/^(p[12]|n:.+)$/.test(row.key)) continue;
      const shelf: Shelf = { key: row.key, heroes: {}, trophies: {}, badges: [] };
      for (const id of Object.keys(row.heroes ?? {}) as CharacterId[]) {
        const hero = row.heroes[id];
        if (/^[a-z][a-z0-9-]*$/.test(id) && Number.isSafeInteger(hero?.xp) && hero.xp >= 0) {
          shelf.heroes[id] = { xp: hero.xp, original: hero.original === true };
        }
      }
      for (const { id } of TROPHIES) {
        const cup = row.trophies?.[id];
        if (Number.isSafeInteger(cup?.at) && cup.at > 0 && typeof cup.hero === 'string' && typeof cup.mode === 'string') {
          shelf.trophies[id] = { at: cup.at, hero: cup.hero, mode: cup.mode };
        }
      }
      if (Array.isArray(row.badges)) {
        shelf.badges = row.badges.filter((b: Shelf['badges'][number]) =>
          typeof b?.title === 'string' && typeof b.cheer === 'string' && typeof b.hero === 'string'
          && typeof b.mode === 'string' && Number.isSafeInteger(b.at));
      }
      shelves.push(shelf);
    }
    return shelves;
  } catch { return []; }
}

export function profileKeys() { return load().map(shelf => shelf.key); }
export function shelfFor(key: string, shelves = load()): Shelf {
  const found = shelves.find(shelf => shelf.key === key);
  if (found) return found;
  const shelf = { key, heroes: {}, trophies: {}, badges: [] };
  shelves.push(shelf);
  return shelf;
}

export function setOriginal(key: string, id: CharacterId, original: boolean) {
  const shelves = load();
  const figure = shelfFor(key, shelves).heroes[id];
  if (!figure) return false;
  figure.original = original;
  return writeKey(KEY, JSON.stringify(shelves));
}

export function appearanceLevel(battle: Pick<BattleParams, 'names' | 'ai' | 'chars' | 'trial'>, side: PlayerId): number {
  if (battle.trial || (side === 'p2' && battle.ai)) return 1;
  const figure = shelfFor(profileKey(battle, side)).heroes[battle.chars[side]];
  return figure && !figure.original ? levelOf(figure.xp) : 1;
}

// 每次挂载新局创建一个结算器，再战用新实例，重播结算和重复回调不会重复加点。
export function collectionSettlement(battle: BattleParams) {
  let result: CollectionResult | undefined;
  return (summary: BattleSummary | CoopSummary, now = Date.now()): CollectionResult | undefined => {
    if (battle.trial || result) return result;
    const shelves = load();
    const coop = 'outcome' in summary ? summary : undefined;
    const mode = battle.config.forest !== undefined ? '星火远征' : coop?.dragon ? '云海巨龙'
      : coop ? '双人合作' : battle.review ? '今日复习' : '双人对战';
    const players: CollectionResult['players'] = {};
    let changed = false;
    for (const side of PLAYERS) {
      if (side === 'p2' && (battle.ai || battle.config.solo)) continue;
      const stats = summary.players[side];
      const hero = battle.chars[side];
      const shelf = shelfFor(profileKey(battle, side), shelves);
      const figure = shelf.heroes[hero] ?? { xp: 0, original: false };
      const before = levelOf(figure.xp);
      const gained = stats.correct;
      const level = levelOf(figure.xp + gained);
      const unlocks = REWARDS.filter(r => r.level > before && r.level <= level);
      const cups: Trophy[] = [];
      players[side] = { gained, before, level, unlocks, cups };
      if (!gained) continue;
      changed = true;
      figure.xp += gained;
      shelf.heroes[hero] = figure;
      const award = (id: Trophy) => {
        if (shelf.trophies[id]) return;
        shelf.trophies[id] = { at: now, hero, mode };
        cups.push(id);
      };
      if ('winner' in summary) {
        const badge = pickPlayerBadge(summary.players[side], summary.winner === side, !summary.winner, battle.config.maxHp);
        if (!shelf.badges.some(b => b.title === badge.title)) {
          shelf.badges.push({ ...badge, hero, mode, at: now });
        }
      }
      award('start');
      if (stats.maxCombo >= CHAIN_GOAL) award('chain');
      if (gained >= PERFECT_GOAL && gained === stats.answered) award('perfect');
      if (coop?.outcome === 'cleared') {
        award('team');
        if (coop.dragon) award('dragon');
      }
      if (level === MAX_LEVEL) award('master');
    }
    result = { players, saved: !changed || writeKey(KEY, JSON.stringify(shelves)) };
    return result;
  };
}
