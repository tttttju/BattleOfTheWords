import { describe, expect, it } from 'vitest';
import { runCoopReplay, runDuelReplay, type CoopReplayAction, type DuelReplayAction } from '../src/core/battle/replay';
import { DEFAULT_CONFIG, type BattleConfig, type WordEntry } from '../src/core/types';
import { COOP_AMBUSH_INTERVAL_MS } from '../src/core/battle/coop';
import { awakening } from '../src/core/battle/awakening';
import { DEFAULT_BUDGETS, evaluateBudget } from '../scripts/check/budget-report.mjs';

const WORDS: WordEntry[] = [
  { en: 'apple', zh: '苹果' },
  { en: 'banana', zh: '香蕉' },
  { en: 'cat', zh: '猫' },
  { en: 'dog', zh: '狗' },
  { en: 'sun', zh: '太阳' },
  { en: 'moon', zh: '月亮' },
  { en: 'star', zh: '星星' },
  { en: 'rain', zh: '雨' },
  { en: 'tree', zh: '树' },
  { en: 'flower', zh: '花' },
];

describe('战斗确定性回放与三构建资源预算（N09）', () => {
  it('经典对战 + 5 题自动大招 + 跳过：固定种子两次回放完全一致', () => {
    const config: BattleConfig = { ...DEFAULT_CONFIG, maxHp: 3000, mode: 'en2zh', timePerQuestion: 10 };
    const actions: DuelReplayAction[] = [
      { atMs: 1000, type: 'answer', player: 'p1', correct: true },
      { atMs: 2000, type: 'answer', player: 'p1', correct: true },
      { atMs: 2500, type: 'answer', player: 'p2', correct: false },
      { atMs: 3000, type: 'answer', player: 'p1', correct: true },
      { atMs: 4000, type: 'answer', player: 'p1', correct: true },
      { atMs: 5000, type: 'answer', player: 'p1', correct: true }, // 第 5 题触发自动大招
      { atMs: 6000, type: 'skip', player: 'p2' },
    ];
    const r1 = runDuelReplay({ seed: 2026, words: WORDS, config, actions });
    const r2 = runDuelReplay({ seed: 2026, words: WORDS, config, actions });
    expect(r1.battleHash).toBe(r2.battleHash);
    expect(r1.summary).toEqual(r2.summary);
    expect(r1.events.some((e) => e.type === 'super' && e.from === 'p1')).toBe(true);
  });

  it('英雄进阶技能（强化 / 守护 / 爆发）+ 觉醒判定 + 3D→2D 回退不改变战斗结果', () => {
    const config: BattleConfig = {
      ...DEFAULT_CONFIG,
      maxHp: 3000,
      mode: 'en2zh',
      timePerQuestion: 10,
      heroes: { p1: 'blaze', p2: 'frost' },
    };
    const baseActions: DuelReplayAction[] = [
      { atMs: 1000, type: 'answer', player: 'p1', correct: true },
      { atMs: 1800, type: 'answer', player: 'p1', correct: true },
      { atMs: 2600, type: 'answer', player: 'p1', correct: true },
      { atMs: 3400, type: 'answer', player: 'p1', correct: true },
      { atMs: 4200, type: 'answer', player: 'p1', correct: true },
      { atMs: 4500, type: 'boost', player: 'p1' },
      { atMs: 5200, type: 'answer', player: 'p2', correct: true },
      { atMs: 5800, type: 'answer', player: 'p2', correct: true },
      { atMs: 6400, type: 'answer', player: 'p2', correct: true },
      { atMs: 7000, type: 'answer', player: 'p2', correct: true },
      { atMs: 7600, type: 'answer', player: 'p2', correct: true },
      { atMs: 7900, type: 'guard', player: 'p2' },
      { atMs: 8600, type: 'answer', player: 'p1', correct: true },
      { atMs: 9200, type: 'answer', player: 'p1', correct: true },
      { atMs: 9800, type: 'answer', player: 'p1', correct: true },
      { atMs: 10400, type: 'answer', player: 'p1', correct: true },
      { atMs: 11000, type: 'answer', player: 'p1', correct: true },
      { atMs: 11200, type: 'super', player: 'p1' },
    ];
    // 场景 A：全程 2D
    const pure2d = runDuelReplay({ seed: 99, words: WORDS, config, initialRender: '2d', actions: baseActions });
    // 场景 B：3D 开局，第 6 秒触发 WebGL 上下文丢失回退到 2D
    const withFallback = runDuelReplay({
      seed: 99,
      words: WORDS,
      config,
      initialRender: '3d',
      actions: [...baseActions, { atMs: 6000, type: 'fallback2d', reason: 'webglcontextlost' }],
    });

    expect(withFallback.renderTransitions).toHaveLength(1);
    expect(withFallback.renderTransitions[0]).toMatchObject({ from: '3d', to: '2d', reason: 'webglcontextlost' });
    // 回退后战斗结果、伤害与事件哈希与纯 2D 逐帧一致
    expect(withFallback.battleHash).toBe(pure2d.battleHash);
    expect(withFallback.summary).toEqual(pure2d.summary);
    // 验证觉醒状态可由连击确定性触发（展翼觉醒）
    expect(awakening(pure2d.summary.players.p1.maxCombo).wings).toBe(true);
  });

  it('双人合作打恶魔：反击（ambush）、重击（smash）、合体（joinHands）与回退可确定性重放', () => {
    const config: BattleConfig = { ...DEFAULT_CONFIG, maxHp: 3000, mode: 'en2zh', timePerQuestion: 10 };
    const actions: CoopReplayAction[] = [
      { atMs: 1000, type: 'answer', player: 'p1', correct: true },
      { atMs: 1500, type: 'answer', player: 'p2', correct: true },
      { atMs: 2500, type: 'answer', player: 'p1', correct: true },
      { atMs: 3000, type: 'answer', player: 'p2', correct: false }, // 触发恶魔反击 demonAttack
      { atMs: 4000, type: 'answer', player: 'p1', correct: true },
      { atMs: 4500, type: 'answer', player: 'p2', correct: true },
      { atMs: 4800, type: 'smash', player: 'p1' },
      { atMs: 5200, type: 'fallback2d', reason: 'webglcontextlost' },
      { atMs: 5500, type: 'joinHands', player: 'p1' },
      { atMs: 5600, type: 'joinHands', player: 'p2' },
      { atMs: COOP_AMBUSH_INTERVAL_MS + 6000, type: 'tick' },
    ];
    const r1 = runCoopReplay({ seed: 777, words: WORDS, config, targetHits: 12, initialRender: '3d', actions });
    const r2 = runCoopReplay({ seed: 777, words: WORDS, config, targetHits: 12, initialRender: '2d', actions: actions.filter((a) => a.type !== 'fallback2d') });
    expect(r1.battleHash).toBe(r2.battleHash);
    expect(r1.summary).toEqual(r2.summary);
    expect(r1.events.some((e) => e.type === 'demonAttack' || e.type === 'ambush')).toBe(true);
    expect(r1.events.some((e) => e.type === 'smash' || e.type === 'hit')).toBe(true);
  });

  it('三构建资源预算门禁：单文件体积不设上限，托管版超标会被识别', () => {
    const MB = 1024 * 1024;
    const hosted = {
      exists: true,
      htmlBytes: 1200,
      entryJsBytes: 7.5 * MB,
      entryJsGzipBytes: 4.4 * MB,
      entryCssBytes: 200 * 1024,
      entryCssGzipBytes: 45 * 1024,
      firstScreenGzipBytes: 4.5 * MB,
      glbCount: 1,
      maxGlbBytes: 0.8 * MB,
      assetCount: 400,
      totalBytes: 30 * MB,
    };
    const ok = evaluateBudget({
      full: { exists: true, bytes: 29 * MB, gzipBytes: 20 * MB },
      lite: { exists: true, bytes: 22 * MB, gzipBytes: 16 * MB },
      hosted,
    }, DEFAULT_BUDGETS);
    expect(ok.passed).toBe(true);
    expect(ok.violations).toEqual([]);

    // 单文件再大也不算违规，只要求精简版小于完整版
    const big = evaluateBudget({
      full: { exists: true, bytes: 90 * MB, gzipBytes: 60 * MB },
      lite: { exists: true, bytes: 80 * MB, gzipBytes: 50 * MB },
      hosted,
    }, DEFAULT_BUDGETS);
    expect(big.passed).toBe(true);
    expect(big.violations).toEqual([]);

    const bad = evaluateBudget({
      full: { exists: true, bytes: 38 * MB, gzipBytes: 26 * MB },
      lite: { exists: true, bytes: 39 * MB, gzipBytes: 27 * MB },
      hosted: { ...hosted, firstScreenGzipBytes: 7.1 * MB, maxGlbBytes: 2.2 * MB },
    }, DEFAULT_BUDGETS);
    expect(bad.passed).toBe(false);
    expect(bad.violations).toEqual([
      '精简版体积 (40894464) 未小于完整版 (39845888)',
      '托管版首屏 gzip 传输 7.10MB 超过预算 6.0MB',
      '托管版单个 GLB 模型 2.20MB 超过预算 1.5MB',
    ]);
  });
});
