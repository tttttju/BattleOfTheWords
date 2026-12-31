#!/usr/bin/env node
// 零依赖离线分析：把多份匿名分析包（或旧版 metrics 导出）合并成 Markdown 报告和 CSV。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);

function num(v) {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

function dayKeyOf(ts) {
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + m + '-' + day;
}

function dayDiff(dayA, dayB) {
  const a = Date.parse(dayA + 'T00:00:00Z');
  const b = Date.parse(dayB + 'T00:00:00Z');
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86400000);
}

function mergeProfileAgg(prev, next) {
  if (!prev) return next;
  if (!next) return prev;
  const agg = { ...(prev.agg || {}) };
  const nextAgg = next.agg || {};
  for (const dk of Object.keys(nextAgg)) {
    const a = agg[dk];
    const b = nextAgg[dk];
    if (!a) agg[dk] = b.slice();
    else agg[dk] = [Math.max(num(a[0]), num(b[0])), Math.max(num(a[1]), num(b[1])), Math.max(num(a[2]), num(b[2]))];
  }
  const unitMap = new Map();
  const addUnits = (list) => {
    if (!Array.isArray(list)) return;
    for (let i = 0; i < list.length; i++) {
      const u = list[i];
      if (!u || typeof u.k !== 'string') continue;
      const cur = unitMap.get(u.k);
      if (!cur) {
        unitMap.set(u.k, { ...u, ...(u.l7 ? { l7: { ...u.l7 } } : {}) });
      } else {
        const fl = cur.fl !== undefined && u.fl !== undefined ? Math.min(cur.fl, u.fl) : (cur.fl ?? u.fl);
        const l7 = cur.l7 && u.l7 ? (cur.l7.at <= u.l7.at ? cur.l7 : u.l7) : (cur.l7 || u.l7);
        unitMap.set(u.k, {
          k: u.k,
          ...(cur.sk || u.sk ? { sk: cur.sk || u.sk } : {}),
          ...(fl !== undefined ? { fl } : {}),
          b: Math.max(num(cur.b), num(u.b)),
          r: Math.max(num(cur.r), num(u.r)),
          w: Math.max(num(cur.w), num(u.w)),
          ...(l7 ? { l7: { ...l7 } } : {}),
        });
      }
    }
  };
  addUnits(prev.units);
  addUnits(next.units);
  const newest = num(next.updatedAt) >= num(prev.updatedAt) ? next : prev;
  const units = Array.from(unitMap.values()).sort((a, b) => a.k.localeCompare(b.k));
  return {
    agg,
    items: newest.items || prev.items,
    ...(units.length ? { units } : {}),
    days: Math.max(num(prev.days), num(next.days)),
    stamps: Math.max(num(prev.stamps), num(next.stamps)),
    updatedAt: Math.max(num(prev.updatedAt), num(next.updatedAt)),
  };
}

function normTag(v, fallback = 'legacy') {
  return typeof v === 'string' && v.trim() ? v.trim() : fallback;
}

export function normalizeInput(obj) {
  if (!obj || typeof obj !== 'object') return null;
  if (Array.isArray(obj)) {
    return {
      kind: 'metrics', schema: 1, installId: 'legacy', exportedAt: 0,
      buildHash: 'legacy', edition: 'legacy',
      events: obj, matches: [], daily: {}, mastery: null,
    };
  }
  const buildHash = normTag(obj.buildHash);
  const edition = normTag(obj.edition);
  if (obj.kind === 'analysis' && (obj.schema === 1 || obj.schema === 2)) {
    const installId = (obj.install && obj.install.id) || 'unknown';
    return {
      kind: 'analysis', schema: obj.schema, installId,
      exportedAt: num(obj.exportedAt),
      buildHash, edition,
      events: Array.isArray(obj.metrics) ? obj.metrics : [],
      matches: Array.isArray(obj.matches) ? obj.matches : [],
      daily: obj.daily && typeof obj.daily === 'object' ? obj.daily : {},
      mastery: obj.mastery && typeof obj.mastery === 'object' ? obj.mastery : null,
    };
  }
  if (obj.kind === 'metrics' || (Array.isArray(obj.events) && (obj.v === 1 || obj.v === 2))) {
    return {
      kind: 'metrics', schema: num(obj.v) || 1,
      installId: (obj.install && obj.install.id) || obj.installId || 'legacy',
      exportedAt: num(obj.exportedAt),
      buildHash, edition,
      events: Array.isArray(obj.events) ? obj.events : [],
      matches: [], daily: {}, mastery: obj.mastery || null,
    };
  }
  // 兼容契约测试里的最简 schema v1 包：{ schema: 1, installId?, events? }
  if (obj.schema === 1 || obj.schema === 2) {
    return {
      kind: 'analysis', schema: obj.schema,
      installId: obj.installId || (obj.install && obj.install.id) || 'unknown',
      exportedAt: num(obj.exportedAt),
      buildHash, edition,
      events: Array.isArray(obj.events) ? obj.events : Array.isArray(obj.metrics) ? obj.metrics : [],
      matches: Array.isArray(obj.matches) ? obj.matches : [],
      daily: obj.daily && typeof obj.daily === 'object' ? obj.daily : {},
      mastery: obj.mastery || null,
    };
  }
  return null;
}

export function mergePackages(inputs) {
  const pkgKeys = new Set();
  const eventKeys = new Set();
  const matchKeys = new Set();
  const events = [];
  const matches = [];
  const matchInstallMap = {};
  const dailyByInstall = {};
  const masteryByInstall = {};
  const installIds = new Set();
  const builds = [];
  let packages = 0;
  let skippedDuplicates = 0;

  for (let i = 0; i < inputs.length; i++) {
    const p = normalizeInput(inputs[i]);
    if (!p) continue;
    const pk = p.installId + '|' + p.exportedAt + '|' + p.schema + '|' + p.events.length + '|' + p.matches.length;
    if (pkgKeys.has(pk)) {
      skippedDuplicates += 1;
      continue;
    }
    pkgKeys.add(pk);
    packages += 1;
    installIds.add(p.installId);
    builds.push({
      installId: p.installId,
      buildHash: p.buildHash || 'legacy',
      edition: p.edition || 'legacy',
      exportedAt: p.exportedAt,
      events: p.events.length,
      matches: p.matches.length,
    });
    for (let j = 0; j < p.events.length; j++) {
      const ev = p.events[j];
      if (!ev || typeof ev !== 'object') continue;
      const ek = p.installId + '|' + JSON.stringify(ev);
      if (eventKeys.has(ek)) continue;
      eventKeys.add(ek);
      events.push(ev);
    }
    for (let j = 0; j < p.matches.length; j++) {
      const m = p.matches[j];
      if (!m || typeof m !== 'object' || !m.id) continue;
      const mk = p.installId + '|' + m.id;
      if (matchKeys.has(mk)) continue;
      matchKeys.add(mk);
      matches.push(m);
      matchInstallMap[m.id] = p.installId;
    }
    if (!dailyByInstall[p.installId]) dailyByInstall[p.installId] = {};
    const dkeys = Object.keys(p.daily);
    for (let j = 0; j < dkeys.length; j++) {
      const day = dkeys[j];
      const src = p.daily[day] || {};
      const dst = dailyByInstall[p.installId][day] || { min: 0, games: 0, opens: 0, lockHit: 0, bonusMin: 0, firstOpenHour: null };
      dst.min = Math.max(dst.min, num(src.min));
      dst.games = Math.max(dst.games, num(src.games));
      dst.opens = Math.max(dst.opens, num(src.opens));
      dst.lockHit = Math.max(dst.lockHit, num(src.lockHit));
      dst.bonusMin = Math.max(dst.bonusMin, num(src.bonusMin));
      if (dst.firstOpenHour === null && typeof src.firstOpenHour === 'number') dst.firstOpenHour = src.firstOpenHour;
      dailyByInstall[p.installId][day] = dst;
    }
    if (p.mastery) {
      const prev = masteryByInstall[p.installId] || { calib: [], profiles: {} };
      if (Array.isArray(p.mastery.calib)) {
        const prevSum = (prev.calib || []).reduce((s, r) => s + num(r && r[1]), 0);
        const nextSum = p.mastery.calib.reduce((s, r) => s + num(r && r[1]), 0);
        if (nextSum >= prevSum) prev.calib = p.mastery.calib;
      }
      if (p.mastery.profiles && typeof p.mastery.profiles === 'object') {
        const pids = Object.keys(p.mastery.profiles);
        for (let j = 0; j < pids.length; j++) {
          const pid = pids[j];
          prev.profiles[pid] = mergeProfileAgg(prev.profiles[pid], p.mastery.profiles[pid]);
        }
      }
      masteryByInstall[p.installId] = prev;
    }
  }
  events.sort((a, b) => num(a.t) - num(b.t) || String(a.e || '').localeCompare(String(b.e || '')) || String(a.pid || '').localeCompare(String(b.pid || '')));
  matches.sort((a, b) => num(a.at) - num(b.at) || String(a.id || '').localeCompare(String(b.id || '')));
  return {
    packages,
    skippedDuplicates,
    installIds: Array.from(installIds).sort(),
    events,
    matches,
    matchInstallMap,
    dailyByInstall,
    masteryByInstall,
    builds,
  };
}

function pct(n, d) {
  if (!d) return null;
  return Math.round((n / d) * 1000) / 10;
}

function median(nums) {
  if (!nums.length) return null;
  const s = nums.slice().sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function percentile(nums, p) {
  if (!nums.length) return null;
  const s = nums.slice().sort((a, b) => a - b);
  const idx = Math.min(s.length - 1, Math.max(0, Math.floor((s.length - 1) * p)));
  return s[idx];
}

function answerBox(row) {
  return Array.isArray(row) && row.length >= 11 ? num(row[8]) : num(row[7]);
}

export function analyzeData(merged) {
  const events = merged.events || [];
  const allMatches = merged.matches || [];
  const trialMatches = allMatches.filter(m => m && m.cfg && m.cfg.trial).length;
  const matches = allMatches.filter(m => !(m && m.cfg && m.cfg.trial));

  // —— 留存与习惯 ——
  const dailyRows = [];
  const dailyByDay = {};
  const dailyInstalls = Object.keys(merged.dailyByInstall || {});
  for (let i = 0; i < dailyInstalls.length; i++) {
    const inst = dailyInstalls[i];
    const store = merged.dailyByInstall[inst];
    const keys = Object.keys(store);
    for (let j = 0; j < keys.length; j++) {
      const day = keys[j];
      const r = store[day];
      dailyRows.push({ install: inst, day, ...r });
      if (!dailyByDay[day]) dailyByDay[day] = { min: 0, games: 0, opens: 0, lockHit: 0, bonusMin: 0, firstOpenHour: null };
      const agg = dailyByDay[day];
      agg.min += num(r.min);
      agg.games += num(r.games);
      agg.opens += num(r.opens);
      agg.lockHit += num(r.lockHit);
      agg.bonusMin += num(r.bonusMin);
      if (agg.firstOpenHour === null && typeof r.firstOpenHour === 'number') agg.firstOpenHour = r.firstOpenHour;
    }
  }
  const allDays = Object.keys(dailyByDay).sort();
  const activeDays = allDays.filter(d => dailyByDay[d].opens > 0 || dailyByDay[d].min > 0 || dailyByDay[d].games > 0);
  const lastDay = allDays.length ? allDays[allDays.length - 1] : dayKeyOf(Date.now());
  const isRowActive = r => Boolean(r && (num(r.opens) > 0 || num(r.min) > 0 || num(r.games) > 0));
  let activeInstallDays = 0;
  let northStarInstalls = 0;
  let northStarHit = 0;
  let weekActiveSum = 0;
  for (let i = 0; i < dailyInstalls.length; i++) {
    const store = merged.dailyByInstall[dailyInstalls[i]];
    const instDays = Object.keys(store).sort();
    const instActive = instDays.filter(d => isRowActive(store[d]));
    activeInstallDays += instActive.length;
    if (!instDays.length) continue;
    northStarInstalls += 1;
    const base = new Date((instDays[instDays.length - 1] || lastDay) + 'T00:00:00');
    let instWeek = 0;
    for (let k = 0; k < 7; k++) {
      const d = new Date(base.getTime());
      d.setDate(d.getDate() - k);
      if (isRowActive(store[dayKeyOf(d.getTime())])) instWeek += 1;
    }
    weekActiveSum += instWeek;
    if (instWeek >= 4) northStarHit += 1;
  }
  const weekActive = northStarInstalls ? Math.round((weekActiveSum / northStarInstalls) * 10) / 10 : 0;
  const openHours = {};
  for (let i = 0; i < dailyRows.length; i++) {
    const h = dailyRows[i].firstOpenHour;
    if (typeof h === 'number') openHours[h] = (openHours[h] || 0) + 1;
  }
  const lockHits = dailyRows.reduce((n, r) => n + num(r.lockHit), 0);
  const totalMin = dailyRows.reduce((n, r) => n + num(r.min), 0);
  const totalGamesDaily = dailyRows.reduce((n, r) => n + num(r.games), 0);
  const retention = {
    activeDays: activeDays.length,
    weekActive,
    northStarHit,
    northStarInstalls,
    northStarRate: pct(northStarHit, northStarInstalls),
    avgMinPerActiveDay: activeInstallDays ? Math.round((totalMin / activeInstallDays) * 10) / 10 : null,
    openHours,
    lockHitRate: pct(lockHits, totalGamesDaily + lockHits),
    lockHits,
  };

  // —— 开局漏斗 ——
  const entryCounts = {};
  const screenCounts = {};
  const screenPaths = {};
  const startDelays = [];
  let anchor = null;
  let prevScreen = null;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.e === 'entry') entryCounts[ev.btn || '?'] = (entryCounts[ev.btn || '?'] || 0) + 1;
    if (ev.e === 'screen') {
      screenCounts[ev.name || '?'] = (screenCounts[ev.name || '?'] || 0) + 1;
      if (prevScreen) {
        const k = prevScreen + ' → ' + ev.name;
        screenPaths[k] = (screenPaths[k] || 0) + 1;
      }
      prevScreen = ev.name || null;
    }
    if (ev.e === 'open' || ev.e === 'home') {
      anchor = num(ev.t);
    } else if (ev.e === 'first-q') {
      if (anchor !== null && ev.t >= anchor) {
        const sec = (ev.t - anchor) / 1000;
        if (sec <= 300) startDelays.push(sec);
      }
      anchor = null;
    }
  }
  const funnel = {
    startDelayP50: median(startDelays),
    startDelayP90: percentile(startDelays, 0.9),
    entryCounts,
    screenCounts,
    screenPaths,
  };

  // —— 局后行为（N01 口径对齐：区分首局再战、全部再战与 5 分钟内连续再玩，复习分母仅计有错题完赛局） ——
  const SESSION_GAP_MS = 30 * 60 * 1000;
  const CONTINUE_WINDOW_MS = 5 * 60 * 1000;
  const pgState = {};
  let firstRematchNum = 0;
  let firstRematchDen = 0;
  let rematchN = 0;
  let continueNum = 0;
  let afterN = 0;
  let reviewNum = 0;
  let reviewDen = 0;
  const afterActs = {};
  const continueByAct = {};
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    const pid = typeof ev.pid === 'string' && ev.pid.trim() ? ev.pid.trim() : '_default';
    if (!pgState[pid]) pgState[pid] = { lastTs: null, day: null, firstDone: false, pending: null, pendingContinue: null };
    const st = pgState[pid];
    const dk = dayKeyOf(num(ev.t));
    if (ev.e === 'open' || st.day !== dk || (st.lastTs !== null && num(ev.t) - st.lastTs >= SESSION_GAP_MS)) {
      st.day = dk;
      st.firstDone = false;
      st.pending = null;
      st.pendingContinue = null;
    }
    st.lastTs = num(ev.t);
    const resolveContinue = (ts) => {
      if (!st.pendingContinue) return;
      if (ts >= st.pendingContinue.t && ts - st.pendingContinue.t <= CONTINUE_WINDOW_MS) {
        continueNum += 1;
        const a = st.pendingContinue.act;
        if (!continueByAct[a]) continueByAct[a] = { total: 0, continued: 0 };
        continueByAct[a].continued += 1;
      }
      st.pendingContinue = null;
    };
    if (ev.e === 'home') {
      st.pending = null;
    } else if (ev.e === 'start' || ev.e === 'first-q') {
      resolveContinue(num(ev.t));
    } else if (ev.e === 'end') {
      resolveContinue(num(ev.t));
      if (ev.done) {
        const isFirst = !st.firstDone;
        st.firstDone = true;
        st.pending = { t: ev.t, missed: num(ev.missed), isFirst };
      } else {
        st.pending = null;
      }
    } else if (ev.e === 'after' && st.pending) {
      afterN += 1;
      const act = ev.act || '?';
      if (!continueByAct[act]) continueByAct[act] = { total: 0, continued: 0 };
      continueByAct[act].total += 1;
      if (ev.act === 'rematch') {
        rematchN += 1;
        continueNum += 1;
        continueByAct[act].continued += 1;
        st.pendingContinue = null;
      } else {
        st.pendingContinue = { t: num(ev.t), act };
      }
      if (st.pending.isFirst) {
        firstRematchDen += 1;
        if (ev.act === 'rematch') firstRematchNum += 1;
      }
      if (st.pending.missed > 0) {
        reviewDen += 1;
        if (ev.act === 'review') reviewNum += 1;
      }
      afterActs[ev.act] = (afterActs[ev.act] || 0) + 1;
      st.pending = null;
    }
  }
  const postGame = {
    afterN,
    firstSessionRematch: { num: firstRematchNum, den: firstRematchDen, rate: pct(firstRematchNum, firstRematchDen) },
    allMatchRematch: { num: rematchN, den: afterN, rate: pct(rematchN, afterN) },
    continuePlay: { num: continueNum, den: afterN, rate: pct(continueNum, afterN) },
    continueByAct,
    reviewAfterMiss: { num: reviewNum, den: reviewDen, rate: pct(reviewNum, reviewDen) },
    rematchRate: pct(rematchN, afterN),
    reviewRate: pct(reviewNum, reviewDen),
    afterActs,
  };

  // —— 构建版本摘要 ——
  const buildMap = {};
  const rawBuilds = Array.isArray(merged.builds) ? merged.builds : [];
  for (let i = 0; i < rawBuilds.length; i++) {
    const b = rawBuilds[i];
    const buildHash = normTag(b && b.buildHash);
    const edition = normTag(b && b.edition);
    const bk = buildHash + '|' + edition;
    if (!buildMap[bk]) buildMap[bk] = { buildHash, edition, packages: 0, installs: new Set(), events: 0, matches: 0 };
    const rec = buildMap[bk];
    rec.packages += 1;
    if (b && b.installId) rec.installs.add(b.installId);
    rec.events += num(b && b.events);
    rec.matches += num(b && b.matches);
  }
  const openVersions = {};
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.e === 'open') {
      const ver = normTag(ev.ver);
      openVersions[ver] = (openVersions[ver] || 0) + 1;
    }
  }
  const builds = {
    packages: Object.keys(buildMap).map(k => {
      const r = buildMap[k];
      return {
        buildHash: r.buildHash,
        edition: r.edition,
        packages: r.packages,
        installs: r.installs.size,
        events: r.events,
        matches: r.matches,
      };
    }).sort((a, b) => b.packages - a.packages || a.buildHash.localeCompare(b.buildHash) || a.edition.localeCompare(b.edition)),
    openVersions,
  };

  // —— 秒退归因（≤15 秒退局） ——
  const QUICK_EXIT_MS = 15000;
  const qeState = {};
  const qeByEntry = {};
  const ensureQeEntry = (entry) => {
    if (!qeByEntry[entry]) qeByEntry[entry] = { entry, starts: 0, quickExits: 0, zeroAnswerExits: 0 };
    return qeByEntry[entry];
  };
  let qeTotalStarts = 0;
  let qeTotalQuickExits = 0;
  let qeZeroAnswerExits = 0;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    const pid = typeof ev.pid === 'string' && ev.pid.trim() ? ev.pid.trim() : '_default';
    if (!qeState[pid]) qeState[pid] = { lastTs: null, day: null, pendingStart: null };
    const st = qeState[pid];
    const dk = dayKeyOf(num(ev.t));
    if (ev.e === 'open' || st.day !== dk || (st.lastTs !== null && num(ev.t) - st.lastTs >= SESSION_GAP_MS)) {
      st.day = dk;
      st.pendingStart = null;
    }
    st.lastTs = num(ev.t);
    if (ev.e === 'start') {
      const src = typeof ev.src === 'string' && ev.src.trim() ? ev.src.trim() : '';
      const entry = src || ((ev.quick ? 'quick:' : 'setup:') + (ev.mode || 'unknown'));
      ensureQeEntry(entry).starts += 1;
      qeTotalStarts += 1;
      st.pendingStart = { entry, mode: ev.mode || 'unknown', t: num(ev.t) };
    } else if (ev.e === 'end') {
      let entry = st.pendingStart ? st.pendingStart.entry : '';
      if (!entry) {
        entry = 'unknown:' + (ev.mode || 'unknown');
        ensureQeEntry(entry).starts += 1;
        qeTotalStarts += 1;
      }
      st.pendingStart = null;
      if (!ev.done && num(ev.ms) <= QUICK_EXIT_MS) {
        const rec = ensureQeEntry(entry);
        rec.quickExits += 1;
        qeTotalQuickExits += 1;
        if (Array.isArray(ev.answered) && ev.answered.length >= 2 && num(ev.answered[0]) + num(ev.answered[1]) === 0) {
          rec.zeroAnswerExits += 1;
          qeZeroAnswerExits += 1;
        }
      }
    }
  }
  const quickExits = {
    thresholdMs: QUICK_EXIT_MS,
    totalStarts: qeTotalStarts,
    totalQuickExits: qeTotalQuickExits,
    zeroAnswerExits: qeZeroAnswerExits,
    quickExitRate: pct(qeTotalQuickExits, qeTotalStarts),
    byEntry: Object.keys(qeByEntry).map(k => {
      const r = qeByEntry[k];
      return { ...r, rate: pct(r.quickExits, r.starts) };
    }).sort((a, b) => b.quickExits - a.quickExits || b.starts - a.starts || a.entry.localeCompare(b.entry)),
  };

  // —— 逐题、干扰项、计时（仅统计真人作答，过滤 AI 侧并单独做真人 vs AI 对照） ——
  const players = {};
  const itemMap = {};
  const distractorMap = {};
  const timingMap = {};
  const humanVsAiRaw = {
    human: { total: 0, correct: 0, wrong: 0, timeout: 0, skip: 0, rtSum: 0, rtN: 0 },
    ai: { total: 0, correct: 0, wrong: 0, timeout: 0, skip: 0, rtSum: 0, rtN: 0 },
  };
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const answers = Array.isArray(m.answers) ? m.answers : [];
    for (let j = 0; j < answers.length; j++) {
      const a = answers[j];
      if (!Array.isArray(a) || a.length < 10) continue;
      const side = a[1] === 1 ? 1 : 0;
      const key = String(a[2] || '');
      const qm = num(a[3]);
      const rt = num(a[4]);
      const res = num(a[5]);
      if (!key) continue;
      const isAiSide = Boolean(m.cfg && m.cfg.ai) && side === 1;
      const cmp = isAiSide ? humanVsAiRaw.ai : humanVsAiRaw.human;
      cmp.total += 1;
      if (res === 0) cmp.correct += 1;
      else if (res === 1) cmp.wrong += 1;
      else if (res === 2) cmp.timeout += 1;
      else if (res === 3) cmp.skip += 1;
      if (res === 0 || res === 1) {
        cmp.rtSum += rt;
        cmp.rtN += 1;
      }
      if (isAiSide) continue;
      const pid = m.players && m.players[side] ? m.players[side].pid : '?';
      if (!players[pid]) players[pid] = { answered: 0, correct: 0 };
      players[pid].answered += 1;
      if (res === 0) players[pid].correct += 1;
      if (!itemMap[key]) itemMap[key] = { key, n: 0, correct: 0, wrong: 0, timeout: 0, skip: 0, rtSum: 0, rtN: 0, hiN: 0, hiC: 0, loN: 0, loC: 0 };
      const it = itemMap[key];
      it.n += 1;
      if (res === 0) it.correct += 1;
      else if (res === 1) it.wrong += 1;
      else if (res === 2) it.timeout += 1;
      else if (res === 3) it.skip += 1;
      if (res === 0 || res === 1) {
        it.rtSum += rt;
        it.rtN += 1;
      }
      const timingKey = 'qm' + qm + '/sec' + num(m.cfg && m.cfg.secPerQ);
      if (!timingMap[timingKey]) timingMap[timingKey] = { group: timingKey, n: 0, rtSum: 0, rtN: 0, timeout: 0 };
      const tm = timingMap[timingKey];
      tm.n += 1;
      if (res === 2) tm.timeout += 1;
      if (res === 0 || res === 1) {
        tm.rtSum += rt;
        tm.rtN += 1;
      }
      if (res === 1) {
        const distractor = a.length >= 11 ? String(a[7] || '') : '';
        if (distractor) {
          const dk = key + '\u0000' + distractor;
          if (!distractorMap[dk]) distractorMap[dk] = { key, distractor, n: 0 };
          distractorMap[dk].n += 1;
        }
      }
    }
  }
  const finalizeAnswerSide = (b) => ({
    total: b.total,
    correct: b.correct,
    wrong: b.wrong,
    timeout: b.timeout,
    skip: b.skip,
    acc: pct(b.correct, b.total),
    avgRt: b.rtN ? Math.round(b.rtSum / b.rtN) : null,
  });
  const answerComparison = {
    human: finalizeAnswerSide(humanVsAiRaw.human),
    ai: finalizeAnswerSide(humanVsAiRaw.ai),
  };
  const pidList = Object.keys(players);
  const accList = pidList.map(p => players[p].answered ? players[p].correct / players[p].answered : 0);
  const medAcc = accList.length ? median(accList) : 0;
  const highPids = new Set(pidList.filter(p => players[p].answered > 0 && players[p].correct / players[p].answered >= medAcc));
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const answers = Array.isArray(m.answers) ? m.answers : [];
    for (let j = 0; j < answers.length; j++) {
      const a = answers[j];
      if (!Array.isArray(a) || a.length < 10) continue;
      const side = a[1] === 1 ? 1 : 0;
      if (Boolean(m.cfg && m.cfg.ai) && side === 1) continue;
      const key = String(a[2] || '');
      const it = itemMap[key];
      if (!it) continue;
      const pid = m.players && m.players[side] ? m.players[side].pid : '?';
      const isHigh = highPids.has(pid);
      if (isHigh) {
        it.hiN += 1;
        if (num(a[5]) === 0) it.hiC += 1;
      } else {
        it.loN += 1;
        if (num(a[5]) === 0) it.loC += 1;
      }
    }
  }
  const items = Object.keys(itemMap).map(k => {
    const it = itemMap[k];
    const acc = it.n ? it.correct / it.n : 0;
    const hi = it.hiN ? it.hiC / it.hiN : null;
    const lo = it.loN ? it.loC / it.loN : null;
    return {
      ...it,
      acc,
      avgRt: it.rtN ? Math.round(it.rtSum / it.rtN) : null,
      timeoutRate: it.n ? it.timeout / it.n : 0,
      discrimination: hi !== null && lo !== null ? Math.round((hi - lo) * 1000) / 1000 : null,
    };
  }).sort((a, b) => a.acc - b.acc || b.n - a.n);
  const distractors = Object.keys(distractorMap).map(k => distractorMap[k]).sort((a, b) => b.n - a.n);
  const timingGroups = Object.keys(timingMap).map(k => {
    const t = timingMap[k];
    return {
      group: t.group, n: t.n,
      avgRt: t.rtN ? Math.round(t.rtSum / t.rtN) : null,
      timeoutRate: t.n ? Math.round((t.timeout / t.n) * 1000) / 1000 : 0,
    };
  });

  // —— 对战平衡 ——
  const heroMap = {};
  let duelGames = 0;
  let suddenGames = 0;
  let comebackWins = 0;
  let decidedGames = 0;
  const durations = [];
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const cfg = m.cfg || {};
    if (cfg.ai) continue;
    if (!(cfg.mode === 'duel' || cfg.mode === 'forest' || cfg.mode === 'review')) continue;
    if (!m.end || m.end.winner === null || m.end.winner === undefined) continue;
    duelGames += 1;
    decidedGames += 1;
    if (m.end.sudden) suddenGames += 1;
    if (m.end.comeback) comebackWins += 1;
    durations.push(num(m.end.ms));
    for (let side = 0; side < 2; side++) {
      const hero = cfg.heroes && cfg.heroes[side] ? cfg.heroes[side] : 'unknown';
      if (!heroMap[hero]) {
        heroMap[hero] = { hero, games: 0, wins: 0, leftGames: 0, leftWins: 0, rightGames: 0, rightWins: 0, super: 0, boost: 0 };
      }
      const rec = heroMap[hero];
      const won = m.end.winner === side;
      rec.games += 1;
      if (won) rec.wins += 1;
      if (side === 0) {
        rec.leftGames += 1;
        if (won) rec.leftWins += 1;
      } else {
        rec.rightGames += 1;
        if (won) rec.rightWins += 1;
      }
      const st = Array.isArray(m.stats) ? m.stats[side] : null;
      if (st) {
        rec.super += num(st.super);
        rec.boost += num(st.boost);
      }
    }
  }
  const heroes = Object.keys(heroMap).map(k => {
    const h = heroMap[k];
    const rawRate = pct(h.wins, h.games);
    const seatAdjWinRate = h.leftGames > 0 && h.rightGames > 0
      ? Math.round((((h.leftWins / h.leftGames) + (h.rightWins / h.rightGames)) / 2) * 1000) / 10
      : rawRate;
    return {
      ...h,
      winRate: seatAdjWinRate,
      rawWinRate: rawRate,
      avgSuper: h.games ? Math.round((h.super / h.games) * 10) / 10 : 0,
      avgBoost: h.games ? Math.round((h.boost / h.games) * 10) / 10 : 0,
    };
  }).sort((a, b) => b.games - a.games);
  const balance = {
    duelGames,
    suddenRate: pct(suddenGames, decidedGames),
    comebackRate: pct(comebackWins, decidedGames),
    durationP50: median(durations),
    heroes,
  };

  // —— AI 陪练校准 ——
  const aiMap = {};
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const cfg = m.cfg || {};
    if (!cfg.ai || !m.end) continue;
    const ai = String(cfg.ai);
    if (!aiMap[ai]) aiMap[ai] = { ai, games: 0, wins: 0 };
    const winner = m.end.winner;
    if (winner === 0 || winner === 1) {
      aiMap[ai].games += 1;
      if (winner === 0) aiMap[ai].wins += 1;
    }
  }
  const aiTargets = { easy: 70, normal: 50, hard: 30 };
  const aiCalibration = Object.keys(aiMap).map(k => {
    const r = aiMap[k];
    const rate = pct(r.wins, r.games);
    const target = aiTargets[k] !== undefined ? aiTargets[k] : null;
    return { ...r, humanWinRate: rate, target, deviation: rate !== null && target !== null ? Math.round((rate - target) * 10) / 10 : null };
  });

  // —— 合作 / 巨龙 ——
  const coop = { games: 0, cleared: 0, byMode: {} };
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const cfg = m.cfg || {};
    if (!(cfg.mode === 'coop' || cfg.mode === 'dragon')) continue;
    coop.games += 1;
    if (!coop.byMode[cfg.mode]) coop.byMode[cfg.mode] = { mode: cfg.mode, games: 0, cleared: 0 };
    coop.byMode[cfg.mode].games += 1;
    const ok = m.end && m.end.reason === 'cleared';
    if (ok) {
      coop.cleared += 1;
      coop.byMode[cfg.mode].cleared += 1;
    }
  }
  coop.clearRate = pct(coop.cleared, coop.games);
  coop.modes = Object.keys(coop.byMode).map(k => ({
    ...coop.byMode[k], clearRate: pct(coop.byMode[k].cleared, coop.byMode[k].games),
  }));

  // —— 合作单刷观测（coop / dragon 完赛局中 P2 零作答与 AI 托管） ——
  const coopSoloByMode = {};
  let coopSoloDoneGames = 0;
  let coopSoloP2ZeroGames = 0;
  let coopSoloAiTakeoverGames = 0;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.e !== 'end' || !ev.done) continue;
    if (ev.mode !== 'coop' && ev.mode !== 'dragon') continue;
    coopSoloDoneGames += 1;
    if (!coopSoloByMode[ev.mode]) {
      coopSoloByMode[ev.mode] = { mode: ev.mode, doneGames: 0, p2ZeroGames: 0, aiTakeoverGames: 0 };
    }
    const rec = coopSoloByMode[ev.mode];
    rec.doneGames += 1;
    const hasAnswered = Array.isArray(ev.answered) && ev.answered.length >= 2;
    const p2Zero = hasAnswered
      ? num(ev.answered[1]) === 0
      : Array.isArray(ev.acc) && ev.acc.length >= 2 && num(ev.acc[1]) === 0;
    if (p2Zero) {
      coopSoloP2ZeroGames += 1;
      rec.p2ZeroGames += 1;
    }
    if (ev.aiTakeover === true) {
      coopSoloAiTakeoverGames += 1;
      rec.aiTakeoverGames += 1;
    }
  }
  const coopSolo = {
    doneGames: coopSoloDoneGames,
    p2ZeroGames: coopSoloP2ZeroGames,
    p2ZeroRate: pct(coopSoloP2ZeroGames, coopSoloDoneGames),
    aiTakeoverGames: coopSoloAiTakeoverGames,
    aiTakeoverRate: pct(coopSoloAiTakeoverGames, coopSoloDoneGames),
    modes: Object.keys(coopSoloByMode).sort().map(k => {
      const r = coopSoloByMode[k];
      return {
        ...r,
        p2ZeroRate: pct(r.p2ZeroGames, r.doneGames),
        aiTakeoverRate: pct(r.aiTakeoverGames, r.doneGames),
      };
    }),
  };

  // —— 记忆曲线 ——
  const targets = [0.6, 0.75, 0.82, 0.88, 0.92, 0.96];
  const calib = [];
  const dets = Object.keys(merged.masteryByInstall || {});
  for (let i = 0; i < dets.length; i++) {
    const c = merged.masteryByInstall[dets[i]].calib || [];
    for (let b = 0; b < c.length; b++) {
      if (!calib[b]) calib[b] = [0, 0];
      calib[b][0] += num(c[b] && c[b][0]);
      calib[b][1] += num(c[b] && c[b][1]);
    }
  }
  const memory = [];
  for (let b = 0; b < Math.max(targets.length, calib.length); b++) {
    const row = calib[b] || [0, 0];
    const actual = row[1] ? row[0] / row[1] : null;
    memory.push({
      box: b, n: row[1], actual: actual !== null ? Math.round(actual * 1000) / 1000 : null,
      target: targets[b] !== undefined ? targets[b] : null,
      deviation: actual !== null && targets[b] !== undefined ? Math.round((actual - targets[b]) * 1000) / 1000 : null,
    });
  }
  const masteryProfiles = {};
  for (let i = 0; i < dets.length; i++) {
    const profiles = merged.masteryByInstall[dets[i]].profiles || {};
    const pids = Object.keys(profiles);
    for (let j = 0; j < pids.length; j++) masteryProfiles[dets[i] + ':' + pids[j]] = profiles[pids[j]];
  }
  const profileList = Object.keys(masteryProfiles).map(k => masteryProfiles[k]);
  const growth = {
    profiles: profileList.length,
    avgDays: profileList.length ? Math.round(profileList.reduce((n, p) => n + num(p.days), 0) / profileList.length * 10) / 10 : null,
    avgItems: profileList.length ? Math.round(profileList.reduce((n, p) => n + num(p.items && p.items.total), 0) / profileList.length * 10) / 10 : null,
    mastered: profileList.reduce((n, p) => n + num(p.items && p.items.boxes && p.items.boxes[5]), 0),
    due: profileList.reduce((n, p) => n + num(p.items && p.items.due), 0),
  };

  // —— 学习效果：L7（第 5～9 天独立验证）、有效学习分钟、学习效率与错误复发率（N02） ——
  const matchInstallMap = merged.matchInstallMap || {};
  const playerLearnMap = {};
  const ensureLearnPlayer = (playerKey, pid) => {
    if (!playerLearnMap[playerKey]) {
      playerLearnMap[playerKey] = {
        key: playerKey,
        pid,
        effectiveMs: 0,
        units: {},
      };
    }
    return playerLearnMap[playerKey];
  };
  const ensureUnit = (pl, unitKey, skill) => {
    if (!pl.units[unitKey]) {
      pl.units[unitKey] = {
        key: unitKey,
        skill: skill || '',
        firstLearnedAt: null,
        masteryL7: null,
        attempts: [],
      };
    } else if (skill && !pl.units[unitKey].skill) {
      pl.units[unitKey].skill = skill;
    }
    return pl.units[unitKey];
  };

  let maxDataTs = 0;
  let globalMatchEffectiveMs = 0;
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const inst = matchInstallMap[m.id] || 'default';
    const matchEndMs = Math.max(0, num(m.end && m.end.ms) - num(m.end && m.end.pausedMs));
    globalMatchEffectiveMs += matchEndMs;
    if (num(m.at) + matchEndMs > maxDataTs) maxDataTs = num(m.at) + matchEndMs;
    const seenSides = new Set();
    const skill = Array.isArray(m.cfg && m.cfg.packs) && m.cfg.packs.length ? String(m.cfg.packs[0]) : String((m.cfg && m.cfg.subject) || '');
    for (let side = 0; side < 2; side++) {
      const pref = m.players && m.players[side];
      if (!pref || !pref.pid) continue;
      if (side === 1 && m.cfg && (m.cfg.ai || m.cfg.solo)) continue;
      const pk = inst + ':' + pref.pid;
      if (!seenSides.has(pk)) {
        seenSides.add(pk);
        ensureLearnPlayer(pk, pref.pid).effectiveMs += matchEndMs;
      }
    }
    const answers = Array.isArray(m.answers) ? m.answers : [];
    for (let j = 0; j < answers.length; j++) {
      const a = answers[j];
      if (!Array.isArray(a) || a.length < 10) continue;
      const side = a[1] === 1 ? 1 : 0;
      if (side === 1 && m.cfg && (m.cfg.ai || m.cfg.solo)) continue;
      const unitKey = String(a[2] || '');
      if (!unitKey) continue;
      const pref = m.players && m.players[side];
      const pid = pref && pref.pid ? pref.pid : 'unknown';
      const pk = inst + ':' + pid;
      const pl = ensureLearnPlayer(pk, pid);
      const u = ensureUnit(pl, unitKey, skill);
      const ts = num(m.at) + num(a[0]);
      if (ts > maxDataTs) maxDataTs = ts;
      const res = num(a[5]);
      const distractor = a.length >= 11 ? String(a[7] || '') : '';
      u.attempts.push({ ts, day: dayKeyOf(ts), res, distractor, matchId: String(m.id || i), seq: j });
    }
  }

  for (let i = 0; i < dets.length; i++) {
    const inst = dets[i];
    const profiles = merged.masteryByInstall[inst].profiles || {};
    const pids = Object.keys(profiles).sort();
    for (let j = 0; j < pids.length; j++) {
      const pid = pids[j];
      const prof = profiles[pid];
      if (!prof) continue;
      if (num(prof.updatedAt) > maxDataTs) maxDataTs = num(prof.updatedAt);
      const pk = inst + ':' + pid;
      const pl = ensureLearnPlayer(pk, pid);
      const units = Array.isArray(prof.units) ? prof.units : [];
      for (let k = 0; k < units.length; k++) {
        const mu = units[k];
        if (!mu || typeof mu.k !== 'string') continue;
        const u = ensureUnit(pl, mu.k, mu.sk || '');
        if (typeof mu.fl === 'number' && Number.isFinite(mu.fl)) {
          u.firstLearnedAt = u.firstLearnedAt === null ? mu.fl : Math.min(u.firstLearnedAt, mu.fl);
          if (mu.fl > maxDataTs) maxDataTs = mu.fl;
        }
        if (mu.l7 && typeof mu.l7.ok === 'boolean' && typeof mu.l7.at === 'number') {
          if (!u.masteryL7 || mu.l7.at < u.masteryL7.at) {
            u.masteryL7 = { at: mu.l7.at, ok: mu.l7.ok, days: num(mu.l7.days) };
          }
          if (mu.l7.at > maxDataTs) maxDataTs = mu.l7.at;
        }
      }
    }
  }
  for (let i = 0; i < events.length; i++) {
    if (num(events[i].t) > maxDataTs) maxDataTs = num(events[i].t);
  }
  const refDay = maxDataTs > 0 ? dayKeyOf(maxDataTs) : lastDay;

  let learnedUnitsTotal = 0;
  let l7EligibleTotal = 0;
  let l7TestedTotal = 0;
  let l7PassedTotal = 0;
  let recurTestedTotal = 0;
  let recurredTotal = 0;
  const misconceptionRepeatMap = {};
  const learningByPlayer = [];

  const learnKeys = Object.keys(playerLearnMap).sort();
  for (let i = 0; i < learnKeys.length; i++) {
    const pl = playerLearnMap[learnKeys[i]];
    let learnedUnits = 0;
    let l7Eligible = 0;
    let l7Tested = 0;
    let l7Passed = 0;
    let recurTested = 0;
    let recurred = 0;
    const unitKeys = Object.keys(pl.units).sort();
    for (let j = 0; j < unitKeys.length; j++) {
      const u = pl.units[unitKeys[j]];
      u.attempts.sort((a, b) => a.ts - b.ts || a.matchId.localeCompare(b.matchId) || a.seq - b.seq);
      let fl = u.firstLearnedAt;
      for (let k = 0; k < u.attempts.length; k++) {
        if (u.attempts[k].res === 0) {
          fl = fl === null ? u.attempts[k].ts : Math.min(fl, u.attempts[k].ts);
          break;
        }
      }
      if (fl !== null) {
        learnedUnits += 1;
        const flDay = dayKeyOf(fl);
        if (dayDiff(flDay, refDay) >= 5) l7Eligible += 1;
        let l7Result = u.masteryL7;
        if (!l7Result) {
          for (let k = 0; k < u.attempts.length; k++) {
            const att = u.attempts[k];
            if (att.ts <= fl) continue;
            const d = dayDiff(flDay, att.day);
            if (d >= 5 && d <= 9) {
              l7Result = { at: att.ts, ok: att.res === 0, days: d };
              break;
            }
          }
        }
        if (l7Result) {
          l7Tested += 1;
          if (l7Result.ok) l7Passed += 1;
        }
      }
      // 错误复发：首次出错后，在 7 天内的不同对局中是否有后续独立作答，以及是否再次出错
      let firstErr = null;
      for (let k = 0; k < u.attempts.length; k++) {
        if (u.attempts[k].res !== 0) {
          firstErr = u.attempts[k];
          break;
        }
      }
      if (firstErr) {
        let hasFollowup = false;
        let hasRecurred = false;
        for (let k = 0; k < u.attempts.length; k++) {
          const att = u.attempts[k];
          if (att.ts <= firstErr.ts || att.matchId === firstErr.matchId) continue;
          const d = dayDiff(firstErr.day, att.day);
          if (d >= 0 && d <= 7) {
            hasFollowup = true;
            if (att.res !== 0) {
              hasRecurred = true;
              if (att.res === 1 && att.distractor && firstErr.distractor && att.distractor === firstErr.distractor) {
                const mk = u.key + '\u0000' + att.distractor;
                if (!misconceptionRepeatMap[mk]) misconceptionRepeatMap[mk] = { key: u.key, distractor: att.distractor, count: 0 };
                misconceptionRepeatMap[mk].count += 1;
              }
            }
          }
        }
        if (hasFollowup) {
          recurTested += 1;
          if (hasRecurred) recurred += 1;
        }
      }
    }
    const pMin = Math.round((pl.effectiveMs / 60000) * 100) / 100;
    const pEff = pMin > 0 && l7Tested > 0 ? Math.round((l7Passed / pMin) * 30 * 100) / 100 : null;
    learnedUnitsTotal += learnedUnits;
    l7EligibleTotal += l7Eligible;
    l7TestedTotal += l7Tested;
    l7PassedTotal += l7Passed;
    recurTestedTotal += recurTested;
    recurredTotal += recurred;
    learningByPlayer.push({
      pid: pl.pid,
      learnedUnits,
      l7Eligible,
      l7Tested,
      l7Passed,
      l7Rate: pct(l7Passed, l7Tested),
      effectiveMinutes: pMin,
      efficiencyPer30Min: pEff,
      errorRecurrence: { recurred, tested: recurTested, rate: pct(recurred, recurTested) },
    });
  }

  const effectiveMinutes = globalMatchEffectiveMs > 0
    ? Math.round((globalMatchEffectiveMs / 60000) * 100) / 100
    : Math.round(totalMin * 100) / 100;
  const efficiencyPer30Min = effectiveMinutes > 0 && l7TestedTotal > 0
    ? Math.round((l7PassedTotal / effectiveMinutes) * 30 * 100) / 100
    : null;
  const misconceptionRepeats = Object.keys(misconceptionRepeatMap)
    .map(k => misconceptionRepeatMap[k])
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  const learning = {
    learnedUnits: learnedUnitsTotal,
    l7Eligible: l7EligibleTotal,
    l7Tested: l7TestedTotal,
    l7Passed: l7PassedTotal,
    l7Rate: pct(l7PassedTotal, l7TestedTotal),
    effectiveMinutes,
    efficiencyPer30Min,
    errorRecurrence: {
      recurred: recurredTotal,
      tested: recurTestedTotal,
      rate: pct(recurredTotal, recurTestedTotal),
    },
    misconceptionRepeats,
    byPlayer: learningByPlayer,
  };

  // —— 稳定性 ——
  const errMap = {};
  const perfList = [];
  let audioSpeechNone = 0;
  let audioClipMiss = 0;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.e === 'err') {
      const k = (ev.where || '?') + ': ' + (ev.msg || '');
      errMap[k] = (errMap[k] || 0) + 1;
    } else if (ev.e === 'perf') perfList.push(ev);
    else if (ev.e === 'audio') {
      if (ev.speech === 'none') audioSpeechNone += 1;
      if (ev.clip === 'miss') audioClipMiss += 1;
    }
  }
  const errTop = Object.keys(errMap).map(k => ({ msg: k, n: errMap[k] })).sort((a, b) => b.n - a.n).slice(0, 10);
  const fpsSamples = perfList.map(p => num(p.fpsP10)).filter(v => v > 0);
  const stability = {
    errors: errTop,
    perfP10: fpsSamples.length ? percentile(fpsSamples, 0.1) : null,
    audioSpeechNone,
    audioClipMiss,
  };

  // —— 机制观测（M01：附挂于 end 事件，不改规则） ——
  let obsDoneGames = 0;
  let obsSkipGames = 0;
  let obsTotalSkips = 0;
  let obsMaxSkipStreak = 0;
  let obsComebackDen = 0;
  let obsComebackNum = 0;
  const obsDownWaitMs = [];
  let obsAnonDuelGames = 0;
  let obsNamedDuelGames = 0;
  let obsFairDuelGames = 0;
  const obsAnsGaps = [];
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.e !== 'end' || !ev.done) continue;
    obsDoneGames += 1;
    if (num(ev.skips) > 0) {
      obsSkipGames += 1;
      obsTotalSkips += num(ev.skips);
      if (num(ev.maxSkipStreak) > obsMaxSkipStreak) obsMaxSkipStreak = num(ev.maxSkipStreak);
    }
    if (typeof ev.comeback === 'boolean') {
      obsComebackDen += 1;
      if (ev.comeback) obsComebackNum += 1;
    }
    if (typeof ev.downWaitMs === 'number' && Number.isFinite(ev.downWaitMs) && ev.downWaitMs >= 0) {
      obsDownWaitMs.push(ev.downWaitMs);
    }
    if (typeof ev.anon === 'boolean') {
      if (ev.anon) obsAnonDuelGames += 1;
      else obsNamedDuelGames += 1;
    }
    if (ev.fair === true) obsFairDuelGames += 1;
    if (typeof ev.ansGap === 'number' && Number.isFinite(ev.ansGap) && ev.ansGap >= 0) {
      obsAnsGaps.push(ev.ansGap);
    }
  }
  const observations = {
    doneGames: obsDoneGames,
    skipGames: obsSkipGames,
    totalSkips: obsTotalSkips,
    maxSkipStreak: obsMaxSkipStreak,
    comeback: { num: obsComebackNum, den: obsComebackDen, rate: pct(obsComebackNum, obsComebackDen) },
    coopDownGames: obsDownWaitMs.length,
    coopDownWaitP50Ms: median(obsDownWaitMs),
    anonDuelGames: obsAnonDuelGames,
    namedDuelGames: obsNamedDuelGames,
    fairDuelGames: obsFairDuelGames,
    ansGapP50: median(obsAnsGaps),
  };

  // —— 本期最该改的 5 件事 ——
  const actions = [];
  const addAction = (score, text, affected) => actions.push({ score, text, affected });
  for (let i = 0; i < Math.min(items.length, 20); i++) {
    const it = items[i];
    if (it.n >= 5 && it.acc < 0.5) {
      addAction((0.5 - it.acc) * it.n, `题目 ${it.key} 正确率偏低（${Math.round(it.acc * 100)}%，${it.correct}/${it.n}），建议核对难度或题干。`, it.n);
    }
  }
  for (let i = 0; i < timingGroups.length; i++) {
    const t = timingGroups[i];
    if (t.n >= 5 && t.timeoutRate > 0.25) {
      addAction(t.timeoutRate * t.n * 0.8, `计时组 ${t.group} 超时率 ${Math.round(t.timeoutRate * 100)}%，考虑加时或降低题量。`, t.n);
    }
  }
  for (let i = 0; i < aiCalibration.length; i++) {
    const a = aiCalibration[i];
    if (a.games >= 5 && a.deviation !== null && Math.abs(a.deviation) > 15) {
      addAction((Math.abs(a.deviation) / 100) * a.games, `AI 难度 ${a.ai} 人类胜率 ${a.humanWinRate}%（目标 ${a.target}%），需校准正确率/反应时。`, a.games);
    }
  }
  if (memory.some(m => m.n >= 5 && m.deviation !== null && Math.abs(m.deviation) > 0.12)) {
    const worst = memory.slice().filter(m => m.n >= 5 && m.deviation !== null).sort((a, b) => Math.abs(b.deviation) - Math.abs(a.deviation))[0];
    addAction(Math.abs(worst.deviation) * worst.n, `掌握档位 ${worst.box} 实际正确率 ${Math.round(worst.actual * 100)}%，与目标 ${Math.round(worst.target * 100)}% 偏差较大。`, worst.n);
  }
  if (coop.games >= 5 && coop.clearRate !== null && coop.clearRate < 50) {
    addAction((50 - coop.clearRate) / 100 * coop.games, `合作/巨龙通关率 ${coop.clearRate}%，可下调恶魔血量或降低难度。`, coop.games);
  }
  if (stability.errors.length && stability.errors[0].n >= 3) {
    addAction(stability.errors[0].n, `错误最多：${stability.errors[0].msg}（${stability.errors[0].n} 次），优先排查稳定性。`, stability.errors[0].n);
  }
  if (retention.northStarInstalls > 0 && retention.northStarRate !== null && retention.northStarRate < 50) {
    addAction((50 - retention.northStarRate) / 10 * retention.northStarInstalls, `近 7 天户均活跃 ${retention.weekActive} 天，北极星达成率 ${retention.northStarRate}%（${retention.northStarHit}/${retention.northStarInstalls}），优先看开局路径和护眼提醒。`, retention.northStarInstalls);
  }
  if (learning.l7Tested >= 5 && learning.l7Rate !== null && learning.l7Rate < 70) {
    addAction((70 - learning.l7Rate) / 10 * learning.l7Tested, `第 5～9 天 L7 保持率仅 ${learning.l7Rate}%（${learning.l7Passed}/${learning.l7Tested}），优先强化到期复习与错因变式。`, learning.l7Tested);
  }
  if (learning.errorRecurrence.tested >= 5 && learning.errorRecurrence.rate !== null && learning.errorRecurrence.rate > 40) {
    addAction(learning.errorRecurrence.rate / 10 * learning.errorRecurrence.tested, `7 日错误复发率 ${learning.errorRecurrence.rate}%（${learning.errorRecurrence.recurred}/${learning.errorRecurrence.tested}），需针对高频误选增加错因提示。`, learning.errorRecurrence.tested);
  }
  actions.sort((a, b) => b.score - a.score);
  const topActions = actions.slice(0, 5);

  return {
    meta: {
      packages: merged.packages,
      skippedDuplicates: merged.skippedDuplicates,
      installs: (merged.installIds || []).length,
      events: events.length,
      matches: matches.length,
      trialMatches,
    },
    retention,
    funnel,
    postGame,
    builds,
    quickExits,
    answerComparison,
    items,
    distractors,
    timing: timingGroups,
    balance,
    aiCalibration,
    coop,
    coopSolo,
    memory,
    growth,
    learning,
    stability,
    observations,
    topActions,
    dailyRows,
  };
}

function mdTable(headers, rows) {
  const esc = s => String(s).replace(/\|/g, '\\|');
  const out = ['| ' + headers.map(esc).join(' | ') + ' |', '| ' + headers.map(() => '---').join(' | ') + ' |'];
  for (let i = 0; i < rows.length; i++) out.push('| ' + rows[i].map(esc).join(' | ') + ' |');
  return out.join('\n');
}

export function renderMarkdown(report) {
  const lines = [];
  lines.push('# 星火学院 · 离线分析报告');
  lines.push('');
  lines.push(`合并包 ${report.meta.packages} 份（跳过重复 ${report.meta.skippedDuplicates} 份）｜装机 ${report.meta.installs} 台｜事件 ${report.meta.events} 条｜对局明细 ${report.meta.matches} 局${report.meta.trialMatches ? '（另有试玩 ' + report.meta.trialMatches + ' 局未计入）' : ''}`);
  lines.push('');
  lines.push('## 本期最该改的 5 件事');
  lines.push('');
  if (!report.topActions.length) lines.push('暂无明显问题（样本不足或指标正常）。');
  report.topActions.forEach((a, i) => lines.push(`${i + 1}. ${a.text}`));
  lines.push('');
  lines.push('## 构建版本摘要');
  lines.push('');
  if (report.builds && report.builds.packages.length) {
    lines.push(mdTable(
      ['buildHash', 'edition', '分析包数', '装机数', '事件数', '对局数'],
      report.builds.packages.map(b => [b.buildHash, b.edition, b.packages, b.installs, b.events, b.matches]),
    ));
  } else {
    lines.push('暂无分析包版本信息。');
  }
  if (report.builds && Object.keys(report.builds.openVersions || {}).length) {
    lines.push(`- 启动事件版本分布（open.ver）：${JSON.stringify(report.builds.openVersions)}`);
  }
  lines.push('');
  lines.push('## 留存与习惯');
  lines.push('');
  lines.push(`- 活跃天数：${report.retention.activeDays} 天｜近 7 天活跃 ${report.retention.weekActive} 天（北极星达成率 ${report.retention.northStarRate ?? '—'}%）`);
  lines.push(`- 活跃日均分钟：${report.retention.avgMinPerActiveDay ?? '—'}｜护眼触发率：${report.retention.lockHitRate ?? '—'}%（${report.retention.lockHits} 次）`);
  lines.push(`- 首开时段：${JSON.stringify(report.retention.openHours)}`);
  lines.push('');
  lines.push('## 开局漏斗');
  lines.push('');
  lines.push(`- 打开→首题耗时 P50/P90：${report.funnel.startDelayP50 ?? '—'} / ${report.funnel.startDelayP90 ?? '—'} 秒`);
  lines.push(`- 入口点击：${JSON.stringify(report.funnel.entryCounts)}`);
  lines.push(`- 页面访问：${JSON.stringify(report.funnel.screenCounts)}`);
  lines.push('');
  lines.push('## 秒退归因（≤15 秒退局）');
  lines.push('');
  if (report.quickExits) {
    lines.push(`- 总开局 ${report.quickExits.totalStarts} 局｜秒退 ${report.quickExits.totalQuickExits} 局（秒退率 ${report.quickExits.quickExitRate ?? '—'}%${report.quickExits.zeroAnswerExits ? '，其中 0 题秒退 ' + report.quickExits.zeroAnswerExits + ' 局' : ''}）`);
    if (report.quickExits.byEntry.length) {
      lines.push(mdTable(
        ['入口', '开局数', '秒退数', '秒退率'],
        report.quickExits.byEntry.map(e => [e.entry, e.starts, e.quickExits, e.rate !== null ? e.rate + '%' : '—']),
      ));
    }
  }
  lines.push('');
  lines.push('## 局后行为');
  lines.push('');
  lines.push(`- 结算后动作 ${report.postGame.afterN} 次｜首局再战 ${report.postGame.firstSessionRematch.rate ?? '暂无'}%（${report.postGame.firstSessionRematch.num}/${report.postGame.firstSessionRematch.den}）｜全部再战 ${report.postGame.allMatchRematch.rate ?? '暂无'}%（${report.postGame.allMatchRematch.num}/${report.postGame.allMatchRematch.den}）｜5 分钟内连续再玩 ${report.postGame.continuePlay.rate ?? '暂无'}%（${report.postGame.continuePlay.num}/${report.postGame.continuePlay.den}）｜有错题复习 ${report.postGame.reviewAfterMiss.rate ?? '暂无'}%（${report.postGame.reviewAfterMiss.num}/${report.postGame.reviewAfterMiss.den}）｜分布 ${JSON.stringify(report.postGame.afterActs)}`);
  lines.push('');
  lines.push('## 学习效果（L7 与错误复发）');
  lines.push('');
  lines.push(`- 已首次学会知识单元：${report.learning.learnedUnits} 个｜进入 5～9 天窗口可检验：${report.learning.l7Eligible} 个｜实际独立验证：${report.learning.l7Tested} 个｜L7 稳固通过：${report.learning.l7Passed} 个（${report.learning.l7Rate !== null ? report.learning.l7Rate + '%' : '暂无'}）`);
  lines.push(`- 有效学习分钟：${report.learning.effectiveMinutes} 分钟｜每 30 分钟 L7 学习效率：${report.learning.efficiencyPer30Min ?? '暂无'}`);
  lines.push(`- 7 日错误复发率：${report.learning.errorRecurrence.rate !== null ? report.learning.errorRecurrence.rate + '%' : '暂无'}（${report.learning.errorRecurrence.recurred}/${report.learning.errorRecurrence.tested}）`);
  if (report.learning.byPlayer.length) {
    lines.push(mdTable(
      ['匿名玩家', '首学单元', 'L7 通过/验证', 'L7 保持率', '有效分钟', '每30分L7', '7日错误复发'],
      report.learning.byPlayer.map(p => [
        p.pid, p.learnedUnits, `${p.l7Passed}/${p.l7Tested}`, p.l7Rate !== null ? p.l7Rate + '%' : '暂无',
        p.effectiveMinutes, p.efficiencyPer30Min ?? '暂无',
        `${p.errorRecurrence.recurred}/${p.errorRecurrence.tested}` + (p.errorRecurrence.rate !== null ? ` (${p.errorRecurrence.rate}%)` : ' (暂无)'),
      ]),
    ));
  }
  lines.push('');
  lines.push('## 真人 vs AI 答题对照');
  lines.push('');
  if (report.answerComparison) {
    const h = report.answerComparison.human;
    const a = report.answerComparison.ai;
    lines.push(mdTable(
      ['答题方', '总题数', '答对', '正确率', '平均反应时(ms)'],
      [
        ['真人', h.total, h.correct, h.acc !== null ? h.acc + '%' : '—', h.avgRt ?? '—'],
        ['AI', a.total, a.correct, a.acc !== null ? a.acc + '%' : '—', a.avgRt ?? '—'],
      ],
    ));
  }
  lines.push('');
  lines.push('## 题目难度（仅真人作答）');
  lines.push('');
  lines.push(mdTable(['题目', '作答', '正确率', '平均反应时(ms)', '超时率', '区分度'], report.items.slice(0, 15).map(it => [it.key, it.n, Math.round(it.acc * 100) + '%', it.avgRt ?? '—', Math.round(it.timeoutRate * 100) + '%', it.discrimination ?? '—'])));
  lines.push('');
  lines.push('## 干扰项质量');
  lines.push('');
  if (report.distractors.length) {
    lines.push(mdTable(['题目', '被选干扰项', '次数'], report.distractors.slice(0, 15).map(d => [d.key, d.distractor, d.n])));
  } else {
    lines.push('暂无带干扰项文本的错选记录。');
  }
  lines.push('');
  lines.push('## 计时设定');
  lines.push('');
  lines.push(mdTable(['分组', '作答', '平均反应时(ms)', '超时率'], report.timing.map(t => [t.group, t.n, t.avgRt ?? '—', Math.round(t.timeoutRate * 100) + '%'])));
  lines.push('');
  lines.push('## 对战平衡');
  lines.push('');
  lines.push(`- 非 AI 对局 ${report.balance.duelGames} 局｜决胜时刻触发 ${report.balance.suddenRate ?? '—'}%｜翻盘率 ${report.balance.comebackRate ?? '—'}%｜时长中位数 ${report.balance.durationP50 ?? '—'} ms`);
  if (report.observations) {
    const ob = report.observations;
    lines.push(`- 机制观测：跳过 ${ob.totalSkips} 次（${ob.skipGames} 局，最长连跳 ${ob.maxSkipStreak}）｜护盾/红血翻盘 ${ob.comeback.rate ?? '暂无'}%（${ob.comeback.num}/${ob.comeback.den}）｜合作倒地旁观中位 ${ob.coopDownWaitP50Ms !== null ? Math.round(ob.coopDownWaitP50Ms / 1000) + ' 秒' : '暂无'}（${ob.coopDownGames} 局）｜双人匿名/署名/公平 ${ob.anonDuelGames}/${ob.namedDuelGames}/${ob.fairDuelGames} 局｜作答差中位 ${ob.ansGapP50 ?? '暂无'} 题`);
  }
  lines.push(mdTable(['英雄', '场次', '胜率', '均大招', '均强化'], report.balance.heroes.slice(0, 15).map(h => [h.hero, h.games, h.winRate + '%', h.avgSuper, h.avgBoost])));
  lines.push('');
  lines.push('## AI 陪练校准');
  lines.push('');
  lines.push(mdTable(['难度', '局数', '人类胜率', '目标', '偏差'], report.aiCalibration.map(a => [a.ai, a.games, a.humanWinRate ?? '—', a.target ?? '—', a.deviation ?? '—'])));
  lines.push('');
  lines.push('## 合作 / 巨龙');
  lines.push('');
  lines.push(`- 共 ${report.coop.games} 局，通关率 ${report.coop.clearRate ?? '—'}%`);
  lines.push(mdTable(['模式', '局数', '通关率'], report.coop.modes.map(m => [m.mode, m.games, m.clearRate + '%'])));
  lines.push('');
  lines.push('## 合作单刷观测');
  lines.push('');
  if (report.coopSolo) {
    lines.push(`- 合作/巨龙完赛 ${report.coopSolo.doneGames} 局｜P2 零作答 ${report.coopSolo.p2ZeroGames} 局（${report.coopSolo.p2ZeroRate ?? '—'}%）｜AI 托管 ${report.coopSolo.aiTakeoverGames} 局（${report.coopSolo.aiTakeoverRate ?? '—'}%）`);
    if (report.coopSolo.modes.length) {
      lines.push(mdTable(
        ['模式', '完赛局数', 'P2 零作答', '单刷占比', 'AI 托管'],
        report.coopSolo.modes.map(m => [m.mode, m.doneGames, m.p2ZeroGames, m.p2ZeroRate !== null ? m.p2ZeroRate + '%' : '—', m.aiTakeoverGames]),
      ));
    }
  }
  lines.push('');
  lines.push('## 记忆曲线');
  lines.push('');
  lines.push(mdTable(['档位', '样本', '实际正确率', '目标', '偏差'], report.memory.map(m => [m.box, m.n, m.actual !== null ? Math.round(m.actual * 100) + '%' : '—', m.target !== null ? Math.round(m.target * 100) + '%' : '—', m.deviation ?? '—'])));
  lines.push('');
  lines.push('## 成长节奏');
  lines.push('');
  lines.push(`- 档案 ${report.growth.profiles} 个｜均练习 ${report.growth.avgDays ?? '—'} 天｜均题数 ${report.growth.avgItems ?? '—'}｜已掌握 ${report.growth.mastered}｜待复习 ${report.growth.due}`);
  lines.push('');
  lines.push('## 稳定性');
  lines.push('');
  lines.push(`- 错误 Top：${report.stability.errors.map(e => e.msg + ' ×' + e.n).join('；') || '无'}`);
  lines.push(`- 性能 FPS P10：${report.stability.perfP10 ?? '—'}｜本机语音缺失事件 ${report.stability.audioSpeechNone}｜音频片段缺失 ${report.stability.audioClipMiss}`);
  lines.push('');
  return lines.join('\n');
}

function csvEscape(v) {
  const s = String(v);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function toCsv(headers, rows) {
  return [headers.join(',')].concat(rows.map(r => r.map(csvEscape).join(','))).join('\n') + '\n';
}

export function buildCsvs(report) {
  return {
    'items.csv': toCsv(['key', 'n', 'correct', 'accuracy', 'avg_rt_ms', 'timeout_rate', 'discrimination'], report.items.map(i => [i.key, i.n, i.correct, i.acc.toFixed(3), i.avgRt ?? '', i.timeoutRate.toFixed(3), i.discrimination ?? ''])),
    'distractors.csv': toCsv(['key', 'distractor', 'count'], report.distractors.map(d => [d.key, d.distractor, d.n])),
    'heroes.csv': toCsv(['hero', 'games', 'wins', 'win_rate', 'avg_super', 'avg_boost'], report.balance.heroes.map(h => [h.hero, h.games, h.wins, h.winRate ?? '', h.avgSuper, h.avgBoost])),
    'ai-calibration.csv': toCsv(['ai', 'games', 'human_win_rate', 'target', 'deviation'], report.aiCalibration.map(a => [a.ai, a.games, a.humanWinRate ?? '', a.target ?? '', a.deviation ?? ''])),
    'daily.csv': toCsv(['install', 'day', 'min', 'games', 'opens', 'lock_hit', 'bonus_min', 'first_open_hour'], report.dailyRows.map(r => [r.install, r.day, r.min, r.games, r.opens, r.lockHit, r.bonusMin, r.firstOpenHour ?? ''])),
    'timing.csv': toCsv(['group', 'n', 'avg_rt_ms', 'timeout_rate'], report.timing.map(t => [t.group, t.n, t.avgRt ?? '', t.timeoutRate.toFixed(3)])),
    'learning.csv': toCsv(
      ['pid', 'learned_units', 'l7_eligible', 'l7_tested', 'l7_passed', 'l7_rate', 'effective_minutes', 'efficiency_per_30min', 'recurred', 'recur_tested', 'recur_rate'],
      (report.learning ? report.learning.byPlayer : []).map(p => [
        p.pid, p.learnedUnits, p.l7Eligible, p.l7Tested, p.l7Passed, p.l7Rate ?? '',
        p.effectiveMinutes, p.efficiencyPer30Min ?? '', p.errorRecurrence.recurred, p.errorRecurrence.tested, p.errorRecurrence.rate ?? '',
      ]),
    ),
  };
}

function escHtml(v) {
  return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function svgBars(title, items, opts = {}) {
  const width = 820;
  const labelW = 220;
  const barW = 450;
  const rowH = 34;
  const top = 10;
  const max = opts.max !== undefined ? opts.max : Math.max(1, ...items.map(i => Number(i.value) || 0));
  const height = Math.max(60, top + items.length * rowH + 10);
  const rows = items.map((it, i) => {
    const y = top + i * rowH;
    const v = Number(it.value) || 0;
    const w = Math.max(1, Math.round((Math.max(0, Math.min(max, v)) / max) * barW));
    const color = it.color || opts.color || '#5aa9ff';
    const label = escHtml(String(it.label).slice(0, 28));
    const val = escHtml(it.note !== undefined ? String(it.note) : String(v));
    return `<text x="${labelW - 10}" y="${y + 21}" text-anchor="end" font-size="15" fill="#c9d4ea">${label}</text>` +
      `<rect x="${labelW}" y="${y + 6}" width="${barW}" height="20" rx="6" fill="rgba(255,255,255,0.08)"/>` +
      `<rect x="${labelW}" y="${y + 6}" width="${w}" height="20" rx="6" fill="${color}"/>` +
      `<text x="${labelW + barW + 10}" y="${y + 21}" font-size="14" fill="#f1f5ff">${val}</text>`;
  }).join('');
  const empty = items.length ? '' : `<text x="20" y="36" font-size="15" fill="#8d99b3">暂无数据</text>`;
  return `<section class="card"><h2>${escHtml(title)}</h2><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escHtml(title)}">${rows}${empty}</svg></section>`;
}

function htmlTable(headers, rows) {
  const head = headers.map(h => `<th>${escHtml(h)}</th>`).join('');
  const body = rows.length
    ? rows.map(r => '<tr>' + r.map(c => `<td>${escHtml(c)}</td>`).join('') + '</tr>').join('')
    : `<tr><td colspan="${headers.length}" class="dim">暂无数据</td></tr>`;
  return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

export function renderHtml(report) {
  const dailyByDay = {};
  for (let i = 0; i < (report.dailyRows || []).length; i++) {
    const r = report.dailyRows[i];
    dailyByDay[r.day] = (dailyByDay[r.day] || 0) + (Number(r.min) || 0);
  }
  const days = Object.keys(dailyByDay).sort().slice(-14);
  const dailyItems = days.map(d => ({ label: d.slice(5), value: dailyByDay[d], note: dailyByDay[d] + ' 分钟' }));
  const diffItems = report.items.slice(0, 10).map(it => ({
    label: it.key, value: Math.round(it.acc * 100),
    note: Math.round(it.acc * 100) + '% · ' + it.correct + '/' + it.n,
    color: it.acc < 0.5 ? '#ff7a6b' : it.acc < 0.75 ? '#f0b95a' : '#6fd38b',
  }));
  const heroItems = report.balance.heroes.slice(0, 10).map(h => ({ label: h.hero, value: h.winRate || 0, note: (h.winRate || 0) + '% · ' + h.games + ' 局' }));
  const aiItems = report.aiCalibration.map(a => ({ label: 'AI ' + a.ai, value: a.humanWinRate || 0, note: (a.humanWinRate ?? '—') + '%（目标 ' + (a.target ?? '—') + '%）' }));
  const memoryItems = report.memory.map(m => ({ label: '档位 ' + m.box, value: m.actual !== null ? Math.round(m.actual * 100) : 0, note: (m.actual !== null ? Math.round(m.actual * 100) + '%' : '—') + ' / 目标 ' + (m.target !== null ? Math.round(m.target * 100) + '%' : '—') }));
  const actionsHtml = report.topActions.length
    ? '<ol>' + report.topActions.map(a => `<li>${escHtml(a.text)}</li>`).join('') + '</ol>'
    : '<p class="dim">暂无明显问题（样本不足或指标正常）。</p>';
  const itemRows = report.items.slice(0, 30).map(it => [it.key, it.n, Math.round(it.acc * 100) + '%', it.avgRt ?? '—', Math.round(it.timeoutRate * 100) + '%', it.discrimination ?? '—']);
  const distRows = report.distractors.slice(0, 20).map(d => [d.key, d.distractor, d.n]);
  const errRows = report.stability.errors.map(e => [e.msg, e.n]);
  const buildRows = (report.builds && report.builds.packages ? report.builds.packages : []).map(b => [b.buildHash, b.edition, b.packages, b.installs, b.events, b.matches]);
  const quickExitRows = (report.quickExits && report.quickExits.byEntry ? report.quickExits.byEntry : []).map(e => [e.entry, e.starts, e.quickExits, e.rate !== null ? e.rate + '%' : '—']);
  const cmpHuman = report.answerComparison ? report.answerComparison.human : { total: 0, correct: 0, acc: null, avgRt: null };
  const cmpAi = report.answerComparison ? report.answerComparison.ai : { total: 0, correct: 0, acc: null, avgRt: null };
  const cmpRows = [
    ['真人', cmpHuman.total, cmpHuman.correct, cmpHuman.acc !== null ? cmpHuman.acc + '%' : '—', cmpHuman.avgRt ?? '—'],
    ['AI', cmpAi.total, cmpAi.correct, cmpAi.acc !== null ? cmpAi.acc + '%' : '—', cmpAi.avgRt ?? '—'],
  ];
  const coopSoloRows = (report.coopSolo && report.coopSolo.modes ? report.coopSolo.modes : []).map(m => [m.mode, m.doneGames, m.p2ZeroGames, m.p2ZeroRate !== null ? m.p2ZeroRate + '%' : '—', m.aiTakeoverGames]);
  const meta = report.meta;
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>星火学院 · 离线分析报告</title>
<style>
*{box-sizing:border-box}
body{margin:0;padding:28px;background:#0c1222;color:#eef3ff;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif}
h1{margin:0 0 6px;font-size:30px}
h2{margin:0 0 12px;font-size:20px}
.meta{color:#93a1bd;font-size:14px;margin-bottom:22px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(420px,1fr));margin:-8px}
.card{background:rgba(22,32,56,.85);border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:18px;margin:8px}
.card svg{width:100%;height:auto;display:block}
.callout{background:rgba(49,76,140,.35);border:1px solid rgba(120,170,255,.4);border-radius:14px;padding:18px 22px;margin-bottom:18px}
.callout ol{margin:8px 0 0;padding-left:22px;line-height:1.8}
table{width:100%;border-collapse:collapse;font-size:14px}
th,td{padding:7px 10px;border-bottom:1px solid rgba(255,255,255,.1);text-align:left}
th{color:#aab8d4;font-weight:600}
.dim{color:#8d99b3}
.note{color:#aab8d4;font-size:14px;line-height:1.7}
</style>
</head>
<body>
<h1>星火学院 · 离线分析报告</h1>
<div class="meta">合并包 ${meta.packages} 份（跳过重复 ${meta.skippedDuplicates} 份）｜装机 ${meta.installs} 台｜事件 ${meta.events} 条｜对局明细 ${meta.matches} 局${meta.trialMatches ? '（另有试玩 ' + meta.trialMatches + ' 局未计入）' : ''}</div>
<section class="callout"><h2>本期最该改的 5 件事</h2>${actionsHtml}</section>
<div class="grid">
${svgBars('最近每日时长（分钟）', dailyItems, { color: '#7aa7ff' })}
${svgBars('题目难度 Top 10（正确率越低越难）', diffItems)}
${svgBars('英雄胜率（排除 AI 局）', heroItems, { color: '#6fd38b' })}
${svgBars('AI 陪练人类胜率', aiItems, { color: '#f0b95a' })}
${svgBars('记忆曲线：各档位正确率', memoryItems, { color: '#c58cff', max: 100 })}
</div>
<div class="grid">
<section class="card"><h2>留存与习惯</h2><p class="note">活跃天数 ${report.retention.activeDays} 天｜近 7 天活跃 ${report.retention.weekActive} 天（北极星 ${report.retention.northStarRate ?? '—'}%）<br>活跃日均 ${report.retention.avgMinPerActiveDay ?? '—'} 分钟｜护眼触发率 ${report.retention.lockHitRate ?? '—'}%（${report.retention.lockHits} 次）</p></section>
<section class="card"><h2>开局漏斗</h2><p class="note">打开→首题 P50/P90：${report.funnel.startDelayP50 ?? '—'} / ${report.funnel.startDelayP90 ?? '—'} 秒<br>入口：${escHtml(JSON.stringify(report.funnel.entryCounts))}</p></section>
<section class="card"><h2>局后行为</h2><p class="note">结算后动作 ${report.postGame.afterN} 次｜首局再战 ${report.postGame.firstSessionRematch.rate ?? '暂无'}%（${report.postGame.firstSessionRematch.num}/${report.postGame.firstSessionRematch.den}）<br>全部再战 ${report.postGame.allMatchRematch.rate ?? '暂无'}%（${report.postGame.allMatchRematch.num}/${report.postGame.allMatchRematch.den}）｜5 分钟内连续再玩 ${report.postGame.continuePlay.rate ?? '暂无'}%（${report.postGame.continuePlay.num}/${report.postGame.continuePlay.den}）｜有错题复习 ${report.postGame.reviewAfterMiss.rate ?? '暂无'}%（${report.postGame.reviewAfterMiss.num}/${report.postGame.reviewAfterMiss.den}）</p></section>
<section class="card"><h2>学习效果（L7）</h2><p class="note">首学 ${report.learning.learnedUnits} 单元｜L7 稳固 ${report.learning.l7Passed}/${report.learning.l7Tested}（${report.learning.l7Rate !== null ? report.learning.l7Rate + '%' : '暂无'}）<br>有效学习 ${report.learning.effectiveMinutes} 分钟｜每 30 分钟 L7：${report.learning.efficiencyPer30Min ?? '暂无'}｜7 日错误复发 ${report.learning.errorRecurrence.recurred}/${report.learning.errorRecurrence.tested}（${report.learning.errorRecurrence.rate !== null ? report.learning.errorRecurrence.rate + '%' : '暂无'}）</p></section>
<section class="card"><h2>合作 / 巨龙</h2><p class="note">共 ${report.coop.games} 局，通关率 ${report.coop.clearRate ?? '—'}%<br>${report.coop.modes.map(m => escHtml(m.mode + '：' + m.games + ' 局 / ' + m.clearRate + '%')).join('；') || '暂无'}</p></section>
<section class="card"><h2>成长节奏</h2><p class="note">档案 ${report.growth.profiles} 个｜均练习 ${report.growth.avgDays ?? '—'} 天｜均题数 ${report.growth.avgItems ?? '—'}｜已掌握 ${report.growth.mastered}｜待复习 ${report.growth.due}</p></section>
<section class="card"><h2>稳定性</h2><p class="note">FPS P10：${report.stability.perfP10 ?? '—'}｜语音缺失事件 ${report.stability.audioSpeechNone}｜音频片段缺失 ${report.stability.audioClipMiss}</p></section>
<section class="card"><h2>构建版本摘要</h2>${htmlTable(['buildHash', 'edition', '包数', '装机', '事件', '对局'], buildRows)}${report.builds && Object.keys(report.builds.openVersions || {}).length ? '<p class="note">open.ver：' + escHtml(JSON.stringify(report.builds.openVersions)) + '</p>' : ''}</section>
<section class="card"><h2>真人 vs AI 答题对照</h2>${htmlTable(['答题方', '总题数', '答对', '正确率', '均反应时(ms)'], cmpRows)}<p class="note">题目难度、干扰项质量、计时与区分度均已过滤 AI 侧作答。</p></section>
<section class="card"><h2>秒退归因（≤15 秒退局）</h2><p class="note">总开局 ${report.quickExits ? report.quickExits.totalStarts : 0} 局｜秒退 ${report.quickExits ? report.quickExits.totalQuickExits : 0} 局（${report.quickExits && report.quickExits.quickExitRate !== null ? report.quickExits.quickExitRate + '%' : '—'}）</p>${htmlTable(['入口', '开局数', '秒退数', '秒退率'], quickExitRows)}</section>
<section class="card"><h2>合作单刷观测</h2><p class="note">合作/巨龙完赛 ${report.coopSolo ? report.coopSolo.doneGames : 0} 局｜P2 零作答 ${report.coopSolo ? report.coopSolo.p2ZeroGames : 0} 局（${report.coopSolo && report.coopSolo.p2ZeroRate !== null ? report.coopSolo.p2ZeroRate + '%' : '—'}%）｜AI 托管 ${report.coopSolo ? report.coopSolo.aiTakeoverGames : 0} 局</p>${htmlTable(['模式', '完赛', 'P2 零作答', '单刷占比', 'AI 托管'], coopSoloRows)}</section>
</div>
<section class="card" style="margin:8px 0 0"><h2>题目明细</h2>${htmlTable(['题目', '作答', '正确率', '平均反应时(ms)', '超时率', '区分度'], itemRows)}</section>
<section class="card" style="margin:8px 0 0"><h2>干扰项被选记录</h2>${htmlTable(['题目', '干扰项', '次数'], distRows)}</section>
<section class="card" style="margin:8px 0 0"><h2>错误 Top</h2>${htmlTable(['错误', '次数'], errRows)}</section>
</body>
</html>
`;
}

export function writeOutputs(report, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const files = { 'report.md': renderMarkdown(report), 'report.html': renderHtml(report), ...buildCsvs(report) };
  const written = [];
  const names = Object.keys(files);
  for (let i = 0; i < names.length; i++) {
    const full = path.join(outDir, names[i]);
    fs.writeFileSync(full, files[names[i]], 'utf8');
    written.push(full);
  }
  return written;
}

export function analyzeFiles(filePaths, outDir) {
  const inputs = [];
  for (let i = 0; i < filePaths.length; i++) {
    try {
      inputs.push(JSON.parse(fs.readFileSync(filePaths[i], 'utf8')));
    } catch (err) {
      console.warn('跳过无法解析的文件：' + filePaths[i]);
    }
  }
  const merged = mergePackages(inputs);
  const report = analyzeData(merged);
  const written = writeOutputs(report, outDir);
  return { merged, report, written };
}

function main() {
  const args = process.argv.slice(2);
  let out = 'analysis-output';
  const files = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out' && args[i + 1]) out = args[++i];
    else if (args[i].indexOf('--out=') === 0) out = args[i].slice(6);
    else if (args[i].indexOf('--') !== 0) files.push(args[i]);
  }
  if (!files.length) {
    console.error('用法：npm run analyze -- <导出文件.json...> [--out 输出目录]');
    process.exit(1);
  }
  const { merged, report, written } = analyzeFiles(files, out);
  console.log(`已合并 ${merged.packages} 份（跳过重复 ${merged.skippedDuplicates} 份）：${merged.matches.length} 局，${merged.events.length} 条事件`);
  console.log('输出：' + written.join('、'));
  if (report.topActions.length) {
    console.log('本期最该改的 5 件事：');
    report.topActions.forEach((a, i) => console.log(`  ${i + 1}. ${a.text}`));
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main();
}
