import { describe, expect, it } from 'vitest';
import {
  analyzeData,
  buildCsvs,
  mergePackages,
  renderHtml,
  renderMarkdown,
} from '../scripts/analyze/index.mjs';
import { buildAnalysisPackageData } from '../src/core/analytics/export-package';
import type { AnswerRow, MatchLog } from '../src/core/analytics/match-log';

function makeAiMatch(id: string, at: number, answers: AnswerRow[], ai: 'easy' | 'normal' | 'hard' | null = 'easy'): MatchLog {
  return {
    id,
    at,
    schema: 1,
    cfg: {
      mode: 'duel',
      subject: 'math',
      qmode: 'en2zh',
      secPerQ: 10,
      duration: 'standard',
      packs: ['math-add-10'],
      ai,
      solo: Boolean(ai),
      quick: true,
      trial: false,
      heroes: ['blaze', 'frost'],
      advanced: false,
    },
    players: [
      { pid: 'pHuman', guest: false },
      { pid: ai ? 'pAiBot' : 'pHuman2', guest: Boolean(ai) },
    ],
    end: {
      reason: 'ko',
      winner: 0,
      ms: 60000,
      pausedMs: 0,
      pauses: 0,
      sudden: false,
      comeback: false,
    },
    stats: [
      { correct: 49, wrong: 1, timeout: 0, skip: 0, maxCombo: 25, damage: 1000, super: 2, boost: 1, guard: 0, assist: 0 },
      { correct: 2, wrong: 13, timeout: 0, skip: 0, maxCombo: 1, damage: 100, super: 0, boost: 0, guard: 0, assist: 0 },
    ],
    answers,
  };
}

describe('离线分析器：AI 过滤与诊断增强（w4-telemetry-analyze）', () => {
  it('items.csv、distractors.csv、计时与区分度过滤 AI 侧作答，并输出真人 vs AI 答题对照', () => {
    const t0 = new Date(2026, 11, 20, 19, 0, 0).getTime();
    const answers: AnswerRow[] = [];
    // 人类作答 50 题：49 题答对（含 1+6=? 10 题全对），仅 7+8=? 答错 1 次（选 16）-> 正确率 98%
    for (let i = 0; i < 10; i++) {
      answers.push([1000 + i * 1000, 0, 'm:1+6=?', 8, 1200, 0, 0, '', 2, 0, 0]);
    }
    for (let i = 0; i < 39; i++) {
      answers.push([12000 + i * 1000, 0, 'm:3+4=?', 8, 1100, 0, 0, '', 2, 0, 0]);
    }
    answers.push([52000, 0, 'm:7+8=?', 8, 2200, 1, 2, '16', 1, 0, 0]);

    // Easy AI（side = 1）在 1+6=? 上故意答错 10 次（错选 8 / 9），另在 AI 独有题 2+3=? 上错选 6 共 3 次，且答对 2 题
    for (let i = 0; i < 6; i++) {
      answers.push([1500 + i * 1000, 1, 'm:1+6=?', 8, 2800, 1, 1, '8', 0, 0, 0]);
    }
    for (let i = 0; i < 4; i++) {
      answers.push([8500 + i * 1000, 1, 'm:1+6=?', 8, 3000, 1, 2, '9', 0, 0, 0]);
    }
    for (let i = 0; i < 3; i++) {
      answers.push([15000 + i * 1000, 1, 'm:2+3=?', 8, 3200, 1, 1, '6', 0, 0, 0]);
    }
    answers.push([20000, 1, 'm:1+6=?', 8, 2500, 0, 0, '', 0, 0, 0]);
    answers.push([22000, 1, 'm:3+4=?', 8, 2500, 0, 0, '', 0, 0, 0]);

    const pkg = buildAnalysisPackageData({
      now: t0 + 120000,
      days: 30,
      includeAnswers: true,
      build: 'full',
      buildHash: 'a1b2c3d',
      edition: 'family',
      install: { id: 'famAi001', salt: 's1', at: t0 },
      events: [
        { t: t0, e: 'open', ver: 'a1b2c3d', pid: 'pHuman' },
        { t: t0 + 1000, e: 'start', mode: 'duel', subject: 'math', ai: true, quick: true, pack: 'math-add-10', src: 'today-plan', pid: 'pHuman' },
        { t: t0 + 61000, e: 'end', mode: 'duel', ms: 60000, done: true, acc: [0.98, 0.13], missed: 1, answered: [50, 15], pid: 'pHuman' },
      ],
      matches: [makeAiMatch('m-ai-1', t0 + 1000, answers, 'easy')],
      daily: {},
      mastery: { v: 1, players: {}, calib: [], sessions: [] },
    });

    const report = analyzeData(mergePackages([pkg]));
    const csvs = buildCsvs(report);

    // 1. items 不含 AI 独有题 2+3=?，且 1+6=? 统计为真人 10/10 = 100%，不被 AI 错题污染
    const item16 = report.items.find((it: any) => it.key === 'm:1+6=?');
    const item23 = report.items.find((it: any) => it.key === 'm:2+3=?');
    const item78 = report.items.find((it: any) => it.key === 'm:7+8=?');
    expect(item23).toBeUndefined();
    expect(item16).toBeDefined();
    expect(item16.n).toBe(10);
    expect(item16.correct).toBe(10);
    expect(item16.acc).toBe(1);
    expect(item78).toBeDefined();
    expect(item78.n).toBe(1);
    expect(item78.wrong).toBe(1);
    expect(csvs['items.csv']).not.toContain('m:2+3=?');
    expect(csvs['items.csv']).toContain('m:1+6=?,10,10,1.000');

    // 2. distractors.csv 只含真人错选（7+8=? -> 16），不含 AI 错选（8、9、6）
    expect(report.distractors).toEqual([{ key: 'm:7+8=?', distractor: '16', n: 1 }]);
    expect(csvs['distractors.csv']).toContain('m:7+8=?,16,1');
    expect(csvs['distractors.csv']).not.toContain('m:1+6=?');
    expect(csvs['distractors.csv']).not.toContain('m:2+3=?');

    // 3. timing 仅统计真人 50 题
    expect(report.timing).toHaveLength(1);
    expect(report.timing[0].n).toBe(50);

    // 4. 真人 vs AI 答题对照准确汇总，并写入 MD / HTML 报告
    expect(report.answerComparison.human.total).toBe(50);
    expect(report.answerComparison.human.correct).toBe(49);
    expect(report.answerComparison.human.acc).toBe(98);
    expect(report.answerComparison.ai.total).toBe(15);
    expect(report.answerComparison.ai.correct).toBe(2);
    expect(report.answerComparison.ai.acc).toBe(13.3);
    expect(report.answerComparison.ai.avgRt).toBeGreaterThan(2500);

    const md = renderMarkdown(report);
    const html = renderHtml(report);
    expect(md).toContain('真人 vs AI 答题对照');
    expect(md).toContain('| 真人 | 50 | 49 | 98% |');
    expect(md).toContain('| AI | 15 | 2 | 13.3% |');
    expect(html).toContain('真人 vs AI 答题对照');
    expect(html).toContain('98%');
    expect(html).toContain('13.3%');
  });

  it('秒退归因、合作单刷观测与构建版本摘要准确计算，且完全兼容旧版 schema=2 无新字段日志', () => {
    const t0 = new Date(2026, 11, 21, 18, 0, 0).getTime();

    // 新版分析包：带 buildHash/edition、open.ver、start.src/pack、end.answered/aiTakeover、feature 事件
    const newPkg = buildAnalysisPackageData({
      now: t0 + 900_000,
      days: 30,
      includeAnswers: true,
      build: 'full',
      buildHash: 'deadbee',
      edition: 'family',
      install: { id: 'instNew1', salt: 'sNew', at: t0 },
      events: [
        { t: t0, e: 'open', ver: 'deadbee', pid: 'p1' },
        // today-plan 入口：1 局 0 题秒退（8s）+ 1 局正常完赛（60s）
        { t: t0 + 1000, e: 'start', mode: 'duel', subject: 'math', ai: true, quick: true, pack: 'math-add-10', src: 'today-plan', pid: 'p1' },
        { t: t0 + 9000, e: 'end', mode: 'duel', ms: 8000, done: false, acc: [0, 0], missed: 0, answered: [0, 0], pid: 'p1' },
        { t: t0 + 20000, e: 'start', mode: 'duel', subject: 'math', ai: true, quick: true, pack: 'math-add-10', src: 'today-plan', pid: 'p1' },
        { t: t0 + 80000, e: 'end', mode: 'duel', ms: 60000, done: true, acc: [0.9, 0.5], missed: 1, answered: [10, 8], pid: 'p1' },
        // setup 入口：1 局合作完赛，P2 零作答且触发 AI 托管
        { t: t0 + 100000, e: 'start', mode: 'coop', subject: 'english', ai: false, quick: false, pack: 'builtin-animals', src: 'setup', pid: 'p1' },
        { t: t0 + 150000, e: 'end', mode: 'coop', ms: 50000, done: true, acc: [0.9, 0], missed: 1, answered: [15, 0], aiTakeover: true, pid: 'p1' },
        { t: t0 + 151000, e: 'feature', name: 'ai-takeover', act: 'enabled', detail: 'coop', pid: 'p1' },
        // setup 入口：1 局巨龙完赛，P2 答了 3 题但全错（acc[1]=0，但 answered[1]=3 -> 不应算零作答单刷）
        { t: t0 + 160000, e: 'start', mode: 'dragon', subject: 'chinese', ai: false, quick: false, pack: 'poems-1', src: 'setup', pid: 'p1' },
        { t: t0 + 220000, e: 'end', mode: 'dragon', ms: 60000, done: true, acc: [0.85, 0], missed: 4, answered: [12, 3], aiTakeover: false, pid: 'p1' },
        // setup 入口：1 局 18 秒中途退局（>15s，不算秒退）
        { t: t0 + 240000, e: 'start', mode: 'coop', subject: 'english', ai: false, quick: false, src: 'setup', pid: 'p1' },
        { t: t0 + 258000, e: 'end', mode: 'coop', ms: 18000, done: false, acc: [0.5, 0], missed: 1, answered: [2, 0], pid: 'p1' },
      ],
      matches: [],
      daily: {},
      mastery: { v: 1, players: {}, calib: [], sessions: [] },
    });

    // 旧版 schema=2 分析包：无 buildHash/edition、无 open.ver、无 start.src、无 end.answered/aiTakeover
    const legacyPkg = {
      app: 'word-arena',
      kind: 'analysis',
      schema: 2,
      appVersion: '0.1.0',
      build: 'full',
      exportedAt: t0 + 950_000,
      days: 30,
      install: { id: 'instOld1' },
      summaryText: '',
      metrics: [
        { t: t0 + 100, e: 'open', pid: 'pOld' },
        // 旧 quick=true, mode=duel -> 兜底入口 quick:duel，15000ms 边界值秒退
        { t: t0 + 2000, e: 'start', mode: 'duel', subject: 'math', ai: true, quick: true, pid: 'pOld' },
        { t: t0 + 17000, e: 'end', mode: 'duel', ms: 15000, done: false, acc: [0, 0], missed: 0, pid: 'pOld' },
        // 旧 quick=false, mode=dragon -> 兜底入口 setup:dragon，完赛且 acc[1]=0（旧日志兜底计为合作单刷）
        { t: t0 + 30000, e: 'start', mode: 'dragon', subject: 'math', ai: false, quick: false, pid: 'pOld' },
        { t: t0 + 90000, e: 'end', mode: 'dragon', ms: 60000, done: true, acc: [1, 0], missed: 0, pid: 'pOld' },
        // 旧 quick=false, mode=coop -> 完赛且双人均有作答
        { t: t0 + 110000, e: 'start', mode: 'coop', subject: 'english', ai: false, quick: false, pid: 'pOld' },
        { t: t0 + 170000, e: 'end', mode: 'coop', ms: 60000, done: true, acc: [0.8, 0.7], missed: 2, pid: 'pOld' },
      ],
      matches: [],
      daily: {},
      mastery: null,
    };

    const report = analyzeData(mergePackages([newPkg, legacyPkg]));

    // 1. 秒退归因：总开局 8 局（新 5 + 旧 3），秒退 2 局（today-plan 8s + quick:duel 15s），秒退率 25%
    expect(report.quickExits.totalStarts).toBe(8);
    expect(report.quickExits.totalQuickExits).toBe(2);
    expect(report.quickExits.zeroAnswerExits).toBe(1);
    expect(report.quickExits.quickExitRate).toBe(25);
    const qeToday = report.quickExits.byEntry.find((e: any) => e.entry === 'today-plan');
    const qeLegacyQuick = report.quickExits.byEntry.find((e: any) => e.entry === 'quick:duel');
    const qeSetup = report.quickExits.byEntry.find((e: any) => e.entry === 'setup');
    const qeLegacyDragon = report.quickExits.byEntry.find((e: any) => e.entry === 'setup:dragon');
    expect(qeToday).toMatchObject({ starts: 2, quickExits: 1, rate: 50 });
    expect(qeLegacyQuick).toMatchObject({ starts: 1, quickExits: 1, rate: 100 });
    expect(qeSetup).toMatchObject({ starts: 3, quickExits: 0, rate: 0 });
    expect(qeLegacyDragon).toMatchObject({ starts: 1, quickExits: 0, rate: 0 });

    // 2. 合作单刷观测：coop/dragon 完赛共 4 局（新 coop单刷+aiTakeover、新 dragon非单刷、旧 dragon单刷、旧 coop双人）
    expect(report.coopSolo.doneGames).toBe(4);
    expect(report.coopSolo.p2ZeroGames).toBe(2);
    expect(report.coopSolo.p2ZeroRate).toBe(50);
    expect(report.coopSolo.aiTakeoverGames).toBe(1);
    expect(report.coopSolo.aiTakeoverRate).toBe(25);
    const coopMode = report.coopSolo.modes.find((m: any) => m.mode === 'coop');
    const dragonMode = report.coopSolo.modes.find((m: any) => m.mode === 'dragon');
    expect(coopMode).toMatchObject({ doneGames: 2, p2ZeroGames: 1, aiTakeoverGames: 1, p2ZeroRate: 50 });
    expect(dragonMode).toMatchObject({ doneGames: 2, p2ZeroGames: 1, aiTakeoverGames: 0, p2ZeroRate: 50 });

    // 3. 构建版本摘要：新版带 buildHash/edition，旧版标 legacy
    expect(report.builds.packages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ buildHash: 'deadbee', edition: 'family', packages: 1, installs: 1 }),
        expect.objectContaining({ buildHash: 'legacy', edition: 'legacy', packages: 1, installs: 1 }),
      ]),
    );
    expect(report.builds.openVersions).toEqual({ deadbee: 1, legacy: 1 });

    // 4. MD 与 HTML 报告包含全部新增诊断区块，且 HTML 无外链
    const md = renderMarkdown(report);
    expect(md).toContain('## 构建版本摘要');
    expect(md).toContain('| deadbee | family |');
    expect(md).toContain('| legacy | legacy |');
    expect(md).toContain('## 秒退归因（≤15 秒退局）');
    expect(md).toContain('today-plan');
    expect(md).toContain('quick:duel');
    expect(md).toContain('## 合作单刷观测');
    expect(md).toContain('AI 托管 1 局');

    const html = renderHtml(report);
    expect(html).toContain('构建版本摘要');
    expect(html).toContain('deadbee');
    expect(html).toContain('legacy');
    expect(html).toContain('秒退归因（≤15 秒退局）');
    expect(html).toContain('合作单刷观测');
    expect(html).not.toMatch(/https?:\/\//);
  });
});
