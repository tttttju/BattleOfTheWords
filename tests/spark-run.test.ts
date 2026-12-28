import { beforeEach, describe, expect, it } from 'vitest';
import {
  applyBlessingPick,
  applyForkChoice,
  BLESSINGS,
  BOSS_TRAITS,
  buildSparkRunBattle,
  clearSparkRun,
  createSparkRun,
  DAILY_CLIMATES,
  dailyClimate,
  detectResonance,
  draftBlessingOffer,
  isoWeekKey,
  loadSparkRun,
  loadSparkWeekly,
  markWeeklyChestClaimed,
  recordSparkStamp,
  rerollBlessingOffer,
  saveSparkRun,
  settleSparkRunStage,
  SPARK_RUN_KEY,
  WEEKLY_STAMP_GOAL,
  type SparkRunBattleMods,
} from '../src/core/modes/spark-run';
import {
  petCloudCatHealRatio,
  petEliminateCharges,
  petExtraTimeSec,
  petFireFoxBonusHits,
  petRainbowMothBonusSparks,
  petStarDragonBonusHits,
  SPARK_PET_SKILLS,
} from '../src/core/modes/spark-run-pets';
import { CoopEngine, COOP_RAGE_MAX, COOP_SMASH_HITS, createCoopBattle, createCoopChoiceBattle } from '../src/core/battle/coop';
import { createSparkRunPractice } from '../src/core/guide/guide-practice';
import { clearEvents, flushMetrics, loadEvents, track } from '../src/core/analytics/metrics';
import { applyAnswer, defaultMasteryStore, ensureProfile, MASTERY_KEY, saveMastery } from '../src/core/learning/mastery';
import { BACKUP_WHITELIST, buildBackup, validateBackup } from '../src/core/platform/backup';
import { loadSettings } from '../src/core/platform/storage';
import { readKey, removeKey, writeKey } from '../src/core/platform/kv';
import {
  claimWeeklySparkRunChest,
  getUnlockProfile,
  grantSparkRunBonus,
  loadUnlockStore,
  saveUnlockStore,
  UNLOCKS_KEY,
} from '../src/core/progression/unlocks';
import { STICKERS } from '../src/data/unlock-catalog';
import { COOP_MAX_HP, DEFAULT_CONFIG, type BattleConfig, type ChoiceEntry, type CoopSummary, type WordEntry } from '../src/core/types';

const SAMPLE_WORDS: WordEntry[] = [
  { en: 'apple', zh: '苹果' },
  { en: 'bridge', zh: '桥' },
  { en: 'cloud', zh: '云' },
  { en: 'dragon', zh: '龙' },
  { en: 'energy', zh: '能量' },
  { en: 'forest', zh: '森林' },
  { en: 'galaxy', zh: '星系' },
  { en: 'harbor', zh: '港口' },
];

function makeSummary(outcome: 'cleared' | 'defeated', p1Correct = 6, hpLeft = 1400): CoopSummary {
  return {
    outcome,
    targetHits: 6,
    hitsLanded: outcome === 'cleared' ? 6 : 3,
    comboStrikes: 1,
    smashStrikes: 0,
    ambushes: 0,
    durationMs: 30000,
    players: {
      p1: {
        correct: p1Correct,
        wrong: 0,
        timeouts: 0,
        answered: p1Correct,
        hpLeft,
        maxHp: COOP_MAX_HP,
        down: outcome === 'defeated',
        accuracy: 1,
        maxCombo: p1Correct,
        energyLeft: 0,
        missedWords: [],
      },
      p2: {
        correct: 0,
        wrong: 0,
        timeouts: 0,
        answered: 0,
        hpLeft: COOP_MAX_HP,
        maxHp: COOP_MAX_HP,
        down: false,
        accuracy: 0,
        maxCombo: 0,
        energyLeft: 0,
        missedWords: [],
      },
    },
  };
}

describe('星火奇遇 · 轻肉鸽核心引擎', () => {
  beforeEach(() => {
    removeKey(SPARK_RUN_KEY);
    removeKey(UNLOCKS_KEY);
  });

  it('包含 12 张祝福、7 种气候、7 位首领词条与 6 只星灵参战技', () => {
    expect(BLESSINGS).toHaveLength(12);
    expect(DAILY_CLIMATES).toHaveLength(7);
    expect(BOSS_TRAITS).toHaveLength(7);
    expect(Object.keys(SPARK_PET_SKILLS)).toHaveLength(6);
  });

  it('7 日气候按本地星期确定性映射：周日免费换牌、周二必出学习祝福、周六必遇巨龙', () => {
    const sun = new Date(2026, 11, 27, 10, 0).getTime(); // 2026-12-27 周日
    const tue = new Date(2026, 11, 29, 10, 0).getTime(); // 2026-12-29 周二
    const sat = new Date(2026, 11, 26, 10, 0).getTime(); // 2026-12-26 周六

    expect(dailyClimate(sun).id).toBe('star');
    expect(dailyClimate(tue).id).toBe('cocoon');
    expect(dailyClimate(sat).id).toBe('dragon');

    const sunRun = createSparkRun('p1', { solo: true, subject: 'english', listId: 'l1' }, sun);
    expect(sunRun.rerollsLeft).toBe(1);
    const offer1 = draftBlessingOffer(sunRun, 1);
    const rerolled = rerollBlessingOffer({ ...sunRun, draftOffer: offer1 });
    expect(rerolled.rerollsLeft).toBe(0);
    expect(rerolled.draftOffer).toHaveLength(3);

    const tueRun = createSparkRun('p1', { solo: true, subject: 'english', listId: 'l1' }, tue);
    const tueOffer = draftBlessingOffer(tueRun, 1);
    expect(tueOffer.some((id) => id === 'cocoon_crit' || id === 'error_shield' || id === 'insight_eye')).toBe(true);

    const satRun = createSparkRun('p1', { solo: true, subject: 'english', listId: 'l1' }, sat);
    expect(satRun.bossIndex).toBe(6);
  });

  it('完整三关流程：第 1 关 → 选祝福 → 第 2 关营地升级/宝箱怪 → 选第 2 张祝福 → 第 3 关通关盖印章', () => {
    const mon = new Date(2026, 11, 28, 12, 0).getTime(); // 2026-12-28 周一
    let run = createSparkRun('name:小明', { solo: true, subject: 'english', listId: 'l1' }, mon);
    saveSparkRun(run, mon);
    expect(loadSparkRun('name:小明', mon)?.stage).toBe(1);
    // 分玩家隔离
    expect(loadSparkRun('name:小红', mon)).toBeNull();

    // 第 1 关通关 → 翻牌三选一
    const s1 = settleSparkRunStage(run, makeSummary('cleared', 5, 1200), { mistakesFixed: 1, bonusSparks: 4 }, mon);
    expect(s1.run.phase).toBe('pick');
    expect(s1.run.draftOffer).toHaveLength(3);
    expect(s1.run.hpRatio.p1).toBeCloseTo(0.6, 2);

    // 选第 1 张祝福 → 进入第 2 关岔路
    run = applyBlessingPick(s1.run, 'cocoon_crit');
    expect(run.stage).toBe(2);
    expect(run.phase).toBe('fork');
    expect(run.blessings).toHaveLength(1);

    // 走星灵营地 → 回满血并升级第 1 张祝福到 ★2
    run = applyForkChoice(run, 'camp');
    const s2 = settleSparkRunStage(run, makeSummary('cleared', 3, 1000), {}, mon);
    expect(s2.run.phase).toBe('pick');
    expect(s2.run.hpRatio.p1).toBe(1);
    expect(s2.upgradedId).toBe('cocoon_crit');
    expect(s2.run.blessings[0].tier).toBe(2);

    // 选第 2 张同流派祝福 → 激活破茧学习共鸣，进入第 3 关
    run = applyBlessingPick(s2.run, 'error_shield');
    expect(run.stage).toBe(3);
    expect(run.phase).toBe('hub');
    expect(detectResonance(run.blessings)).toBe('learn');

    // 第 3 关首领通关（累计答对 5 + 3 + 8 = 16 >= 8）→ 盖今日印章 + 奖励宝箱
    const s3 = settleSparkRunStage(run, makeSummary('cleared', 8, 1600), { mistakesFixed: 2 }, mon);
    expect(s3.run.phase).toBe('report');
    expect(s3.run.outcome).toBe('cleared');
    expect(s3.bonusChests).toBeGreaterThanOrEqual(1);
    expect(s3.stampAdded).toBe(true);
    expect(loadSparkWeekly('name:小明', mon).stampDays).toHaveLength(1);

    clearSparkRun('name:小明', mon);
    expect(loadSparkRun('name:小明', mon)).toBeNull();
  });

  it('第 2 关选择黄金宝箱怪时：通关额外 +1 宝箱，未打完也不会团灭而是继续选祝福', () => {
    const mon = new Date(2026, 11, 28, 12, 0).getTime();
    let run = createSparkRun('p1', { solo: true, subject: 'english', listId: 'l1' }, mon);
    run = applyBlessingPick({ ...run, phase: 'pick' }, 'chain_bolt');
    run = applyForkChoice(run, 'chest');

    const failChest = settleSparkRunStage(run, makeSummary('defeated', 2, 2000), {}, mon);
    expect(failChest.run.phase).toBe('pick');
    expect(failChest.bonusChests).toBe(0);

    const winChest = settleSparkRunStage(run, makeSummary('cleared', 4, 2000), {}, mon);
    expect(winChest.run.phase).toBe('pick');
    expect(winChest.bonusChests).toBe(1);
  });

  it('每周 4 枚印章可领取 1 次传说大宝箱（必出未拥有贴纸优先闪卡/稀有 +80 星火；满图鉴赠 +150 星火；不可重复领取）', () => {
    const base = new Date(2026, 11, 28, 12, 0).getTime(); // 周一
    for (let d = 0; d < WEEKLY_STAMP_GOAL; d++) {
      const t = base + d * 86400000;
      const res = recordSparkStamp('p1', t);
      expect(res.added).toBe(true);
    }
    expect(isoWeekKey(base)).toBe(isoWeekKey(base + 3 * 86400000));
    expect(loadSparkWeekly('p1', base + 3 * 86400000).stampDays).toHaveLength(4);

    expect(markWeeklyChestClaimed('p1', base + 3 * 86400000)).toBe(true);
    // 不可重复领取
    expect(markWeeklyChestClaimed('p1', base + 3 * 86400000)).toBe(false);

    const reward = claimWeeklySparkRunChest('p1', () => 0, base + 3 * 86400000);
    expect(reward.ok).toBe(true);
    expect(reward.sticker?.rarity).toBe('foil');
    expect(reward.sparksGained).toBeGreaterThanOrEqual(80);
    expect(getUnlockProfile('p1', base).stickers).toContain(reward.sticker!.id);

    // 模拟全图鉴满收藏（预先标记图鉴成就，以精确验证满图鉴 +150 星火）
    const store = loadUnlockStore(base);
    const prof = getUnlockProfile('p1', base, store);
    prof.stickers = STICKERS.map((s) => s.id);
    prof.achievements = ['gr-stickers-10', 'gr-stickers-36'];
    const sparksBefore = prof.sparks;
    saveUnlockStore(store);
    const fullReward = claimWeeklySparkRunChest('p1', () => 0, base);
    expect(fullReward.allFull).toBe(true);
    expect(fullReward.sparksGained).toBe(150);
    expect(getUnlockProfile('p1', base).sparks).toBe(sparksBefore + 150);
  });

  it('6 只星灵的成长阶与星灵暴走加成都正确计算', () => {
    expect(petExtraTimeSec({ id: 'gear-owl', stage: 0 }, false)).toBe(2);
    expect(petExtraTimeSec({ id: 'gear-owl', stage: 3 }, true)).toBe(4);
    expect(petEliminateCharges({ id: 'ink-rabbit', stage: 3 }, 3, false)).toBe(2);
    expect(petFireFoxBonusHits({ id: 'fire-fox', stage: 3 }, 3, false)).toBe(2);
    expect(petFireFoxBonusHits({ id: 'fire-fox', stage: 1 }, 2, true)).toBe(1);
    expect(petCloudCatHealRatio({ id: 'cloud-cat', stage: 1 }, 0.5, false)).toBe(0.15);
    expect(petCloudCatHealRatio({ id: 'cloud-cat', stage: 1 }, 0.8, false)).toBe(0);
    expect(petStarDragonBonusHits({ id: 'star-dragon', stage: 3 }, true)).toBe(3);
    expect(petRainbowMothBonusSparks({ id: 'rainbow-moth', stage: 3 }, true)).toBe(35);
  });

  it('存档白名单包含 wordarena.sparkrun.v1 并能完整导出校验', () => {
    expect(BACKUP_WHITELIST).toContain(SPARK_RUN_KEY);
    const run = createSparkRun('p1', { solo: true, subject: 'english', listId: 'l1' });
    saveSparkRun(run);
    const bk = buildBackup();
    expect(bk.keys[SPARK_RUN_KEY]).toBeTruthy();
    const valid = validateBackup(JSON.stringify(bk));
    expect(valid.ok).toBe(true);
  });

  it('buildSparkRunBattle 生成合法合作对局参数且正确注入星火奇遇修饰', () => {
    const settings = loadSettings();
    let run = createSparkRun('p1', { solo: true, subject: 'english', listId: 'l1' });
    run = {
      ...run,
      blessings: [{ id: 'slow_clock', tier: 1, owner: 'shared' }, { id: 'cotton_guard', tier: 2, owner: 'shared' }],
    };
    const bp = buildSparkRunBattle(run, settings);
    expect(bp.playMode).toBe('coop');
    expect(bp.sparkRun?.stage).toBe(1);
    expect(bp.config.sparkRun?.blessings).toHaveLength(2);
    expect(bp.config.shields).toBe(2);
    expect(bp.config.timePerQuestion).toBeGreaterThanOrEqual(13);
  });

  it('grantSparkRunBonus 正确累加星火与宝箱', () => {
    const before = getUnlockProfile('name:星火测试');
    expect(grantSparkRunBonus('name:星火测试', { sparks: 35, chests: 2 })).toBe(true);
    const after = getUnlockProfile('name:星火测试');
    expect(after.sparks).toBe(before.sparks + 35);
    expect(after.chests).toBe(before.chests + 2);
  });
});

describe('星火奇遇 · CoopEngine 战斗钩子与零回归隔离', () => {
  function makeSparkConfig(mods: Partial<SparkRunBattleMods>, overrides: Partial<BattleConfig> = {}): BattleConfig {
    return {
      ...DEFAULT_CONFIG,
      solo: true,
      maxHp: COOP_MAX_HP,
      demonDamage: 250,
      shields: 0,
      sparkRun: {
        stage: 3,
        nodeKind: 'boss',
        bossIndex: 0,
        blessings: [],
        climateId: 'thunder',
        pets: {},
        initialHpRatio: { p1: 1, p2: 1 },
        weakKeys: [],
        ...mods,
      },
      ...overrides,
    };
  }

  it('破茧暴击 + 知错化盾：答错后再答对触发双倍命中、回血并累计 mistakesFixed', () => {
    const cfg = makeSparkConfig({
      blessings: [
        { id: 'cocoon_crit', tier: 1, owner: 'shared' },
        { id: 'error_shield', tier: 2, owner: 'shared' },
      ],
      initialHpRatio: { p1: 0.5, p2: 1 },
    });
    const engine = createCoopBattle(SAMPLE_WORDS, cfg, () => 0.1, 10);
    engine.start(0);
    const q1 = engine.state.players.p1.question!;
    // 先答错 1 题（扣血、记录 hadRecentWrong）
    engine.answer('p1', (q1.answerIndex + 1) % 4, 1000);
    const hpAfterWrong = engine.state.players.p1.hp;
    engine.update(2000); // 进下一题
    const q2 = engine.state.players.p1.question!;
    const evs = engine.answer('p1', q2.answerIndex, 3000);
    // 普攻 1 击 + 破茧暴击额外 1 击 = 2 击
    expect(engine.state.hitsLanded).toBe(2);
    expect(engine.state.players.p1.hp).toBeGreaterThan(hpAfterWrong);
    expect(engine.state.players.p1.shields).toBe(1); // tier 2 知错化盾追加 1 层护盾
    expect(engine.getSparkRunStats().mistakesFixed).toBe(1);
    expect(evs.some((e) => e.type === 'sparkFx')).toBe(true);
  });

  it('棉花护盾在星火奇遇中挡掉非致命反击（0 伤害）；经典合作保持仅挡致命一击不变', () => {
    // 1. 星火奇遇：满血答错，棉花护盾直接免伤
    const srCfg = makeSparkConfig({ blessings: [{ id: 'cotton_guard', tier: 1, owner: 'shared' }] }, { shields: 1 });
    const srEng = createCoopBattle(SAMPLE_WORDS, srCfg, () => 0.1, 10);
    srEng.start(0);
    const q = srEng.state.players.p1.question!;
    const srEvs = srEng.answer('p1', (q.answerIndex + 1) % 4, 1000);
    expect(srEng.state.players.p1.hp).toBe(COOP_MAX_HP);
    expect(srEng.state.players.p1.shields).toBe(0);
    expect(srEvs.some((e) => e.type === 'demonAttack' && e.shielded && e.damage === 0)).toBe(true);

    // 2. 经典合作（无 sparkRun）：满血答错照常扣 250 血，护盾留着挡致命一击
    const classicCfg: BattleConfig = { ...DEFAULT_CONFIG, solo: true, maxHp: COOP_MAX_HP, demonDamage: 250, shields: 1 };
    const classicEng = createCoopBattle(SAMPLE_WORDS, classicCfg, () => 0.1, 10);
    classicEng.start(0);
    const cq = classicEng.state.players.p1.question!;
    classicEng.answer('p1', (cq.answerIndex + 1) % 4, 1000);
    expect(classicEng.state.players.p1.hp).toBe(COOP_MAX_HP - 250);
    expect(classicEng.state.players.p1.shields).toBe(1);
  });

  it('闪电追击 + 超级必杀 + 星尘龙 + 滚烫外壳词条：重击伤害叠加无误，经典重击不变', () => {
    const cfg = makeSparkConfig({
      bossTraitId: 'lava',
      blessings: [
        { id: 'chain_bolt', tier: 1, owner: 'shared' },
        { id: 'super_nova', tier: 1, owner: 'shared' },
      ],
      pets: { p1: { id: 'star-dragon', stage: 1 } },
    });
    const eng = createCoopBattle(SAMPLE_WORDS, cfg, () => 0.2, 20);
    eng.start(0);
    // 攒满 4 格战意
    for (let i = 0; i < COOP_RAGE_MAX; i++) {
      const q = eng.state.players.p1.question!;
      eng.answer('p1', q.answerIndex, 1000 + i * 2000);
      eng.update(2000 + i * 2000);
    }
    const beforeSmash = eng.state.hitsLanded;
    // 2 连击 + 4 连击触发了 2 次闪电追击 → 4 普攻 + 2 雷击 = 6 击
    expect(beforeSmash).toBe(6);
    const smashEvs = eng.smash('p1', 10000);
    // 重击基础 2 + 超级必杀 2 + 滚烫外壳 1 + 星尘龙 1 = 6 击
    expect(eng.state.hitsLanded - beforeSmash).toBe(COOP_SMASH_HITS + 2 + 1 + 1);
    expect(smashEvs.some((e) => e.type === 'petSkill' && e.pet === 'star-dragon')).toBe(true);

    // 经典合作重击仍严格等于 COOP_SMASH_HITS
    const classicEng = createCoopBattle(SAMPLE_WORDS, { ...DEFAULT_CONFIG, solo: true, maxHp: COOP_MAX_HP }, () => 0.2, 20);
    classicEng.start(0);
    for (let i = 0; i < COOP_RAGE_MAX; i++) {
      const q = classicEng.state.players.p1.question!;
      classicEng.answer('p1', q.answerIndex, 1000 + i * 2000);
      classicEng.update(2000 + i * 2000);
    }
    classicEng.smash('p1', 10000);
    expect(classicEng.state.hitsLanded).toBe(COOP_RAGE_MAX + COOP_SMASH_HITS);
  });

  it('小火狐补刀 + 云朵猫低血治愈 + 机械巨人核心短路均生效', () => {
    const cfg = makeSparkConfig({
      bossTraitId: 'mech',
      pets: { p1: { id: 'cloud-cat', stage: 1 } },
      initialHpRatio: { p1: 0.4, p2: 1 },
      weakKeys: SAMPLE_WORDS.map((w) => 'w:' + w.en),
    });
    const eng = createCoopBattle(SAMPLE_WORDS, cfg, () => 0.1, 10);
    eng.start(0);
    const ambushBefore = eng.state.ambushAt;
    const hpBefore = eng.state.players.p1.hp;
    const q = eng.state.players.p1.question!;
    const evs = eng.answer('p1', q.answerIndex, 1000);
    expect(eng.state.players.p1.hp).toBeGreaterThan(hpBefore); // 云朵猫回血
    expect(eng.state.ambushAt).toBeGreaterThan(ambushBefore); // 机械巨人被薄弱词震晕推迟偷袭
    expect(evs.some((e) => e.type === 'petSkill' && e.pet === 'cloud-cat')).toBe(true);
    expect(evs.some((e) => e.type === 'sparkFx' && e.label.includes('核心短路'))).toBe(true);
  });

  it('星灵营地定向抽取错题/薄弱题，无错题时优雅降级为高阶挑战题', () => {
    removeKey(MASTERY_KEY);
    const settings = { ...loadSettings(), subject: 'math' as const, names: { p1: '营地测试', p2: '' } };
    let run = createSparkRun('n:营地测试', { solo: true, subject: 'math', listId: 'default' });
    run = applyBlessingPick({ ...run, phase: 'pick' }, 'cocoon_crit');
    run = applyForkChoice(run, 'camp');

    // 1. 无错题：自动降级为高阶挑战题（全为 challenge 或 intermediate）
    const noMissBattle = buildSparkRunBattle(run, settings);
    expect(noMissBattle.choicePack).toBeTruthy();
    const qsNoMiss = noMissBattle.choicePack!.questions;
    expect(qsNoMiss.length).toBeGreaterThanOrEqual(4);
    expect(qsNoMiss.every((q) => q.difficulty === 'challenge' || q.difficulty === 'intermediate')).toBe(true);

    // 2. 用真实掌握度引擎记录 4 道基础题答错：营地定向聚焦这 4 道错题
    const fullBattle = buildSparkRunBattle({ ...run, stage: 1, forkChoice: undefined }, settings);
    const targetWeak = fullBattle.choicePack!.questions.filter((q) => q.difficulty === 'basic').slice(0, 4);
    const ms = defaultMasteryStore();
    const prof = ensureProfile(ms, '营地测试');
    for (let i = 0; i < targetWeak.length; i++) {
      const entry = targetWeak[i];
      applyAnswer(prof, {
        id: i + 1,
        mode: 'choice',
        prompt: entry.prompt,
        options: [entry.answer, ...entry.distractors],
        answerIndex: 0,
        entry,
      }, false, Date.now());
    }
    saveMastery(ms);
    const weakBattle = buildSparkRunBattle(run, settings);
    expect(weakBattle.choicePack!.questions.map((q) => q.id).sort()).toEqual(targetWeak.map((q) => q.id).sort());
    removeKey(MASTERY_KEY);
  });

  it('极速聚能在慢答高难选择题（challenge/intermediate）时也能触发额外战意', () => {
    const hardChoices: ChoiceEntry[] = [
      { id: 'h1', difficulty: 'challenge', prompt: '难题1', answer: 'A', distractors: ['B', 'C', 'D'] },
      { id: 'h2', difficulty: 'intermediate', prompt: '难题2', answer: 'A', distractors: ['B', 'C', 'D'] },
      { id: 'h3', difficulty: 'challenge', prompt: '难题3', answer: 'A', distractors: ['B', 'C', 'D'] },
      { id: 'h4', difficulty: 'challenge', prompt: '难题4', answer: 'A', distractors: ['B', 'C', 'D'] },
    ];
    const cfg = makeSparkConfig({ blessings: [{ id: 'hard_charge', tier: 1, owner: 'shared' }] }, { timePerQuestion: 20 });
    const eng = createCoopChoiceBattle(hardChoices, cfg, () => 0.1, 10);
    eng.start(0);
    const q = eng.state.players.p1.question!;
    // 故意用 8 秒（慢答 > 4.5s）答对挑战题，仍应触发极速聚能（战意 +1 基础 +1 额外 = 2）
    const evs = eng.answer('p1', q.answerIndex, 8000);
    expect(eng.state.players.p1.rage).toBe(2);
    expect(evs.some((e) => e.type === 'sparkFx' && e.label.includes('极速聚能'))).toBe(true);
  });

  it('新手指引「翻牌选祝福」互动练习不修改正式存档，独立埋点事件合法写入', () => {
    const before = readKey(SPARK_RUN_KEY);
    const practice = createSparkRunPractice();
    expect(practice.state().step).toBe('pick');
    expect(practice.pickBlessing('cocoon_crit')).toBe(true);
    expect(practice.state().step).toBe('fork');
    expect(practice.pickFork('camp')).toBe(true);
    expect(practice.state().done).toBe(true);
    expect(practice.state().tier).toBe(2);
    expect(readKey(SPARK_RUN_KEY)).toBe(before);

    clearEvents();
    track({ e: 'spark_run_start', solo: true, subject: 'english', climate: 'cocoon', boss: 2 });
    track({ e: 'spark_run_stage', stage: 2, outcome: 'cleared', fork: 'camp', blessings: ['cocoon_crit:2'], fixed: 2 });
    track({ e: 'spark_run_end', outcome: 'cleared', stage: 3, blessings: ['cocoon_crit:2'], fixed: 3, chests: 1, stamp: true });
    flushMetrics();
    const evs = loadEvents();
    expect(evs.map((x) => x.e)).toEqual(['spark_run_start', 'spark_run_stage', 'spark_run_end']);
  });
});
