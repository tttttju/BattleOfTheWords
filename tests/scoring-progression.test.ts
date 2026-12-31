import { beforeEach, describe, expect, it } from 'vitest';
import { awardGlory, POINTS, readGlory } from '../src/core/progression/glory';
import { removeKey } from '../src/core/platform/kv';
import { defaultMasteryStore, ensureProfile, MasterySession, wordKey } from '../src/core/learning/mastery';
import {
  battlePackKey,
  computePeakTier,
  computePeakTiersBySubject,
  downgradeMultiplier,
  graduatedGameMultiplier,
  scoreMultiplierFor,
  TIER_BASE_POINTS,
  TIER_BREAKTHROUGH_POINTS,
  tierForBattle,
  tierForChoiceEntry,
  tierForWordList,
  tierForWordListId,
  isBattlePackGraduated,
  nextTierTarget,
  shouldSuggestNextTier,
} from '../src/core/learning/tier';
import {
  getUnlockProfile,
  loadUnlockStore,
  saveUnlockStore,
  settleUnlocks,
  UNLOCKS_KEY,
} from '../src/core/progression/unlocks';
import { MASTERY_KEY, saveMastery } from '../src/core/learning/mastery';
import { DEFAULT_CONFIG, type BattleParams, type BattleQuestion, type BattleSummary, type ChoicePack } from '../src/core/types';
import { choicePackById, studyGradesFor } from '../src/data/choice-packs';

const NOW = new Date(2026, 11, 16, 10, 0, 0).getTime();

function wordsFor(listId: string) {
  return ['apple', 'banana', 'cat', 'dog'].map((en, i) => ({ en, zh: '词' + i, src: listId }));
}

function makeBattle(listId = 'builtin-english-grade-1', names = { p1: '小明', p2: '小红' }): BattleParams {
  return {
    listId,
    listName: listId,
    words: wordsFor(listId),
    config: { ...DEFAULT_CONFIG, maxHp: 5000, mode: 'en2zh' },
    chars: { p1: 'blaze', p2: 'frost' },
    names,
  };
}

function question(id: number, en: string, src: string): BattleQuestion {
  return {
    id,
    mode: 'en2zh',
    prompt: en,
    options: ['甲', '乙', '丙', '丁'],
    answerIndex: 0,
    word: { en, zh: '词', src },
  };
}

function summary(winner: 'p1' | 'p2' | null = 'p1', correct = 1, maxCombo = 0): BattleSummary {
  const side = (c: number) => ({
    correct: c, wrong: 0, timeouts: 0, answered: c, accuracy: c > 0 ? 1 : 0,
    maxCombo, damageDealt: 0, hpLeft: 0, missedWords: [], missedChoices: [],
  });
  return { winner, durationMs: 30000, players: { p1: side(correct), p2: side(correct) } };
}

function setupMastery(name: string, items: Record<string, any>) {
  const store = defaultMasteryStore();
  const profile = ensureProfile(store, name, NOW);
  profile.items = items;
  saveMastery(store);
  return store;
}

describe('阶梯积分与防刷激励（F10）', () => {
  beforeEach(() => {
    removeKey(UNLOCKS_KEY);
    removeKey(MASTERY_KEY);
  });

  it('题目阶梯映射：内置年级/剑桥/自建统一正确，单题倍率按 b 温和递减', () => {
    expect(tierForWordListId('builtin-english-grade-1')).toBe(1);
    expect(tierForWordListId('builtin-english-grade-3')).toBe(1);
    expect(tierForWordListId('builtin-english-grade-5')).toBe(2);
    expect(tierForWordListId('builtin-cambridge-starters-all')).toBe(1);
    expect(tierForWordListId('builtin-cambridge-movers-all')).toBe(2);
    expect(tierForWordListId('builtin-cambridge-flyers-1')).toBe(2);
    expect(tierForWordListId('builtin-cambridge-ket-all')).toBe(3);
    expect(tierForWordListId('builtin-cambridge-pet-all')).toBe(3);
    expect(tierForWordListId('wl-custom')).toBe(2);
    expect(TIER_BASE_POINTS).toEqual({ 1: 1, 2: 2, 3: 3, 4: 4 });
    const customPack: ChoicePack = { id: 'cp-1', subject: 'math', name: '自建', grade: '小学', questions: [
      { id: 'q1', difficulty: 'challenge', prompt: '1+1', answer: '2', distractors: ['1', '3', '4'] },
    ], builtin: false };
    expect(tierForChoiceEntry(customPack, customPack.questions[0])).toBe(2);
    const builtinPack: ChoicePack = { ...customPack, id: 'builtin-math-x', builtin: true };
    expect(tierForChoiceEntry(builtinPack, builtinPack.questions[0])).toBe(3);
    expect(tierForBattle({ ...makeBattle(), choicePack: builtinPack })).toBe(3);

    expect(scoreMultiplierFor(0, false)).toMatchObject({ multiplier: 1, countsChest: true, kind: 'new' });
    expect(scoreMultiplierFor(2, false)).toMatchObject({ multiplier: 1, countsChest: true });
    expect(scoreMultiplierFor(3, false)).toMatchObject({ multiplier: 0.5, countsChest: true, kind: 'practice' });
    expect(scoreMultiplierFor(4, false)).toMatchObject({ multiplier: 0.25, countsChest: true, kind: 'practice' });
    expect(scoreMultiplierFor(5, false)).toMatchObject({ multiplier: 0, countsChest: false, kind: 'mastered' });
    expect(scoreMultiplierFor(5, true)).toMatchObject({ multiplier: 1, countsChest: true, kind: 'review' });
  });

  it('T1 四道 25% 题浮点累计后保底 +1，并计入宝箱有效答对数', () => {
    const battle = makeBattle('builtin-english-grade-1');
    const items: Record<string, any> = {};
    for (const w of battle.words) {
      items[wordKey(w.en)] = { b: 4, d: NOW + 86400000, r: 2, w: 0, l: NOW, en: w.en, zh: w.zh, src: 'builtin-english-grade-1' };
    }
    const store = setupMastery('小明', items);
    const session = new MasterySession(store, { p1: '小明', p2: '小红' }, { p1: true, p2: false }, () => NOW);
    battle.words.forEach((w, i) => {
      session.record('p1', question(i + 1, w.en, 'builtin-english-grade-1'), true, false, 'builtin-english-grade-1', 1);
    });
    session.save({ fair: false, weak: null, winner: 'p1' });
    const play = session.participation.p1;
    expect(play.scoredPoints).toBeCloseTo(1, 6); // 4 × 1 分 × 25%
    expect(play.effectiveCorrect).toBe(4);
    expect(play.newPoints).toBe(0);
    expect(play.practicePoints).toBeCloseTo(1, 6);
    const state = readGlory();
    const gain = awardGlory(state, battle, summary('p1', 4), 'p1', play, NOW)!;
    expect(gain.breakdown!.answerPoints).toBe(1);
    expect(gain.breakdown!.practicePoints).toBe(1);
    expect(gain.breakdown!.newPoints).toBe(0);
  });

  it('到期复习豁免：b=5 到期仍拿 100% 基础分 + 纠错 +3，并计入宝箱', () => {
    const battle = makeBattle('builtin-english-grade-4');
    const item = { b: 5, d: NOW - 1000, r: 3, w: 1, l: NOW - 86400000, en: 'apple', zh: '词', src: 'builtin-english-grade-4' };
    const store = setupMastery('小明', { [wordKey('apple')]: item });
    const session = new MasterySession(store, { p1: '小明', p2: '小红' }, { p1: true, p2: false }, () => NOW);
    session.record('p1', question(1, 'apple', 'builtin-english-grade-4'), true, true, 'builtin-english-grade-4', 2);
    session.save({ fair: false, weak: null, winner: 'p1' });
    const play = session.participation.p1;
    expect(play.scoredPoints).toBe(2);
    expect(play.effectiveCorrect).toBe(1);
    expect(play.masteredRepeats).toBe(0);
    expect(play.reviewed).toBe(1);
    const gain = awardGlory(readGlory(), battle, summary('p1', 1), 'p1', play, NOW)!;
    expect(gain.breakdown!.newPoints).toBe(2);
    expect(gain.breakdown!.masteredRepeats).toBe(0);
    expect(gain.breakdown!.reviewedPoints).toBe(POINTS.review);
    expect(gain.items).toContain('错题订正 +3');
    expect(session.participation.p1.effectiveCorrect).toBe(1);
  });

  it('毕业包连刷：T2～T4 100/50/25/0，T1 100/50/0，跨天重置', () => {
    expect([1, 2, 3, 4].map(n => graduatedGameMultiplier(2, n))).toEqual([1, 0.5, 0.25, 0]);
    expect([1, 2, 3, 4].map(n => graduatedGameMultiplier(4, n))).toEqual([1, 0.5, 0.25, 0]);
    expect([1, 2, 3, 4].map(n => graduatedGameMultiplier(1, n))).toEqual([1, 0.5, 0, 0]);

    const battleT1 = makeBattle('builtin-english-grade-1');
    const items: Record<string, any> = {};
    for (const w of battleT1.words) {
      items[wordKey(w.en)] = { b: 5, d: NOW + 86400000, r: 5, w: 0, l: NOW, en: w.en, zh: w.zh, src: 'builtin-english-grade-1' };
    }
    setupMastery('小明', items);
    const state = readGlory();
    const gamePoints: number[] = [];
    for (let i = 0; i < 4; i++) {
      const gain = awardGlory(state, battleT1, summary('p1', 1), 'p1', { skips: 0, reviewed: 0 }, NOW)!;
      gamePoints.push(gain.breakdown!.gamePoints);
    }
    expect(gamePoints).toEqual([10, 5, 0, 0]);
    const nextDay = awardGlory(state, battleT1, summary('p1', 1), 'p1', { skips: 0, reviewed: 0 }, NOW + 86400000)!;
    expect(nextDay.breakdown!.gamePoints).toBe(10);
    expect(nextDay.breakdown!.graduatedMultiplier).toBe(1);
  });

  it('降维衰减与低龄保护：peakTier≤2 永不触发，peakTier=3 打 T1 按 50%/25%/0%', () => {
    const tier3Items: Record<string, any> = {};
    for (let i = 0; i < 30; i++) {
      tier3Items['w:t' + i] = { b: 4, d: NOW, r: 2, w: 0, l: NOW, en: 't' + i, zh: '词', src: 'builtin-cambridge-ket-1' };
    }
    expect(computePeakTier(tier3Items)).toBe(3);
    const tier1Items: Record<string, any> = {};
    for (let i = 0; i < 30; i++) {
      tier1Items['w:u' + i] = { b: 4, d: NOW, r: 2, w: 0, l: NOW, en: 'u' + i, zh: '词', src: 'builtin-english-grade-1' };
    }
    expect(computePeakTier(tier1Items)).toBe(1);
    expect([1, 2, 3].map(n => downgradeMultiplier(n))).toEqual([0.5, 0.25, 0]);

    const battle = makeBattle('builtin-english-grade-1');
    const lowState = readGlory({ v: 1, total: 0, peakTier: 1 });
    const lowGain = awardGlory(lowState, battle, summary('p2', 1), 'p1', { skips: 0, reviewed: 0 }, NOW)!;
    expect(lowGain.breakdown!.downgraded).toBe(false);
    expect(lowGain.breakdown!.downgradeMultiplier).toBe(1);

    const highState = readGlory({ v: 1, total: 0, peakTier: 3 });
    const scaled: number[] = [];
    const answers: number[] = [];
    for (let i = 0; i < 3; i++) {
      const gain = awardGlory(highState, battle, summary('p2', 1), 'p1', { skips: 0, reviewed: 0 }, NOW)!;
      expect(gain.breakdown!.downgraded).toBe(true);
      scaled.push(gain.breakdown!.downgradeMultiplier);
      answers.push(gain.breakdown!.answerPoints);
    }
    expect(scaled).toEqual([0.5, 0.25, 0]);
    expect(answers).toEqual([1, 1, 0]);
  });

  it('双人独立结算：同一局内新手拿满分，已毕业玩家单独衰减', () => {
    const battle = makeBattle('builtin-english-grade-4');
    const items: Record<string, any> = {};
    for (const w of battle.words) {
      items[wordKey(w.en)] = { b: 5, d: NOW + 86400000, r: 5, w: 0, l: NOW, en: w.en, zh: w.zh, src: 'builtin-english-grade-4' };
    }
    setupMastery('小红', items);
    const stateP1 = readGlory();
    const stateP2 = readGlory({
      v: 1, total: 0,
      dayPlays: { day: '2026-12-16', packs: { [battlePackKey(battle)]: 1 } },
    });
    const p1Play = { skips: 0, reviewed: 0, scoredPoints: 4, effectiveCorrect: 2, masteredRepeats: 0, newPoints: 4, practicePoints: 0, duePoints: 0 };
    const p2Play = { skips: 0, reviewed: 0, scoredPoints: 0, effectiveCorrect: 0, masteredRepeats: 2, newPoints: 0, practicePoints: 0, duePoints: 0 };
    const sum = summary('p2', 2);
    const g1 = awardGlory(stateP1, battle, sum, 'p1', p1Play, NOW)!;
    const g2 = awardGlory(stateP2, battle, sum, 'p2', p2Play, NOW)!;
    expect(g1.breakdown!.newPoints).toBe(4);
    expect(g1.breakdown!.graduated).toBe(false);
    expect(g1.breakdown!.gamePoints).toBe(5);
    expect(g2.breakdown!.newPoints).toBe(0);
    expect(g2.breakdown!.masteredRepeats).toBe(2);
    expect(g2.breakdown!.repeatRatio).toBe(1);
    expect(g2.breakdown!.graduated).toBe(true);
    expect(g2.breakdown!.graduatedMultiplier).toBe(0.5);
    expect(g2.breakdown!.gamePoints).toBe(5);
  });

  it('首次跃级突破奖励只发一次（T2/T3/T4 分别 +20/+30/+50）', () => {
    expect(TIER_BREAKTHROUGH_POINTS).toEqual({ 2: 20, 3: 30, 4: 50 });
    const battle = makeBattle('builtin-english-grade-10');
    expect(tierForBattle(battle)).toBe(4);
    const state = readGlory();
    const first = awardGlory(state, battle, summary('p1', 4), 'p1', { skips: 0, reviewed: 0, scoredPoints: 0, effectiveCorrect: 4, masteredRepeats: 4, newPoints: 0, practicePoints: 0, duePoints: 0 }, NOW)!;
    expect(first.breakdown!.breakthrough).toBe(50);
    expect(first.items).toContain('高难度突破 +50');
    expect(state.tierCleared! & (1 << 4)).toBeTruthy();
    const second = awardGlory(state, battle, summary('p1', 4), 'p1', { skips: 0, reviewed: 0, scoredPoints: 0, effectiveCorrect: 4, masteredRepeats: 4, newPoints: 0, practicePoints: 0, duePoints: 0 }, NOW)!;
    expect(second.breakdown!.breakthrough).toBe(0);
  });

  it('每 10 题宝箱按有效答对数累加，排除 0 分熟题', () => {
    const now = NOW;
    const store = loadUnlockStore(now);
    const prof = getUnlockProfile('n:小明', now, store);
    prof.counters.chestRemainder = 9;
    saveUnlockStore(store);
    const battle = makeBattle('builtin-english-grade-4', { p1: '小明', p2: '' });
    const sum = summary('p1', 10);
    settleUnlocks(battle, sum, now, {
      p1: { skips: 0, reviewed: 0, scoredPoints: 4, effectiveCorrect: 5, masteredRepeats: 5, newPoints: 4, practicePoints: 0, duePoints: 0 },
      p2: { skips: 0, reviewed: 0 },
    });
    expect(getUnlockProfile('n:小明', now).counters.chestRemainder).toBe(4);
  });

  it('混合题包按每题自身阶梯计分；AI 难度倍率作用于有效得分', () => {
    const store = defaultMasteryStore();
    ensureProfile(store, '小明', NOW);
    const session = new MasterySession(store, { p1: '小明', p2: '' }, { p1: true, p2: false }, () => NOW);
    session.record('p1', question(1, 'apple', 'builtin-english-grade-1'), true, false, 'builtin-english-grade-1', 1);
    session.record('p1', question(2, 'banana', 'builtin-cambridge-ket-1'), true, false, 'builtin-cambridge-ket-1', 3);
    session.save({ fair: false, weak: null, winner: 'p1' });
    expect(session.participation.p1.scoredPoints).toBe(4);

    const battle = { ...makeBattle('builtin-english-grade-4'), ai: 'hard' as const };
    const state = readGlory();
    const gain = awardGlory(state, battle, summary('p1', 2), 'p1', {
      skips: 0, reviewed: 0, scoredPoints: 4, effectiveCorrect: 2, masteredRepeats: 0,
      newPoints: 4, practicePoints: 0, duePoints: 0, practiceCorrect: 0,
    }, NOW)!;
    expect(gain.breakdown!.aiMultiplier).toBe(1.25);
    expect(gain.breakdown!.answerPoints).toBe(5);
    expect(gain.breakdown!.newPoints).toBe(5);
    expect(gain.breakdown!.gamePoints).toBe(13);

    const forestBattle = { ...makeBattle('builtin-english-grade-1'), config: { ...DEFAULT_CONFIG, forest: 0 } };
    expect(isBattlePackGraduated(forestBattle, {}, 7)).toBe(true);
    expect(isBattlePackGraduated(forestBattle, {}, 3)).toBe(false);
  });

  it('挑战下一级推荐：同科下一单元或高一阶梯题包', () => {
    const eng = nextTierTarget(makeBattle('builtin-english-grade-1'));
    expect(eng).toMatchObject({ subject: 'english', listId: 'builtin-english-grade-2' });
    const grades = studyGradesFor('math');
    const term = grades[0].terms[0];
    const pack = choicePackById(term.topics[0].pack.id)!;
    const mathBattle: BattleParams = { ...makeBattle('builtin-animals'), choicePack: pack, words: [] };
    const next = nextTierTarget(mathBattle);
    expect(next).toMatchObject({ subject: 'math', packId: term.topics[1].pack.id });
  });

  it('旧存档缺少新字段时正常读写与结算', () => {
    const old = readGlory({ v: 1, total: 123, stamp: '2026-12-15', stages: [3] });
    expect(old.total).toBe(123);
    expect(old.peakTier).toBe(1);
    expect(old.tierCleared).toBe(0);
    expect(old.dayPlays).toEqual({ day: '', packs: {} });

    writeOldUnlocks();
    expect(getUnlockProfile('n:小明', NOW).glory.total).toBe(50);
    expect(getUnlockProfile('n:小明', NOW).glory.peakTier).toBe(1);
    const res = settleUnlocks(makeBattle('builtin-english-grade-4', { p1: '小明', p2: '' }), summary('p1', 1), NOW);
    expect(res.players.p1?.glory).toBeTruthy();
    expect(getUnlockProfile('n:小明', NOW).glory.peakTier).toBeGreaterThanOrEqual(1);
  });

  it('tierForWordList 对小学高年段与 Movers/Flyers 返回 T2 而非穿透回 T1', () => {
    expect(tierForWordList({ id: 'builtin-english-grade-3', grade: '小学', builtin: true })).toBe(1);
    expect(tierForWordList({ id: 'builtin-english-grade-4', grade: '小学', builtin: true })).toBe(2);
    expect(tierForWordList({ id: 'builtin-english-grade-6', grade: '小学', builtin: true })).toBe(2);
    expect(tierForWordList({ id: 'builtin-cambridge-starters-all', grade: '小学', builtin: true })).toBe(1);
    expect(tierForWordList({ id: 'builtin-cambridge-movers-all', grade: '小学', builtin: true })).toBe(2);
    expect(tierForWordList({ id: 'builtin-cambridge-flyers-all', grade: '小学', builtin: true })).toBe(2);
    expect(tierForWordList({ id: 'builtin-cambridge-ket-all', grade: '初中', builtin: true })).toBe(3);
  });

  it('刚达标毕业的那一局按开局前 graduatedBefore=false 结算，不提前衰减', () => {
    const battle = makeBattle('builtin-english-grade-4', { p1: '小明', p2: '' });
    // 模拟 saveMastery 已将词表全部写入 b=4（结算后已达标毕业）
    const store = defaultMasteryStore();
    const prof = ensureProfile(store, '小明', NOW);
    for (const w of battle.words) {
      prof.items[wordKey(w.en)] = { b: 4, d: NOW + 86400000, r: 4, w: 0, l: NOW, en: w.en, zh: w.zh, src: battle.listId };
    }
    writeKey('wordarena.mastery.v1', JSON.stringify(store));

    const glory = readGlory();
    // 当日第 1 局后，第 2 局开局前仍未毕业（graduatedBefore: false）
    glory.dayPlays = { day: '2026-12-16', packs: { [battlePackKey(battle)]: 1 } };
    const gain = awardGlory(glory, battle, summary('p1', 4), 'p1', {
      skips: 0, reviewed: 0, scoredPoints: 8, effectiveCorrect: 4, newPoints: 8, graduatedBefore: false,
    }, NOW)!;
    expect(gain.breakdown!.graduated).toBe(false);
    expect(gain.breakdown!.graduatedMultiplier).toBe(1);
  });

  it('舒适区轻松过关（≥8 题且正确率 ≥90%）或已练透时触发「下一级」推荐', () => {
    expect(shouldSuggestNextTier([{ answered: 7, accuracy: 1 }])).toBe(false);
    expect(shouldSuggestNextTier([{ answered: 10, accuracy: 0.85 }])).toBe(false);
    expect(shouldSuggestNextTier([{ answered: 8, accuracy: 0.9 }])).toBe(true);
    expect(shouldSuggestNextTier([{ answered: 18, accuracy: 1 }])).toBe(true);
    expect(shouldSuggestNextTier([{ repeatRatio: 0.5, answered: 2, accuracy: 0.5 }])).toBe(true);
    expect(shouldSuggestNextTier([{ decayed: true }])).toBe(true);
    expect(shouldSuggestNextTier([{ graduated: true }])).toBe(true);
  });

  it('A1 巅峰阶梯按学科分算：数学 T3 学英语 T1 不衰减，数学 T3 打数学 T1 仍衰减，旧档按 mastery 重算迁移', () => {
    const mathT3Items: Record<string, any> = {};
    for (let i = 0; i < 30; i++) {
      mathT3Items['c:math-q' + i] = {
        b: 4, d: NOW, r: 2, w: 0, l: NOW,
        src: 'builtin-math-grade-3',
        e: { id: 'math-q' + i, difficulty: 'challenge', prompt: 'p', answer: '1', distractors: ['2', '3', '4'] },
      };
    }
    const peaks = computePeakTiersBySubject(mathT3Items);
    expect(peaks).toEqual({ english: 1, math: 3, chinese: 1, science: 1 });
    setupMastery('小明', mathT3Items);

    // 旧档仅带全局 peakTier: 3（历史上因数学 T3 被拉高），迁移后按 mastery.items 重算，英语应为 T1 不衰减
    const legacyGlory = readGlory({ v: 1, total: 100, peakTier: 3 });
    const engT1 = makeBattle('builtin-english-grade-1', { p1: '小明', p2: '' });
    const engGain = awardGlory(legacyGlory, engT1, summary('p2', 2), 'p1', { skips: 0, reviewed: 0 }, NOW)!;
    expect(engGain.breakdown!.downgraded).toBe(false);
    expect(engGain.breakdown!.downgradeMultiplier).toBe(1);
    expect(legacyGlory.peakTiers).toEqual({ english: 1, math: 3, chinese: 1, science: 1 });
    expect(legacyGlory.peakTier).toBe(3);

    // 同一玩家打同学科数学 T1（basic）仍触发降维衰减 50%
    const mathT1Pack = choicePackById('builtin-math-grade-1-upper-add-to-10')!;
    const mathT1Battle: BattleParams = {
      ...makeBattle('builtin-animals', { p1: '小明', p2: '' }),
      listId: mathT1Pack.id,
      listName: mathT1Pack.name,
      words: [],
      choicePack: mathT1Pack,
    };
    const mathGain = awardGlory(legacyGlory, mathT1Battle, summary('p2', 2), 'p1', { skips: 0, reviewed: 0 }, NOW)!;
    expect(mathGain.breakdown!.downgraded).toBe(true);
    expect(mathGain.breakdown!.downgradeMultiplier).toBe(0.5);
  });
});

import { writeKey } from '../src/core/platform/kv';
function writeOldUnlocks() {
  writeKey(UNLOCKS_KEY, JSON.stringify({
    v: 1,
    profiles: {
      'n:小明': {
        sparks: 3, chests: 1,
        counters: { totalCorrect: 5, games: 2, bySubject: { english: 5, math: 0, chinese: 0, science: 0 } },
        glory: { v: 1, total: 50, stamp: '2026-12-15', stages: [1] },
      },
    },
  }));
}
