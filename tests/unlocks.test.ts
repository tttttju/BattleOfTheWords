import { beforeEach, describe, expect, it } from 'vitest';
import { removeKey } from '../src/core/kv';
import {
  SHARDS_PER_SYNTH,
  UNLOCKS_KEY,
  buyUnlockItem,
  canAffordPet,
  canAffordWorkshop,
  claimDailyTask,
  claimStreakReward,
  equipUnlockItem,
  getUnlockProfile,
  isThemeUnlocked,
  openChest,
  pendingUnlockBadgeCount,
  recordUnlockLogin,
  settleUnlocks,
  synthesizeSticker,
} from '../src/core/unlocks';
import { ACHIEVEMENTS, HIT_EFFECTS, HUD_FRAMES, PETS, STICKERS, TITLES, UNLOCK_THEMES } from '../src/data/unlock-catalog';
import { DEFAULT_CONFIG, type BattleParams, type BattleSummary } from '../src/core/types';

function makeBattle(over: Partial<BattleParams> = {}): BattleParams {
  return {
    listId: 'l1',
    listName: '动物',
    words: [],
    config: { ...DEFAULT_CONFIG },
    chars: { p1: 'blaze', p2: 'frost' },
    names: { p1: '小明', p2: '' },
    ai: 'normal',
    playMode: 'duel',
    ...over,
  };
}

function makeDuelSummary(correct: number, maxCombo = 5, winner: 'p1' | 'p2' = 'p1'): BattleSummary {
  return {
    winner,
    durationMs: 60000,
    players: {
      p1: {
        hpLeft: DEFAULT_CONFIG.maxHp,
        answered: correct,
        correct,
        wrong: 0,
        timeouts: 0,
        accuracy: 1,
        maxCombo,
        damageDealt: 3000,
        missedWords: [],
      },
      p2: {
        hpLeft: 0,
        answered: 3,
        correct: 1,
        wrong: 2,
        timeouts: 0,
        accuracy: 0.33,
        maxCombo: 1,
        damageDealt: 0,
        missedWords: [],
      },
    },
  };
}

describe('解锁与收藏扩展系统（U1～U3）', () => {
  beforeEach(() => {
    removeKey(UNLOCKS_KEY);
  });

  it('静态目录完整性：6 宠物、15 头衔、4 主题、24 成就、36 图鉴贴纸', () => {
    expect(PETS).toHaveLength(6);
    expect(TITLES).toHaveLength(15);
    expect(UNLOCK_THEMES).toHaveLength(4);
    expect(ACHIEVEMENTS).toHaveLength(24);
    expect(STICKERS).toHaveLength(36);
    expect(new Set(STICKERS.map((s) => s.id)).size).toBe(36);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(24);
  });

  it('首局结算即解锁小火狐、星火新秀、初入擂台成就并赠送星火宝箱，试玩局不计入', () => {
    const now = new Date(2026, 11, 14, 12, 0, 0).getTime();
    // 试玩局不计入
    const trialRes = settleUnlocks(makeBattle({ trial: { started: now, step: 0 } }), makeDuelSummary(10), now);
    expect(trialRes.players).toEqual({});

    const res = settleUnlocks(makeBattle(), makeDuelSummary(10, 5), now);
    const p1 = res.players.p1!;
    expect(p1.newPets).toContain('fire-fox');
    expect(p1.newTitles).toContain('rookie');
    expect(p1.newTitles).toContain('streak-wind');
    expect(p1.newAchievements).toContain('bt-first');
    expect(p1.chestsGained).toBeGreaterThanOrEqual(2); // 每10题1箱 + 初入擂台1箱 + 百发百中1箱
    expect(p1.sparksGained).toBeGreaterThan(25);

    const prof = getUnlockProfile('n:小明', now);
    expect(prof.equipped.pet).toBe('fire-fox');
    expect(prof.equipped.title).toBe('rookie');
    expect(prof.daily.tasks.every((t) => t.progress >= t.goal)).toBe(true);
    expect(pendingUnlockBadgeCount('n:小明', now)).toBeGreaterThan(0);
  });

  it('宝箱抽卡重复转碎片，满 3 碎片保底合成新卡', () => {
    const now = Date.now();
    settleUnlocks(makeBattle(), makeDuelSummary(20, 5), now);
    const key = 'n:小明';
    // 固定随机值，确保抽到同一张普通卡 4 次
    const fixedRand = () => 0.01;
    const first = openChest(key, fixedRand, now);
    expect(first.ok).toBe(true);
    expect(first.isDuplicate).toBe(false);

    // 再给 3 个宝箱
    for (let i = 0; i < SHARDS_PER_SYNTH; i++) {
      const dup = openChest(key, fixedRand, now);
      expect(dup.ok).toBe(true);
      expect(dup.isDuplicate).toBe(true);
    }
    expect(getUnlockProfile(key, now).shards).toBe(SHARDS_PER_SYNTH);

    const synth = synthesizeSticker(key, () => 0, now);
    expect(synth.ok).toBe(true);
    expect(synth.sticker).toBeTruthy();
    expect(synth.sticker!.id).not.toBe(first.sticker!.id);
    expect(getUnlockProfile(key, now).stickers).toHaveLength(2);
    expect(getUnlockProfile(key, now).shards).toBe(0);
  });

  it('星火工坊兑换特效/边框/主题并装备，且基础 3 主题始终开放', () => {
    const now = Date.now();
    const key = 'n:小明';
    expect(isThemeUnlocked('night', key, now)).toBe(true);
    expect(isThemeUnlocked('aurora', key, now)).toBe(false);

    // 赚足星火
    settleUnlocks(makeBattle(), makeDuelSummary(20, 10), now);
    expect(buyUnlockItem(key, 'effect', 'rainbow', now).ok).toBe(true);
    expect(equipUnlockItem(key, 'effect', 'rainbow', now)).toBe(true);
    expect(buyUnlockItem(key, 'frame', 'ice', now).ok).toBe(true);
    expect(equipUnlockItem(key, 'frame', 'ice', now)).toBe(true);
    expect(buyUnlockItem(key, 'theme', 'aurora', now).ok).toBe(true);
    expect(isThemeUnlocked('aurora', key, now)).toBe(true);

    const prof = getUnlockProfile('n:小明', now);
    expect(prof.equipped.effect).toBe('rainbow');
    expect(prof.equipped.frame).toBe('ice');
  });

  it('canAffordWorkshop 和 canAffordPet 正确判定红点提醒', () => {
    const base = getUnlockProfile('n:红点测试');
    expect(canAffordWorkshop({ ...base, sparks: 0 })).toBe(false);
    expect(canAffordPet({ ...base, sparks: 0 })).toBe(false);

    const minWorkshopCost = Math.min(
      ...UNLOCK_THEMES.map(t => t.cost),
      ...HIT_EFFECTS.map(e => e.cost),
      ...HUD_FRAMES.map(f => f.cost),
      ...TITLES.map(t => t.cost),
    );
    const minWorkshopPos = Math.min(
      ...[...UNLOCK_THEMES, ...HIT_EFFECTS, ...HUD_FRAMES, ...TITLES].map(x => x.cost).filter(c => c > 0),
    );
    expect(minWorkshopCost).toBeGreaterThanOrEqual(0);
    expect(canAffordWorkshop({ ...base, sparks: minWorkshopPos - 1 })).toBe(false);
    expect(canAffordWorkshop({ ...base, sparks: minWorkshopPos })).toBe(true);
    expect(canAffordWorkshop({
      ...base,
      sparks: 99999,
      themes: UNLOCK_THEMES.map(t => t.id),
      effects: HIT_EFFECTS.map(e => e.id),
      frames: HUD_FRAMES.map(f => f.id),
      titles: TITLES.map(t => t.id),
    })).toBe(false);

    const minPetPos = Math.min(...PETS.map(p => p.cost).filter(c => c > 0));
    expect(canAffordPet({ ...base, sparks: minPetPos - 1 })).toBe(false);
    expect(canAffordPet({ ...base, sparks: minPetPos })).toBe(true);
    expect(canAffordPet({ ...base, sparks: 99999, pets: PETS.map(p => p.id) })).toBe(false);
  });

  it('每日 3 任务全领额外赠宝箱，连续 3 天打卡解锁云朵猫与阶梯奖', () => {
    const d1 = new Date(2026, 11, 14, 10, 0, 0).getTime();
    const d2 = new Date(2026, 11, 15, 10, 0, 0).getTime();
    const d3 = new Date(2026, 11, 16, 10, 0, 0).getTime();
    const key = 'n:小红';

    recordUnlockLogin(key, d1);
    recordUnlockLogin(key, d2);
    const login3 = recordUnlockLogin(key, d3);
    expect(login3.streakDays).toBe(3);
    expect(login3.gain.newPets).toContain('cloud-cat');
    expect(claimStreakReward(key, 3, d3)).toBe(true);
    expect(claimStreakReward(key, 3, d3)).toBe(false); // 不可重复领

    settleUnlocks(makeBattle({ names: { p1: '小红', p2: '' } }), makeDuelSummary(10, 5), d3);
    expect(claimDailyTask(key, 'correct8', d3).ok).toBe(true);
    expect(claimDailyTask(key, 'streak3', d3).ok).toBe(true);
    const third = claimDailyTask(key, 'play1', d3);
    expect(third.ok).toBe(true);
    expect(third.bonusChest).toBe(true);
  });
});
