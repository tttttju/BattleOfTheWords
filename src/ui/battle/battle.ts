import { animateSignature, signatureColor, signatureFor, SUPER_END_MS, SUPER_HIT_MS } from './signature-effects';
import { icon, impactBurstSvg, projectileSvg, type ElementKind } from '../common/icons';
import { ListeningQueue } from '../../audio/listening';
import type { MountFn } from '../../app';
import { canSpeak, speakEnglish, stopSpeaking } from '../../audio/speech';
import { createAiPlayer } from '../../core/ai';
import { createBattle, createChoiceBattle, SKIP_COST, getTimeLimit } from '../../core/engine';
import { recordBattleHistory } from '../../core/history';
import { recordPlaytime } from '../../core/playtime';
import { mulberry32 } from '../../core/rng';
import { loadLists } from '../../core/storage';
import { CHOICE_DIFFICULTY_LABELS, DEFAULT_CONFIG, SUBJECT_LABELS, type BattleConfig, type BattleEvent, type BattleParams, type BattleQuestion, type HitTier, type PlayerId, type Question, type WordEntry } from '../../core/types';
import { characterFor, type CharacterDef } from '../../characters';
import { wordPic } from '../../data/word-pics';
import { h, onTap } from '../common/dom';

const PLAYERS: PlayerId[] = ['p1', 'p2'];
const KEYS: Record<PlayerId, string[]> = { p1: ['A', 'S', 'D', 'F'], p2: ['J', 'K', 'L', ';'] };
const DEMO_WORDS: WordEntry[] = [
  { en: 'always', zh: '总是' }, { en: 'sometimes', zh: '有时' }, { en: 'never', zh: '从不' }, { en: 'often', zh: '常常' },
  { en: 'homework', zh: '家庭作业' }, { en: 'weekday', zh: '工作日' }, { en: 'practice', zh: '练习' }, { en: 'together', zh: '一起' },
];

interface PlayerUi {
  id: PlayerId; skip: HTMLButtonElement; panel: HTMLElement; prompt: HTMLElement; speakButton: HTMLButtonElement | null; options: HTMLButtonElement[];
  timer: HTMLElement; timerSeconds: HTMLElement; timerFill: HTMLElement;
  combo: HTMLElement; hpFill: HTMLElement; hpTrail: HTMLElement; hpText: HTMLElement;
  shields: HTMLElement; charge: HTMLElement; actor: HTMLElement;
  superButton: HTMLButtonElement; feedback: HTMLElement; locked: boolean; lastTick: number;
}

function copyConfig(config: BattleConfig): BattleConfig {
  return {
    ...config,
    damageLadder: config.damageLadder.slice(),
    ...(config.timePerQuestionByPlayer ? { timePerQuestionByPlayer: { ...config.timePerQuestionByPlayer } } : {}),
  };
}
function getDemoParams(): BattleParams {
  const list = loadLists()[0];
  return {
    listId: list ? list.id : 'demo', listName: list ? list.name : '课堂热身',
    words: list && list.words.length >= 4 ? list.words : DEMO_WORDS,
    config: copyConfig(DEFAULT_CONFIG), chars: { p1: 'blaze', p2: 'frost' }, names: { p1: '', p2: '' },
  };
}
function modeText(config: BattleConfig): string { return config.mode === 'listen' ? '听英选中' : config.mode === 'pic2en' ? '看图选英' : config.mode === 'zh2en' ? '中 → 英' : config.mode === 'mixed' ? '混合题型' : '英 → 中'; }
function replay(el: HTMLElement, className: string): void { el.classList.remove(className); void el.offsetWidth; el.classList.add(className); }
function questionSize(q: BattleQuestion, textChoice = false): string {
  if (q.mode === 'choice') return textChoice ? 'bt-prompt-choice-text' : 'bt-prompt-choice';
  if (q.mode === 'pic2en') return 'bt-prompt-pic';
  if (q.mode === 'en2zh') return q.prompt.length > 22 ? 'bt-prompt-xs' : q.prompt.length > 14 ? 'bt-prompt-sm' : 'bt-prompt-en';
  return q.prompt.length > 14 ? 'bt-prompt-xs' : q.prompt.length > 9 ? 'bt-prompt-sm' : 'bt-prompt-zh';
}
function textSize(text: string): string { return text.length > 18 ? 'bt-option-xs' : text.length > 11 ? 'bt-option-sm' : ''; }

function healthHud(player: PlayerId, char: CharacterDef, params: BattleParams) {
  const fill = h('div', { class: 'bt-hp-fill' });
  const trail = h('div', { class: 'bt-hp-trail' });
  const hpText = h('span', { class: 'bt-hp-text' }, `${params.config.maxHp} / ${params.config.maxHp}`);
  const health = h('div', { class: 'bt-health' }, trail, fill, h('div', { class: 'bt-hp-stripes' }), hpText);
  const identity = h('div', { class: 'bt-identity' },
    h('strong', { class: 'bt-char-zh' }, char.nameZh),
    h('div', { class: 'bt-char-copy' }, h('span', { class: 'bt-char-en display' }, char.nameEn), h('small', null, params.names[player] || (player === 'p1' ? '玩家一' : '玩家二'))),
  );
  const shields = h('div', { class: 'bt-shields' });
  for (let i = 0; i < params.config.shields; i += 1) shields.appendChild(h('i', { class: 'bt-shield' }, icon('shield',24)));
  const charge = h('div', { class: 'bt-charge' });
  for (let i = 0; i < params.config.superCharge; i += 1) charge.appendChild(h('i', { class: 'bt-charge-cell' }));
  const combo = h('div', { class: 'bt-combo display' }, 'COMBO ×0');
  const resources = h('div', { class: 'bt-resources' }, h('span', { class: 'bt-resource-label' }, '护盾'), shields, h('span', { class: 'bt-resource-label bt-charge-label' }, '能量'), charge);
  const hud = h('div', { class: `bt-hud bt-hud-${player}` }, h('div', { class: 'bt-player-tag display' }, player.toUpperCase()), health, h('div', { class: 'bt-hud-meta' }, identity, resources, combo));
  return { hud, fill, trail, hpText, combo, shields, charge };
}

function makeActor(player: PlayerId, char: CharacterDef) {
  const idle = h('img', { class: 'bt-character-image bt-idle-image', src: char.idle, alt: '' });
  const attack = h('img', { class: 'bt-character-image bt-attack-image', src: char.attack, alt: '' });
  const hit = h('img', { class: 'bt-character-image bt-hit-image', src: char.hit, alt: '' });
  const win = h('img', { class: 'bt-character-image bt-win-image', src: char.win, alt: '' });
  const burst = h('div', { class: 'bt-hit-burst', 'aria-hidden': 'true' });
  for (let i = 0; i < 8; i++) {
    const ray = h('i', { style: { transform: `rotate(${i * 45 - 12}deg)` } });
    burst.appendChild(ray);
  }
  const actor = h('div', { class: `bt-actor bt-${player}` },
    h('div', { class: 'bt-actor-inner' }, h('div', { class: 'bt-actor-aura' }), idle, attack, hit, win), burst);
  return { actor, idle, attack };
}

function makePanel(player: PlayerId, char: CharacterDef, params: BattleParams) {
  const limit = getTimeLimit(params.config, player);
  const secs = h('strong', { class: 'bt-timer-seconds' }, String(limit));
  const timerFill = h('i', { class: 'bt-timer-fill' });
  const timer = h('div', { class: `bt-timer${limit === 0 ? ' bt-hidden' : ''}` }, secs, h('div', { class: 'bt-timer-track' }, timerFill));
  const isAiP2 = player === 'p2' && Boolean(params.ai);
  const label = h('div', { class: 'bt-panel-player' }, h('span', { class: 'bt-panel-badge display' }, isAiP2 ? 'AI' : player.toUpperCase()), h('strong', null, params.names[player] || char.nameZh));
  const speakButton = !isAiP2 && !params.choicePack
    ? (h('button', { class: 'bt-speak-btn bt-hidden', type: 'button', title: '朗读单词' }, icon('speaker')) as HTMLButtonElement)
    : null;
  const prompt = h('div', { class: 'bt-prompt bt-prompt-ready' }, '准备迎战');
  const options: HTMLButtonElement[] = [];
  const grid = h('div', { class: 'bt-options' });
  for (let i = 0; i < 4; i += 1) {
    const button = h('button', { class: 'bt-option', type: 'button', disabled: true }, h('span', { class: 'bt-key' }, isAiP2 ? '' : KEYS[player][i]), h('span', { class: 'bt-option-copy' }, '—'), h('span', { class: 'bt-mark' }));
    options.push(button); grid.appendChild(button);
  }
  const feedback = h('div', { class: 'bt-feedback' });
  const skip = h('button', { class: 'bt-skip', type: 'button', disabled: true }, `跳过 −${SKIP_COST}血`);
  const panel = h('section', { class: `bt-question-panel panel bt-panel-${player}${isAiP2 ? ' bt-panel-ai' : ''}` }, h('div', { class: 'bt-panel-glow' }), h('div', { class: 'bt-panel-head' }, label, speakButton, isAiP2 ? null : skip, timer), prompt, grid, feedback);
  const superKey = player === 'p1' ? 'W' : 'P';
  const superButton = h(
    'button',
    { class: `bt-super-button bt-super-${player}`, type: 'button', disabled: true },
    h('span', { class: 'bt-super-ring', 'aria-hidden': 'true' }),
    h('span', { class: 'bt-super-main' }, icon('bolt', 28), '大招'),
    h('small', null, char.superZh),
    !isAiP2 ? h('em', { class: 'bt-super-key display' }, superKey) : null,
  );
  return { panel, skip, prompt, speakButton, options, timer, secs, timerFill, feedback, superButton };
}

function buildUi(root: HTMLElement, params: BattleParams) {
  const chars: Record<PlayerId, CharacterDef> = { p1: characterFor(params.chars.p1), p2: characterFor(params.chars.p2) };
  root.className = 'screen screen-battle bt-root';
  root.style.setProperty('--p1', chars.p1.color); root.style.setProperty('--p1-glow', chars.p1.glow);
  root.style.setProperty('--p2', chars.p2.color); root.style.setProperty('--p2-glow', chars.p2.glow);
  const background = h('div', { class: 'bt-background' });
  const arena = h('div', { class: 'bt-arena' });
  const effects = h('div', { class: 'bt-effects' });
  const overlay = h('div', { class: 'bt-overlay' });
  const a1 = makeActor('p1', chars.p1); const a2 = makeActor('p2', chars.p2);
  arena.appendChild(h('div', { class: 'bt-floor-glow bt-floor-p1' })); arena.appendChild(h('div', { class: 'bt-floor-glow bt-floor-p2' }));
  arena.appendChild(a1.actor); arena.appendChild(a2.actor); arena.appendChild(effects);
  const h1 = healthHud('p1', chars.p1, params); const h2 = healthHud('p2', chars.p2, params);
  const pauseButton = h('button', { class: 'icon-btn bt-pause', type: 'button', title: '暂停' }, icon('pause'));
  const modeLabel = params.choicePack
    ? SUBJECT_LABELS[params.choicePack.subject] + ' · ' + (params.choiceDifficulty ? CHOICE_DIFFICULTY_LABELS[params.choiceDifficulty] : '四选一')
    : modeText(params.config);
  const center = h('div', { class: 'bt-center-hud' }, h('div', { class: 'bt-vs' }, h('span', { class: 'display' }, 'VS')), h('div', { class: 'bt-mode' }, modeLabel), pauseButton);
  const p1 = makePanel('p1', chars.p1, params); const p2 = makePanel('p2', chars.p2, params);
  const footer = h('div', { class: 'bt-rule' }, `连对伤害 ${params.config.damageLadder.join(' → ')} · 答错给对方回血 ${params.config.wrongHeal} · 连对 ${params.config.superCharge} 题攒满大招`);
  root.appendChild(background); root.appendChild(h('div', { class: 'bt-vignette' })); root.appendChild(arena);
  root.appendChild(h1.hud); root.appendChild(h2.hud); root.appendChild(center);
  root.appendChild(p1.panel); root.appendChild(p2.panel); root.appendChild(p1.superButton); root.appendChild(p2.superButton); root.appendChild(footer); root.appendChild(overlay);
  const makePlayer = (id: PlayerId, panel: ReturnType<typeof makePanel>, hud: ReturnType<typeof healthHud>, actor: ReturnType<typeof makeActor>): PlayerUi => ({
    id, skip: panel.skip, panel: panel.panel, prompt: panel.prompt, speakButton: panel.speakButton, options: panel.options, timer: panel.timer, timerSeconds: panel.secs, timerFill: panel.timerFill,
    combo: hud.combo, hpFill: hud.fill, hpTrail: hud.trail, hpText: hud.hpText, shields: hud.shields, charge: hud.charge, actor: actor.actor,
    superButton: panel.superButton, feedback: panel.feedback, locked: true, lastTick: -1,
  });
  return { root, arena, effects, overlay, pauseButton, players: { p1: makePlayer('p1', p1, h1, a1), p2: makePlayer('p2', p2, h2, a2) } as Record<PlayerId, PlayerUi> };
}

export const mountBattle: MountFn = (root, ctx, incoming: BattleParams | undefined) => {
  const params = incoming && (incoming.choicePack || incoming.words?.length >= 4) ? incoming : getDemoParams();
  const textChoice = Boolean(params.choicePack && params.choicePack.subject !== 'math');
  const ui = buildUi(root, params);
  const chars: Record<PlayerId, CharacterDef> = { p1: characterFor(params.chars.p1), p2: characterFor(params.chars.p2) };
  const signatures = { p1: signatureFor(chars.p1), p2: signatureFor(chars.p2) };
  const painters = new Set<(now: number) => void>();
  const timers = new Set<number>(); const unbinds: Array<() => void> = [];
  let raf = 0; let disposed = false; let paused = false; let koStarted = false; let koDelay = 0;
  let engine: ReturnType<typeof createBattle> | ReturnType<typeof createChoiceBattle>;
  const later = (fn: () => void, ms: number): number => {
    const id = window.setTimeout(() => { timers.delete(id); if (!disposed) fn(); }, ms); timers.add(id); return id;
  };
  try {
    engine = params.choicePack
      ? createChoiceBattle(params.choicePack.questions, params.config)
      : createBattle(params.words, params.config);
  }
  catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    ui.overlay.appendChild(h('div', { class: 'bt-engine-wait panel' }, h('strong', null, '对战引擎加载中'), h('span', null, message)));
    return () => { disposed = true; ctx.audio.stopBgm(); };
  }

  const lock = (player: PlayerId, value: boolean): void => { ui.players[player].locked = value; ui.players[player].skip.disabled = value; ui.players[player].options.forEach((b) => { b.disabled = value; }); };
  const hp = (player: PlayerId, value: number, delay = true): void => {
    const view = ui.players[player]; const max = engine.state.players[player].maxHp || params.config.maxHp;
    const width = Math.max(0, Math.min(100, value / max * 100)); view.hpFill.style.width = `${width}%`; view.hpText.textContent = `${Math.max(0, value)} / ${max}`;
    view.hpFill.parentElement?.classList.toggle('bt-low', width > 0 && width <= 25);
    const settle = () => { view.hpTrail.style.width = `${width}%`; }; if (delay) later(settle, 350); else settle();
  };
  const combo = (player: PlayerId, value: number): void => {
    const el = ui.players[player].combo;
    el.textContent = `COMBO ×${value}`;
    el.classList.toggle('bt-visible', value >= 2);
    el.classList.toggle('bt-combo-t2', value >= 4 && value < 6);
    el.classList.toggle('bt-combo-t3', value >= 6);
    if (value >= 2) replay(el, 'bt-combo-pop');
  };
  const charge = (player: PlayerId, value: number, ready: boolean): void => {
    const view = ui.players[player];
    Array.prototype.slice.call(view.charge.children).forEach((cell: HTMLElement, i: number) => cell.classList.toggle('bt-on', i < value));
    view.charge.classList.toggle('bt-ready', ready); view.superButton.disabled = !ready; view.superButton.classList.toggle('bt-ready', ready);
  };
  const shieldCount = (player: PlayerId, count: number, shattered: boolean): void => {
    const wrap = ui.players[player].shields;
    if (shattered && wrap.lastElementChild) {
      const last = wrap.lastElementChild as HTMLElement; replay(last, 'bt-shatter');
      later(() => { last.remove(); while (wrap.children.length > count && wrap.lastElementChild) wrap.lastElementChild.remove(); }, 420); return;
    }
    wrap.innerHTML = ''; for (let i = 0; i < count; i += 1) wrap.appendChild(h('i', { class: 'bt-shield' }, icon('shield',24)));
  };
  const feedback = (player: PlayerId, text: string, type: string): void => {
    const el = ui.players[player].feedback; el.textContent = text; el.className = `bt-feedback bt-feedback-${type}`; replay(el, 'bt-feedback-show');
  };
  const speech = new ListeningQueue();
  const listening = () => engine.state.config.mode === 'listen';
  let speechError = false;
  const stopListening = () => {
    speech.remove();
    PLAYERS.forEach(p => ui.players[p].panel.classList.remove('bt-reading'));
  };
  const openHeard = (p: PlayerId, q: Question) => {
    if (engine.openQuestion(p, q.id, performance.now())) lock(p, false);
  };
  const queueWord = (p: PlayerId, q: Question, repeat = false) => {
    const view = ui.players[p];
    speech.add({
      id: q.id, word: q.word.en, replay: repeat,
      start() {
        view.panel.classList.add('bt-reading');
        view.prompt.textContent = '';
        view.prompt.appendChild(document.createTextNode(p.toUpperCase() + ' 请听'));
        view.prompt.appendChild(
          h('span', { class: 'bt-eq', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'), h('i')),
        );
      },
      finish(ok) {
        view.panel.classList.remove('bt-reading');
        if (engine.state.status !== 'fighting' || engine.state.players[p].question?.id !== q.id) return;
        if (!ok) { handleSpeechError(p, q, repeat); return; }
        view.prompt.textContent = '请选择中文';
        if (!repeat) openHeard(p, q);
        if (view.speakButton) view.speakButton.disabled = false;
      },
    });
  };
  const resumeListening = () => {
    PLAYERS.forEach(p => {
      const state = engine.state.players[p];
      if (!state.question || state.question.mode === 'choice' || !listening()) return;
      if (state.phase === 'listening') queueWord(p, state.question);
      else if (state.phase === 'answering') ui.players[p].prompt.textContent = '请选择中文';
    });
  };
  function handleSpeechError(player: PlayerId, q: Question, repeat: boolean) {
    speechError = true;
    events(engine.pause(performance.now()));
    const retry = h('button', { class: 'btn btn-primary' }, '重试朗读');
    const text = h('button', { class: 'btn btn-ghost' }, '本局改用文字题');
    const mask = h('div', { class: 'modal-mask bt-pause-mask' },
      h('section', { class: 'modal' }, h('h2', null, '英文朗读中断'),
        h('p', null, '计时已暂停，请检查设备的英语语音。'), h('div', { class: 'actions' }, retry, text)));
    ui.root.appendChild(mask);
    onTap(retry, () => {
      speechError = false;
      resume();
      if (repeat) queueWord(player, q, true);
    });
    onTap(text, () => {
      engine.state.config.mode = 'en2zh';
      speechError = false;
      resume();
      ui.root.querySelector('.bt-mode')!.textContent = '英 → 中';
      PLAYERS.forEach(p => {
        const state = engine.state.players[p];
        if (!state.question || state.question.mode === 'choice' || state.phase === 'feedback') return;
        openHeard(p, state.question);
        question(p, state.question);
      });
    });
  }
  const question = (player: PlayerId, q: BattleQuestion): void => {
    const view = ui.players[player]; view.panel.classList.remove('bt-feedback-hold');
    if (q.mode === 'pic2en') {
      const pic = wordPic(q.word.en);
      view.prompt.textContent = '';
      if (pic) {
        view.prompt.appendChild(h('img', { class: 'bt-pic-img', src: pic, alt: '', draggable: 'false' }));
        view.prompt.className = 'bt-prompt bt-prompt-pic';
      } else {
        view.prompt.textContent = q.word.zh;
        view.prompt.className = `bt-prompt ${questionSize({ ...q, mode: 'zh2en' }, textChoice)}`;
      }
    } else {
      view.prompt.textContent = q.prompt; view.prompt.className = `bt-prompt ${questionSize(q, textChoice)}`;
    }
    replay(view.prompt, 'bt-question-in');
    if (view.speakButton) view.speakButton.classList.toggle('bt-hidden', (q.mode !== 'en2zh' && q.mode !== 'pic2en') || !canSpeak(q.word.en));
    view.feedback.className = 'bt-feedback'; view.feedback.textContent = ''; view.lastTick = -1;
    view.options.forEach((b, i) => {
      b.className = `bt-option ${textChoice ? 'bt-option-choice-text' : textSize(q.options[i])}`;
      (b.querySelector('.bt-option-copy') as HTMLElement).textContent = q.options[i];
      (b.querySelector('.bt-mark') as HTMLElement).textContent = ''; b.style.animationDelay = `${i * 40}ms`; replay(b, 'bt-option-in');
    });
    if (view.speakButton) {
      view.speakButton.textContent = '';
      view.speakButton.appendChild(icon(listening() ? 'replay' : 'speaker'));
      view.speakButton.title = listening() ? '重听英文' : '朗读单词';
      view.speakButton.disabled = listening();
    }
    if (q.mode === 'choice' || !listening()) { lock(player, false); return; }
    view.prompt.className = 'bt-prompt bt-prompt-zh';
    view.prompt.textContent = '等待朗读';
    view.timer.classList.remove('bt-danger');
    view.timerFill.style.width = '100%';
    if (getTimeLimit(params.config, player)) view.timerSeconds.textContent = '—';
    lock(player, true);
    if (params.ai && player === 'p2') {
      view.prompt.textContent = 'AI 作答中';
      openHeard(player, q);
    } else queueWord(player, q);
  };
  const correct = (player: PlayerId, chosen: number, streak: number, tier: HitTier): void => {
    const view = ui.players[player]; view.panel.classList.add('bt-feedback-hold');
    view.options[chosen].classList.add('bt-correct'); (view.options[chosen].querySelector('.bt-mark') as HTMLElement).appendChild(icon('check'));
    ctx.audio.play('correct'); combo(player, streak);
    const text = streak >= 4 ? `${streak} COMBO!` : tier === 3 ? 'TRIPLE!!' : tier === 2 ? 'DOUBLE!' : 'HIT!';
    const call = h('div', { class: `bt-hit-call bt-tier-${tier} bt-from-${player}` }, text); ui.effects.appendChild(call); later(() => call.remove(), 900);
  };
  const wrong = (player: PlayerId, chosen: number, answerIndex: number): void => {
    const view = ui.players[player]; view.panel.classList.add('bt-feedback-hold');
    view.options[chosen].classList.add('bt-wrong');
    view.options[chosen].querySelector('.bt-mark')?.appendChild(icon('cross')); view.options[answerIndex].classList.add('bt-answer');
    (view.options[answerIndex].querySelector('.bt-mark') as HTMLElement).appendChild(icon('check')); replay(view.options[chosen], 'bt-wrong-shake');
    combo(player, 0); feedback(player, '答错！对手回血', 'wrong'); ctx.audio.play('wrong');
  };
  const timeout = (player: PlayerId, answerIndex: number): void => {
    const view = ui.players[player]; view.panel.classList.add('bt-feedback-hold');
    view.options[answerIndex].classList.add('bt-answer'); (view.options[answerIndex].querySelector('.bt-mark') as HTMLElement).appendChild(icon('check'));
    combo(player, 0); feedback(player, '超时！', 'timeout'); ctx.audio.play('timeout');
  };
  const projectile = (from: PlayerId): void => {
    const element = chars[from].element; const count = element === 'ice' ? 3 : 1;
    for (let i = 0; i < count; i += 1) {
      const fx = h('div', { class: `bt-projectile bt-${element} bt-projectile-${from}` }, projectileSvg(element));
      if (count === 3) {
        fx.style.marginTop = `${(i - 1) * 34}px`;
        fx.style.animationDelay = `${i * 35}ms`;
      }
      ui.effects.appendChild(fx); later(() => fx.remove(), 460);
    }
  };
  const hitSequence = { p1: 0, p2: 0 };
  const normalHitMs = 340;
  const heavyHitMs = 720;
  const reactToHit = (player: PlayerId, heavy: boolean, color: string): void => {
    const actor = ui.players[player].actor;
    if (!heavy && actor.classList.contains('bt-super-hit')) return;
    const sequence = ++hitSequence[player];
    actor.classList.remove('bt-hit', 'bt-super-hit');
    actor.style.setProperty('--hit-color', color);
    replay(actor, heavy ? 'bt-super-hit' : 'bt-hit');
    later(() => {
      if (hitSequence[player] === sequence) actor.classList.remove('bt-hit', 'bt-super-hit');
    }, heavy ? heavyHitMs : normalHitMs);
  };
  const impact = (player: PlayerId, amount: number, tier: HitTier, hpAfter: number, isSuper = false, element: ElementKind = 'fire'): void => {
    hp(player, hpAfter);
    const from = player === 'p1' ? 'p2' : 'p1';
    const color = signatureColor(signatures[from]);
    reactToHit(player, isSuper, color);
    if (!isSuper) {
      const spark = h('div', { class: `bt-impact bt-impact-${player} bt-impact-tier-${tier}` }, impactBurstSvg(element));
      ui.effects.appendChild(spark); later(() => spark.remove(), 520);
    }
    const number = h('div', { class: `bt-damage bt-damage-${player} bt-tier-${tier}${isSuper ? ' bt-super-damage' : ''}` }, `-${amount}`);
    if (isSuper) number.style.setProperty('--signature-color', color);
    ui.effects.appendChild(number); later(() => number.remove(), 1050);
    if (tier === 3 || isSuper) replay(ui.root, isSuper ? 'bt-screen-shake-heavy' : 'bt-screen-shake');
    ctx.audio.play(isSuper ? 'superHit' : tier === 3 ? 'hit3' : tier === 2 ? 'hit2' : 'hit1');
  };
  const attack = (from: PlayerId, to: PlayerId, amount: number, tier: HitTier, hpAfter: number): void => {
    const element = chars[from].element;
    replay(ui.players[from].actor, 'bt-attacking'); projectile(from);
    if (hpAfter === 0) koDelay = 250 + normalHitMs;
    later(() => impact(to, amount, tier, hpAfter, false, element), 250); later(() => ui.players[from].actor.classList.remove('bt-attacking'), 430);
  };
  const guard = (player: PlayerId, left: number, hpAfter: number): void => {
    const fx = h('div', { class: `bt-guard-burst bt-guard-${player}` }, h('span', { class: 'display' }, 'GUARD!'));
    ui.effects.appendChild(fx); hp(player, hpAfter, false); shieldCount(player, left, true); ctx.audio.play('guard'); later(() => fx.remove(), 850);
  };
  const heal = (player: PlayerId, amount: number, hpAfter: number): void => {
    const view = ui.players[player]; hp(player, hpAfter, false); replay(view.hpFill, 'bt-hp-heal');
    const fx = h('div', { class: `bt-heal bt-heal-${player}` }, `+${amount}`);
    for (let i = 0; i < 8; i += 1) fx.appendChild(h('i', { style: { left: `${12 + i * 11}%`, animationDelay: `${i * 45}ms` } }));
    ui.effects.appendChild(fx); ctx.audio.play('heal'); later(() => fx.remove(), 1000);
  };
  const superMove = (from: PlayerId, to: PlayerId, amount: number, hpAfter: number): void => {
    const c = chars[from];
    const signature = signatures[from];
    const canvas = h('canvas', { class: `bt-signature bt-signature-${from}`, 'aria-hidden': 'true', dataset: { signature } });
    const cutin = h('div', { class: `bt-super-cutin bt-super-cutin-${from}` },
      h('img', { src: c.portrait, alt: '' }),
      h('div', { class: 'bt-super-copy' }, h('span', null, from.toUpperCase() + ' · ' + c.nameZh), h('strong', null, c.superZh)));
    cutin.style.setProperty('--signature-color', signatureColor(signature));
    ui.effects.appendChild(canvas);
    ui.overlay.appendChild(cutin);
    ui.root.classList.add('bt-super-active');
    ui.players[from].actor.classList.add('bt-casting');
    const paint = animateSignature(canvas, signature);
    painters.add(paint);
    ctx.audio.play('superStart');
    if (hpAfter === 0) koDelay = SUPER_HIT_MS + heavyHitMs;
    later(() => {
      cutin.remove();
      if (!ui.overlay.querySelector('.bt-super-cutin')) ui.root.classList.remove('bt-super-active');
    }, 1020);
    later(() => {
      ui.players[from].actor.classList.remove('bt-casting');
      impact(to, amount, 3, hpAfter, true, c.element);
    }, SUPER_HIT_MS);
    later(() => { painters.delete(paint); canvas.remove(); }, SUPER_END_MS);
  };
  const ko = (winner: PlayerId, loser: PlayerId): void => {
    if (koStarted) return; koStarted = true; ctx.audio.stopBgm(); ctx.audio.play('ko'); lock('p1', true); lock('p2', true);
    ui.players[winner].actor.classList.remove('bt-attacking', 'bt-hit', 'bt-super-hit');
    ui.players[loser].actor.classList.remove('bt-attacking', 'bt-hit', 'bt-super-hit');
    ui.players[winner].actor.classList.add('bt-winner'); ui.players[loser].actor.classList.add('bt-loser');
    later(() => {
      ui.players[winner].actor.classList.add('bt-ko-pose'); ui.players[loser].actor.classList.add('bt-ko-pose');
      const winnerInner = ui.players[winner].actor.firstElementChild as HTMLElement;
      const loserInner = ui.players[loser].actor.firstElementChild as HTMLElement;
      winnerInner.style.transition = 'transform .6s ease-out, filter .6s ease-out';
      winnerInner.style.animation = 'none'; winnerInner.style.transform = 'translateY(-8px) scale(1.035)'; winnerInner.style.filter = 'brightness(1.35)';
      loserInner.style.transition = 'transform .6s cubic-bezier(.45,.05,.8,.45), filter .6s ease, opacity .6s ease';
      loserInner.style.animation = 'none'; loserInner.style.transform = 'translateY(92px) rotate(-70deg)'; loserInner.style.filter = 'brightness(.45)'; loserInner.style.opacity = '.48';
    }, 20);
    ui.overlay.appendChild(h('div', { class: 'bt-ko display' }, 'K.O.'));
    later(() => {
      const summary = engine.summary();
      flushPlaytime(summary.durationMs);
      if (!params.choicePack) recordBattleHistory({ battle: params, summary });
      ctx.go('result', { battle: params, summary });
    }, 2400);
  };
  const event = (e: BattleEvent): void => {
    if (listening() && (e.type === 'correct' || e.type === 'wrong' || e.type === 'timeout')) {
      const view = ui.players[e.player];
      const q = engine.state.players[e.player].question!;
      if (q.mode !== 'choice') {
        speech.remove(q.id);
        view.panel.classList.remove('bt-reading');
        view.prompt.className = 'bt-prompt ' + questionSize(q);
        view.prompt.textContent = q.word.en;
        lock(e.player, true);
        if (view.speakButton) view.speakButton.disabled = true;
      }
    }
    switch (e.type) {
      case 'start': break;
      case 'question': question(e.player, e.question); break;
      case 'correct': correct(e.player, e.chosen, e.combo, e.tier); break;
      case 'wrong': wrong(e.player, e.chosen, e.answerIndex); break;
      case 'timeout': timeout(e.player, e.answerIndex); break;
      case 'attack': attack(e.from, e.to, e.damage, e.tier, e.hpAfter); break;
      case 'guard': guard(e.player, e.shieldsLeft, e.hpAfter); break;
      case 'heal': heal(e.player, e.amount, e.hpAfter); break;
      case 'charge': charge(e.player, e.charge, e.ready); if (e.ready) ctx.audio.play('chargeReady'); break;
      case 'super': charge(e.from, 0, false); superMove(e.from, e.to, e.damage, e.hpAfter); break;
      case 'pause': stopListening(); paused = true; ctx.audio.stopBgm(); break;
      case 'resume': paused = false; resumeListening(); ctx.audio.startBgm(); break;
      case 'ko': { stopListening(); const wait = koDelay; koDelay = 0; if (wait) later(() => ko(e.winner, e.loser), wait); else ko(e.winner, e.loser); break; }
    }
  };
  const events = (list: BattleEvent[]): void => { list.forEach(event); };
  const answer = (player: PlayerId, index: number): void => {
    if (ui.players[player].locked || paused || koStarted || engine.state.status !== 'fighting') return;
    lock(player, true); ctx.audio.play('select'); events(engine.answer(player, index, performance.now()));
  };
  PLAYERS.forEach(player => {
    const view = ui.players[player];
    unbinds.push(onTap(view.skip, () => {
      if (view.locked || paused || engine.state.status !== 'fighting') return;
      const state = engine.state.players[player];
      if (state.phase !== 'answering') return;
      const before = state.hp;
      const result = engine.skip(player, performance.now());
      lock(player, true);
      hp(player, state.hp);
      combo(player, 0);
      feedback(player, `已跳过 · −${before - state.hp}血`, 'wrong');
      view.panel.classList.add('bt-feedback-hold');
      ctx.audio.play('select');
      events(result);
    }));
  });
  const release = (player: PlayerId): void => {
    if (paused || koStarted || engine.state.status !== 'fighting' || !engine.state.players[player].superReady) return;
    events(engine.releaseSuper(player, performance.now()));
  };
  let playtimeFlushed = false;
  const flushPlaytime = (durationMs?: number): void => {
    if (playtimeFlushed) return;
    playtimeFlushed = true;
    const ms = durationMs !== undefined ? durationMs : engine.summary().durationMs;
    if (ms > 0) recordPlaytime(ms);
  };
  const clearModal = (): void => { const modal = ui.root.querySelector('.bt-pause-mask'); if (modal) modal.remove(); };
  const resume = (): void => { if (paused && !speechError) { clearModal(); events(engine.resume(performance.now())); } };
  const pause = (): void => {
    if (engine.state.status !== 'fighting' || paused || koStarted) return; events(engine.pause(performance.now()));
    const goOn = h('button', { class: 'btn btn-primary', type: 'button' }, '继续');
    const again = h('button', { class: 'btn btn-ghost', type: 'button' }, '重新开始');
    const home = h('button', { class: 'btn btn-ghost', type: 'button' }, '返回主页');
    const mask = h('div', { class: 'modal-mask bt-pause-mask' }, h('div', { class: 'modal bt-pause-modal' }, h('div', { class: 'bt-pause-kicker display' }, 'BATTLE PAUSED'), h('h2', null, '对战暂停'), h('p', null, '喘口气，准备好就继续。'), h('div', { class: 'actions' }, goOn, again, home)));
    ui.root.appendChild(mask); unbinds.push(onTap(goOn, resume)); unbinds.push(onTap(again, () => { flushPlaytime(); ctx.go('battle', params); })); unbinds.push(onTap(home, () => { flushPlaytime(); ctx.go('home'); }));
  };
  const aiEnabled = Boolean(params.ai);
  const aiPlayer = params.ai ? createAiPlayer(params.ai) : null;

  PLAYERS.forEach((p) => {
    if (!(aiEnabled && p === 'p2')) {
      ui.players[p].options.forEach((b, i) => unbinds.push(onTap(b, () => answer(p, i))));
      unbinds.push(onTap(ui.players[p].superButton, () => release(p)));
    }
    const spk = ui.players[p].speakButton;
    if (spk) {
      unbinds.push(onTap(spk, () => {
        const q = engine.state.players[p].question;
        if (!q || q.mode === 'choice' || paused) return;
        if (listening()) {
          if (engine.state.status === 'fighting' && engine.state.players[p].phase === 'answering') queueWord(p, q, true);
          return;
        }
        if (q.mode === 'en2zh' || q.mode === 'pic2en') speakEnglish(q.word.en, ctx.settings.muted);
      }));
    }
  });
  unbinds.push(onTap(ui.pauseButton, pause));
  const keydown = (e: KeyboardEvent): void => {
    if (e.repeat) return; const key = e.key.toLowerCase();
    if (key === ' ' || key === 'escape') { e.preventDefault(); if (paused) resume(); else pause(); return; }
    const i1 = ['a', 's', 'd', 'f'].indexOf(key); const i2 = ['j', 'k', 'l', ';'].indexOf(key);
    if (i1 >= 0) answer('p1', i1);
    else if (!aiEnabled && i2 >= 0) answer('p2', i2);
    else if (key === 'w') release('p1');
    else if (!aiEnabled && key === 'p') release('p2');
  };
  window.addEventListener('keydown', keydown);
  const updateTimer = (now: number): void => {
    if (paused) return;
    PLAYERS.forEach((p) => {
      const limit = getTimeLimit(params.config, p);
      if (limit === 0) return;
      const state = engine.state.players[p]; const view = ui.players[p]; if (!state.question || state.phase !== 'answering') return;
      const total = limit * 1000; const remain = Math.max(0, total - (now - state.questionStartedAt)); const secs = Math.max(0, Math.ceil(remain / 1000));
      view.timerSeconds.textContent = String(secs); view.timerFill.style.width = `${Math.max(0, Math.min(100, remain / total * 100))}%`;
      view.timer.classList.toggle('bt-danger', remain <= 3000);
      if (remain <= 3000 && secs > 0 && secs !== view.lastTick) { view.lastTick = secs; replay(view.timerSeconds, 'bt-tick'); ctx.audio.play('tick'); }
    });
  };
  const frame = (now: number): void => {
    if (disposed) return;
    events(engine.update(now));
    if (aiPlayer && !paused && !koStarted) {
      const act = aiPlayer.step(engine.state, now);
      if (act) {
        if (act.type === 'super') release('p2');
        else answer('p2', act.index);
      }
    }
    painters.forEach(paint => paint(now));
    updateTimer(now);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  const countdown = h('div', { class: 'bt-countdown display' }); ui.overlay.appendChild(countdown); ui.root.classList.add('bt-opening');
  const showCount = (text: string, sound: 'countdown' | 'fight'): void => { countdown.textContent = text; countdown.className = `bt-countdown display${text === 'FIGHT!' ? ' bt-fight' : ''}`; replay(countdown, 'bt-count-pop'); ctx.audio.play(sound); };
  later(() => showCount('3', 'countdown'), 1200); later(() => showCount('2', 'countdown'), 1900); later(() => showCount('1', 'countdown'), 2600); later(() => showCount('FIGHT!', 'fight'), 3300);
  later(() => { countdown.remove(); ui.root.classList.remove('bt-opening'); ctx.audio.startBgm(); events(engine.start(performance.now())); }, 3900);

  const auto = /(^|&)demo=auto(?:&|$)/.test(location.hash.split('?')[1] || '');
  if (auto) {
    let turn = 0;
    const step = (): void => {
      if (disposed || koStarted) return;
      if (!paused && engine.state.status === 'fighting') PLAYERS.forEach((p) => {
        const state = engine.state.players[p];
        if (state.superReady) release(p);
        else if (state.phase === 'answering' && state.question && !ui.players[p].locked) {
          const index = p === 'p2' && turn % 4 === 2 ? (state.question.answerIndex + 1) % 4 : state.question.answerIndex; answer(p, index);
        }
      });
      turn += 1; later(step, 140);
    };
    later(step, 4050);
  }
  // 宣传片用（从 #home?demo=show 进来）：模拟两个真人的节奏——1.3～2.9 秒答一题，基础正确率约 78%，
  // 血量落后 300 以上的一方手感变好、领先 500 以上的一方容易失误，让比分咬住；大招满了 0.7～1.1 秒后放
  const show = /(^|&)demo=show(?:&|$)/.test(location.hash.split('?')[1] || '');
  if (show) {
    const seedMatch = /(?:^|&)seed=(\d+)/.exec(location.hash.split('?')[1] || '');
    const rnd = mulberry32(seedMatch ? Number(seedMatch[1]) : 20261202);
    const span: Record<PlayerId, [number, number]> = { p1: [1300, 2800], p2: [1350, 2900] };
    const hitRate = (p: PlayerId): number => {
      const gap = engine.state.players[p === 'p1' ? 'p2' : 'p1'].hp - engine.state.players[p].hp;
      return 0.78 + (gap > 300 ? 0.14 : 0) - (gap < -500 ? 0.18 : 0);
    };
    const plan: Record<PlayerId, { qid: number; at: number }> = { p1: { qid: -1, at: 0 }, p2: { qid: -1, at: 0 } };
    const superAt: Record<PlayerId, number> = { p1: 0, p2: 0 };
    const tick = (): void => {
      if (disposed || koStarted) return;
      const now = performance.now();
      if (!paused && engine.state.status === 'fighting') PLAYERS.forEach((p) => {
        const st = engine.state.players[p];
        if (st.superReady) {
          if (!superAt[p]) superAt[p] = now + 700 + rnd() * 400;
          else if (now >= superAt[p]) { superAt[p] = 0; release(p); }
          return;
        }
        if (st.phase !== 'answering' || !st.question || ui.players[p].locked) return;
        if (plan[p].qid !== st.question.id) { plan[p] = { qid: st.question.id, at: now + span[p][0] + rnd() * (span[p][1] - span[p][0]) }; return; }
        if (now < plan[p].at) return;
        const q = st.question;
        answer(p, rnd() < hitRate(p) ? q.answerIndex : (q.answerIndex + 1 + Math.floor(rnd() * 3)) % 4);
      });
      later(tick, 50);
    };
    later(tick, 3950);
  }
  hp('p1', engine.state.players.p1.hp, false); hp('p2', engine.state.players.p2.hp, false);
  charge('p1', engine.state.players.p1.charge, engine.state.players.p1.superReady); charge('p2', engine.state.players.p2.charge, engine.state.players.p2.superReady);
  return () => {
    disposed = true; stopListening(); stopSpeaking(); cancelAnimationFrame(raf); timers.forEach((id) => window.clearTimeout(id)); timers.clear();
    unbinds.forEach((fn) => fn()); window.removeEventListener('keydown', keydown); ctx.audio.stopBgm();
  };
};
