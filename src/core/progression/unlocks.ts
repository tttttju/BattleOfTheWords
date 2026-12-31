import { GUARDIANS } from './guardians';
import { awardGlory, readGlory, POINTS, type Glory, type Participation } from './glory';
import { canWear } from './festival';
import {
  ACHIEVEMENTS,
  DAILY_TASKS,
  HIT_EFFECTS,
  HUD_FRAMES,
  PETS,
  STICKERS,
  STREAK_MILESTONES,
  TITLES,
  UNLOCK_THEMES,
  type DailyTaskDef,
  type DailyTaskId,
  type EffectId,
  type FrameId,
  type PetId,
  type StickerDef,
  type StickerGroup,
  type TitleId,
  type UnlockThemeId,
} from '../../data/unlock-catalog';
import { profileKey } from './collection';
import { forestProgress } from '../modes/forest';
import { readKey, writeKey } from '../platform/kv';
import { dayKey } from '../learning/mastery';
import {
  PLAYERS,
  type BattleParams,
  type BattleSummary,
  type CoopSummary,
  type PlayerId,
  type Subject,
} from '../types';

export const UNLOCKS_KEY = 'wordarena.unlocks.v1';
export const CHEST_EVERY_CORRECT = 10;
export const SHARDS_PER_SYNTH = 3;
/** 图鉴集齐后，重复贴纸自动转成的星火数（不再攒碎片）。 */
export const DUP_SPARKS_WHEN_FULL = 10;

export interface DailyTask {
  id: DailyTaskId;
  label: string;
  goal: number;
  progress: number;
  claimed: boolean;
}

export interface UnlockCounters {
  totalCorrect: number;
  bySubject: Record<Subject, number>;
  games: number;
  bestStreak: number;
  perfectGames: number;
  flawlessGames: number;
  comebackWins: number;
  shieldWins: number;
  coopWins: number;
  dragonWins: number;
  noDownCoopWins: number;
  dailyStamps: number;
  chestRemainder: number; // 距离下一个每 10 题宝箱已累计答对数
}

export interface UnlockProfile {
  glory: Glory;
  sparks: number;
  shards: number;
  chests: number;
  counters: UnlockCounters;
  loginDays: string[];
  streakDays: number;
  streakClaimed: number[];
  pets: PetId[];
  titles: TitleId[];
  themes: UnlockThemeId[];
  effects: EffectId[];
  frames: FrameId[];
  achievements: string[];
  stickers: string[];
  completedGroups: StickerGroup[];
  equipped: {
    pet?: PetId;
    title?: TitleId;
    effect: EffectId;
    costume?: number;
    frame: FrameId;
  };
  daily: {
    day: string;
    tasks: DailyTask[];
    bonusClaimed: boolean;
  };
}

export interface UnlockStore {
  v: 1;
  profiles: Record<string, UnlockProfile>;
}

export interface PlayerUnlockGain {
  glory?: ReturnType<typeof awardGlory>;
  sparksGained: number;
  chestsGained: number;
  newAchievements: string[];
  newPets: PetId[];
  newTitles: TitleId[];
  newThemes: UnlockThemeId[];
  completedTasks: string[];
}

export interface UnlockSettlement {
  saved?: boolean;
  players: Partial<Record<PlayerId, PlayerUnlockGain>>;
}

function dailyTaskDef(id: DailyTaskId): DailyTaskDef {
  for (let i = 0; i < DAILY_TASKS.length; i++) {
    if (DAILY_TASKS[i].id === id) return DAILY_TASKS[i];
  }
  return DAILY_TASKS[0];
}

function isDailyTaskId(id: unknown): id is DailyTaskId {
  if (typeof id !== 'string') return false;
  for (let i = 0; i < DAILY_TASKS.length; i++) {
    if (DAILY_TASKS[i].id === id) return true;
  }
  return false;
}

function dayOrdinal(day: string): number {
  const ms = Date.parse(day + 'T00:00:00Z');
  return Number.isFinite(ms) ? Math.floor(ms / 86400000) : 0;
}

/**
 * 按日期与历史进度生成当日 3 条每日任务：
 * - 新手首日保持经典 3 项（答对 8 题 / 3 连击 / 完成 1 局），零门槛拿到首日宝箱。
 * - 已完成过对局的回流日，第 3 槽位温和轮换「体验 1 局科学题包」「挑战 1 次星火奇遇」与「完成 1 局对战或合作」。
 */
export function buildDailyTasks(day: string, counters?: UnlockCounters): DailyTask[] {
  const thirdId: DailyTaskId = (() => {
    if (!counters || counters.games < 1) return 'play1';
    const ord = Math.abs(dayOrdinal(day));
    if (counters.bySubject.science === 0) {
      return ord % 2 === 0 ? 'sparkRun1' : 'science1';
    }
    const pool: readonly DailyTaskId[] = ['sparkRun1', 'science1', 'play1'];
    return pool[ord % pool.length];
  })();
  const ids: readonly DailyTaskId[] = ['correct8', 'streak3', thirdId];
  return ids.map((id) => {
    const def = dailyTaskDef(id);
    return { id: def.id, label: def.label, goal: def.goal, progress: 0, claimed: false };
  });
}

function defaultDaily(day: string, counters?: UnlockCounters): UnlockProfile['daily'] {
  return {
    day,
    tasks: buildDailyTasks(day, counters),
    bonusClaimed: false,
  };
}

function sanitizeDailyTasks(raw: unknown, day: string, counters: UnlockCounters): DailyTask[] {
  if (!Array.isArray(raw)) return buildDailyTasks(day, counters);
  const seen = new Set<DailyTaskId>();
  const out: DailyTask[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object' || !isDailyTaskId(item.id) || seen.has(item.id)) continue;
    const def = dailyTaskDef(item.id);
    const goal = num(item.goal, def.goal) || def.goal;
    const progress = Math.min(goal, num(item.progress, 0));
    seen.add(item.id);
    out.push({
      id: item.id,
      label: typeof item.label === 'string' && item.label.trim() ? item.label : def.label,
      goal,
      progress,
      claimed: Boolean(item.claimed),
    });
  }
  return out.length ? out : buildDailyTasks(day, counters);
}

export function defaultUnlockProfile(now = Date.now()): UnlockProfile {
  return {
    glory: readGlory(),
    sparks: 0,
    shards: 0,
    chests: 0,
    counters: {
      totalCorrect: 0,
      bySubject: { english: 0, math: 0, chinese: 0, science: 0 },
      games: 0,
      bestStreak: 0,
      perfectGames: 0,
      flawlessGames: 0,
      comebackWins: 0,
      shieldWins: 0,
      coopWins: 0,
      dragonWins: 0,
      noDownCoopWins: 0,
      dailyStamps: 0,
      chestRemainder: 0,
    },
    loginDays: [],
    streakDays: 0,
    streakClaimed: [],
    pets: [],
    titles: [],
    themes: [],
    effects: ['default'],
    frames: ['wood'],
    achievements: [],
    stickers: [],
    completedGroups: [],
    equipped: { effect: 'default', frame: 'wood' },
    daily: defaultDaily(dayKey(now)),
  };
}

function uniq<T>(arr: unknown): T[] {
  if (!Array.isArray(arr)) return [];
  return Array.from(new Set(arr)) as T[];
}

function num(x: unknown, fallback = 0): number {
  return typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : fallback;
}

export function loadUnlockStore(now = Date.now()): UnlockStore {
  const raw = readKey(UNLOCKS_KEY);
  if (!raw) return { v: 1, profiles: {} };
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.profiles || typeof parsed.profiles !== 'object') {
      return { v: 1, profiles: {} };
    }
    const profiles: Record<string, UnlockProfile> = {};
    for (const key of Object.keys(parsed.profiles)) {
      const p = parsed.profiles[key];
      if (!p || typeof p !== 'object') continue;
      const base = defaultUnlockProfile(now);
      const c = p.counters && typeof p.counters === 'object' ? p.counters : {};
      const bySub = c.bySubject && typeof c.bySubject === 'object' ? c.bySubject : {};
      const counters: UnlockCounters = {
        totalCorrect: num(c.totalCorrect),
        bySubject: {
          english: num(bySub.english),
          math: num(bySub.math),
          chinese: num(bySub.chinese),
          science: num(bySub.science),
        },
        games: num(c.games),
        bestStreak: num(c.bestStreak),
        perfectGames: num(c.perfectGames),
        flawlessGames: num(c.flawlessGames),
        comebackWins: num(c.comebackWins),
        shieldWins: num(c.shieldWins),
        coopWins: num(c.coopWins),
        dragonWins: num(c.dragonWins),
        noDownCoopWins: num(c.noDownCoopWins),
        dailyStamps: num(c.dailyStamps),
        chestRemainder: num(c.chestRemainder),
      };
      const prof: UnlockProfile = {
        glory: readGlory(p.glory, counters.totalCorrect, counters.games),
        sparks: num(p.sparks),
        shards: num(p.shards),
        chests: num(p.chests),
        counters,
        loginDays: uniq<string>(p.loginDays).slice(-60),
        streakDays: num(p.streakDays),
        streakClaimed: uniq<number>(p.streakClaimed),
        pets: uniq<PetId>(p.pets),
        titles: uniq<TitleId>(p.titles),
        themes: uniq<UnlockThemeId>(p.themes),
        effects: Array.from(new Set<EffectId>(['default', ...uniq<EffectId>(p.effects)])),
        frames: Array.from(new Set<FrameId>(['wood', ...uniq<FrameId>(p.frames)])),
        achievements: uniq<string>(p.achievements),
        stickers: uniq<string>(p.stickers),
        completedGroups: uniq<StickerGroup>(p.completedGroups),
        equipped: {
          pet: typeof p.equipped?.pet === 'string' ? p.equipped.pet : undefined,
          title: typeof p.equipped?.title === 'string' ? p.equipped.title : undefined,
          effect: typeof p.equipped?.effect === 'string' ? p.equipped.effect : 'default',
          costume: typeof p.equipped?.costume === 'number' && canWear(p.equipped.costume, counters.totalCorrect) ? p.equipped.costume : undefined,
          frame: typeof p.equipped?.frame === 'string' ? p.equipped.frame : 'wood',
        },
        daily:
          p.daily && typeof p.daily.day === 'string' && Array.isArray(p.daily.tasks)
            ? {
                day: p.daily.day,
                tasks: sanitizeDailyTasks(p.daily.tasks, p.daily.day, counters),
                bonusClaimed: Boolean(p.daily.bonusClaimed),
              }
            : base.daily,
      };
      profiles[key] = prof;
    }
    return { v: 1, profiles };
  } catch {
    return { v: 1, profiles: {} };
  }
}

export function saveUnlockStore(store: UnlockStore): boolean {
  return writeKey(UNLOCKS_KEY, JSON.stringify(store));
}

export function getUnlockProfile(key: string, now = Date.now(), store = loadUnlockStore(now)): UnlockProfile {
  if (!store.profiles[key]) store.profiles[key] = defaultUnlockProfile(now);
  const prof = store.profiles[key];
  const today = dayKey(now);
  if (prof.daily.day !== today) {
    prof.daily = defaultDaily(today, prof.counters);
  }
  return prof;
}

function addUnique<T>(arr: T[], id: T): boolean {
  if (arr.includes(id)) return false;
  arr.push(id);
  return true;
}

function forestStarsCount(): number {
  return forestProgress().reduce((sum, s) => sum + s.filter(Boolean).length, 0);
}

/** 根据当前档案计数自动评估所有成就、宠物、头衔与主题解锁 */
function evaluateUnlocks(prof: UnlockProfile, gain: PlayerUnlockGain): void {
  const c = prof.counters;
  const fStars = forestStarsCount();
  const all4 =
    c.bySubject.english >= 10 &&
    c.bySubject.math >= 10 &&
    c.bySubject.chinese >= 10 &&
    c.bySubject.science >= 10;

  // 1. 宠物自动解锁
  const grantPet = (id: PetId, ok: boolean) => {
    if (ok && addUnique(prof.pets, id)) {
      gain.newPets.push(id);
      if (!prof.equipped.pet) prof.equipped.pet = id;
    }
  };
  grantPet('fire-fox', c.games >= 1);
  grantPet('cloud-cat', prof.loginDays.length >= 3);
  grantPet('gear-owl', c.bySubject.math >= 50);
  grantPet('ink-rabbit', c.bySubject.chinese >= 50);
  grantPet('star-dragon', c.dragonWins >= 1);
  grantPet('rainbow-moth', c.dailyStamps >= 7);

  // 2. 头衔自动解锁
  const grantTitle = (id: TitleId, ok: boolean) => {
    if (ok && addUnique(prof.titles, id)) {
      gain.newTitles.push(id);
      if (!prof.equipped.title) prof.equipped.title = id;
    }
  };
  grantTitle('rookie', c.games >= 1);
  grantTitle('streak-wind', c.bestStreak >= 5);
  grantTitle('en-ace', c.bySubject.english >= 40);
  grantTitle('math-flash', c.bySubject.math >= 40);
  grantTitle('zh-scholar', c.bySubject.chinese >= 40);
  grantTitle('sci-explorer', c.bySubject.science >= 30);
  grantTitle('all-rounder', all4);
  grantTitle('sharpshooter', c.perfectGames >= 1);
  grantTitle('shield-miracle', c.shieldWins >= 1);
  grantTitle('red-comeback', c.comebackWins >= 1);
  grantTitle('flawless', c.flawlessGames >= 1);
  grantTitle('coop-hero', c.coopWins >= 3);
  grantTitle('dragon-slayer', c.dragonWins >= 1);
  grantTitle('forest-star', fStars >= 10);
  grantTitle('spark-collector', prof.stickers.length >= 15);

  // 3. 学科主题自动解锁
  const grantTheme = (id: UnlockThemeId, ok: boolean) => {
    if (ok && addUnique(prof.themes, id)) gain.newThemes.push(id);
  };
  grantTheme('aurora', c.totalCorrect >= 30);
  grantTheme('abyss', c.bySubject.science >= 30);
  grantTheme('scroll', c.bySubject.chinese >= 30);
  grantTheme('cosmos', c.bySubject.math >= 30);

  // 4. 24 座成就判定
  const checks: Record<string, boolean> = {
    'sub-en-20': c.bySubject.english >= 20,
    'sub-en-100': c.bySubject.english >= 100,
    'sub-math-50': c.bySubject.math >= 50,
    'sub-zh-50': c.bySubject.chinese >= 50,
    'sub-sci-30': c.bySubject.science >= 30,
    'sub-all4': all4,
    'bt-first': c.games >= 1,
    'bt-streak-5': c.bestStreak >= 5,
    'bt-streak-10': c.bestStreak >= 10,
    'bt-perfect': c.perfectGames >= 1,
    'bt-flawless': c.flawlessGames >= 1,
    'bt-comeback': c.comebackWins >= 1 || c.shieldWins >= 1,
    'co-first': c.coopWins >= 1,
    'co-3wins': c.coopWins >= 3,
    'co-dragon': c.dragonWins >= 1,
    'co-nodown': c.noDownCoopWins >= 1,
    'co-forest-5': fStars >= 5,
    'co-forest-15': fStars >= 15,
    'gr-day-3': prof.loginDays.length >= 3,
    'gr-day-7': prof.loginDays.length >= 7,
    'gr-total-50': c.totalCorrect >= 50,
    'gr-total-200': c.totalCorrect >= 200,
    'gr-stickers-10': prof.stickers.length >= 10,
    'gr-stickers-36': prof.stickers.length >= STICKERS.length,
  };
  for (let i = 0; i < ACHIEVEMENTS.length; i++) {
    const a = ACHIEVEMENTS[i];
    if (checks[a.id] && addUnique(prof.achievements, a.id)) {
      prof.sparks += a.sparks;
      gain.sparksGained += a.sparks;
      if (a.chest) {
        prof.chests += 1;
        gain.chestsGained += 1;
      }
      gain.newAchievements.push(a.id);
    }
  }
}

function emptyGain(): PlayerUnlockGain {
  return {
    sparksGained: 0,
    chestsGained: 0,
    newAchievements: [],
    newPets: [],
    newTitles: [],
    newThemes: [],
    completedTasks: [],
  };
}

/** 每日打卡记录与连续天数计算 */
export function recordUnlockLogin(key: string, now = Date.now()): {
  isNewDay: boolean;
  streakDays: number;
  gain: PlayerUnlockGain;
} {
  const store = loadUnlockStore(now);
  const prof = getUnlockProfile(key, now, store);
  const today = dayKey(now);
  const gain = emptyGain();
  let isNewDay = false;

  if (!prof.loginDays.includes(today)) {
    isNewDay = true;
    const yesterday = dayKey(now - 86400000);
    prof.streakDays = prof.loginDays.includes(yesterday) ? prof.streakDays + 1 : 1;
    prof.loginDays.push(today);
    if (prof.loginDays.length > 60) prof.loginDays = prof.loginDays.slice(-60);
  }
  evaluateUnlocks(prof, gain);
  saveUnlockStore(store);
  return { isNewDay, streakDays: prof.streakDays, gain };
}

/** 领取 7 日打卡阶梯奖励 */
export function claimStreakReward(key: string, day: number, now = Date.now()): boolean {
  const milestone = STREAK_MILESTONES.find((m) => m.day === day);
  if (!milestone) return false;
  const store = loadUnlockStore(now);
  const prof = getUnlockProfile(key, now, store);
  if (prof.streakDays < day || prof.streakClaimed.includes(day)) return false;
  prof.streakClaimed.push(day);
  prof.sparks += milestone.sparks;
  if (milestone.chest) prof.chests += 1;
  saveUnlockStore(store);
  return true;
}

/** 领取每日任务奖励；3 个全完成额外赠 1 个星火宝箱 */
export function claimDailyTask(key: string, taskId: DailyTask['id'], now = Date.now()): {
  ok: boolean;
  sparks: number;
  bonusChest: boolean;
} {
  const store = loadUnlockStore(now);
  const prof = getUnlockProfile(key, now, store);
  const task = prof.daily.tasks.find((t) => t.id === taskId);
  if (!task || task.claimed || task.progress < task.goal) {
    return { ok: false, sparks: 0, bonusChest: false };
  }
  task.claimed = true;
  prof.sparks += 15;
  let bonusChest = false;
  if (!prof.daily.bonusClaimed && prof.daily.tasks.every((t) => t.claimed)) {
    prof.daily.bonusClaimed = true;
    prof.chests += 1;
    bonusChest = true;
  }
  saveUnlockStore(store);
  return { ok: true, sparks: 15, bonusChest };
}

/** 每日修炼拿星章时，同步赠 1 个星火宝箱并计数 */
function grantStamp(prof: UnlockProfile) {
  prof.counters.dailyStamps++;
  prof.chests++;
  prof.sparks += 15;
}

export function recordDailyStampUnlock(key: string, now = Date.now(), stamped = true, reviewed = false) {
  const store = loadUnlockStore(now);
  const prof = getUnlockProfile(key, now, store);
  const before = prof.glory.total;
  if (stamped && prof.glory.stamp !== dayKey(now)) {
    prof.glory.stamp = dayKey(now);
    prof.glory.total += POINTS.daily;
    grantStamp(prof);
  }
  if (reviewed) prof.glory.total += POINTS.review;
  evaluateUnlocks(prof, emptyGain());
  const saved = saveUnlockStore(store);
  const hero = GUARDIANS.find(g => g.score > before && g.score <= prof.glory.total);
  return { saved, hero, gained: prof.glory.total-before };
}

/** 对局结束统一结算：星火、每 10 题宝箱、每日任务进度、24 成就与自动解锁 */
export function settleUnlocks(
  battle: BattleParams,
  summary: BattleSummary | CoopSummary,
  now = Date.now(),
  participation?: Record<PlayerId, Participation>,
): UnlockSettlement {
  if (battle.trial) return { players: {} };
  const store = loadUnlockStore(now);
  const isCoop = 'outcome' in summary;
  const subject: Subject = battle.choicePack ? battle.choicePack.subject : 'english';
  const result: UnlockSettlement = { players: {} };

  for (let i = 0; i < PLAYERS.length; i++) {
    const side = PLAYERS[i];
    if (side === 'p2' && (battle.ai || battle.config.solo)) continue;
    const key = profileKey(battle, side);
    const prof = getUnlockProfile(key, now, store);
    const gain = emptyGain();
    const stat = summary.players[side];

    const play = participation?.[side];
    const stamp = prof.glory.stamp;
    gain.glory = awardGlory(prof.glory, battle, summary, side, play, now);
    if (prof.glory.stamp !== stamp) {
      grantStamp(prof);
      gain.sparksGained += 15;
      gain.chestsGained++;
    }

    // 每日打卡保底
    const today = dayKey(now);
    if (!prof.loginDays.includes(today)) {
      const yesterday = dayKey(now - 86400000);
      prof.streakDays = prof.loginDays.includes(yesterday) ? prof.streakDays + 1 : 1;
      prof.loginDays.push(today);
    }

    const correct = stat.correct;
    const baseSparks = correct * 2 + 5;
    prof.sparks += baseSparks;
    gain.sparksGained += baseSparks;

    // 计数更新
    const c = prof.counters;
    c.games += 1;
    c.totalCorrect += correct;
    c.bySubject[subject] += correct;
    if (stat.maxCombo > c.bestStreak) c.bestStreak = stat.maxCombo;
    if (stat.answered >= 5 && stat.wrong === 0 && stat.timeouts === 0) {
      c.perfectGames += 1;
    }

    // 每累计答对 10 题自动送 1 个星火宝箱（0 分熟题不计入）
    const chestCorrect = play && typeof play.effectiveCorrect === 'number' ? play.effectiveCorrect : correct;
    const totalForChest = c.chestRemainder + chestCorrect;
    const earnedChests = Math.floor(totalForChest / CHEST_EVERY_CORRECT);
    c.chestRemainder = totalForChest % CHEST_EVERY_CORRECT;
    if (earnedChests > 0) {
      prof.chests += earnedChests;
      gain.chestsGained += earnedChests;
    }

    if (isCoop) {
      const coop = summary as CoopSummary;
      if (coop.outcome === 'cleared') {
        c.coopWins += 1;
        if (coop.dragon) c.dragonWins += 1;
        if (!coop.players.p1.down && !coop.players.p2.down) c.noDownCoopWins += 1;
      }
    } else {
      const duel = summary as BattleSummary;
      if (duel.winner === side) {
        if (stat.hpLeft >= battle.config.maxHp) c.flawlessGames += 1;
        if (stat.hpLeft <= battle.config.maxHp * 0.25) c.comebackWins += 1;
        if (stat.hpLeft === 1) c.shieldWins += 1;
      }
    }

    // 推进每日 3 任务（含科学题包 / 星火奇遇轻引导任务）
    const isSparkRun = Boolean(battle.sparkRun || battle.config.sparkRun);
    for (let j = 0; j < prof.daily.tasks.length; j++) {
      const t = prof.daily.tasks[j];
      const wasDone = t.progress >= t.goal;
      if (t.id === 'correct8') t.progress = Math.min(t.goal, t.progress + correct);
      else if (t.id === 'streak3') t.progress = Math.min(t.goal, Math.max(t.progress, stat.maxCombo));
      else if (t.id === 'play1') t.progress = Math.min(t.goal, t.progress + 1);
      else if (t.id === 'science1' && subject === 'science') t.progress = Math.min(t.goal, t.progress + 1);
      else if (t.id === 'sparkRun1' && isSparkRun) t.progress = Math.min(t.goal, t.progress + 1);
      if (!wasDone && t.progress >= t.goal) gain.completedTasks.push(t.label);
    }

    // 旧档迁移：手动合成时代攒下的碎片，结算时自动消化成新贴纸（集组奖励计入星火收获）。
    while (prof.shards >= SHARDS_PER_SYNTH && prof.stickers.length < STICKERS.length) {
      if (!autoSynthesize(prof, Math.random, gain)) break;
    }

    evaluateUnlocks(prof, gain);
    result.players[side] = gain;
  }

  result.saved = saveUnlockStore(store);
  return result;
}

/**
 * 碎片保底内部实现：满 3 碎片自动合成 1 张尚未拥有的新贴纸。
 * 碎片不再是玩家可见货币，孩子无需理解与手动操作；旧档攒下的碎片在开箱或结算时自动消化。
 */
function autoSynthesize(
  prof: UnlockProfile,
  rand: () => number,
  gain: PlayerUnlockGain,
): { sticker: StickerDef; groupBonus?: StickerGroup } | undefined {
  if (prof.shards < SHARDS_PER_SYNTH) return undefined;
  const missing = STICKERS.filter((s) => !prof.stickers.includes(s.id));
  if (!missing.length) return undefined;
  prof.shards -= SHARDS_PER_SYNTH;
  const picked = missing[Math.floor(rand() * missing.length)] || missing[0];
  prof.stickers.push(picked.id);
  let groupBonus: StickerGroup | undefined;
  const groupStickers = STICKERS.filter((s) => s.group === picked.group);
  if (!prof.completedGroups.includes(picked.group) && groupStickers.every((s) => prof.stickers.includes(s.id))) {
    prof.completedGroups.push(picked.group);
    prof.sparks += 60;
    gain.sparksGained += 60;
    groupBonus = picked.group;
  }
  return { sticker: picked, ...(groupBonus ? { groupBonus } : {}) };
}

/** 开启 1 个星火宝箱，抽 1 张百兽星图鉴贴纸；重复自动攒保底，满 3 自动合成新卡，集齐后重复转星火 */
export function openChest(key: string, rand: () => number = Math.random, now = Date.now()): {
  ok: boolean;
  sticker?: StickerDef;
  isDuplicate?: boolean;
  groupBonus?: StickerGroup;
  autoSynth?: { sticker: StickerDef; groupBonus?: StickerGroup };
  dupSparks?: number;
  gain?: PlayerUnlockGain;
} {
  const store = loadUnlockStore(now);
  const prof = getUnlockProfile(key, now, store);
  if (prof.chests <= 0) return { ok: false };
  prof.chests -= 1;

  // 按稀有度权重抽取：普通 60%，稀有 28%，闪卡 12%
  const r = rand();
  const tier = r < 0.6 ? 'common' : r < 0.88 ? 'rare' : 'foil';
  const pool = STICKERS.filter((s) => s.rarity === tier);
  const picked = pool[Math.floor(rand() * pool.length)] || STICKERS[0];

  const isDuplicate = prof.stickers.includes(picked.id);
  let groupBonus: StickerGroup | undefined;
  let autoSynth: { sticker: StickerDef; groupBonus?: StickerGroup } | undefined;
  let dupSparks = 0;
  const gain = emptyGain();

  if (isDuplicate) {
    if (prof.stickers.length >= STICKERS.length) {
      // 图鉴已集齐：重复直接转星火，不再攒无用的碎片。
      dupSparks = DUP_SPARKS_WHEN_FULL;
      prof.sparks += dupSparks;
      gain.sparksGained += dupSparks;
    } else {
      prof.shards += 1;
      autoSynth = autoSynthesize(prof, rand, gain);
    }
  } else {
    prof.stickers.push(picked.id);
    // 检查该系列 6 张是否全部集齐
    const groupStickers = STICKERS.filter((s) => s.group === picked.group);
    if (!prof.completedGroups.includes(picked.group) && groupStickers.every((s) => prof.stickers.includes(s.id))) {
      prof.completedGroups.push(picked.group);
      prof.sparks += 60;
      gain.sparksGained += 60;
      groupBonus = picked.group;
    }
    // 旧档可能攒着 ≥3 碎片：开箱时一并自动消化。
    if (prof.shards >= SHARDS_PER_SYNTH) autoSynth = autoSynthesize(prof, rand, gain);
  }

  evaluateUnlocks(prof, gain);
  saveUnlockStore(store);
  return {
    ok: true, sticker: picked, isDuplicate, groupBonus,
    ...(autoSynth ? { autoSynth } : {}),
    ...(dupSparks ? { dupSparks } : {}),
    gain,
  };
}

export type ShopCategory = 'pet' | 'title' | 'theme' | 'effect' | 'frame';

/** 用星火购买解锁装扮 */
export function buyUnlockItem(key: string, category: ShopCategory, id: string, now = Date.now()): {
  ok: boolean;
  reason?: string;
} {
  const store = loadUnlockStore(now);
  const prof = getUnlockProfile(key, now, store);

  let cost = 0;
  let owned = false;
  if (category === 'pet') {
    const def = PETS.find((x) => x.id === id);
    if (!def || def.cost <= 0) return { ok: false, reason: '完成卡片上的目标就能领养哦！' };
    cost = def.cost;
    owned = prof.pets.includes(def.id);
  } else if (category === 'title') {
    const def = TITLES.find((x) => x.id === id);
    if (!def || def.cost <= 0) return { ok: false, reason: '完成卡片上的目标就能获得哦！' };
    cost = def.cost;
    owned = prof.titles.includes(def.id);
  } else if (category === 'theme') {
    const def = UNLOCK_THEMES.find((x) => x.id === id);
    if (!def) return { ok: false, reason: '主题不存在' };
    cost = def.cost;
    owned = prof.themes.includes(def.id);
  } else if (category === 'effect') {
    const def = HIT_EFFECTS.find((x) => x.id === id);
    if (!def) return { ok: false, reason: '特效不存在' };
    cost = def.cost;
    owned = prof.effects.includes(def.id);
  } else if (category === 'frame') {
    const def = HUD_FRAMES.find((x) => x.id === id);
    if (!def) return { ok: false, reason: '边框不存在' };
    cost = def.cost;
    owned = prof.frames.includes(def.id);
  }

  if (owned) return { ok: false, reason: '已经拥有' };
  if (prof.sparks < cost) return { ok: false, reason: `星火还不够，需要 ${cost} 颗星火哦` };
  prof.sparks -= cost;

  if (category === 'pet') prof.pets.push(id as PetId);
  else if (category === 'title') prof.titles.push(id as TitleId);
  else if (category === 'theme') prof.themes.push(id as UnlockThemeId);
  else if (category === 'effect') prof.effects.push(id as EffectId);
  else if (category === 'frame') prof.frames.push(id as FrameId);

  saveUnlockStore(store);
  return { ok: true };
}

/** 装备/卸下宠物、头衔、命中特效或血条框 */
export function equipUnlockItem(
  key: string,
  slot: 'pet' | 'title' | 'effect' | 'frame' | 'costume',
  id: string | undefined,
  now = Date.now(),
): boolean {
  const store = loadUnlockStore(now);
  const prof = getUnlockProfile(key, now, store);
  if (slot === 'costume') {
    if (id !== undefined && !canWear(Number(id), prof.counters.totalCorrect)) return false;
    prof.equipped.costume = id === undefined ? undefined : Number(id);
  } else if (slot === 'pet') {
    if (id && !prof.pets.includes(id as PetId)) return false;
    prof.equipped.pet = id as PetId | undefined;
  } else if (slot === 'title') {
    if (id && !prof.titles.includes(id as TitleId)) return false;
    prof.equipped.title = id as TitleId | undefined;
  } else if (slot === 'effect') {
    if (!id || !prof.effects.includes(id as EffectId)) return false;
    prof.equipped.effect = id as EffectId;
  } else if (slot === 'frame') {
    if (!id || !prof.frames.includes(id as FrameId)) return false;
    prof.equipped.frame = id as FrameId;
  }
  saveUnlockStore(store);
  return true;
}

/** 判断某主题是否已对当前玩家解锁（基础 3 套始终开放） */
export function isThemeUnlocked(theme: string, key: string, now = Date.now()): boolean {
  if (theme === 'night' || theme === 'academy' || theme === 'sunset') return true;
  const prof = getUnlockProfile(key, now);
  return prof.themes.includes(theme as UnlockThemeId);
}

/** 查询当前待处理红点总数（未开宝箱 + 可领每日任务 + 可领打卡奖励） */
export function pendingUnlockBadgeCount(key: string, now = Date.now()): number {
  const prof = getUnlockProfile(key, now);
  let n = prof.chests;
  for (let i = 0; i < prof.daily.tasks.length; i++) {
    const t = prof.daily.tasks[i];
    if (!t.claimed && t.progress >= t.goal) n++;
  }
  for (let i = 0; i < STREAK_MILESTONES.length; i++) {
    const m = STREAK_MILESTONES[i];
    if (prof.streakDays >= m.day && !prof.streakClaimed.includes(m.day)) n++;
  }
  return n;
}

/** 装扮工坊里是否有当前星火买得起的未拥有项目（用于红点提醒） */
export function canAffordWorkshop(prof: UnlockProfile): boolean {
  for (let i = 0; i < UNLOCK_THEMES.length; i++) {
    const t = UNLOCK_THEMES[i];
    if (!prof.themes.includes(t.id) && t.cost > 0 && prof.sparks >= t.cost) return true;
  }
  for (let i = 0; i < HIT_EFFECTS.length; i++) {
    const e = HIT_EFFECTS[i];
    if (!prof.effects.includes(e.id) && e.cost > 0 && prof.sparks >= e.cost) return true;
  }
  for (let i = 0; i < HUD_FRAMES.length; i++) {
    const f = HUD_FRAMES[i];
    if (!prof.frames.includes(f.id) && f.cost > 0 && prof.sparks >= f.cost) return true;
  }
  for (let i = 0; i < TITLES.length; i++) {
    const ti = TITLES[i];
    if (!prof.titles.includes(ti.id) && ti.cost > 0 && prof.sparks >= ti.cost) return true;
  }
  return false;
}

/** 星灵栏里是否有当前星火可领养的新伙伴（用于红点提醒） */
export function canAffordPet(prof: UnlockProfile): boolean {
  for (let i = 0; i < PETS.length; i++) {
    const p = PETS[i];
    if (!prof.pets.includes(p.id) && p.cost > 0 && prof.sparks >= p.cost) return true;
  }
  return false;
}

/** 星火奇遇额外星火/宝箱发奖入口（仅累加星火与宝箱并评估解锁，不改动旧字段结构）。 */
export function grantSparkRunBonus(
  key: string,
  reward: { sparks?: number; chests?: number },
  now = Date.now(),
): boolean {
  const addSparks = Math.max(0, Math.floor(reward.sparks || 0));
  const addChests = Math.max(0, Math.floor(reward.chests || 0));
  if (addSparks === 0 && addChests === 0) return true;
  const store = loadUnlockStore(now);
  const prof = getUnlockProfile(key, now, store);
  prof.sparks += addSparks;
  prof.chests += addChests;
  evaluateUnlocks(prof, emptyGain());
  saveUnlockStore(store);
  return true;
}

/** 领取星火奇遇每周 4 枚印章传说大宝箱：+80 星火 + 1 张必出未拥有贴纸（优先闪卡/稀有）；全满则赠 +150 星火。 */
export function claimWeeklySparkRunChest(
  key: string,
  rand: () => number = Math.random,
  now = Date.now(),
): {
  ok: boolean;
  sticker?: StickerDef;
  groupBonus?: StickerGroup;
  sparksGained: number;
  allFull?: boolean;
} {
  const store = loadUnlockStore(now);
  const prof = getUnlockProfile(key, now, store);
  const missing = STICKERS.filter((s) => !prof.stickers.includes(s.id));
  if (!missing.length) {
    prof.sparks += 150;
    evaluateUnlocks(prof, emptyGain());
    saveUnlockStore(store);
    return { ok: true, sparksGained: 150, allFull: true };
  }
  // 优先抽未拥有的闪卡，其次稀有，再次普通
  const foils = missing.filter((s) => s.rarity === 'foil');
  const rares = missing.filter((s) => s.rarity === 'rare');
  const pool = foils.length ? foils : rares.length ? rares : missing;
  const picked = pool[Math.floor(rand() * pool.length)] || pool[0];
  prof.stickers.push(picked.id);
  let sparksGained = 80;
  prof.sparks += 80;
  let groupBonus: StickerGroup | undefined;
  const groupStickers = STICKERS.filter((s) => s.group === picked.group);
  if (!prof.completedGroups.includes(picked.group) && groupStickers.every((s) => prof.stickers.includes(s.id))) {
    prof.completedGroups.push(picked.group);
    prof.sparks += 60;
    sparksGained += 60;
    groupBonus = picked.group;
  }
  evaluateUnlocks(prof, emptyGain());
  saveUnlockStore(store);
  return { ok: true, sticker: picked, ...(groupBonus ? { groupBonus } : {}), sparksGained };
}
