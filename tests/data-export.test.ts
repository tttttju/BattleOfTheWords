import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { removeKey, writeKey } from '../src/core/platform/kv';
import { BACKUP_WHITELIST } from '../src/core/platform/backup';
import { setErrorReporter } from '../src/core/platform/error-report';
import { ensureInstall, INSTALL_KEY, pidForName } from '../src/core/analytics/install';
import { buildAnalysisPackageData, exportAnalysisPackage } from '../src/core/analytics/export-package';
import {
  MatchRecorder,
  loadMatchLogs,
  sanitizeMatchLog,
  saveMatchLog,
  trimMatchLogs,
  type MatchLog,
} from '../src/core/analytics/match-log';
import {
  recordDailyBonus,
  recordDailyGame,
  recordDailyLockHit,
  recordDailyOpen,
  recordDailyPlaytime,
  loadDailySummary,
  DAILY_SUMMARY_KEY,
} from '../src/core/learning/daily-summary';
import { buildTeacherCsv, buildTeacherCsvData } from '../src/core/analytics/teacher-csv';
import { buildZip, crc32 } from '../src/core/platform/zip';
import { loadMastery, MasterySession, MASTERED_BOX, wordKey, loadMastery as loadMasteryAgain, applyAnswer, ensureProfile, saveMastery } from '../src/core/learning/mastery';
import { track, loadEvents, exportMetrics, clearEvents } from '../src/core/analytics/metrics';
import { saveRoster } from '../src/core/platform/storage';
import { extendPlaytimeToday, recordPlaytime, setDailyLimit, getPlaytimeStatus } from '../src/core/learning/playtime';
import { DEFAULT_CONFIG, type BattleParams } from '../src/core/types';
import { mergePackages, analyzeData, renderMarkdown, renderHtml, normalizeInput } from '../scripts/analyze/index.mjs';

function installStorage(failKeys: string[] = []): void {
  const data = new Map<string, string>();
  (globalThis as any).localStorage = {
    get length() { return data.size; },
    key(i: number) { return Array.from(data.keys())[i] ?? null; },
    getItem(k: string) { return data.has(k) ? data.get(k)! : null; },
    setItem(k: string, v: string) {
      if (failKeys.indexOf(k) >= 0) throw new Error('QuotaExceededError');
      data.set(k, String(v));
    },
    removeItem(k: string) { data.delete(k); },
  };
}

function makeParams(overrides: Partial<BattleParams> = {}): BattleParams {
  const word = (en: string) => ({ en, zh: '词' });
  const words = [word('apple'), word('banana'), word('cat'), word('dog')];
  return {
    listId: 'builtin-animals',
    listName: '动物',
    words,
    chars: { p1: 'blaze', p2: 'frost' },
    names: { p1: '小明', p2: '小红' },
    config: { ...DEFAULT_CONFIG, mode: 'en2zh', timePerQuestion: 10, maxHp: 1000, suddenDeathSec: 60 },
    ...overrides,
  };
}

function question(id: number, en: string) {
  return {
    id,
    mode: 'en2zh' as const,
    prompt: en,
    options: ['苹果', '香蕉', '猫', '狗'],
    answerIndex: 0,
    word: { en, zh: '词' },
  };
}

function fakeSummary(winner: 'p1' | 'p2' | null = 'p1', durationMs = 5000) {
  const side = (correct: number, wrong: number, timeouts: number) => ({
    correct, wrong, timeouts, answered: correct + wrong + timeouts, accuracy: 0.5, maxCombo: 1,
    damageDealt: 100, hpLeft: 100, missedWords: [], missedChoices: [],
  });
  return { winner, durationMs, players: { p1: side(1, 1, 1), p2: side(2, 0, 0) } };
}

describe('游戏数据记录与导出（F09）', () => {
  beforeEach(() => {
    installStorage();
    [
      'wordarena.install.v1', 'wordarena.daily.v1', 'wordarena.playtime.v1', 'wordarena.metrics.v1',
      'wordarena.mastery.v1', 'wordarena.roster.v1', 'wordarena.settings.v1', 'wordarena.user.v1',
      'wordarena.lists.v1', 'wordarena.matches.v1', 'wordarena.missed.v1',
    ].forEach(removeKey);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete (globalThis as any).localStorage;
  });

  it('匿名分析包不含 roster/设置/档案中的任何真实姓名，并带 schema 与装机 ID', async () => {
    saveRoster('小明\n小红\n豆豆');
    writeSettingsNames('小明', '豆豆');
    const install = ensureInstall(1_700_000_000_000);
    expect(install.id).toHaveLength(8);
    expect(install.salt).toBeTruthy();
    const mStore = loadMastery();
    const profile = {
      items: { [wordKey('apple')]: { b: 3, d: 1, r: 2, w: 1, l: 1000, en: 'apple', zh: '苹果' } },
      days: ['2026-12-15'],
      agg: { '2026-12-15': [3, 2, 1] as [number, number, number] },
      reviewDoneDay: null,
      updatedAt: 1234,
    };
    mStore.players['小明'] = profile;
    (globalThis as any).localStorage.setItem('wordarena.mastery.v1', JSON.stringify(mStore));

    track({ e: 'open' }, 1_700_000_000_000);
    track({ e: 'screen', name: 'home', from: 'user' }, 1_700_000_001_000);
    track({
      e: 'end', mode: 'duel', ms: 5000, done: true, acc: [0.5, 0.7], missed: 1,
      reason: 'ko', winner: 0, heroes: ['blaze', 'frost'], dur: 'standard', sec: 10, ai: null, sudden: false,
    }, 1_700_000_006_000);

    const result = await exportAnalysisPackage({ days: 0, now: 1_700_000_010_000, build: 'full' });
    expect(result.filename).toMatch(/^星火学院-分析-[a-z0-9]{8}-\d{4}-\d{2}-\d{2}\.json$/);
    expect(result.json).not.toContain('小明');
    expect(result.json).not.toContain('小红');
    expect(result.json).not.toContain('豆豆');
    const pkg = JSON.parse(result.json);
    expect(pkg.app).toBe('word-arena');
    expect(pkg.kind).toBe('analysis');
    expect(pkg.schema).toBe(2);
    expect(pkg.appVersion).toBeTruthy();
    expect(pkg.build).toBe('full');
    expect(typeof pkg.buildHash).toBe('string');
    expect(pkg.buildHash.length).toBeGreaterThan(0);
    expect(pkg.edition).toBe('full');
    expect(pkg.install.id).toBe(install.id);
    expect(pkg.install.salt).toBeUndefined();
    expect(Object.keys(pkg.mastery.profiles)).toEqual([pidForName('小明', install)]);
    const endEv = pkg.metrics.find((ev: any) => ev.e === 'end');
    expect(endEv.reason).toBe('ko');
    expect(endEv.winner).toBe(0);
    expect(endEv.heroes).toEqual(['blaze', 'frost']);
    expect(endEv.sudden).toBe(false);
  });

  it('MatchRecorder 扣除暂停反应时、区分跳过与超时，并记录干扰项与翻盘', () => {
    const params = makeParams();
    const recorder = new MatchRecorder(params);
    expect(recorder.playerRefs[0].pid).toBe(pidForName('小明'));
    const p1 = question(1, 'apple');
    const p2 = question(2, 'banana');
    recorder.feed({ type: 'start' } as any, 1000);
    recorder.feed({ type: 'question', player: 'p1', question: p1 } as any, 1000);
    recorder.feed({ type: 'question', player: 'p2', question: p2 } as any, 1000);
    // 暂停从 2000 到 4000，继续后引擎把 questionStartedAt 顺延到 3000。
    recorder.feed({ type: 'pause' } as any, 2000);
    recorder.feed({ type: 'resume' } as any, 4000);
    recorder.feed({ type: 'wrong', player: 'p1', chosen: 2, answerIndex: 0 } as any, 4500, { startedAt: 3000, box: 2, due: 1 });
    recorder.feed({ type: 'timeout', player: 'p2', answerIndex: 0 } as any, 9000, { startedAt: 3000, box: 0, due: 0 });
    recorder.noteReplay('p1');
    recorder.feed({ type: 'question', player: 'p1', question: p1 } as any, 10000);
    recorder.feed({ type: 'skip', player: 'p1', answerIndex: 0 } as any, 11000, { startedAt: 10000, box: 0, due: 0 });
    // 胜者 p1 一度落后 900/1000 血（≥40% 满血）
    recorder.feed({ type: 'attack', from: 'p2', to: 'p1', damage: 900, tier: 1, hpAfter: 100 } as any, 12000);
    recorder.sampleHp(16000, 100, 1000);
    const log = recorder.flush(fakeSummary('p1', 5000) as any, {
      reason: 'ko', winner: 0,
      actions: {
        p1: { burst: 1, boost: 0, ward: 1, assist: 0 },
        p2: { burst: 0, boost: 1, ward: 0, assist: 0 },
      },
    });
    expect(log.schema).toBe(1);
    expect(log.cfg.mode).toBe('duel');
    expect(log.cfg.subject).toBe('english');
    expect(log.cfg.packs).toEqual(['builtin-animals']);
    expect(log.end.reason).toBe('ko');
    expect(log.end.winner).toBe(0);
    expect(log.end.pauses).toBe(1);
    expect(log.end.pausedMs).toBe(2000);
    expect(log.end.comeback).toBe(true);
    expect(log.answers).toHaveLength(3);
    const wrongRow = log.answers[0];
    expect(wrongRow[1]).toBe(0);
    expect(wrongRow[2]).toBe('w:apple');
    expect(wrongRow[4]).toBe(1500); // 4500 - 顺延后的 3000，扣除暂停
    expect(wrongRow[5]).toBe(1);
    expect(wrongRow[7]).toBe('猫');
    expect(wrongRow[8]).toBe(2);
    expect(wrongRow[9]).toBe(1);
    const timeoutRow = log.answers[1];
    expect(timeoutRow[5]).toBe(2);
    expect(timeoutRow[6]).toBe(-1);
    const skipRow = log.answers[2];
    expect(skipRow[5]).toBe(3);
    expect(log.stats[0].skip).toBe(1);
    expect(log.stats[0].timeout).toBe(1);
    expect(log.stats[0].super).toBe(1);
    expect(log.stats[0].guard).toBe(1);
    expect(log.hp).toEqual([[13, 100, 1000]]);
  });

  it('MatchLog 滚动淘汰、损坏记录跳过，IndexedDB 不可用时降级不抛错', async () => {
    const logs: MatchLog[] = [];
    for (let i = 0; i < 505; i++) {
      logs.push({
        id: 'm-' + i, at: i, schema: 1,
        cfg: { mode: 'duel', subject: 'english', qmode: 'en2zh', secPerQ: 10, duration: 'short', packs: [], ai: null, solo: false, quick: false, trial: false, heroes: ['blaze', 'frost'], advanced: false },
        players: [{ pid: 'p1', guest: false }, { pid: 'p2', guest: false }],
        end: { reason: 'ko', winner: 0, ms: 1000, pausedMs: 0, pauses: 0, sudden: false, comeback: false },
        stats: [{ correct: 0, wrong: 0, timeout: 0, skip: 0, maxCombo: 0, damage: 0, super: 0, boost: 0, guard: 0, assist: 0 }, { correct: 0, wrong: 0, timeout: 0, skip: 0, maxCombo: 0, damage: 0, super: 0, boost: 0, guard: 0, assist: 0 }],
        answers: [],
      });
    }
    const trimmed = trimMatchLogs(logs);
    expect(trimmed).toHaveLength(500);
    expect(trimmed[0].at).toBe(5);
    expect(trimmed[499].at).toBe(504);
    expect(sanitizeMatchLog({ id: 'x' })).toBeNull();
    expect(sanitizeMatchLog(logs[0])).not.toBeNull();
    // Node 测试环境没有 indexedDB：保存返回 false，读取返回空，flush 不影响结算
    expect(await saveMatchLog(logs[0])).toBe(false);
    expect(await loadMatchLogs()).toEqual([]);
    const recorder = new MatchRecorder(makeParams());
    recorder.feed({ type: 'start' } as any, 1);
    expect(() => recorder.flush(fakeSummary() as any)).not.toThrow();
  });

  it('daily.v1 日汇总与护眼时长联动，写入失败静默不影响游戏', () => {
    const day = new Date(2026, 11, 16, 9, 30, 0);
    recordDailyOpen(day.getTime());
    recordDailyOpen(day.getTime());
    recordDailyGame(day.getTime());
    recordDailyLockHit(day.getTime());
    recordDailyPlaytime(90_000, day.getTime());
    recordDailyBonus(10, day.getTime());
    const store = loadDailySummary();
    const row = store['2026-12-16'];
    expect(row.opens).toBe(2);
    expect(row.games).toBe(1);
    expect(row.lockHit).toBe(1);
    expect(row.min).toBe(1.5);
    expect(row.bonusMin).toBe(10);
    expect(row.firstOpenHour).toBe(9);

    setDailyLimit(20, day);
    setDailyLimit(15, day);
    recordPlaytime(6 * 60000, day);
    expect(getPlaytimeStatus(day).usedMs).toBe(6 * 60000);
    extendPlaytimeToday(10, day);
    const after = loadDailySummary()['2026-12-16'];
    expect(after.min).toBeGreaterThanOrEqual(7.5);
    expect(after.bonusMin).toBe(20);

    // 模拟 localStorage 写入抛错：所有记录调用不能抛异常
    installStorage([DAILY_SUMMARY_KEY, 'wordarena.metrics.v1', 'wordarena.playtime.v1']);
    expect(() => recordDailyPlaytime(5000, day.getTime())).not.toThrow();
    expect(() => track({ e: 'home' }, 1000)).not.toThrow();
    expect(() => recordPlaytime(1000, day)).not.toThrow();
  });

  it('教师成绩表按 玩家×题包 汇总，带 UTF-8 BOM 与真实姓名，并统计错题与待复习', () => {
    const install = ensureInstall(1_700_000_000_000);
    const now = new Date(2026, 11, 16, 12, 0, 0).getTime();
    const pid = pidForName('小明', install);
    const match: MatchLog = {
      id: 'm-1', at: now - 1000, schema: 1,
      cfg: { mode: 'duel', subject: 'english', qmode: 'en2zh', secPerQ: 10, duration: 'standard', packs: ['builtin-animals'], ai: null, solo: false, quick: false, trial: false, heroes: ['blaze', 'frost'], advanced: false },
      players: [{ pid, guest: false }, { pid: 'p-other', guest: false }],
      end: { reason: 'ko', winner: 0, ms: 10000, pausedMs: 0, pauses: 0, sudden: false, comeback: false },
      stats: [{ correct: 0, wrong: 0, timeout: 0, skip: 0, maxCombo: 0, damage: 0, super: 0, boost: 0, guard: 0, assist: 0 }, { correct: 0, wrong: 0, timeout: 0, skip: 0, maxCombo: 0, damage: 0, super: 0, boost: 0, guard: 0, assist: 0 }],
      answers: [
        [1000, 0, 'w:apple', 0, 1200, 0, 0, '', MASTERED_BOX - 1, 1, 0],
        [2000, 0, 'w:apple', 0, 2400, 1, 2, '猫', 2, 0, 0],
        [3000, 1, 'w:dog', 0, 0, 2, -1, '', 0, 0, 0],
      ],
    };
    const mastery = loadMasteryAgain();
    mastery.players['小明'] = {
      items: { 'w:apple': { b: 4, d: now - 1000, r: 1, w: 1, l: now, en: 'apple', zh: '苹果', src: 'builtin-animals' } },
      days: ['2026-12-16'], agg: {}, reviewDoneDay: null, updatedAt: now,
    };
    const trialMatch: MatchLog = { ...match, id: 'm-trial', cfg: { ...match.cfg, trial: true, packs: ['trial-pack'] } };
    const guestMatch: MatchLog = { ...match, id: 'm-guest', cfg: { ...match.cfg, packs: ['guest-pack'] }, players: [{ pid, guest: true }, { pid: 'p-other', guest: true }] };
    const built = buildTeacherCsvData({
      now, days: 0, matches: [match, trialMatch, guestMatch], mastery,
      nameByPid: { [pid]: '小明' }, pids: { '小明': pid },
    });
    expect(built.csv.charCodeAt(0)).toBe(0xFEFF);
    const lines = built.csv.replace('﻿', '').trim().split('\r\n');
    expect(lines[0]).toContain('学生姓名,词表/题库,练习局数,答题数,正确率');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('小明,builtin-animals,1,2,50%');
    expect(lines[1]).toContain(',1,1,');
    expect(lines[1]).toContain('apple×1');
    expect(built.byPack).toHaveLength(1);
    expect(built.byPack[0].pack).toBe('builtin-animals');
    expect(lines.join('\n')).not.toContain('trial-pack');
    expect(lines.join('\n')).not.toContain('guest-pack');
    expect(built.byPack[0].csv).toContain('小明,builtin-animals');
  });

  it('纯 JS ZIP 打包与教师成绩表 ZIP 输出可用', async () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    const bytes = buildZip([
      { name: 'a.txt', data: 'hello' },
      { name: '中文/表.csv', data: '\uFEFF玩家,题包\r\n小明,x\r\n' },
    ], new Date(2026, 11, 16, 10, 0, 0));
    expect(Array.from(bytes.slice(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const entries: Record<string, string> = {};
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let off = 0;
    while (off + 30 <= bytes.length && view.getUint32(off, true) === 0x04034b50) {
      const nameLen = view.getUint16(off + 26, true);
      const extraLen = view.getUint16(off + 28, true);
      const size = view.getUint32(off + 18, true);
      const name = new TextDecoder().decode(bytes.slice(off + 30, off + 30 + nameLen));
      const data = new TextDecoder().decode(bytes.slice(off + 30 + nameLen + extraLen, off + 30 + nameLen + extraLen + size));
      entries[name] = data;
      off += 30 + nameLen + extraLen + size;
    }
    expect(entries['a.txt']).toBe('hello');
    expect(entries['中文/表.csv']).toContain('小明,x');
    const res = await buildTeacherCsv(1_700_000_000_000, 0);
    expect(res.zipBytes[0]).toBe(0x50);
    expect(res.zipFilename.endsWith('.zip')).toBe(true);
    expect(res.zipBytes.length).toBeGreaterThan(60);
  });

  it('分析脚本合并去重、兼容 schema v1/v2 混合输入并输出报告', () => {
    const install = ensureInstall(1_700_000_000_000);
    const legacyV1 = {
      app: 'word-arena', kind: 'metrics', v: 1, exportedAt: 100,
      events: [
        { t: 1000, e: 'open' },
        { t: 2000, e: 'entry', btn: 'solo' },
      ],
    };
    expect(normalizeInput(legacyV1)?.schema).toBe(1);
    const events = [
      { t: 1000, e: 'open' },
      { t: 2000, e: 'entry', btn: 'solo' },
      { t: 3000, e: 'end', mode: 'duel', ms: 5000, done: true, acc: [1, 0.5], missed: 1, reason: 'ko', winner: 0, heroes: ['blaze', 'frost'], dur: 'standard', sec: 10, ai: null, sudden: false },
    ];
    const match: MatchLog = {
      id: 'm-analyze', at: 3500, schema: 1,
      cfg: { mode: 'duel', subject: 'english', qmode: 'en2zh', secPerQ: 10, duration: 'standard', packs: ['builtin-animals'], ai: null, solo: false, quick: false, trial: false, heroes: ['blaze', 'frost'], advanced: false },
      players: [{ pid: pidForName('小明', install), guest: false }, { pid: pidForName('小红', install), guest: false }],
      end: { reason: 'ko', winner: 0, ms: 5000, pausedMs: 0, pauses: 0, sudden: false, comeback: false },
      stats: [{ correct: 1, wrong: 0, timeout: 0, skip: 0, maxCombo: 1, damage: 100, super: 1, boost: 0, guard: 0, assist: 0 }, { correct: 0, wrong: 1, timeout: 0, skip: 0, maxCombo: 0, damage: 0, super: 0, boost: 0, guard: 0, assist: 0 }],
      answers: [
        [1000, 0, 'w:apple', 0, 1200, 0, 0, '', 0, 0, 0],
        [1500, 1, 'w:apple', 0, 900, 1, 2, '猫', 1, 0, 0],
      ],
    };
    const pkgV2 = buildAnalysisPackageData({
      now: 4000, days: 0, includeAnswers: true, build: 'full', install,
      events: events as any, matches: [match], daily: { '2026-12-16': { min: 10, games: 1, opens: 1, lockHit: 0, bonusMin: 0, firstOpenHour: 9 } },
      mastery: { v: 1, players: {}, calib: [[1, 2], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], sessions: [] },
    });
    const pkgV1 = {
      app: 'word-arena', kind: 'analysis', schema: 1, install: { id: 'otherinstall' }, exportedAt: 5000,
      metrics: [{ t: 1000, e: 'open' }, { t: 6000, e: 'err', where: 'window', msg: 'boom' }],
      matches: [], daily: {}, mastery: null,
    };
    const trialMatch: MatchLog = {
      ...match, id: 'm-trial', cfg: { ...match.cfg, trial: true, packs: ['trial-pack'] },
      answers: [[1000, 0, 'w:trialword', 0, 1200, 0, 0, '', 0, 0, 0]],
    };
    const pkgV2Trial = buildAnalysisPackageData({
      now: 4500, days: 0, includeAnswers: true, build: 'full', install,
      events: events as any, matches: [match, trialMatch],
      daily: { '2026-12-16': { min: 10, games: 1, opens: 1, lockHit: 0, bonusMin: 0, firstOpenHour: 9 } },
      mastery: { v: 1, players: {}, calib: [[1, 2], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], sessions: [] },
    });
    const pkgV2Again = { ...pkgV2, exportedAt: 4500 };
    const merged = mergePackages([legacyV1, pkgV2, pkgV2, pkgV2Again, pkgV2Trial, pkgV1]);
    expect(merged.skippedDuplicates).toBe(1);
    // 同一装机的重复事件跨导出按 installId+事件内容去重；不同装机的事件各自保留。
    expect(merged.events.filter((e: any) => e.e === 'open' && e.t === 1000).length).toBe(3);
    expect(merged.matches).toHaveLength(2);
    const report = analyzeData(merged);
    expect(report.meta.matches).toBe(1);
    expect(report.meta.trialMatches).toBe(1);
    expect(report.items.length).toBe(1);
    expect(report.items[0].key).toBe('w:apple');
    expect(report.items[0].n).toBe(2);
    expect(report.balance.heroes[0].hero).toBe('blaze');
    expect(report.stability.errors[0].msg).toContain('boom');
    expect(report.distractors[0].distractor).toBe('猫');
    const md = renderMarkdown(report);
    expect(md).toContain('本期最该改的 5 件事');
    expect(md).toContain('留存与习惯');
    expect(md).toContain('AI 陪练校准');
    expect(md).toContain('稳定性');
    const html = renderHtml(report);
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('<svg');
    expect(html).toContain('本期最该改的 5 件事');
    expect(html).toContain('题目难度 Top 10');
    expect(html).not.toMatch(/https?:\/\//);
  });

  it('metrics v2 新事件、错误文本截断与写入失败静默', () => {
    installStorage();
    clearEvents();
    track({ e: 'screen', name: 'home', from: null }, 1000);
    track({ e: 'entry', btn: 'solo' }, 2000);
    track({ e: 'guide', step: 'duel', act: 'skip' }, 3000);
    track({ e: 'setting', key: 'theme', from: 'night', to: 'academy' }, 4000);
    track({ e: 'lock', kind: 'playtime', act: 'hit' }, 5000);
    track({ e: 'err', where: 'window', msg: 'x'.repeat(300) }, 6000);
    track({ e: 'audio', speech: 'ok', clip: 'miss' }, 7000);
    const events = loadEvents();
    expect(events).toHaveLength(7);
    const errEv: any = events.find(e => e.e === 'err');
    expect(errEv.msg).toHaveLength(120);
    const parsed = JSON.parse(exportMetrics(8000));
    expect(parsed.v).toBe(2);
    expect(parsed.events.length).toBe(7);
  });

  it('kv 写入失败上报不会递归，且装机 ID 不进全量备份白名单', () => {
    expect(BACKUP_WHITELIST).not.toContain(INSTALL_KEY);
    installStorage(['wordarena.mastery.v1', 'wordarena.metrics.v1']);
    clearEvents();
    let calls = 0;
    setErrorReporter((where, msg) => {
      calls += 1;
      track({ e: 'err', where, msg }, 9000);
    });
    try {
      expect(writeKey('wordarena.mastery.v1', '{}')).toBe(false);
      expect(calls).toBe(1);
      expect(loadEvents().some(e => e.e === 'err' && e.where === 'storage')).toBe(true);
    } finally {
      setErrorReporter(null);
    }
  });

  it('MatchRecorder 血量采样与答题时间轴扣减暂停时长', () => {
    const rec = new MatchRecorder(makeParams());
    rec.feed({ type: 'start' }, 1000);
    rec.feed({ type: 'pause' }, 3000);
    // 暂停中不采样
    rec.sampleHp(9000, 4000, 4500);
    rec.feed({ type: 'resume' }, 13000); // 暂停 10s
    // 恢复后实际经过 2s（总计 4s），不应触发 5s 采样
    rec.sampleHp(15000, 4000, 4500);
    // 恢复后实际经过 4s（总计 6s），触发采样，时间戳应为 6s 而非 16s
    rec.sampleHp(17000, 3800, 4200);
    rec.feed({
      type: 'question', player: 'p1',
      question: { id: 1, mode: 'en2zh', prompt: 'apple', options: ['苹果', '香蕉', '猫', '狗'], answerIndex: 0, word: { en: 'apple', zh: '苹果' } },
    }, 17000);
    rec.feed({ type: 'correct', player: 'p1', chosen: 0, combo: 1, tier: 1 }, 18500, { startedAt: 17000, box: 1, due: 1 });
    const log = rec.flush(fakeSummary('p1'), { reason: 'ko', winner: 0 });
    expect(log.hp).toEqual([[6, 3800, 4200]]);
    expect(log.answers[0][0]).toBe(7500);
    expect(log.answers[0][9]).toBe(1);
  });

  it('分析脚本正确统计英雄胜率（含败者与座位修正）、过滤 fpsP10=0 及按家庭算北极星', () => {
    const mkMatch = (id: string, heroes: [string, string], winner: 0 | 1): MatchLog => ({
      id, at: 1000, schema: 1,
      cfg: { mode: 'duel', subject: 'english', qmode: 'en2zh', secPerQ: 10, duration: 'standard', packs: ['builtin-animals'], ai: null, solo: false, quick: false, trial: false, heroes, advanced: false },
      players: [{ pid: 'p1', guest: false }, { pid: 'p2', guest: false }],
      end: { reason: 'ko', winner, ms: 5000, pausedMs: 0, pauses: 0, sudden: false, comeback: false },
      stats: [
        { correct: 3, wrong: 0, timeout: 0, skip: 0, maxCombo: 3, damage: 300, super: 1, boost: 1, guard: 0, assist: 0 },
        { correct: 1, wrong: 2, timeout: 0, skip: 0, maxCombo: 1, damage: 100, super: 2, boost: 0, guard: 0, assist: 0 },
      ],
      answers: [],
    });
    const p1 = {
      app: 'word-arena', kind: 'analysis', schema: 2, install: { id: 'famA' }, exportedAt: 1000,
      metrics: [
        { t: 100, e: 'perf', bootMs: 20, firstPaintMs: 30, fpsP10: 0, dpr: 2, w: 1920, h: 1080, build: 'full' },
        { t: 200, e: 'perf', bootMs: 20, firstPaintMs: 30, fpsP10: 55, dpr: 2, w: 1920, h: 1080, build: 'full' },
      ],
      matches: [
        mkMatch('m1', ['blaze', 'frost'], 0),
        mkMatch('m2', ['frost', 'blaze'], 0),
      ],
      daily: {
        '2026-12-10': { min: 10, games: 1, opens: 1, lockHit: 0, bonusMin: 0, firstOpenHour: 18 },
        '2026-12-11': { min: 10, games: 1, opens: 1, lockHit: 0, bonusMin: 0, firstOpenHour: 18 },
        '2026-12-12': { min: 10, games: 1, opens: 1, lockHit: 0, bonusMin: 0, firstOpenHour: 18 },
        '2026-12-13': { min: 10, games: 1, opens: 1, lockHit: 0, bonusMin: 0, firstOpenHour: 18 },
      },
      mastery: null,
    };
    const p2 = {
      app: 'word-arena', kind: 'analysis', schema: 2, install: { id: 'famB' }, exportedAt: 2000,
      metrics: [
        { t: 100, e: 'perf', bootMs: 25, firstPaintMs: 35, fpsP10: 0, dpr: 2, w: 1920, h: 1080, build: 'full' },
        { t: 200, e: 'perf', bootMs: 25, firstPaintMs: 35, fpsP10: 48, dpr: 2, w: 1920, h: 1080, build: 'full' },
      ],
      matches: [],
      daily: {
        '2026-12-14': { min: 5, games: 1, opens: 1, lockHit: 0, bonusMin: 0, firstOpenHour: 19 },
        '2026-12-15': { min: 5, games: 1, opens: 1, lockHit: 0, bonusMin: 0, firstOpenHour: 19 },
      },
      mastery: null,
    };
    const report = analyzeData(mergePackages([p1, p2]));
    const blaze = report.balance.heroes.find((h: any) => h.hero === 'blaze');
    const frost = report.balance.heroes.find((h: any) => h.hero === 'frost');
    expect(blaze.games).toBe(2);
    expect(blaze.wins).toBe(1);
    expect(blaze.winRate).toBe(50);
    expect(frost.games).toBe(2);
    expect(frost.wins).toBe(1);
    expect(frost.winRate).toBe(50);
    expect(report.stability.perfP10).toBe(48);
    expect(report.retention.northStarHit).toBe(1);
    expect(report.retention.northStarInstalls).toBe(2);
    expect(report.retention.northStarRate).toBe(50);
  });

  it('掌握档案记录首次学会与第 5～9 天首次独立验证 L7，同窗重复作答不覆盖（N02）', () => {
    const store = loadMastery();
    const prof = ensureProfile(store, '小明', 1_700_000_000_000);
    const day0 = new Date(2026, 11, 1, 18, 0, 0).getTime();
    const day3 = new Date(2026, 11, 4, 18, 0, 0).getTime();
    const day6 = new Date(2026, 11, 7, 18, 0, 0).getTime();
    const day8 = new Date(2026, 11, 9, 18, 0, 0).getTime();
    const q = question(1, 'apple');
    // 第 0 天首次答对 -> 记录 fl
    applyAnswer(prof, q, true, day0, 'builtin-animals');
    expect(prof.items['w:apple'].fl).toBe(day0);
    expect(prof.items['w:apple'].l7).toBeUndefined();
    // 第 3 天作答 -> 不在 5～9 天窗口，不写 l7
    applyAnswer(prof, q, true, day3, 'builtin-animals');
    expect(prof.items['w:apple'].l7).toBeUndefined();
    // 第 6 天首次独立验证答错 -> 记录 l7(ok=false, days=6)
    applyAnswer(prof, q, false, day6, 'builtin-animals');
    expect(prof.items['w:apple'].l7).toEqual({ at: day6, ok: false, days: 6 });
    // 第 8 天即使再答对，也不能覆盖窗口内首次独立验证结果
    applyAnswer(prof, q, true, day8, 'builtin-animals');
    expect(prof.items['w:apple'].l7).toEqual({ at: day6, ok: false, days: 6 });
    // 保存与重载完整保留 fl 与 l7
    saveMastery(store);
    const reloaded = loadMastery();
    expect(reloaded.players['小明'].items['w:apple'].fl).toBe(day0);
    expect(reloaded.players['小明'].items['w:apple'].l7).toEqual({ at: day6, ok: false, days: 6 });
  });

  it('离线分析计算 L7、学习分钟、学习效率与错误复发，两份示例档案无论合并顺序均得出同一结果（N02）', () => {
    const d0 = new Date(2026, 11, 1, 18, 0, 0).getTime();
    const d1 = new Date(2026, 11, 2, 18, 0, 0).getTime();
    const d6 = new Date(2026, 11, 7, 18, 0, 0).getTime();
    const d7 = new Date(2026, 11, 8, 18, 0, 0).getTime();
    const installA = { id: 'famA0001', salt: 'saltA', at: d0 };
    const installB = { id: 'famB0002', salt: 'saltB', at: d0 };
    const pidA = pidForName('小明', installA);
    const pidB = pidForName('小雨', installB);

    const mkMatch = (id: string, at: number, pid: string, ms: number, pausedMs: number, answers: MatchLog['answers']): MatchLog => ({
      id, at, schema: 1,
      cfg: { mode: 'duel', subject: 'english', qmode: 'en2zh', secPerQ: 10, duration: 'short', packs: ['builtin-animals'], ai: 'easy', solo: true, quick: true, trial: false, heroes: ['blaze', 'frost'], advanced: false },
      players: [{ pid, guest: false }, { pid: 'p-ai', guest: true }],
      end: { reason: 'ko', winner: 0, ms, pausedMs, pauses: pausedMs > 0 ? 1 : 0, sudden: false, comeback: false },
      stats: [
        { correct: 2, wrong: 1, timeout: 0, skip: 0, maxCombo: 2, damage: 200, super: 0, boost: 0, guard: 0, assist: 0 },
        { correct: 0, wrong: 0, timeout: 0, skip: 0, maxCombo: 0, damage: 0, super: 0, boost: 0, guard: 0, assist: 0 },
      ],
      answers,
    });

    // 家庭 A：第 0 天学会 apple、banana，错 dog（选错“猫”）；第 1 天复习 dog 又选错“猫”（错误复发）；第 6 天 apple 答对(L7通过)、banana 答错(L7未过)
    const pkgA = buildAnalysisPackageData({
      now: d7, days: 30, includeAnswers: true, build: 'full', install: installA,
      events: [
        { t: d0, e: 'open', pid: pidA },
        { t: d0 + 60000, e: 'end', mode: 'duel', ms: 600000, done: true, acc: [0.8, 0], missed: 1, pid: pidA },
        { t: d0 + 61000, e: 'after', act: 'rematch', pid: pidA },
      ],
      matches: [
        mkMatch('m-a1', d0, pidA, 660000, 60000, [ // 有效 10 分钟
          [1000, 0, 'w:apple', 0, 1200, 0, 0, '', 0, 0, 0],
          [2000, 0, 'w:banana', 0, 1400, 0, 0, '', 0, 0, 0],
          [3000, 0, 'w:dog', 0, 1800, 1, 2, '猫', 0, 0, 0],
        ]),
        mkMatch('m-a2', d1, pidA, 300000, 0, [ // 有效 5 分钟
          [1000, 0, 'w:dog', 0, 1500, 1, 2, '猫', 0, 1, 0],
        ]),
        mkMatch('m-a3', d6, pidA, 300000, 0, [ // 有效 5 分钟
          [1000, 0, 'w:apple', 0, 1100, 0, 0, '', 2, 1, 0],
          [2000, 0, 'w:banana', 0, 1600, 1, 1, '梨', 2, 1, 0],
        ]),
      ],
      daily: {},
      mastery: { v: 1, players: {}, calib: [[0, 0]], sessions: [] },
    });

    // 家庭 B：第 0 天学会 cat 并通过 mastery.units 带有第 7 天 L7 通过记录，有效时长 10 分钟，无错误复发
    const pkgB = buildAnalysisPackageData({
      now: d7, days: 30, includeAnswers: true, build: 'full', install: installB,
      events: [
        { t: d0, e: 'open', pid: pidB },
        { t: d0 + 60000, e: 'end', mode: 'duel', ms: 600000, done: true, acc: [1, 0], missed: 0, pid: pidB },
        { t: d0 + 61000, e: 'after', act: 'home', pid: pidB },
      ],
      matches: [
        mkMatch('m-b1', d0, pidB, 600000, 0, [ // 有效 10 分钟
          [1000, 0, 'w:cat', 0, 1000, 0, 0, '', 0, 0, 0],
        ]),
      ],
      daily: {},
      mastery: {
        v: 1,
        players: {
          小雨: {
            items: {
              'w:cat': { b: 4, d: d7 + 86400000, r: 2, w: 0, l: d7, fl: d0, l7: { at: d7, ok: true, days: 7 }, en: 'cat', zh: '猫', src: 'builtin-animals' },
            },
            days: ['2026-12-01', '2026-12-08'],
            reviewDoneDay: null,
            updatedAt: d7,
          },
        },
        calib: [[0, 0]],
        sessions: [],
      },
    });

    // 两份档案按正反顺序（含重复输入）离线合并分析，必须算出完全一致的结果
    const reportAB = analyzeData(mergePackages([pkgA, pkgB]));
    const reportBA = analyzeData(mergePackages([pkgB, pkgA, pkgA]));
    expect(reportAB.learning).toEqual(reportBA.learning);
    expect(reportAB.postGame).toEqual(reportBA.postGame);

    // 验证具体数值：共学会 3 个单元（apple, banana, cat），全部进入 5～9 天窗口且被验证（3/3），L7 通过 2 个（apple, cat）
    expect(reportAB.learning.learnedUnits).toBe(3);
    expect(reportAB.learning.l7Eligible).toBe(3);
    expect(reportAB.learning.l7Tested).toBe(3);
    expect(reportAB.learning.l7Passed).toBe(2);
    expect(reportAB.learning.l7Rate).toBeCloseTo(66.7, 1);
    // 有效学习分钟：A(10+5+5=20) + B(10) = 30 分钟 -> 每 30 分钟 L7 = 2 / 30 * 30 = 2
    expect(reportAB.learning.effectiveMinutes).toBe(30);
    expect(reportAB.learning.efficiencyPer30Min).toBe(2);
    // 错误复发：dog 第 0 天错选“猫”，第 1 天再错选“猫” -> 1/1 (100%)，同误选复发 1 次
    expect(reportAB.learning.errorRecurrence).toEqual({ recurred: 1, tested: 1, rate: 100 });
    expect(reportAB.learning.misconceptionRepeats).toEqual([{ key: 'w:dog', distractor: '猫', count: 1 }]);
    // 报告和 CSV 包含 L7 板块
    const md = renderMarkdown(reportAB);
    expect(md).toContain('学习效果（L7 与错误复发）');
    expect(md).toContain('每 30 分钟 L7 学习效率：2');
    const html = renderHtml(reportAB);
    expect(html).toContain('学习效果（L7）');
  });

  it('离线分析准确区分直接再战与 5 分钟内连续再玩并在 MD/HTML 报告展示', () => {
    const t0 = 1_797_700_000_000;
    const pkg = {
      app: 'word-arena', kind: 'analysis', schema: 2, install: { id: 'cont-inst' }, exportedAt: t0 + 900_000,
      metrics: [
        { t: t0, e: 'open', pid: 'p1' },
        { t: t0 + 1000, e: 'start', mode: 'coop', subject: 'math', ai: false, quick: false, pid: 'p1' },
        { t: t0 + 50000, e: 'end', mode: 'coop', ms: 49000, done: true, acc: [1, 1], missed: 0, pid: 'p1' },
        { t: t0 + 52000, e: 'after', act: 'setup', pid: 'p1' },
        { t: t0 + 82000, e: 'start', mode: 'dragon', subject: 'chinese', ai: false, quick: false, pid: 'p1' },
        { t: t0 + 140000, e: 'end', mode: 'dragon', ms: 58000, done: true, acc: [0.95, 1], missed: 1, pid: 'p1' },
        { t: t0 + 142000, e: 'after', act: 'home', pid: 'p1' },
        { t: t0 + 144000, e: 'home', pid: 'p1' },
        { t: t0 + 170000, e: 'start', mode: 'duel', subject: 'english', ai: false, quick: false, pid: 'p1' },
        { t: t0 + 250000, e: 'end', mode: 'duel', ms: 80000, done: true, acc: [0.9, 0.9], missed: 0, pid: 'p1' },
        { t: t0 + 252000, e: 'after', act: 'home', pid: 'p1' },
      ],
      matches: [], daily: {}, mastery: null,
    };
    const report = analyzeData(mergePackages([pkg]));
    expect(report.postGame.allMatchRematch).toEqual({ num: 0, den: 3, rate: 0 });
    expect(report.postGame.continuePlay).toEqual({ num: 2, den: 3, rate: 66.7 });
    expect(report.postGame.continueByAct.setup).toEqual({ total: 1, continued: 1 });
    expect(report.postGame.continueByAct.home).toEqual({ total: 2, continued: 1 });
    expect(renderMarkdown(report)).toContain('5 分钟内连续再玩 66.7%（2/3）');
    expect(renderHtml(report)).toContain('5 分钟内连续再玩 66.7%（2/3）');
  });

  it('M01 机制观测字段（跳过、翻盘、倒地旁观、匿名/公平/作答差）正确聚合到离线分析报告', () => {
    const t0 = 1_797_710_000_000;
    const pkg = {
      app: 'word-arena', kind: 'analysis', schema: 2, install: { id: 'obs-inst' }, exportedAt: t0 + 500_000,
      metrics: [
        { t: t0 + 1000, e: 'end', mode: 'duel', ms: 90000, done: true, acc: [0.9, 0.7], missed: 2, skips: 3, maxSkipStreak: 2, comeback: true, anon: true, fair: false, ansGap: 14 },
        { t: t0 + 120000, e: 'end', mode: 'duel', ms: 100000, done: true, acc: [0.85, 0.85], missed: 1, comeback: false, anon: false, fair: true, ansGap: 4 },
        { t: t0 + 250000, e: 'end', mode: 'coop', ms: 70000, done: true, acc: [0.9, 0.5], missed: 3, skips: 1, maxSkipStreak: 1, downWaitMs: 24000, ansGap: 10 },
      ],
      matches: [], daily: {}, mastery: null,
    };
    const report = analyzeData(mergePackages([pkg]));
    expect(report.observations).toEqual({
      doneGames: 3,
      skipGames: 2,
      totalSkips: 4,
      maxSkipStreak: 2,
      comeback: { num: 1, den: 2, rate: 50 },
      coopDownGames: 1,
      coopDownWaitP50Ms: 24000,
      anonDuelGames: 1,
      namedDuelGames: 1,
      fairDuelGames: 1,
      ansGapP50: 10,
    });
    const md = renderMarkdown(report);
    expect(md).toContain('跳过 4 次（2 局，最长连跳 2）');
    expect(md).toContain('护盾/红血翻盘 50%（1/2）');
    expect(md).toContain('合作倒地旁观中位 24 秒（1 局）');
    expect(md).toContain('作答差中位 10 题');
  });
});

function writeSettingsNames(p1: string, p2: string): void {
  const settings = {
    config: DEFAULT_CONFIG,
    names: { p1, p2 },
  };
  (globalThis as any).localStorage.setItem('wordarena.settings.v1', JSON.stringify(settings));
}
