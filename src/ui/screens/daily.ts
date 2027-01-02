import { buildPlanet, planetCatalog, PLANET_STEPS, PLANET_SUBJECTS, REGIONS } from '../../core/learning/planet';
import { SUBJECT_LABELS, type Subject } from '../../core/types';
import { planetScene } from '../common/planet';
import { canSpeak, canSpeakChinese, speakChinese, speakEnglish, stopSpeaking } from '../../audio/speech';
import { activeTask } from '../../core/battle/active-answer';
import { answerPad } from '../common/active-answer';
import { summonScene } from '../common/guardian-book';
import { recordDailyStampUnlock } from '../../core/progression/unlocks';
import { POINTS as GLORY } from '../../core/progression/glory';
import type { MountFn } from '../../app';
import { dailySource } from '../../core/learning/daily';
import {
  applyAnswer, choiceArchiveKeys, DAILY_GOAL, dailyProgress, dayKey, ensureProfile, isDue, loadMastery,
  MASTERED_BOX, masteryStats, saveMastery, starState, type MasteryItem, wordKey,
} from '../../core/learning/mastery';
import { formatRemainingBadge, getPlaytimeStatus, recordPlaytime } from '../../core/learning/playtime';
import type { BattleQuestion } from '../../core/types';
import { Q_MODE_CODE, packIdFor, saveMatchLog, type AnswerRowFull, type MatchLog, type SideStats } from '../../core/analytics/match-log';
import { ensureInstall, pidForName } from '../../core/analytics/install';
import { h, onTap } from '../common/dom';
import { decorateBackButton } from '../common/back-button';
import { createClockFace, createClockPrompt } from '../common/clock-face';
import { renderChoiceVisual } from '../common/choice-visual';
import { clockAriaLabel } from '../../core/questions/clock';
import { guideButton } from '../common/guide';
import { icon } from '../common/icons';
import { openRestLockModal } from '../modals/playtime-modal';
import { selectPlayer } from './roster';

const POINTS = [[142, 214], [381, 99], [640, 170], [900, 82], [981, 340], [675, 394], [397, 330]];
const STATES = { dim: '待纠正', warm: '修炼中', lit: '已点亮' };
const label = (item: MasteryItem) => item.e?.prompt ?? item.en ?? '';
const schedule = (item: MasteryItem) => item.b >= MASTERED_BOX
  ? '已经点亮啦！'
  : isDue(item)
    ? '今天可以充能'
    : dayKey(item.d).slice(5).replace('-', ' 月 ') + ' 日再来充能';

function sparkMeter(box: number): HTMLElement {
  const wrap = h('span', { class: 'dy-sparks', role: 'img', 'aria-label': `星火能量 ${Math.min(box, MASTERED_BOX)} / ${MASTERED_BOX}` });
  for (let i = 0; i < MASTERED_BOX; i++) {
    wrap.appendChild(h('i', { class: 'dy-spark-pip' + (i < box ? ' on' : '') }, i < box ? '✦' : '☆'));
  }
  return wrap;
}

function button(text: string, action: () => void, css = '') {
  const el = h('button', { type: 'button', class: 'btn ' + css }, text);
  onTap(el, () => { if (!el.disabled && el.isConnected) action(); });
  return el;
}

export const mountDaily: MountFn = (root, ctx) => {
  ctx.audio.startBgm('study');
  const source = dailySource(ctx.settings);
  const store = loadMastery();
  const seats = ctx.settings.names;
  // 单人使用时，未设左侧名字且没有共用档案，优先回到最近练过的玩家。
  const recent = Object.keys(store.players).sort((a,b) => store.players[b].updatedAt - store.players[a].updatedAt);
  let name = seats.p1 || (store.players[''] ? '' : recent[0] || '');
  let selected = '';
  let page = 0;
  let showPlanet = true;
  let region: Subject = ctx.settings.subject || 'english';
  const catalog = planetCatalog();
  let day = dayKey();
  let started: number | undefined;
  let inQuiz = false;
  interface DailyLogSession {
    name: string;
    startedAt: number;
    quizAt: number;
    answers: AnswerRowFull[];
    correct: number;
    wrong: number;
    combo: number;
    maxCombo: number;
    earned: boolean;
  }
  let dailyLog: DailyLogSession | null = null;
  const sky = h('div', { class: 'dy-sky', 'aria-hidden': 'true' });
  for (let i = 0; i < 95; i++) {
    sky.appendChild(h('i', { style: { left: (i * 151 % 1919) + 'px', top: (i * i * 59 % 1077) + 'px' } }));
  }
  const body = h('div', { class: 'dy-body' });
  root.classList.add('dy-screen');
  root.appendChild(sky);
  root.appendChild(body);

  function flush() {
    if (started === undefined) return;
    recordPlaytime(performance.now() - started);
    started = undefined;
  }

  function dailyPackIds(): string[] {
    const subject = ctx.settings.subject || 'english';
    if (subject === 'english') {
      const ids = ctx.settings.selectedListIds && ctx.settings.selectedListIds.length
        ? ctx.settings.selectedListIds
        : [ctx.settings.lastListId || ''];
      return ids.filter(Boolean).map(packIdFor);
    }
    const id = (ctx.settings.choicePackIds && ctx.settings.choicePackIds[subject]) || '';
    return id ? [packIdFor(id)] : [];
  }

  function flushDailyLog() {
    const session = dailyLog;
    dailyLog = null;
    if (!session || !session.answers.length) return;
    const install = ensureInstall();
    const now = Date.now();
    const cleanName = session.name.trim();
    const stats: [SideStats, SideStats] = [
      {
        correct: session.correct, wrong: session.wrong, timeout: 0, skip: 0,
        maxCombo: session.maxCombo, damage: 0, super: 0, boost: 0, guard: 0, assist: 0,
      },
      { correct: 0, wrong: 0, timeout: 0, skip: 0, maxCombo: 0, damage: 0, super: 0, boost: 0, guard: 0, assist: 0 },
    ];
    const log: MatchLog = {
      id: 'm-' + now.toString(36) + '-' + Math.random().toString(36).slice(2, 6),
      at: now,
      schema: 1,
      cfg: {
        mode: 'daily',
        subject: (ctx.settings.subject || 'english') as MatchLog['cfg']['subject'],
        qmode: ctx.settings.config.mode,
        secPerQ: ctx.settings.config.timePerQuestion,
        duration: 'daily',
        packs: dailyPackIds(),
        ai: null,
        solo: true,
        quick: false,
        trial: false,
        heroes: [ctx.settings.chars.p1, ctx.settings.chars.p2],
        advanced: Boolean(ctx.settings.config.heroes),
      },
      players: [
        { pid: pidForName(cleanName, install), guest: !cleanName || cleanName === '游客' },
        { pid: pidForName('', install), guest: true },
      ],
      end: {
        reason: session.earned ? 'cleared' : 'quit',
        winner: null,
        ms: Math.max(0, Math.round(performance.now() - session.startedAt)),
        pausedMs: 0,
        pauses: 0,
        sudden: false,
        comeback: false,
      },
      stats,
      answers: session.answers.slice(),
    };
    void saveMatchLog(log).catch(() => false);
  }

  function planetPanel() {
    const profile = store.players[name];
    const world = buildPlanet(profile, catalog);
    const current = world[region];
    const places = REGIONS[region];
    const target = PLANET_STEPS[current.level];
    const tabs = h('div', { class: 'kp-tabs' });
    for (const subject of PLANET_SUBJECTS) {
      const tab = button(SUBJECT_LABELS[subject] + ' · ' + REGIONS[subject][0], () => {
        region = subject;
        map();
      });
      tab.setAttribute('aria-pressed', String(subject === region));
      tabs.appendChild(tab);
    }
    const due = current.due[0];
    return h('section', { class: 'dy-card dy-chart kp-panel' },
      h('div', { class: 'dy-row' },
        h('h2', { class: 'cn-strong' }, '知识星球'),
        h('span', null, '首次答对建家园，掌握后点亮星火'),
        button('知识星座', () => { showPlanet = false; map(); }, 'kp-open')),
      planetScene(world, region), tabs,
      h('div', { class: 'dy-info' },
        h('div', null,
          h('strong', null, target ? '再答对 ' + (target - current.count) + ' 道新题，解锁' + places[current.level + 1] : places[0] + '已建成！'),
          h('span', null, '答对过 ' + current.count + ' 题　·　已掌握 ' + current.mastered + ' 题　·　待复习 ' + current.due.length + ' 题')),
        due ? button('去复习', () => quiz(source.review(profile.items[due])), 'dy-go') : null));
  }

  function playtimePill(): HTMLElement | null {
    const st = getPlaytimeStatus();
    if (!st.enabled || st.unlockedToday) return null;
    const cls = 'dy-playtime' + (st.locked ? ' is-locked' : st.lowRemaining ? ' is-warn' : '');
    return h('span', { class: cls }, icon('clock', 24), formatRemainingBadge(st));
  }

  function map() {
    flush();
    flushDailyLog();
    stopSpeaking();
    inQuiz = false;
    day = dayKey();
    const profile = store.players[name];
    const progress = dailyProgress(profile);
    const stats = masteryStats(profile);
    const items = profile?.items ?? {};
    const keys = Object.keys(items);
    const next = source.next(profile);
    const direct = next && activeTask(next, MASTERED_BOX, isArithmetic(next));
    const switchName = () => selectPlayer(root, '谁来修炼？', name, chosen => {
      flush();
      flushDailyLog();
      name = chosen;
      page = 0;
      selected = '';
      map();
    }, ['', seats.p1, seats.p2, ...Object.keys(store.players)]);
    body.textContent = '';
    const home = decorateBackButton(button('回大厅', () => ctx.go('home')));
    const head = h('div', { class: 'dy-head' }, home, h('h1', { class: 'cn-strong' }, '每日修炼'),
      playtimePill(),
      guideButton(root, ctx, 'daily'));
    const badge = h('div', { class: 'dy-medal' + (progress.earned ? ' earned' : '') }, icon('trophy', 86));
    const progressLine = h('div', { class: 'dy-track' },
      Array.from({ length: DAILY_GOAL }, (_, i) => h('i', { class: i < progress.count ? 'full' : '' })));
    const left = h('section', { class: 'dy-card dy-log' },
      h('div', { class: 'dy-row' }, h('strong', { class: 'dy-person' }, name || '大家一起练'), button('换玩家', switchName)),
      badge,
      h('h2', { class: 'cn-strong' }, progress.earned ? `今日星章到手！荣耀分 +${GLORY.daily}` : '今日星章'),
      h('div', { class: 'dy-score' }, '答对 ' + progress.count + ' / ' + DAILY_GOAL + '　·　累计 ' + progress.total + ' 枚'),
      progressLine,
      h('div', { class: 'dy-hint' }, '同一道题每天只算 1 次今日星章进度'),
      h('div', { class: 'dy-source' }, stats.due ? '优先复习 · ' + stats.due + ' 道待复习' :
        next ? '新题 · ' + source.label : progress.earned ? '今天该复习的题都练完啦，明天见！' : '没有新题了，点「去选题」换一组吧'),
      next ? h('div', { class: 'dy-start' },
        button(stats.due ? '开始复习' : '开始修炼', () => quiz(next), 'dy-go'),
        direct ? button(direct.kind === 'number' ? '手算挑战' : '手拼挑战', () => quiz(next, true)) : null) :
        button(progress.earned ? '回大厅' : '去选题', () => ctx.go(progress.earned ? 'home' : 'setup'), 'dy-go'));
    if (showPlanet) {
      body.appendChild(head);
      body.appendChild(h('div', { class: 'dy-columns' }, left, planetPanel()));
      return;
    }
    const chart = h('section', { class: 'dy-card dy-chart' });
    const pages = Math.max(1, Math.ceil(keys.length / POINTS.length));
    page = Math.min(pages - 1, page);
    const slice = keys.slice(page * POINTS.length, (page+1) * POINTS.length);
    if (!slice.includes(selected)) selected = slice.find(k => isDue(items[k])) ?? slice[0] ?? '';
    const current = items[selected];
    const turn = (n: number) => { page += n; map(); };
    const prev = button('上一页', () => turn(-1));
    const more = button('下一页', () => turn(1));
    prev.disabled = !page;
    more.disabled = page + 1 >= pages;
    chart.appendChild(h('div', { class: 'dy-row' },
      h('h2', { class: 'cn-strong' }, '知识星座'), h('span', null, '点亮 ' + stats.mastered + ' / ' + keys.length),
      button('知识星球', () => { showPlanet = true; map(); }, 'kp-open'),
      h('div', { class: 'dy-pages' }, prev, h('span', null, (page+1) + ' / ' + pages), more)));
    const field = h('div', { class: 'dy-field' });
    POINTS.forEach(([x,y], i) => {
      const key = slice[i];
      const item = items[key];
      if (i) {
        const [px,py] = POINTS[i-1];
        const lit = item && starState(item) === 'lit' && starState(items[slice[i-1]]) === 'lit';
        field.appendChild(h('i', { class: 'dy-line' + (lit ? ' lit' : ''), style: {
          left: px + 'px', top: py + 'px', width: Math.hypot(y-py, x-px) + 'px',
          transform: 'rotate(' + Math.atan2(y-py, x-px) + 'rad)',
        } }));
      }
      const style = { left: x + 'px', top: y + 'px' };
      if (!item) {
        field.appendChild(h('i', { class: 'dy-empty', style }));
        return;
      }
      const state = starState(item);
      const star = h('button', { class: 'dy-star ' + state, type: 'button', style,
        'aria-pressed': String(selected === key), 'aria-label': label(item) + ' · ' + STATES[state] },
        h('i', null, state === 'lit' ? '★' : state === 'warm' ? '✦' : '☆'), h('span', null, label(item)));
      onTap(star, () => { selected = key; ctx.audio.play('tap'); map(); });
      field.appendChild(star);
    });
    if (!current) field.appendChild(h('div', { class: 'dy-welcome' }, icon('dailyFlame', 110),
      h('strong', null, '第一颗星，等你来点亮'), '每练一道新题，星图就多一颗星'));
    chart.appendChild(field);
    chart.appendChild(h('div', { class: 'dy-legend' }, h('span', null, '☆ 待纠正'),
      h('span', { class: 'warm' }, '✦ 修炼中'), h('span', { class: 'lit' }, '★ 已点亮')));
    chart.appendChild(current ? h('div', { class: 'dy-info' },
      h('div', null, h('strong', null, label(current)),
        h('div', { class: 'dy-info-meta' }, h('span', null, STATES[starState(current)]), sparkMeter(current.b), h('span', null, schedule(current)))),
      isDue(current) ? button('练这题', () => quiz(source.review(current))) : null)
      : h('div', { class: 'dy-info' }, '答错了？再试一次就能找回星火。按时充能满 ' + MASTERED_BOX + ' 颗星火，点亮星星！'));
    body.appendChild(head);
    body.appendChild(h('div', { class: 'dy-columns' }, left, chart));
  }

  // 到期题可能来自其他学科，只有可辨认的算式使用数字键盘。
  function isArithmetic(q: BattleQuestion) {
    return q.mode === 'choice' && /[+×÷−=＋－*/-]/.test(q.prompt);
  }
  function quiz(q: BattleQuestion, direct = false) {
    flush();
    if (getPlaytimeStatus().locked) {
      openRestLockModal(root, ctx, { onRest: map, onUnlocked: () => quiz(q, direct) });
      return;
    }
    inQuiz = true;
    const quizAt = performance.now();
    started = quizAt;
    if (!dailyLog) {
      dailyLog = { name, startedAt: quizAt, quizAt, answers: [], correct: 0, wrong: 0, combo: 0, maxCombo: 0, earned: false };
    }
    dailyLog.quizAt = quizAt;
    const score = h('strong', null);
    function syncScore() {
      score.textContent = '今日 ' + dailyProgress(store.players[name]).count + ' / ' + DAILY_GOAL;
    }
    syncScore();
    const head = h('div', { class: 'dy-head' }, button(showPlanet ? '回知识星球' : '回知识星座', map),
      h('h1', { class: 'cn-strong' }, (name || '大家一起练') + ' · 每日修炼'), playtimePill(), score);
    const feedback = h('div', { class: 'dy-feedback', 'aria-live': 'polite' }, '点一下正确答案');
    const controls = h('div', { class: 'dy-controls' });
    const explanation = h('div', { class: 'dy-tip' });
    const optionFaces = q.mode === 'choice' ? q.entry.clock?.optionFaces : undefined;
    const hasOptionFaces = Boolean(optionFaces && Object.keys(optionFaces).length === 4);
    const qKey = q.mode === 'choice' ? choiceArchiveKeys(store.players[name])(q.entry) : wordKey(q.word.en);
    const box = store.players[name]?.items[qKey]?.b || 0;
    const task = activeTask(q, direct ? MASTERED_BOX : box, isArithmetic(q));
    let answered = false;
    function answer(i: number, typed?: string) {
      if (answered) return;
      answered = true;
      stopSpeaking();
      flush();
      const perfNow = performance.now();
      const now = Date.now();
      const correct = task ? typed === task.answer : i === q.answerIndex;
      const session = dailyLog;
      const beforeItem = store.players[name]?.items[qKey];
      if (session) {
        const qm = task ? Q_MODE_CODE[task.kind] : q.mode === 'choice'
          ? Q_MODE_CODE.choice
          : (Q_MODE_CODE[q.mode] !== undefined ? Q_MODE_CODE[q.mode] : 0);
        const row: AnswerRowFull = [
          Math.max(0, Math.round(perfNow - session.startedAt)),
          0,
          qKey,
          qm,
          Math.max(0, Math.round(perfNow - session.quizAt)),
          correct ? 0 : 1,
          i,
          correct ? '' : typed ?? String(q.options[i] || ''),
          beforeItem ? beforeItem.b : 0,
          beforeItem && isDue(beforeItem, now) ? 1 : 0,
          0,
        ];
        session.answers.push(row);
        if (correct) {
          session.correct += 1;
          session.combo += 1;
          if (session.combo > session.maxCombo) session.maxCombo = session.combo;
        } else {
          session.wrong += 1;
          session.combo = 0;
        }
      }
      choices.forEach(b => { b.disabled = true; });
      choices[q.answerIndex].classList.add('correct');
      if (!correct && !task) {
        choices[i].classList.add('wrong');
        choices[q.answerIndex].insertBefore(icon('sparkle', 40), choices[q.answerIndex].firstChild);
      }
      ctx.audio.play(correct ? 'correct' : 'wrong');
      const player = ensureProfile(store, name, now);
      const before = correct && !beforeItem?.r && !beforeItem?.vr ? buildPlanet(player, catalog) : undefined;
      const { item, key, reviewed, stamped } = applyAnswer(player, q, correct, now);
      const repair = reviewed && item.repaired !== dayKey(now);
      if (repair) item.repaired = dayKey(now);
      saveMastery(store);
      if (session && dailyProgress(player, now).earned) session.earned = true;
      selected = key;
      page = Math.max(0, Math.floor(Object.keys(player.items).indexOf(key) / POINTS.length));
      syncScore();
      const won = stamped;
      const seat = name.trim() ? 'n:' + name.trim() : 'p1';
      const reward = won || repair ? recordDailyStampUnlock(seat, now, won, repair) : undefined;
      if (reward?.saved && reward.hero) {
        summonScene(root, root, ctx, seat, reward.hero, '继续修炼', () => {});
      }
      const next = source.next(player, now);
      feedback.textContent = !correct ? (task ? '正确答案是 ' + task.answer : '星火变暗了，看看带星星的答案！') : reward && !reward.saved ? '本次进度未保存' :
        reward ? (won ? '今日星章到手！' : '纠错成功！') + '荣耀分 +' + reward.gained :
        starState(item) === 'lit' ? '答对了，星星点亮！' : '答对了，星火在闪耀！';
      explanation.textContent = q.mode === 'choice' && q.entry.explanation ? q.entry.explanation :
        correct ? '星火能量 ' + item.b + ' / ' + MASTERED_BOX + ' 颗　·　' + schedule(item) : '再答对一次，找回这颗星火。';
      if (before) {
        const after = buildPlanet(player, catalog);
        const grown = PLANET_SUBJECTS.find(s => after[s].level > before[s].level);
        if (grown) {
          const place = REGIONS[grown][after[grown].level];
          controls.appendChild(button('去看' + place, () => { region = grown; showPlanet = true; map(); }, 'kp-visit'));
        }
      }
      fitQuestion();
      controls.appendChild(!correct ? button('再试一次', () => quiz(source.review(item), direct), 'dy-go') :
        next && !won ? button('下一题', () => quiz(next), 'dy-go') : button(showPlanet ? '回知识星球' : '看知识星座', map, 'dy-go'));
    }
    const choices = q.options.map((option,i) => {
      const btn = button(option, () => answer(i), hasOptionFaces ? 'dy-option dy-option-clock' : 'dy-option');
      const optFace = hasOptionFaces ? optionFaces![option] : undefined;
      if (optFace) {
        btn.textContent = '';
        btn.setAttribute('aria-label', clockAriaLabel(optFace));
        btn.appendChild(createClockFace(optFace));
      }
      return btn;
    });
    const clock = q.mode === 'choice' && q.entry.clock && q.entry.clock.faces.length > 0 ? q.entry.clock : undefined;
    const visual = !clock && !hasOptionFaces && q.mode === 'choice' ? q.entry.visual : undefined;
    body.textContent = '';
    body.appendChild(head);
    const pad = task && answerPad(task, value => answer(-1, value));
    if (pad) feedback.textContent = '填好后点确认';
    if (task?.kind === 'spell' && pad && !ctx.settings.muted && canSpeak(task.answer)) {
      pad.firstElementChild?.appendChild(button('听音', () => { speakEnglish(task.answer); pad.focus(); }));
    }
    const readBtn = q.mode === 'choice' && canSpeakChinese()
      ? h('button', { type: 'button', class: 'btn btn-ghost dy-speak-btn' }, icon('speaker', 30), '读题')
      : null;
    if (readBtn) onTap(readBtn, () => speakChinese(q.prompt, ctx.settings.muted));
    const hasGraphic = Boolean(clock || visual);
    body.appendChild(h('section', { class: `dy-card dy-quiz${task ? ' dy-input' : ''}${hasGraphic ? ' dy-quiz-clock' : ''}${hasOptionFaces ? ' dy-quiz-clock-options' : ''}` },
      h('div', { class: `dy-prompt${hasGraphic ? ' dy-prompt-clock' : ''}` },
        clock ? createClockPrompt(clock) : visual ? renderChoiceVisual(visual) : null, h('span', null, task ? task.prompt : q.prompt), readBtn), pad || h('div', { class: 'dy-options' }, choices),
      feedback, explanation, controls));
    pad?.focus();
    fitQuestion();

    function fitQuestion() {
      const prompt = body.querySelector<HTMLElement>('.dy-prompt span')!;
      const resize = (el: HTMLElement, min: number, limit: number) => {
        let size = parseFloat(getComputedStyle(el).fontSize);
        while (size > min && el.scrollHeight > limit) {
          size -= 2;
          el.style.fontSize = size + 'px';
        }
      };
      resize(prompt, 28, 184);
      if (!hasOptionFaces) {
        for (const choice of choices) resize(choice, 36, 146);
      }
    }
  }

  map();
  const clock = window.setInterval(() => {
    if (!inQuiz && day !== dayKey() && !root.querySelector('[role=dialog]')) map();
  }, 1000);
  return () => { stopSpeaking(); window.clearInterval(clock); flush(); flushDailyLog(); };
};
