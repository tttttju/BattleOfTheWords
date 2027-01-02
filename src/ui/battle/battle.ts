import { available, progress } from '../../core/progression/guardians';
import { preload as preloadCharVoice, sameVoiceFamily, speak as speakCharVoice, stopAll as stopCharVoice } from '../../audio/char-voice';
import { showUnlockBanner } from '../modals/unlock-modals';
import { awakened, bossArt, landscape, scatter, simpleFx } from '../common/legend';
import { mountAmbientCanvas } from '../common/ambient-canvas';
import { portraitStyle } from '../common/portrait';
import { createBattleFxCanvas, type BattleFxCanvas } from './battle-fx-canvas';
import { bossPhase } from '../../core/battle/awakening';
import { costume, party } from '../common/festival';
import { fusionMove, WORLDS } from '../../core/progression/festival';
import { FUSION_COST } from '../../core/battle/coop';
import { BLESSING_BY_ID, BOSS_TRAITS, hasBlessing } from '../../core/modes/spark-run';
import { petEliminateCharges } from '../../core/modes/spark-run-pets';
import { appearanceLevel, collectionSettlement, profileKey } from '../../core/progression/collection';
import { getUnlockProfile, settleUnlocks } from '../../core/progression/unlocks';
import { FUN_SHOTS, HIT_EFFECTS, TITLES } from '../../data/unlock-catalog';
import { awakening } from '../../core/battle/awakening';
import { GUARD_HP, GUARD_MS } from '../../core/battle/heroes';
import { guideFor } from '../../core/guide/guide';
import { guideButton } from '../common/guide';
import { stageView } from '../../core/modes/forest';
import chestArt from '../../assets/coop/starlight-chest.webp';
import { actionCounts, finishTrial } from '../../core/modes/trial';
import dragonArt from '../../assets/coop/cloud-dragon.webp';
import { DRAGON_SOLO_STAGES, DRAGON_STAGES, dragonTask } from '../../core/battle/dragon';
import { trait } from '../../core/battle/heroes';
import { isStarDuel, moveName } from './star-duel';
import { animateSignature, signatureColor, signatureFor, SUPER_END_MS, SUPER_HIT_MS } from './signature-effects';
import { createClockFace, createClockPrompt } from '../common/clock-face';
import { renderChoiceVisual } from '../common/choice-visual';
import { clockAriaLabel } from '../../core/questions/clock';
import { icon, impactBurstSvg, projectileSvg, type ElementKind } from '../common/icons';
import { ListeningQueue } from '../../audio/listening';
import type { MountFn } from '../../app';
import { getShortcutLabels, normalizeShortcuts, resolveShortcut, type ShortcutLabelMap } from '../../core/platform/shortcuts';
import { canSpeak, canSpeakChinese, speakChinese, speakEnglish, stopSpeaking } from '../../audio/speech';
import { createAiPlayer, createCoopAiPlayer, shouldOfferCoopAiTakeover } from '../../core/battle/ai';
import { autoSuperEnabled, createBattle, createChoiceBattle, SKIP_COST, getTimeLimit } from '../../core/battle/engine';
import { shouldAutoReadPrompt } from '../../core/battle/pacing';
import { COOP_ENERGY_CELLS, COOP_RAGE_MAX, COOP_SMASH_HITS, CoopEngine, coopComboHintVisible, coopProgressLabel, coopSmashReady, createCoopBattle, createCoopChoiceBattle, normalizeCoopTargetHits } from '../../core/battle/coop';
import type { CoopEvent, CoopPlayerState } from '../../core/battle/coop';
import { CoopFxScheduler } from '../../core/battle/coop-fx';
import { recordBattleHistory } from '../../core/analytics/history';
import { requestPersist } from '../../core/platform/backup';
import { track } from '../../core/analytics/metrics';
import { choiceKey, isDue, loadMastery, MasterySession, wordKey } from '../../core/learning/mastery';
import { formatLiveRemaining, getPlaytimeStatus, recordPlaytime } from '../../core/learning/playtime';
import { openRestLockModal } from '../modals/playtime-modal';
import { matchModeFor, MatchRecorder, packIdFor, type AnswerContext, type MatchEndReason, type RecorderActions } from '../../core/analytics/match-log';
import { recordDailyGame } from '../../core/learning/daily-summary';
import { isBattlePackGraduated, tierForBattleQuestion } from '../../core/learning/tier';
import { mulberry32 } from '../../core/rng';
import { loadLists } from '../../core/platform/storage';
import { CHOICE_DIFFICULTY_LABELS, DEFAULT_CONFIG, SUBJECT_LABELS, type BattleConfig, type BattleSummary, type CoopSummary, type BattleEvent, type BattleParams, type BattleQuestion, type ChoiceQuestion, type HitTier, type PlayerId, type Question, type WordEntry } from '../../core/types';
import { characterFor, type CharacterDef } from '../../characters';
import { createStage, STAGE_HEAVY_HIT_MS, STAGE_HIT_MS, type StageRenderer } from './stage';
import { buildBattleSelectors, choiceSelectables, wordSelectables } from '../common/review';
import { wordPic } from '../../data/word-pics';
import demonIdleArt from '../../assets/coop/demon-idle.webp';
import demonHitArt from '../../assets/coop/demon-hit.webp';
import demonDownArt from '../../assets/coop/demon-down.webp';
import { h, onTap } from '../common/dom';
import { backButton } from '../common/back-button';

const PLAYERS: PlayerId[] = ['p1', 'p2'];
const DEMO_WORDS: WordEntry[] = [
  { en: 'always', zh: '总是' }, { en: 'sometimes', zh: '有时' }, { en: 'never', zh: '从不' }, { en: 'often', zh: '常常' },
  { en: 'homework', zh: '家庭作业' }, { en: 'weekday', zh: '工作日' }, { en: 'practice', zh: '练习' }, { en: 'together', zh: '一起' },
];

interface PlayerUi {
  id: PlayerId; skip: HTMLButtonElement; panel: HTMLElement; prompt: HTMLElement; clockSlot: HTMLElement; speakButton: HTMLButtonElement | null; options: HTMLButtonElement[];
  timer: HTMLElement; timerSeconds: HTMLElement; timerFill: HTMLElement;
  combo: HTMLElement; hpFill: HTMLElement; hpTrail: HTMLElement; hpText: HTMLElement;
  shields: HTMLElement; charge: HTMLElement;
  progress: HTMLElement; comboHint: HTMLElement | null;
  superButton: HTMLButtonElement; rageText: HTMLElement | null; boostButton: HTMLButtonElement | null; eyeButton: HTMLButtonElement | null; feedback: HTMLElement; locked: boolean; lastTick: number;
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
  if (q.mode === 'choice') {
    if (textChoice) return 'bt-prompt-choice-text';
    return q.prompt.length > 12 ? 'bt-prompt-choice bt-prompt-choice-sm' : 'bt-prompt-choice';
  }
  if (q.mode === 'pic2en') return 'bt-prompt-pic';
  if (q.mode === 'en2zh') return q.prompt.length > 22 ? 'bt-prompt-xs' : q.prompt.length > 14 ? 'bt-prompt-sm' : 'bt-prompt-en';
  return q.prompt.length > 14 ? 'bt-prompt-xs' : q.prompt.length > 9 ? 'bt-prompt-sm' : 'bt-prompt-zh';
}
function textSize(text: string): string { return text.length > 18 ? 'bt-option-xs' : text.length > 11 ? 'bt-option-sm' : ''; }

function healthHud(player: PlayerId, char: CharacterDef, params: BattleParams) {
  const fill = h('div', { class: 'bt-hp-fill' });
  const trail = h('div', { class: 'bt-hp-trail' });
  const hpText = h('span', { class: 'bt-hp-text' }, `${params.config.maxHp} / ${params.config.maxHp}`);
  const health = h('div', { class: 'bt-health' }, trail, fill, hpText);
  const avatar = h(
    'div',
    { class: 'bt-hud-avatar', 'aria-hidden': 'true' },
    h('img', { src: char.portrait, style: portraitStyle(char.id), alt: '', draggable: 'false' }),
  );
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
  const hud = h('div', { class: `bt-hud bt-hud-${player}` }, avatar, h('div', { class: 'bt-player-tag display' }, player.toUpperCase()), health, h('div', { class: 'bt-hud-meta' }, identity, resources, combo));
  return { hud, fill, trail, hpText, combo, shields, charge };
}

/** 合作局侧栏：血量、击数进度与能量（答对攒能量，双方各 1 枚自动合击）。 */
function coopHud(player: PlayerId, char: CharacterDef, params: BattleParams) {
  const avatar = h(
    'div',
    { class: 'bt-hud-avatar', 'aria-hidden': 'true' },
    h('img', { src: char.portrait, style: portraitStyle(char.id), alt: '', draggable: 'false' }),
  );
  const identity = h('div', { class: 'bt-identity' },
    h('strong', { class: 'bt-char-zh' }, char.nameZh),
    h('div', { class: 'bt-char-copy' }, h('span', { class: 'bt-char-en display' }, char.nameEn), h('small', null, params.names[player] || (player === 'p1' ? '玩家一' : '玩家二'))),
  );
  const charge = h('div', { class: 'bt-charge bt-coop-energy' });
  for (let i = 0; i < COOP_ENERGY_CELLS; i += 1) charge.appendChild(h('i', { class: 'bt-charge-cell' }));
  const progress = h('span', { class: 'bt-coop-progress display' }, '第 1 题');
  const fill = h('div', { class: 'bt-hp-fill' });
  const trail = h('div', { class: 'bt-hp-trail' });
  const maxHp = params.config.maxHp;
  const hpText = h('span', { class: 'bt-hp-text display' }, `${maxHp} / ${maxHp}`);
  const health = h('div', { class: 'bt-health bt-coop-health' },
    trail, fill, hpText,
  );
  const shields = h('div', { class: 'bt-shields' });
  for (let i = 0; i < params.config.shields; i += 1) shields.appendChild(h('i', { class: 'bt-shield' }, icon('shield', 24)));
  const combo = h('div', { class: 'bt-combo display' }, 'COMBO ×0');
  const resources = h('div', { class: 'bt-resources' },
    h('span', { class: 'bt-resource-label' }, '护盾'), shields,
    h('span', { class: 'bt-resource-label bt-charge-label' }, '能量'), charge, progress);
  const hud = h('div', { class: `bt-hud bt-hud-${player}` }, avatar, h('div', { class: 'bt-player-tag display' }, player.toUpperCase()), health, h('div', { class: 'bt-hud-meta' }, identity, resources, combo));
  return { hud, combo, charge, progress, fill, trail, hpText, shields };
}

function makePanel(player: PlayerId, char: CharacterDef, params: BattleParams, isCoop: boolean, labels: ShortcutLabelMap) {
  const limit = getTimeLimit(params.config, player);
  const secs = h('strong', { class: 'bt-timer-seconds' }, String(limit));
  const timerFill = h('i', { class: 'bt-timer-fill' });
  const timer = h('div', { class: `bt-timer${limit === 0 ? ' bt-hidden' : ''}` }, secs, h('div', { class: 'bt-timer-track' }, timerFill));
  const isAiP2 = player === 'p2' && Boolean(params.ai);
  const label = h('div', { class: 'bt-panel-player' }, h('span', { class: 'bt-panel-badge display' }, isAiP2 ? 'AI' : player.toUpperCase()), h('strong', null, params.names[player] || char.nameZh));
  const speakButton = !isAiP2
    ? (h('button', { class: 'bt-speak-btn bt-hidden', type: 'button', title: params.choicePack ? '朗读题目' : '朗读单词', 'aria-keyshortcuts': labels.speak },
      h('span', { class: 'bt-speak-icon' }, icon('speaker')),
      h('em', { class: 'bt-speak-key display' }, labels.speak)) as HTMLButtonElement)
    : null;
  const prompt = h('div', { class: 'bt-prompt bt-prompt-ready' }, '准备迎战');
  const clockSlot = h('div', { class: 'bt-clock-slot', hidden: true });
  const options: HTMLButtonElement[] = [];
  const grid = h('div', { class: 'bt-options' });
  for (let i = 0; i < 4; i += 1) {
    const button = h('button', {
      class: 'bt-option', type: 'button', disabled: true,
      'aria-keyshortcuts': isAiP2 ? undefined : labels.answers[i],
    }, isAiP2 ? null : h('span', { class: 'bt-key' }, labels.answers[i]), h('span', { class: 'bt-option-copy' }, '—'), h('span', { class: 'bt-mark' }));
    options.push(button); grid.appendChild(button);
  }
  const feedback = h('div', { class: 'bt-feedback' });
  const skipLabel = (forestStage(params)?.kind === 'chest' || params.config.sparkRun?.nodeKind === 'chest') ? '跳过' : isCoop ? '跳过 · 挨打' : `跳过 −${SKIP_COST}血`;
  const skip = h('button', { class: 'bt-skip', type: 'button', disabled: true, 'aria-keyshortcuts': isAiP2 ? undefined : labels.skip },
    skipLabel, isAiP2 ? null : h('em', { class: 'bt-skip-key display' }, labels.skip));
  // 星火奇遇专属：灵感之眼 / 墨墨兔「划掉错项」按钮（热区 ≥90×90px 样式由 spark-run.css 保证）
  const eyeButton = params.config.sparkRun && !isAiP2
    ? (h('button', { class: 'bt-spark-eye', type: 'button', hidden: true, disabled: true, title: '划掉 1 个错误选项' }, '去错 ×0') as HTMLButtonElement)
    : null;
  // 合作局：队友已攒能量时，在答题区提示「答对就能联手」（单人闯关不显示）
  const comboHint = isCoop && !params.config.solo
    ? (h('span', { class: 'bt-coop-combo-hint cn-strong', hidden: true }, '答对就能联手') as HTMLElement)
    : null;
  const panel = h('section', { class: `bt-question-panel panel bt-panel-${player}${isAiP2 ? ' bt-panel-ai' : ''}` },
    h('i', { class: 'bt-desk-corner tl', 'aria-hidden': 'true' }),
    h('i', { class: 'bt-desk-corner tr', 'aria-hidden': 'true' }),
    h('i', { class: 'bt-desk-corner bl', 'aria-hidden': 'true' }),
    h('i', { class: 'bt-desk-corner br', 'aria-hidden': 'true' }),
    h('div', { class: 'bt-panel-glow' }), h('div', { class: 'bt-panel-head' }, label, speakButton, eyeButton, isAiP2 ? null : skip, timer),
    prompt, clockSlot, params.config.forest === undefined ? comboHint : null, grid, feedback,
    params.config.forest !== undefined ? comboHint : null);
  const superKey = labels.super;
  // 合作局复用这颗圆钮做主动攻击「重击」：未满时暗淡显示战意进度，攒满亮起。
  const rageText = isCoop ? h('small', null, `蓄力 0/${COOP_RAGE_MAX}`) : null;
  const superButton = h(
    'button',
    { class: `bt-super-button bt-super-${player}${isCoop ? ' bt-coop-smash' : ''}${isAiP2 ? ' bt-passive' : ''}`, type: 'button', disabled: true, 'aria-keyshortcuts': isAiP2 ? undefined : superKey },
    h('span', { class: 'bt-super-ring', 'aria-hidden': 'true' }),
    h('span', { class: 'bt-super-main' }, icon('bolt', 28), isCoop ? '重击' : '大招'),
    rageText || h('small', null, moveName(params, char)),
    !isAiP2 ? h('em', { class: 'bt-super-key display' }, superKey) : null,
  );
  // 进阶规则：满气时多一个「强化」按钮，把珠子换成接下来几次答对的额外伤害。
  const boostKey = labels.boost;
  const boostMain = h('span', { class: 'bt-boost-main' }, '强化');
  const boostButton = h(
    'button',
    { class: `bt-boost-button bt-boost-${player}`, type: 'button', disabled: true, hidden: true, 'aria-keyshortcuts': isAiP2 ? undefined : boostKey },
    boostMain,
    !isAiP2 ? h('em', { class: 'bt-super-key display' }, boostKey) : null,
  ) as HTMLButtonElement;
  const guardButton = h('button', {
    class: 'bt-boost-button bt-ward bt-ward-' + player, type: 'button', hidden: true, 'aria-keyshortcuts': isAiP2 ? undefined : labels.ward,
  }, '守护', !isAiP2 ? h('em', { class: 'bt-super-key display' }, labels.ward) : null);
  const status = h('div', { class: 'bt-talent bt-talent-' + player });
  return { guardButton, status, panel, skip, prompt, clockSlot, speakButton, eyeButton, options, timer, secs, timerFill, feedback, comboHint, superButton, rageText, boostButton };
}

function forestStage(params: BattleParams) {
  return params.config.forest === undefined ? undefined : stageView(params.config.forest, Boolean(params.config.solo));
}

function buildUi(root: HTMLElement, params: BattleParams, isCoop: boolean, battleStage: StageRenderer, chars: Record<PlayerId, CharacterDef>, shortcutLabels: Record<PlayerId, ShortcutLabelMap>) {
  root.className = 'screen screen-battle bt-root';
  const stage = forestStage(params);
  const sr = params.config.sparkRun;
  const srWorld = sr && sr.nodeKind === 'boss' ? WORLDS[sr.bossIndex] : undefined;
  const isSolo = Boolean(params.config.solo);
  if (isSolo) root.classList.add('bt-solo');
  if (stage?.world || srWorld) {
    root.classList.add('ft-world');
    root.style.setProperty('--realm', (stage?.world || srWorld)!.color);
  }
  const model = stage
    ? bossArt(params.config.forest!, stage.world)
    : sr
      ? (sr.nodeKind === 'boss' ? bossArt(0, srWorld) : sr.nodeKind === 'camp' ? bossArt(2) : sr.nodeKind === 'guard' ? bossArt(0) : undefined)
      : undefined;
  const art = model ?? ((stage?.kind === 'chest' || sr?.nodeKind === 'chest') ? chestArt : params.config.dragon ? dragonArt : undefined);
  if (stage || params.config.dragon || sr) root.classList.add('bt-adventure');
  if (sr) root.classList.add('bt-spark-run');
  if (params.config.dragon) root.classList.add('bt-dragon');
  if (params.config.heroes) root.classList.add('bt-advanced');
  if (isStarDuel(params)) root.classList.add('bt-star');
  const autoSuper = !isCoop && autoSuperEnabled(params.config);
  root.style.setProperty('--p1', chars.p1.color); root.style.setProperty('--p1-glow', chars.p1.glow);
  root.style.setProperty('--p2', chars.p2.color); root.style.setProperty('--p2-glow', chars.p2.glow);
  const background = h('div', { class: 'bt-background' });
  const arena = h('div', { class: 'bt-arena' });
  if (stage) landscape(arena, stage.world);
  else if (sr) landscape(arena, srWorld);
  const effects = h('div', { class: 'bt-effects' });
  const overlay = h('div', { class: 'bt-overlay' });
  const tableLip = h('div', { class: 'bt-table-lip', 'aria-hidden': 'true' });
  const stopAmbient = mountAmbientCanvas(arena, {
    width: 1920,
    height: 610,
    count: 30,
    leftColor: chars.p1.glow,
    rightColor: chars.p2.glow,
    mode: 'battle',
  });
  const battleFx: BattleFxCanvas = createBattleFxCanvas(effects);
  arena.appendChild(h('div', { class: 'bt-floor-glow bt-floor-p1' })); arena.appendChild(h('div', { class: 'bt-floor-glow bt-floor-p2' }));
  battleStage.mount(arena, effects); arena.appendChild(effects);
  const h1 = isCoop ? coopHud('p1', chars.p1, params) : healthHud('p1', chars.p1, params);
  const h2 = isCoop ? coopHud('p2', chars.p2, params) : healthHud('p2', chars.p2, params);
  const pauseButton = h('button', { class: 'icon-btn bt-pause', type: 'button', title: '暂停' }, icon('pause'));
  const modeLabel = (isCoop ? (isSolo ? '单人 · ' : '合作 · ') : '') + (params.choicePack
    ? SUBJECT_LABELS[params.choicePack.subject] + ' · ' + (params.choiceDifficulty ? CHOICE_DIFFICULTY_LABELS[params.choiceDifficulty] : '四选一')
    : modeText(params.config));
  const targetHits = normalizeCoopTargetHits(params.coopTargetHits);
  let coopCount: HTMLElement | null = null;
  let coopCountNum: HTMLElement | null = null;
  let coopCountTotal: HTMLElement | null = null;
  let coopDemon: HTMLElement | null = null;
  const centerBadge = isCoop
    ? (coopCount = h(
        'div',
        { class: 'bt-coop-count display', 'aria-live': 'polite' },
        '命中 ',
        (coopCountNum = h('strong', null, '0')),
        ' / ',
        (coopCountTotal = h('span', null, String(targetHits))),
      ))
    : h('div', { class: 'bt-vs' }, h('span', { class: 'display' }, 'VS'));
  const stageLabel = h('div', { class: 'bt-stage-label' });
  if (params.config.dragon) root.appendChild(stageLabel);
  const modeBadge = h('div', { class: 'bt-mode' }, modeLabel);
  const playtimeBadge = h('div', { class: 'bt-playtime', hidden: 'true' });
  const center = h('div', { class: `bt-center-hud${isCoop ? ' bt-coop-center' : ''}` }, centerBadge, modeBadge, pauseButton, playtimeBadge);
  if (isCoop) {
    coopDemon = h('div', { class: 'bt-coop-demon', 'aria-hidden': 'true' },
      h('div', { class: 'bt-coop-demon-stage' },
        h('img', { class: 'bt-coop-demon-img bt-coop-demon-idle', src: art ?? demonIdleArt, alt: '', draggable: 'false' }),
        h('img', { class: 'bt-coop-demon-img bt-coop-demon-hitimg', src: art ?? demonHitArt, alt: '', draggable: 'false' }),
        h('img', { class: 'bt-coop-demon-img bt-coop-demon-down', src: art ?? demonDownArt, alt: '', draggable: 'false' }),
      ),
      h('div', { class: 'bt-coop-demon-light' }),
    );
    if (model) coopDemon.classList.add('lg-chief');
    else if (art) coopDemon.classList.add('bt-coop-figurine');
    arena.appendChild(coopDemon);
  }
  const p1 = makePanel('p1', chars.p1, params, isCoop, shortcutLabels.p1); const p2 = makePanel('p2', chars.p2, params, isCoop, shortcutLabels.p2);
  const footer = h('div', { class: 'bt-rule' }, sr
    ? [
        `星火奇遇 · 第 ${sr.stage}/3 关`,
        sr.nodeKind === 'boss' && BOSS_TRAITS[sr.bossIndex]
          ? `${BOSS_TRAITS[sr.bossIndex].bossName}【${BOSS_TRAITS[sr.bossIndex].traitName}】${BOSS_TRAITS[sr.bossIndex].hint}`
          : sr.nodeKind === 'chest'
            ? '黄金宝箱怪 · 不会还手，限时答对赢取额外星火宝箱！'
            : sr.nodeKind === 'camp'
              ? '星灵营地 · 过关全员回满血，还能把 1 张祝福升成金色！'
              : '星火前哨 · 过关立刻三选一领星火祝福！',
        sr.blessings.length ? '祝福：' + sr.blessings.map(b => `${BLESSING_BY_ID[b.id]?.name || b.id}${b.tier === 2 ? '·金' : ''}`).join(' / ') : '',
      ].filter(Boolean).join('　·　')
    : stage ? stage.name + '　·　' + stage.goal + '　★ ' + stage.challenge : params.config.dragon
    ? '亮星 → 破盾 → 蓄力 → 合击　·　先完成就能支援队友，答对回血并拦住巨龙'
    : params.config.heroes ? `能量满三选一　·　大招立即出招　·　强化 ${params.config.boostQuestions} 题攻击变强　·　守护 ${GUARD_MS/1000} 秒挡 ${GUARD_HP} 伤`
    : isCoop
    ? `目标 ${targetHits} 下 · 答对打 1 下 · 联手再打 1 下 · 连对 ${COOP_RAGE_MAX} 题可重击打 ${COOP_SMASH_HITS} 下 · 答错被反击 · 重击打断偷袭`
    : [
        `连对伤害 ${params.config.damageLadder.join(' → ')}`,
        `答错给对方回血 ${params.config.wrongHeal}`,
        `答对 ${params.config.superCharge} 题自动放大招`,
        (params.config.victimChargeEvery ?? 0) > 0 ? `被打 ${params.config.victimChargeEvery} 次也加 1 格能量` : '',
        (params.config.redHpRatio ?? 0) > 0 ? `血少大招 ${params.config.redSuperDamage ?? 400}` : '',
      ].filter(Boolean).join(' · '));
  root.appendChild(background); root.appendChild(h('div', { class: 'bt-vignette' })); root.appendChild(arena); root.appendChild(tableLip);
  root.appendChild(h1.hud); root.appendChild(h2.hud); root.appendChild(center);
  if (sr && sr.blessings.length) {
    const strip = h('div', { class: 'bt-spark-strip', 'aria-label': '本轮已激活祝福' },
      ...sr.blessings.map(b => {
        const def = BLESSING_BY_ID[b.id];
        return h('span', { class: `bt-spark-chip${b.tier === 2 ? ' is-gold' : ''}` },
          def ? def.name : b.id, b.tier === 2 ? ' · 金' : '');
      }),
      sr.resonance ? h('span', { class: 'bt-spark-chip is-res' }, '✨ 组合加成') : null,
    );
    root.appendChild(strip);
  }
  root.appendChild(p1.panel); root.appendChild(p2.panel);
  if (!autoSuper) { root.appendChild(p1.superButton); root.appendChild(p2.superButton); }
  if (!isCoop && params.config.heroes) { root.appendChild(p1.boostButton); root.appendChild(p2.boostButton); }
  if (params.config.heroes) {
    root.appendChild(p1.guardButton);
    if (!params.ai) root.appendChild(p2.guardButton);
    root.appendChild(p1.status);
    root.appendChild(p2.status);
  }
  root.appendChild(footer); root.appendChild(overlay);
  const makePlayer = (
    id: PlayerId,
    panel: ReturnType<typeof makePanel>,
    hud: ReturnType<typeof healthHud> | ReturnType<typeof coopHud>,
  ): PlayerUi => ({
    id, skip: panel.skip, panel: panel.panel, prompt: panel.prompt, clockSlot: panel.clockSlot, speakButton: panel.speakButton, options: panel.options, timer: panel.timer, timerSeconds: panel.secs, timerFill: panel.timerFill,
    combo: hud.combo, hpFill: hud.fill, hpTrail: hud.trail, hpText: hud.hpText, shields: hud.shields, charge: hud.charge,
    progress: (hud as ReturnType<typeof coopHud>).progress, comboHint: (panel as ReturnType<typeof makePanel>).comboHint,
    superButton: panel.superButton, rageText: panel.rageText, boostButton: isCoop ? null : panel.boostButton, eyeButton: panel.eyeButton, feedback: panel.feedback, locked: true, lastTick: -1,
  });
  return { root, stageLabel, skills: { p1, p2 }, modeBadge, modeLabel, playtimeBadge, arena, effects, overlay, pauseButton, coopCount, coopCountNum, coopCountTotal, coopDemon, stopAmbient, battleFx, players: { p1: makePlayer('p1', p1, h1), p2: makePlayer('p2', p2, h2) } as Record<PlayerId, PlayerUi> };
}

export const mountBattle: MountFn = (root, ctx, incoming: BattleParams | undefined) => {
  const params = incoming && (incoming.choicePack || incoming.words?.length >= 4) ? incoming : getDemoParams();
  // 「再来一局」会展开上一局的参数对象；本局进度在开局时清掉，结束时重新写入。
  delete params.progress;
  let replaced = false;
  for (const side of PLAYERS) {
    if (!available(params.chars[side], getUnlockProfile(profileKey(params, side)).glory.total)) {
      params.chars = { ...params.chars, [side]: side === 'p1' ? 'blaze' : 'frost' };
      replaced = true;
    }
  }
  if (params.config.dragon) {
    params.config = { ...params.config, dragonHarmony: params.chars.p1 === 'chime' || params.chars.p2 === 'chime' };
  }
  if (params.config.heroes) params.config = { ...params.config, heroes: { ...params.chars } };
  const actions = actionCounts();
  const recorder = new MatchRecorder(params);
  const settle = collectionSettlement(params);
  const metricMode = matchModeFor(params);
  const metricSubject = params.choicePack ? params.choicePack.subject : 'english';
  const metricPid = recorder.playerRefs[0].pid;
  let metricEnded = false;
  // M01 机制观测：仅记录跳过、护盾/红血翻盘、合作倒地旁观时长，不改变任何战斗规则。
  const obs = {
    skips: 0,
    skipStreak: { p1: 0, p2: 0 } as Record<PlayerId, number>,
    maxSkipStreak: 0,
    clutch: { p1: false, p2: false } as Record<PlayerId, boolean>,
    firstDownElapsedMs: null as number | null,
  };
  const metricPack = packIdFor(params.choicePack ? params.choicePack.id : params.listId);
  const metricSrc = params.launchSrc || (
    params.sparkRun ? 'spark-run'
      : params.config.forest !== undefined ? 'forest'
        : params.review ? 'review'
          : params.quick ? (params.ai ? 'solo' : 'duo')
            : 'setup'
  );
  if (!params.trial) {
    track({
      e: 'start',
      mode: metricMode,
      subject: metricSubject,
      ai: Boolean(params.ai),
      quick: Boolean(params.quick),
      ...(metricPack ? { pack: metricPack } : {}),
      src: metricSrc,
      pid: metricPid,
    });
  }
  const complete = (summary: BattleSummary | CoopSummary) => {
    if (metricEnded) return;
    metricEnded = true;
    void requestPersist();
    const duelSummary = 'winner' in summary ? summary as BattleSummary : null;
    const coopSummary = 'outcome' in summary ? summary as CoopSummary : null;
    const reason: MatchEndReason = coopSummary
      ? (coopSummary.outcome === 'cleared' ? 'cleared' : 'defeated')
      : (duelSummary && duelSummary.winner ? 'ko' : 'time');
    const winnerIdx: 0 | 1 | null = duelSummary
      ? (duelSummary.winner === 'p1' ? 0 : duelSummary.winner === 'p2' ? 1 : null)
      : null;
    const recActions: Record<PlayerId, RecorderActions> = {
      p1: { burst: actions.p1.burst, boost: actions.p1.boost, ward: actions.p1.ward, assist: actions.p1.assist },
      p2: { burst: actions.p2.burst, boost: actions.p2.boost, ward: actions.p2.ward, assist: actions.p2.assist },
    };
    const log = recorder.flush(summary, { reason, winner: winnerIdx, actions: recActions });
    if (!params.trial) {
      recordDailyGame();
      const p1 = summary.players.p1;
      const p2 = summary.players.p2;
      const missed = (p1.missedWords.length + p2.missedWords.length) +
        ((p1.missedChoices?.length || 0) + (p2.missedChoices?.length || 0));
      const isHumanDuel = !isCoop && !params.ai;
      const anon = isHumanDuel ? (!(params.names.p1 || '').trim() || !(params.names.p2 || '').trim()) : undefined;
      const fair = isHumanDuel ? Boolean(params.fairPlay) : undefined;
      const ansGap = !isSolo && !params.ai ? Math.abs(p1.answered - p2.answered) : undefined;
      const comeback = duelSummary && duelSummary.winner ? obs.clutch[duelSummary.winner] : undefined;
      const downWaitMs = coopSummary && obs.firstDownElapsedMs !== null
        ? Math.max(0, Math.round(summary.durationMs - obs.firstDownElapsedMs))
        : undefined;
      track({
        e: 'end',
        mode: metricMode,
        ms: summary.durationMs,
        done: true,
        acc: [p1.accuracy, p2.accuracy],
        answered: [p1.answered, p2.answered],
        missed,
        reason,
        winner: winnerIdx,
        heroes: [params.chars.p1, params.chars.p2],
        dur: log.cfg.duration,
        sec: log.cfg.secPerQ,
        ai: params.ai ?? null,
        sudden: log.end.sudden,
        ...(takeoverJoinedNotice ? { aiTakeover: true } : {}),
        ...(obs.skips > 0 ? { skips: obs.skips, maxSkipStreak: obs.maxSkipStreak } : {}),
        ...(comeback !== undefined ? { comeback } : {}),
        ...(downWaitMs !== undefined ? { downWaitMs } : {}),
        ...(anon !== undefined ? { anon } : {}),
        ...(fair !== undefined ? { fair } : {}),
        ...(ansGap !== undefined ? { ansGap } : {}),
        pid: metricPid,
      });
    }
    const unlocks = settleUnlocks(params, summary, Date.now(), mastery.participation);
    if (params.trial) {
      const saved = finishTrial(params, summary, actions);
      ctx.go('trial', { saved });
    } else if (params.sparkRun && 'outcome' in summary) {
      ctx.go('spark-run', {
        battle: params,
        coop: summary,
        unlocks,
        sparkStats: coop ? coop.getSparkRunStats() : { mistakesFixed: 0, bonusSparks: 0 },
      });
    } else if ('outcome' in summary) {
      ctx.go('result', { battle: params, coop: summary, collection: settle(summary), unlocks });
    } else {
      if (!params.choicePack) recordBattleHistory({ battle: params, summary });
      ctx.go('result', { battle: params, summary, collection: settle(summary), unlocks });
    }
  };
  const isCoop = params.playMode === 'coop';
  const isSolo = Boolean(params.config.solo);
  const aiEnabled = Boolean(params.ai) && !isSolo;
  let p2AiControlled = aiEnabled;
  let p2ManualInteracted = false;
  let takeoverOffered = false;
  let takeoverJoinedNotice = false;
  const autoSuper = !isCoop && autoSuperEnabled(params.config);
  const activePlayers: readonly PlayerId[] = isSolo ? ['p1'] : PLAYERS;
  const textChoice = Boolean(params.choicePack && params.choicePack.subject !== 'math');
  const levels = { p1: appearanceLevel(params, 'p1'), p2: appearanceLevel(params, 'p2') };
  const chars = { p1: characterFor(params.chars.p1, levels.p1), p2: characterFor(params.chars.p2, levels.p2) };
  // 角色语音（docs/character-voice.md）：静音或家长关闭时不播；同族撞声 P2 侧 +6% 变速，跟随玩家侧。
  const charVoiceOff = (): boolean => ctx.settings.muted || ctx.settings.charVoice === false;
  const charVoiceRate = (p: PlayerId): number =>
    sameVoiceFamily(chars.p1.id, chars.p2.id) && p === 'p2' ? 1.06 : 1;
  const star = isStarDuel(params);
  const timers = new Set<number>(); const unbinds: Array<() => void> = [];
  let raf = 0; let disposed = false; let paused = false; let koStarted = false; let koDelay = 0; let coopEnded = false; let redBgmBoosted = false;
  let engine!: ReturnType<typeof createBattle> | ReturnType<typeof createChoiceBattle>;
  let coop: CoopEngine<Question> | CoopEngine<ChoiceQuestion> | null = null;
  const later = (fn: () => void, ms: number): number => {
    const id = window.setTimeout(() => { timers.delete(id); if (!disposed) fn(); }, ms); timers.add(id); return id;
  };
  // 合作演出队列：暂停时冻结，恢复后按剩余时间继续；与引擎的暂停计时互不影响。
  const coopFx = new CoopFxScheduler({
    now: () => performance.now(),
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
    clearTimeout: id => window.clearTimeout(id),
  });
  const battleStage = createStage({
    mode: ctx.settings.renderMode || 'auto',
    chars,
    star,
    lowFx: Boolean(ctx.settings.lowFx),
    schedule: isCoop ? (fn, ms) => { coopFx.schedule(fn, ms); } : (fn, ms) => { later(fn, ms); },
  });
  const shortcutCfg = normalizeShortcuts(ctx.settings.shortcuts);
  const shortcutLabels = getShortcutLabels(shortcutCfg);
  const ui = buildUi(root, params, isCoop, battleStage, chars, shortcutLabels);
  if (replaced) showUnlockBanner(root, '英雄还没解锁，已换回初始伙伴');
  const shots: Partial<Record<PlayerId, string>> = {};
  activePlayers.forEach(side => {
    const ul = params.trial || (side === 'p2' && params.ai) ? undefined : getUnlockProfile(profileKey(params, side));
    const armor = awakened(params.chars[side]);
    const fx = ul ? HIT_EFFECTS.find(f => f.id === ul.equipped.effect) : undefined;
    const hitFx = fx && fx.id !== 'default' ? fx : undefined;
    if (hitFx) {
      if (hitFx.id in FUN_SHOTS) shots[side] = FUN_SHOTS[hitFx.id as keyof typeof FUN_SHOTS];
      ui.players[side].panel.classList.add('fx-skin-' + hitFx.id);
    }
    battleStage.setup(side, {
      char: chars[side],
      heroId: params.chars[side],
      lookLevel: levels[side],
      auraColor: chars[side].color,
      profile: ul,
      armor,
      costume: ul ? costume(ul.equipped.costume) : null,
      fxColor: hitFx ? hitFx.colors[0] : undefined,
      star,
    });
    if (!ul) return;
    const rank = root.querySelector('.bt-hud-' + side + ' .bt-char-en');
    if (rank) rank.textContent = progress(ul.glory.total).rank;
    const hudHealth = root.querySelector('.bt-hud-' + side + ' .bt-health');
    if (hudHealth && ul.equipped.frame && ul.equipped.frame !== 'wood') {
      hudHealth.classList.add('hud-frame-' + ul.equipped.frame);
    }
    if (ul.equipped.title) {
      const tName = TITLES.find(t => t.id === ul.equipped.title)?.name;
      const head = ui.players[side].panel.querySelector('.bt-panel-player');
      if (tName && head) head.appendChild(h('span', { class: 'ul-bt-title' }, tName));
    }
  });
  const dragon = params.config.dragon;
  const srMods = params.config.sparkRun;
  const chest = forestStage(params)?.kind === 'chest' || srMods?.nodeKind === 'chest';
  const world = forestStage(params)?.world ?? (srMods && srMods.nodeKind === 'boss' ? WORLDS[srMods.bossIndex] : undefined);
  const boss = srMods
    ? (srMods.nodeKind === 'boss' ? (WORLDS[srMods.bossIndex]?.boss ?? '大首领')
      : srMods.nodeKind === 'camp' ? '营地守卫'
      : srMods.nodeKind === 'chest' ? '宝箱怪'
      : '前哨守卫')
    : (world?.boss ?? (dragon ? '巨龙' : params.config.forest === 2 ? '荆棘守卫' :
      params.config.forest !== undefined && !chest ? '古树守卫' : '恶魔'));
  const adventure = root.classList.contains('bt-adventure');
  const signatures = { p1: signatureFor(chars.p1), p2: signatureFor(chars.p2) };
  const painters = new Set<(now: number) => void>();
  const fun = party(ui.arena, later);
  let coopNextImpactAt = 0;
  let coopLastImpactAt = 0;
  let coopLastHitBig = false;
  // 掌握度与出题选择器在每次开局时按当前档案重建，再来一局也能读到刚保存的进度。
  const masteryStore = loadMastery();
  const fairItems = params.choicePack
    ? choiceSelectables(params.choicePack.questions)
    : wordSelectables(params.words);
  const selectorInfo = buildBattleSelectors(
    masteryStore,
    params.names,
    fairItems,
    Boolean(params.fairPlay),
    params.choicePack?.questions,
  );
  const selectors = params.trial ? {} : selectorInfo.selectors;
  try {
    if (isCoop) {
      const targetHits = normalizeCoopTargetHits(params.coopTargetHits);
      coop = params.choicePack
        ? createCoopChoiceBattle(params.choicePack.questions, params.config, Math.random, targetHits, selectors, params.choiceDifficulty)
        : createCoopBattle(params.words, params.config, Math.random, targetHits, selectors);
    } else {
      engine = params.choicePack
        ? createChoiceBattle(params.choicePack.questions, params.config, Math.random, selectors, params.choiceDifficulty)
        : createBattle(params.words, params.config, Math.random, selectors, params.optionWords);
    }
  }
  catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const friendlyMsg = /[\u4e00-\u9fa5]/.test(rawMsg) ? rawMsg : '当前题库可用题目不足，请返回重新选题。';
    const homeBtn = backButton('回大厅', undefined, 'bt-engine-home');
    onTap(homeBtn, () => ctx.go('home'));
    ui.overlay.appendChild(h('div', { class: 'bt-engine-wait panel' },
      h('strong', null, '题目还没准备好，暂时无法开始'),
      h('span', null, friendlyMsg),
      homeBtn,
    ));
    return () => { disposed = true; ctx.audio.stopBgm(); };
  }

  // —— 掌握度登记：只记录人类玩家，一局只写入一次 ——
  const mastery = new MasterySession(
    masteryStore,
    { p1: params.names.p1 || '', p2: params.names.p2 || '' },
    { p1: true, p2: !params.ai && !isSolo },
  );
  if (!params.trial) {
    for (const side of activePlayers) {
      if (side === 'p2' && params.ai) continue;
      const pItems = masteryStore.players[params.names[side] || '']?.items || {};
      const forestIdx = params.config.forest;
      const forestMask = forestIdx !== undefined ? (getUnlockProfile(profileKey(params, side)).glory.stages[forestIdx] ?? 0) : undefined;
      mastery.participation[side].graduatedBefore = !params.review && isBattlePackGraduated(params, pItems, forestMask);
    }
  }
  let masterySaved = false;
  const recordMastery = (player: PlayerId, question: BattleQuestion, correct: boolean): void => {
    if (params.trial || (player === 'p2' && p2AiControlled)) return;
    const sel = selectors[player];
    const key = question.mode === 'choice' ? choiceKey(question.entry.id) : wordKey(question.word.en);
    mastery.record(
      player,
      question,
      correct,
      sel ? sel.isDue(key) : false,
      question.mode === 'choice' ? undefined : params.listId,
      tierForBattleQuestion(params, question),
    );
  };
  const saveMastery = (winner: PlayerId | null, completed: boolean): void => {
    if (params.trial || masterySaved || mastery.answeredCount === 0) return;
    masterySaved = true;
    params.progress = mastery.save({
      fair: selectorInfo.fair,
      weak: selectorInfo.weak,
      winner,
      review: completed && Boolean(params.review),
    });
  };
  const buildAnswerCtx = (player: PlayerId, question: BattleQuestion | null, wallNow = Date.now()): AnswerContext => {
    const st = playerCore(player) as any;
    const ctx: AnswerContext = {
      startedAt: typeof st.questionStartedAt === 'number' ? st.questionStartedAt : undefined,
      box: 0,
      due: 0,
    };
    if (question) {
      const key = question.mode === 'choice' ? choiceKey(question.entry.id) : wordKey(question.word.en);
      const item = masteryStore.players[params.names[player] || '']?.items[key];
      if (item) {
        ctx.box = item.b;
        ctx.due = isDue(item, wallNow) ? 1 : 0;
      }
    }
    return ctx;
  };

  // 星火奇遇专属：灵感之眼 + 墨墨兔「划掉 1 个错误选项」次数管理
  const eyeCharges: Record<PlayerId, number> = { p1: 0, p2: 0 };
  if (srMods) {
    const eyeDef = hasBlessing(srMods.blessings, 'insight_eye');
    const eyeBase = eyeDef ? (eyeDef.tier === 2 ? 2 : 1) : 0;
    const petBoosted = Boolean(hasBlessing(srMods.blessings, 'pet_rush')) || srMods.climateId === 'pet';
    for (const side of activePlayers) {
      if (side === 'p2' && params.ai) continue;
      eyeCharges[side] = eyeBase + petEliminateCharges(srMods.pets[side], srMods.stage, petBoosted);
    }
  }
  const syncEyeButton = (player: PlayerId): void => {
    const btn = ui.players[player].eyeButton;
    if (!btn) return;
    const left = eyeCharges[player];
    const q = playerQuestion(player);
    const view = ui.players[player];
    const hasWrongAvailable = Boolean(q && view.options.some((o, idx) => idx !== q.answerIndex && !o.disabled && !o.classList.contains('sr-eliminated')));
    btn.hidden = left <= 0;
    btn.textContent = `去错 ×${left}`;
    btn.disabled = left <= 0 || view.locked || paused || !fighting() || !hasWrongAvailable;
  };
  const useSparkEye = (player: PlayerId): void => {
    if (eyeCharges[player] <= 0 || ui.players[player].locked || paused || !fighting()) return;
    const q = playerQuestion(player);
    if (!q) return;
    const candidates: number[] = [];
    ui.players[player].options.forEach((btn, idx) => {
      if (idx !== q.answerIndex && !btn.disabled && !btn.classList.contains('sr-eliminated')) candidates.push(idx);
    });
    if (!candidates.length) return;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    const optBtn = ui.players[player].options[pick];
    optBtn.disabled = true;
    optBtn.classList.add('sr-eliminated');
    eyeCharges[player] -= 1;
    syncEyeButton(player);
    feedback(player, '灵感之眼！帮你划掉 1 个错答案', 'correct');
    ctx.audio.play('select');
  };
  const lock = (player: PlayerId, value: boolean): void => {
    ui.players[player].locked = value;
    ui.players[player].skip.disabled = value;
    ui.players[player].options.forEach((b) => {
      b.disabled = value || b.classList.contains('sr-eliminated');
    });
    syncEyeButton(player);
  };
  // 大招比普攻晚落地，按引擎事件顺序防止旧血量覆盖新结果。
  let hpOrder = 0;
  const displayed = { p1: 0, p2: 0 };
  const hp = (player: PlayerId, value: number, delay = true, order = ++hpOrder): void => {
    if ((star || adventure) && order < displayed[player]) return;
    displayed[player] = order;
    const view = ui.players[player]; const max = playerCore(player).maxHp || params.config.maxHp;
    const width = Math.max(0, Math.min(100, value / max * 100)); view.hpFill.style.width = `${width}%`; view.hpText.textContent = `${Math.max(0, value)} / ${max}`;
    view.hpFill.parentElement?.classList.toggle('bt-low', width > 0 && width <= 25);
    if (!redBgmBoosted && value > 0 && value <= max * 0.25 && !paused &&
      (coop ? coop.state.status === 'fighting' : engine.state.status === 'fighting')) {
      redBgmBoosted = true;
      ctx.audio.setBgmLayer('intense', world?.melody);
    }
    const settle = () => {
      if ((!star && !adventure) || displayed[player] === order) view.hpTrail.style.width = `${width}%`;
    };
    if (delay) later(settle, star ? 180 : 350); else settle();
  };
  const combo = (player: PlayerId, value: number): void => {
    const el = ui.players[player].combo;
    battleStage.streak(player, value);
    el.textContent = adventure ? `连对${value}` : `COMBO ×${value}`;
    el.classList.toggle('bt-visible', value >= 2);
    el.classList.toggle('bt-combo-t2', value >= 4 && value < 6);
    el.classList.toggle('bt-combo-t3', value >= 6);
    if (value >= 2) replay(el, 'bt-combo-pop');
  };
  const canBoost = (): boolean => {
    if (isCoop || !params.config.heroes) return false;
    const m = engine.state.config.boostMultiplier;
    return typeof m === 'number' && m > 1;
  };
  const resetBoostButton = (player: PlayerId, ready: boolean): void => {
    const btn = ui.players[player].boostButton;
    if (!btn) return;
    const on = ready && canBoost() && !(params.ai && player === 'p2');
    ui.skills[player].guardButton.hidden = !on || !params.config.heroes;
    btn.hidden = !on;
    btn.disabled = !on;
    const main = btn.querySelector('.bt-boost-main');
    if (main) main.textContent = '强化';
  };
  const charge = (player: PlayerId, value: number, ready: boolean): void => {
    const view = ui.players[player];
    Array.prototype.slice.call(view.charge.children).forEach((cell: HTMLElement, i: number) => cell.classList.toggle('bt-on', i < value));
    view.charge.classList.toggle('bt-ready', ready && !autoSuper); view.superButton.disabled = !ready || autoSuper; view.superButton.classList.toggle('bt-ready', ready && !autoSuper);
    battleStage.charged(player, ready);
    resetBoostButton(player, ready);
  };
  // 进阶规则：强化状态的可见提示，按钮在强化期间保持收起，答题反馈里显示剩余次数。
  const boostState = (player: PlayerId, left: number, multiplier: number): void => {
    const btn = ui.players[player].boostButton;
    if (btn) {
      btn.hidden = true;
      btn.disabled = true;
      const main = btn.querySelector('.bt-boost-main');
      if (main) main.textContent = '强化';
    }
    if (left > 0) feedback(player, `攻击变强！还剩 ${left} 题`, 'wrong');
    else feedback(player, '强化结束', 'wrong');
    ctx.audio.play(left > 0 ? 'chargeReady' : 'tap');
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
  // —— 两种玩法共用的状态读取与引擎调用（对战用 engine，合作用 coop） ——
  const fighting = (): boolean => (coop ? coop.state.status === 'fighting' : engine.state.status === 'fighting');
  const configMode = (): BattleConfig['mode'] => (coop ? coop.state.config.mode : engine.state.config.mode);
  const playerCore = (p: PlayerId) => (coop ? coop.state.players[p] : engine.state.players[p]);
  const playerQuestion = (p: PlayerId): BattleQuestion | null => playerCore(p).question;
  const openQuestionFor = (p: PlayerId, id: number, now: number): boolean =>
    coop ? coop.openQuestion(p, id, now) : engine.openQuestion(p, id, now);
  const pauseEngine = (now: number): Array<BattleEvent | CoopEvent> => (coop ? coop.pause(now) : engine.pause(now));
  const resumeEngine = (now: number): Array<BattleEvent | CoopEvent> => (coop ? coop.resume(now) : engine.resume(now));
  const updateEngine = (now: number): Array<BattleEvent | CoopEvent> => (coop ? coop.update(now) : engine.update(now));
  const speech = new ListeningQueue();
  const listening = () => configMode() === 'listen';
  let speechError = false;
  let autoReadOwner: PlayerId | null = null;
  let isOpeningBatch = false;
  let superDuckCount = 0;
  const comboIntensity: Record<PlayerId, number> = { p1: 0, p2: 0 };
  const syncBgmIntensity = () => { ctx.audio.setBgmIntensity(Math.max(comboIntensity.p1, comboIntensity.p2)); };
  const syncSuperDuck = () => {
    ctx.audio.setBgmDuck(superDuckCount > 0, 'super');
  };
  const stopAutoRead = (player?: PlayerId): void => {
    if (autoReadOwner === null) return;
    if (player && autoReadOwner !== player) return;
    autoReadOwner = null;
    if (!listening()) stopSpeaking();
  };
  const maybeAutoRead = (player: PlayerId, q: BattleQuestion): void => {
    if (!shouldAutoReadPrompt({
      autoReadPrompt: ctx.settings.autoReadPrompt,
      muted: ctx.settings.muted,
      question: q,
      player,
      isAiP2: p2AiControlled,
      isSolo,
      listening: listening(),
    })) {
      if (autoReadOwner === player) stopAutoRead(player);
      return;
    }
    // 双人开局同帧同时发题时优先朗读 P1，避免 P2 在 0ms 后立刻抢断 P1 首题
    if (isOpeningBatch && player === 'p2' && autoReadOwner === 'p1') return;
    // speakChinese 内部会先 stopSpeaking() 抢占上一句并触发 BGM 避让，无中文语音设备静默降级返回 false
    if (speakChinese(q.prompt, ctx.settings.muted)) {
      autoReadOwner = player;
    }
  };
  const stopListening = () => {
    speech.remove();
    stopAutoRead();
    PLAYERS.forEach(p => ui.players[p].panel.classList.remove('bt-reading'));
  };
  const openHeard = (p: PlayerId, q: Question) => {
    if (openQuestionFor(p, q.id, performance.now())) lock(p, false);
  };
  const queueWord = (p: PlayerId, q: Question, repeat = false) => {
    if (repeat) recorder.noteReplay(p);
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
        if (!fighting() || playerQuestion(p)?.id !== q.id) return;
        if (!ok) { handleSpeechError(p, q, repeat); return; }
        view.prompt.textContent = '请选择中文';
        if (!repeat) openHeard(p, q);
        if (view.speakButton) view.speakButton.disabled = false;
      },
    });
  };
  const resumeListening = () => {
    PLAYERS.forEach(p => {
      const state = playerCore(p);
      if (!state.question || state.question.mode === 'choice' || !listening()) return;
      if (state.phase === 'listening') queueWord(p, state.question as Question);
      else if (state.phase === 'answering') ui.players[p].prompt.textContent = '请选择中文';
    });
  };
  function handleSpeechError(player: PlayerId, q: Question, repeat: boolean) {
    speechError = true;
    events(pauseEngine(performance.now()));
    const retry = h('button', { class: 'btn btn-primary' }, '重试朗读');
    const text = h('button', { class: 'btn btn-ghost' }, '本局改用文字题');
    const mask = h('div', { class: 'modal-mask bt-pause-mask' },
      h('section', { class: 'modal' }, h('h2', null, '没能读出英文声音'),
        h('p', null, '计时已暂停。请看看音量是否打开，点「重试朗读」，也可以先改用文字题继续。'), h('div', { class: 'actions' }, retry, text)));
    ui.root.appendChild(mask);
    onTap(retry, () => {
      speechError = false;
      resume();
      if (repeat) queueWord(player, q, true);
    });
    onTap(text, () => {
      (coop || engine).state.config.mode = 'en2zh';
      speechError = false;
      resume();
      ui.root.querySelector('.bt-mode')!.textContent = '英 → 中';
      PLAYERS.forEach(p => {
        const state = playerCore(p);
        if (!state.question || state.question.mode === 'choice' || state.phase === 'feedback') return;
        openHeard(p, state.question as Question);
        question(p, state.question as Question);
      });
    });
  }
  const clearClock = (view: PlayerUi): void => {
    view.panel.classList.remove('bt-panel-clock', 'bt-panel-clock-double', 'bt-panel-clock-options', 'bt-panel-visual');
    view.clockSlot.hidden = true;
    if (view.clockSlot.childElementCount) view.clockSlot.textContent = '';
  };
  const question = (player: PlayerId, q: BattleQuestion): void => {
    const view = ui.players[player]; view.panel.classList.remove('bt-feedback-hold');
    const clock = q.mode === 'choice' ? q.entry.clock : undefined;
    const visual = q.mode === 'choice' ? q.entry.visual : undefined;
    const optionFaces = clock?.optionFaces;
    const hasOptionFaces = Boolean(optionFaces && Object.keys(optionFaces).length === 4);
    const hasClock = Boolean(clock && clock.faces.length > 0);
    const hasVisual = !hasClock && !hasOptionFaces && Boolean(visual);
    if (hasClock) {
      view.panel.classList.remove('bt-panel-clock-options', 'bt-panel-visual');
      view.panel.classList.add('bt-panel-clock');
      view.panel.classList.toggle('bt-panel-clock-double', clock!.faces.length > 1);
      view.clockSlot.hidden = false;
      view.clockSlot.textContent = '';
      view.clockSlot.appendChild(createClockPrompt(clock!));
      view.prompt.textContent = q.prompt;
      view.prompt.className = 'bt-prompt bt-prompt-clock-text';
    } else if (hasVisual) {
      view.panel.classList.remove('bt-panel-clock-double', 'bt-panel-clock-options');
      view.panel.classList.add('bt-panel-clock', 'bt-panel-visual');
      view.clockSlot.hidden = false;
      view.clockSlot.textContent = '';
      view.clockSlot.appendChild(renderChoiceVisual(visual!));
      view.prompt.textContent = q.prompt;
      view.prompt.className = 'bt-prompt bt-prompt-clock-text';
    } else if (hasOptionFaces) {
      clearClock(view);
      view.panel.classList.add('bt-panel-clock-options');
      view.prompt.textContent = q.prompt;
      view.prompt.className = 'bt-prompt bt-prompt-clock-pick';
    } else {
      clearClock(view);
    }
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
    } else if (!hasClock && !hasOptionFaces && !hasVisual) {
      view.prompt.textContent = q.prompt; view.prompt.className = `bt-prompt ${questionSize(q, textChoice)}`;
    }
    // 按实际字宽判断换行，避免宽字母和中英文混排被固定题板裁切。
    if ((star || adventure) && !listening() && !hasClock && !hasOptionFaces) {
      const prompt = view.prompt;
      if (prompt.scrollHeight > prompt.clientHeight && !textChoice) prompt.classList.add('bt-wrap');
      if (prompt.scrollHeight > prompt.clientHeight) prompt.classList.add('bt-dense');
    }
    replay(view.prompt, 'bt-question-in');
    if (view.speakButton) {
      const canRead = q.mode === 'choice'
        ? canSpeakChinese() && Boolean(q.prompt.trim())
        : (q.mode === 'en2zh' || q.mode === 'pic2en') && canSpeak(q.word.en);
      view.speakButton.classList.toggle('bt-hidden', !canRead);
    }
    view.feedback.className = 'bt-feedback'; view.feedback.textContent = ''; view.lastTick = -1;
    view.options.forEach((b, i) => {
      const copy = b.querySelector('.bt-option-copy') as HTMLElement;
      const optFace = hasOptionFaces ? optionFaces![q.options[i]] : undefined;
      if (optFace) {
        b.className = 'bt-option bt-option-clock';
        b.setAttribute('aria-label', clockAriaLabel(optFace));
        copy.textContent = '';
        copy.appendChild(createClockFace(optFace));
      } else {
        b.removeAttribute('aria-label');
        b.className = `bt-option ${textChoice ? 'bt-option-choice-text' : textSize(q.options[i])}`;
        copy.textContent = q.options[i];
        if (copy.scrollHeight > copy.clientHeight || copy.scrollWidth > copy.clientWidth) b.classList.add('bt-two-lines');
      }
      (b.querySelector('.bt-mark') as HTMLElement).textContent = ''; b.style.animationDelay = `${i * 40}ms`; replay(b, 'bt-option-in');
    });
    // 星火奇遇 · 章鱼首领「墨汁捣蛋」：每题让 1 个错项轻轻晃动，提醒孩子看清再点
    if (srMods?.bossTraitId === 'octopus') {
      const wrongIdx = [0, 1, 2, 3].filter(i => i !== q.answerIndex);
      const wobbleIdx = wrongIdx[Math.floor(Math.random() * wrongIdx.length)];
      if (wobbleIdx !== undefined) view.options[wobbleIdx].classList.add('sr-ink-wobble');
    }
    if (view.speakButton) {
      const iconWrap = view.speakButton.querySelector('.bt-speak-icon');
      if (iconWrap) {
        iconWrap.textContent = '';
        iconWrap.appendChild(icon(listening() ? 'replay' : 'speaker'));
      }
      view.speakButton.title = q.mode === 'choice' ? '朗读题目' : listening() ? '重听英文' : '朗读单词';
      view.speakButton.disabled = listening();
    }
    if (q.mode === 'choice' || !listening()) {
      const effectiveLimit = getTimeLimit(params.config, player, q);
      if (effectiveLimit > 0) {
        view.timer.classList.remove('bt-danger');
        view.timerFill.style.width = '100%';
        view.timerSeconds.textContent = String(effectiveLimit);
      }
      lock(player, false);
      maybeAutoRead(player, q);
      return;
    }
    view.prompt.className = 'bt-prompt bt-prompt-zh';
    view.prompt.textContent = '等待朗读';
    view.timer.classList.remove('bt-danger');
    view.timerFill.style.width = '100%';
    if (getTimeLimit(params.config, player)) view.timerSeconds.textContent = '—';
    lock(player, true);
    if (p2AiControlled && player === 'p2') {
      view.prompt.textContent = 'AI 作答中';
      openHeard(player, q);
    } else queueWord(player, q);
  };
  const sendEnergy = (view: PlayerUi, chosen: number): void => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // 使用未缩放的舞台坐标。沿题板外缘上升，再飞向角色脚下。
    const key = view.options[chosen];
    const right = chosen % 2 === 1;
    const x = view.panel.offsetLeft + (right ? view.panel.offsetWidth - 12 : 12);
    const y = view.panel.offsetTop + view.panel.clientTop + key.offsetTop + key.offsetHeight / 2;
    const orb = h('div', { class: 'bt-energy-flight', 'aria-hidden': 'true' });
    orb.style.left = `${x}px`;
    orb.style.top = `${y}px`;
    orb.style.setProperty('--edge', right ? '-22px' : '22px');
    orb.style.setProperty('--rise', `${view.panel.offsetTop - y}px`);
    const anchor = battleStage.energyAnchor(view.id);
    orb.style.setProperty('--dx', `${anchor.x - x}px`);
    orb.style.setProperty('--dy', `${anchor.y - y - 40}px`);
    orb.style.color = anchor.spark;
    root.appendChild(orb);
    later(() => orb.remove(), 300);
  };
  // 连对密集时，命中喊招 / 伤害数字 / 护盾·回复 / 技能弹字都锚在同侧同一片区域，会互相叠印。
  // 同一槽位只保留最新一条：新事件顶掉还没播完的旧残字，保证孩子始终只读一条战斗文字。
  const placeCombatFx = (slot: string, el: HTMLElement): void => {
    el.setAttribute('data-fx-slot', slot);
    Array.prototype.slice.call(ui.effects.querySelectorAll(`[data-fx-slot="${slot}"]`)).forEach((old: HTMLElement) => { if (old !== el) old.remove(); });
    ui.effects.appendChild(el);
  };
  const correct = (player: PlayerId, chosen: number, streak: number, tier: HitTier): void => {
    const view = ui.players[player]; view.panel.classList.add('bt-feedback-hold');
    view.options[chosen].classList.add('bt-correct'); (view.options[chosen].querySelector('.bt-mark') as HTMLElement).appendChild(icon('check'));
    if (star) sendEnergy(view, chosen);
    if ((star || adventure) && !listening()) ctx.audio.play('correct', streak);
    else ctx.audio.play('correct');
    combo(player, streak);
    const team = coop?.state.players;
    fun.celebrate(team ? team.p1.streak : engine.state.players.p1.combo, team ? team.p2.streak : engine.state.players.p2.combo);
    // 合作局的命中演出统一在中央（恶魔受击、计数、联手一击），不再叠玩家侧的 HIT! 大字。
    if (!isCoop) {
      const text = awakening(streak).call;
      const call = h('div', { class: `bt-hit-call bt-tier-${tier} bt-from-${player}` }, text); placeCombatFx('side-' + player, call); later(() => call.remove(), 900);
    }
  };
  const revealCorrectOption = (view: PlayerUi, answerIndex: number): void => {
    const opt = view.options[answerIndex];
    if (!opt) return;
    opt.classList.add('bt-answer', 'opt-reveal-correct');
    const mark = opt.querySelector('.bt-mark') as HTMLElement | null;
    if (mark) {
      mark.textContent = '';
      mark.appendChild(icon('check', 22));
      mark.appendChild(h('span', { class: 'bt-reveal-tag' }, '正解'));
    }
  };
  const wrong = (player: PlayerId, chosen: number, answerIndex: number): void => {
    const view = ui.players[player]; view.panel.classList.add('bt-feedback-hold');
    view.options[chosen].classList.add('bt-wrong');
    view.options[chosen].querySelector('.bt-mark')?.appendChild(icon('cross'));
    revealCorrectOption(view, answerIndex);
    replay(view.options[chosen], 'bt-wrong-shake');
    combo(player, isCoop ? 0 : engine.state.players[player].combo); feedback(player, chest ? '答错了！' : isCoop ? '答错 · ' + boss + '反击' : '答错！对手回血', 'wrong'); ctx.audio.play('wrong');
  };
  const timeout = (player: PlayerId, answerIndex: number): void => {
    stopAutoRead(player);
    const view = ui.players[player]; view.panel.classList.add('bt-feedback-hold');
    revealCorrectOption(view, answerIndex);
    combo(player, isCoop ? 0 : engine.state.players[player].combo); feedback(player, '超时！', 'timeout'); ctx.audio.play('timeout');
  };
  const projectile = (from: PlayerId): void => {
    const element = chars[from].element;
    const shot = ui.arena.dataset.party === '2' ? '🌈' : shots[from];
    if (!shot && !simpleFx()) {
      ui.battleFx.launchBeam(from, chars[from].color, chars[from].glow, isCoop);
      return;
    }
    const count = !shot && element === 'ice' ? 3 : 1;
    for (let i = 0; i < count; i += 1) {
      const fx = h('div', { class: `bt-projectile bt-${element} bt-projectile-${from}${isCoop ? ' bt-coop-projectile' : ''}` }, shot ? h('span', { class: 'ft-shot' }, shot) : projectileSvg(element));
      if (star) fx.style.animationDelay = `${115 + i * 10}ms`;
      if (count === 3) {
        fx.style.marginTop = `${(i - 1) * 34}px`;
        if (!star) fx.style.animationDelay = `${i * 35}ms`;
      }
      ui.effects.appendChild(fx);
      if (isCoop) coopFx.schedule(() => fx.remove(), 460);
      else later(() => fx.remove(), 460);
    }
  };
  // —— 合作局：恶魔受击、合击、单侧完成与结算 ——
  const coopProgressText = (st: CoopPlayerState): string => coopProgressLabel(st);
  let shownCoopHits = 0;
  const setCoopCount = (n: number): void => {
    if (!coop) return;
    shownCoopHits = Math.max(shownCoopHits, Math.min(n, coop.state.targetHits));
    if (ui.coopCountNum) ui.coopCountNum.textContent = String(shownCoopHits);
    if (ui.coopCountTotal) ui.coopCountTotal.textContent = String(coop.state.targetHits);
  };
  const hands = coop && !params.ai && !params.trial && !dragon && !forestStage(params)
    ? PLAYERS.map(side => {
      const text = h('span', { class: 'ft-hand-label' }, '');
      const keyBadge = h('em', { class: 'ft-hand-key display' }, shortcutLabels[side].fusion);
      const button = h('button', {
        class: 'ft-hand ft-' + side, type: 'button', hidden: true,
        'aria-keyshortcuts': shortcutLabels[side].fusion,
      }, text, keyBadge);
      const trigger = () => {
        if (!coop?.fusionReady() || paused || button.disabled) return;
        ctx.audio.play('select');
        events(coop.joinHands(side, performance.now()));
      };
      unbinds.push(onTap(button, trigger));
      root.appendChild(button);
      return { button, text, side, trigger };
    }) : [];
  const syncCoopHud = (): void => {
    if (!coop) return;
    for (const { button, text, side } of hands) {
      const s = coop.state;
      button.hidden = s.status !== 'fighting' || p2AiControlled || PLAYERS.some(id => s.players[id].phase === 'down');
      const ready = coop.fusionReady();
      button.disabled = !ready || s.hand === side;
      const label = !ready ? '击掌 ' + s.fusionCharge + '/' + FUSION_COST : s.hand === side ? '等队友' : '✋ 击掌';
      if (text.textContent !== label) text.textContent = label;
    }
    if (coop.state.chestLeft !== undefined) {
      ui.modeBadge.textContent = '宝箱 · 剩 ' + coop.state.chestLeft + ' 题';
    }
    const d = coop.state.dragon;
    if (d) {
      const stages = isSolo ? DRAGON_SOLO_STAGES : DRAGON_STAGES;
      const label = stages[d.stage] + ' · 剩 ' + d.left + ' 题';
      if (ui.stageLabel.textContent !== label) ui.stageLabel.textContent = label;
      if (ui.coopDemon && ui.coopDemon.dataset.stage !== String(d.stage)) ui.coopDemon.dataset.stage = String(d.stage);
    }
    activePlayers.forEach(p => {
      const st: CoopPlayerState = coop!.state.players[p];
      const view = ui.players[p];
      const partner = coop!.state.players[p === 'p1' ? 'p2' : 'p1'];
      Array.prototype.slice.call(view.charge.children).forEach((cell: HTMLElement, i: number) => cell.classList.toggle('bt-on', i < st.energy));
      const progress = d ? dragonTask(d, p, isSolo) : coopProgressText(st);
      if (view.progress.textContent !== progress) view.progress.textContent = progress;
      if (d) {
        view.progress.classList.toggle('bt-supporting', progress.startsWith('支援'));
        return;
      }
      // 队友已攒能量：我方下一次答对即可触发合击，给出提示；合击消耗后自动清除
      if (view.comboHint) {
        const live = coopComboHintVisible(coop.state.status, st, partner);
        view.comboHint.hidden = !live;
        view.comboHint.classList.toggle('bt-coop-combo-now', live && st.phase === 'answering');
      }
      view.panel.classList.toggle('bt-coop-done', st.phase === 'done');
      view.panel.classList.toggle('bt-coop-down', st.phase === 'down');
      // 重击按钮：常显战意进度，满格且正在答题时才点亮可点。
      const smashNow = coopSmashReady(st) && st.phase === 'answering' && coop!.state.status === 'fighting' && !paused;
      if (view.rageText) view.rageText.textContent = smashNow ? `打 ${COOP_SMASH_HITS} 下` : `蓄力 ${Math.min(st.rage, COOP_RAGE_MAX)}/${COOP_RAGE_MAX}`;
      view.superButton.disabled = !smashNow;
      view.superButton.classList.toggle('bt-ready', smashNow);
      view.superButton.classList.toggle('bt-coop-smash-on', !smashNow && st.rage > 0);
    });
    // 命中数字由 hit 事件按动画节奏推进；只有开局才从引擎状态初始化。
    if (coop.state.status === 'ready') setCoopCount(0);
  };
  function hitParticles(target: HTMLElement, color: string, heavy: boolean, element: string) {
    const fx = scatter(target, color, heavy, element);
    if (!fx) return;
    painters.add(fx.paint);
    later(() => { painters.delete(fx.paint); fx.canvas.remove(); }, heavy ? 680 : 450);
  }
  const coopBurst = (): void => {
    if (!ui.coopDemon) return;
    const burst = h('div', { class: 'bt-coop-burst' }, impactBurstSvg(world?.element ?? 'fire'));
    ui.coopDemon.appendChild(burst); coopFx.schedule(() => burst.remove(), 560);
  };
  // 合作命中按事件顺序排队：弹道抵达中央恶魔的同一刻才触发计数、姿态和音效。
  const COOP_FLIGHT_MS = 260; // 与 .bt-projectile 的 0.26s 飞行时间对齐
  const COOP_FIRST_LEAD_MS = 280; // 第一击给弹道留 20ms 创建时间
  const COOP_GAP_NORMAL_MS = 300; // 普通命中之间的最小间隔
  const COOP_GAP_COMBO_MS = 380; // 合击演出更长，间隔更宽
  const COOP_POSE_NORMAL_MS = 460; // 与 CSS 受击姿态时长对齐
  const COOP_POSE_COMBO_MS = 760; // 与 CSS 合击姿态时长对齐
  let coopDemonPoseSeq = 0;
  // 只清理自己这一次出招：普攻的旧定时不能截断同一角色接下来的合击动作（由舞台按令牌处理）。
  const coopAttack = (player: PlayerId, durationMs: number): void => {
    battleStage.attack(player, { durationMs });
  };
  // 主动重击：先蓄力喊招，两下重拳再由 hit 事件按节奏落。
  const coopSmash = (e: Extract<CoopEvent, { type: 'smash' }>): void => {
    const call = h('div', { class: 'bt-hit-call bt-coop-call bt-coop-smash-call display' }, coop?.state.ambushAt ? '重击打断！' : '重击');
    placeCombatFx('coop-call', call); coopFx.schedule(() => call.remove(), 1000);
    battleStage.cast(e.player, { durationMs: 620 });
    replay(ui.arena, 'bt-screen-shake-heavy');
    ctx.audio.play('superStart');
    speakCharVoice(chars[e.player].id, 'super', { muted: charVoiceOff(), rate: charVoiceRate(e.player) });
  };
  const coopHit = (e: Extract<CoopEvent, { type: 'hit' }>): void => {
    const now = performance.now();
    const big = e.kind !== 'normal';
    const impactAt = Math.max(
      now + COOP_FIRST_LEAD_MS,
      coopNextImpactAt + (big ? COOP_GAP_COMBO_MS : COOP_GAP_NORMAL_MS),
    );
    coopNextImpactAt = impactAt;
    coopLastImpactAt = impactAt;
    coopLastHitBig = big;
    const launchAt = Math.max(now, impactAt - COOP_FLIGHT_MS);
    const launch = (): void => {
      if (e.kind === 'fusion') {
        PLAYERS.forEach(p => { coopAttack(p, 560); projectile(p); });
        if (!ui.effects.querySelector('.ft-fusion')) {
          fun.clear();
          const move = fusionMove(chars.p1.id, chars.p2.id);
          const banner = h('div', { class: 'ft-fusion' }, h('i', null, move.symbol), move.name, h('i', null, move.symbol));
          ui.effects.appendChild(banner);
          ctx.audio.play('superStart');
          coopFx.schedule(() => banner.remove(), 1280);
        }
      } else if (e.kind === 'combo') {
        PLAYERS.forEach(p => { coopAttack(p, 560); projectile(p); });
        if (dragon && ui.coopDemon) ui.coopDemon.classList.add('bt-core-lit');
        const call = h('div', { class: 'bt-hit-call bt-coop-call display' }, dragon ? '双星合击！' : '联手一击');
        placeCombatFx('coop-call', call); coopFx.schedule(() => call.remove(), 1000);
      } else if (e.kind === 'smash') {
        coopAttack(e.from, 560); projectile(e.from);
        if (dragon && isSolo && ui.coopDemon) {
          ui.coopDemon.classList.add('bt-core-lit');
          const call = h('div', { class: 'bt-hit-call bt-coop-call display' }, '星火绝杀！');
          placeCombatFx('coop-call', call); coopFx.schedule(() => call.remove(), 1000);
        }
      } else {
        coopAttack(e.from, 430); projectile(e.from);
      }
    };
    if (launchAt > now) coopFx.schedule(launch, launchAt - now);
    else launch();
    // 弹道抵达时统一收数：每个 hit 事件对应一次可辨认的受击。
    coopFx.schedule(() => {
      setCoopCount(e.hitsLanded);
      if (ui.coopCount) replay(ui.coopCount, 'bt-coop-count-hit');
      if (ui.coopDemon) {
        const poseSeq = ++coopDemonPoseSeq;
        ui.coopDemon.classList.remove('bt-coop-demon-hit', 'bt-coop-demon-combo-hit');
        void ui.coopDemon.offsetWidth;
        ui.coopDemon.classList.add(big ? 'bt-coop-demon-combo-hit' : 'bt-coop-demon-hit');
        coopFx.schedule(() => {
          // 只清理自己这一下的姿态：普攻的旧回调不能把后续合击姿态提前摘掉。
          if (coopDemonPoseSeq === poseSeq) {
            ui.coopDemon?.classList.remove('bt-coop-demon-hit', 'bt-coop-demon-combo-hit');
          }
        }, big ? COOP_POSE_COMBO_MS : COOP_POSE_NORMAL_MS);
        ui.coopDemon.dataset.mood = bossPhase(e.hitsLanded, e.targetHits);
        const fxColor = world?.color ?? chars[e.from].color;
        const fxEl = world?.element ?? chars[e.from].element;
        ui.battleFx.burstImpact('center', fxColor, chars[e.from].glow, big, fxEl);
        hitParticles(ui.coopDemon, fxColor, big, fxEl);
        if (simpleFx()) coopBurst();
      }
      replay(ui.arena, big ? 'bt-screen-shake-heavy' : 'bt-screen-shake');
      ctx.audio.play(big ? 'hit3' : 'hit1');
    }, impactAt - now);
  };
  const skipFeedback = (player: PlayerId, answerIndex: number): void => {
    const view = ui.players[player]; view.panel.classList.add('bt-feedback-hold');
    revealCorrectOption(view, answerIndex);
    combo(player, 0); feedback(player, isCoop && !chest ? '跳过 · ' + boss + '反击' : '跳过 · 消耗 1 题', 'timeout'); ctx.audio.play('timeout');
  };
  // 恶魔反击：恶魔向该侧扑击 → 抵达瞬间玩家受击、掉血、数字与护盾结算。
  const coopDemonStrike = (e: Extract<CoopEvent, { type: 'demonAttack' }>): void => {
    const target = e.target;
    const order = ++hpOrder;
    const now = performance.now();
    const impactAt = Math.max(now + 300, coopNextImpactAt + COOP_GAP_NORMAL_MS); // 与扑击动画的峰值对齐
    coopNextImpactAt = impactAt;
    coopLastImpactAt = impactAt;
    coopLastHitBig = false;
    if (ui.coopDemon) {
      ui.coopDemon.style.setProperty('--strike-dir', target === 'p1' ? '-1' : '1');
      ui.coopDemon.classList.remove('bt-coop-demon-strike');
      void ui.coopDemon.offsetWidth;
      ui.coopDemon.classList.add('bt-coop-demon-strike');
      coopFx.schedule(() => ui.coopDemon?.classList.remove('bt-coop-demon-strike'), 760);
    }
    coopFx.schedule(() => {
      if (e.shielded) {
        shieldCount(target, coop ? coop.state.players[target].shields : 0, true);
        const guardFx = h('div', { class: `bt-guard-burst bt-guard-${target}` }, h('span', { class: 'display' }, 'GUARD!'));
        placeCombatFx('side-' + target, guardFx); coopFx.schedule(() => guardFx.remove(), 860);
      }
      reactToHit(target, true, '#d2352c');
      const claw = h('div', { class: `bt-impact bt-impact-${target} bt-impact-tier-3 bt-coop-claw` }, impactBurstSvg(world?.element ?? 'fire'));
      ui.effects.appendChild(claw); coopFx.schedule(() => claw.remove(), 560);
      hp(target, e.hpAfter, false, order);
      const number = h('div', { class: `bt-damage bt-damage-${target} bt-coop-penalty` }, `-${e.damage}`);
      placeCombatFx('side-' + target, number); coopFx.schedule(() => number.remove(), 1050);
      replay(ui.arena, 'bt-screen-shake');
      if (e.shielded) feedback(target, e.damage === 0 ? '护盾挡下全部伤害！' : '护盾保命 · 剩 1 血', 'wrong');
      else feedback(target, `${boss}反击 −${e.damage} 血`, 'wrong');
      if (e.enraged) ctx.audio.setBgmLayer('intense', world?.melody);
      ctx.audio.play(e.enraged ? 'hit3' : 'hit2');
    }, Math.max(0, impactAt - now));
  };
  // 恶魔主动偷袭：蓄力完成后扑向一人。
  const coopAmbush = (e: Extract<CoopEvent, { type: 'ambush' }>): void => {
    const target = e.target;
    const order = ++hpOrder;
    const now = performance.now();
    const impactAt = Math.max(now + 360, coopNextImpactAt + COOP_GAP_NORMAL_MS);
    coopNextImpactAt = impactAt;
    coopLastImpactAt = impactAt;
    coopLastHitBig = true; // 偷袭用重受击姿态，收尾要等它播完
    if (ui.coopDemon) {
      ui.coopDemon.style.setProperty('--strike-dir', target === 'p1' ? '-1' : '1');
      ui.coopDemon.classList.remove('bt-coop-demon-ambush');
      void ui.coopDemon.offsetWidth;
      ui.coopDemon.classList.add('bt-coop-demon-ambush');
      coopFx.schedule(() => ui.coopDemon?.classList.remove('bt-coop-demon-ambush'), 940);
    }
    // 起手先给目标一个红色警示，让「无法阻止」也看得懂。
    const warn = h('div', { class: `bt-ambush-warn bt-ambush-${target}` }, h('span', { class: 'display' }, '偷袭'));
    placeCombatFx('side-' + target, warn); coopFx.schedule(() => warn.remove(), 620);
    coopFx.schedule(() => {
      if (e.shielded) {
        shieldCount(target, coop ? coop.state.players[target].shields : 0, true);
        const guardFx = h('div', { class: `bt-guard-burst bt-guard-${target}` }, h('span', { class: 'display' }, 'GUARD!'));
        placeCombatFx('side-' + target, guardFx); coopFx.schedule(() => guardFx.remove(), 860);
      }
      reactToHit(target, true, '#ff7a2f');
      const spark = h('div', { class: `bt-impact bt-impact-${target} bt-impact-tier-3 bt-coop-claw` }, impactBurstSvg(world?.element ?? 'fire'));
      ui.effects.appendChild(spark); coopFx.schedule(() => spark.remove(), 560);
      hp(target, e.hpAfter, false, order);
      const number = h('div', { class: `bt-damage bt-damage-${target} bt-coop-penalty` }, `-${e.damage}`);
      placeCombatFx('side-' + target, number); coopFx.schedule(() => number.remove(), 1050);
      replay(ui.arena, 'bt-screen-shake-heavy');
      feedback(target, e.shielded ? (e.damage === 0 ? '护盾挡下全部伤害！' : '护盾保命 · 剩 1 血') : `${boss}偷袭 −${e.damage} 血`, 'wrong');
      ctx.audio.play('hit3');
    }, Math.max(0, impactAt - now));
  };
  // 狂暴：整局一次，恶魔泛红并给出剩余击数提示。
  const coopEnrage = (e: Extract<CoopEvent, { type: 'enrage' }>): void => {
    // 狂暴由「打进去的那一击」触发，横幅等这一击落地再出，否则会抢在弹道前面。
    const now = performance.now();
    const at = Math.max(0, coopNextImpactAt - now) + 140;
    coopFx.schedule(() => {
      ui.root.classList.add('bt-coop-enrage');
      const banner = h('div', { class: 'bt-coop-enrage-call display' },
        h('strong', null, boss + '发怒啦！'),
        h('span', { class: 'cn-strong' }, `还差 ${e.remaining} 下 · ${e.damage ? '偷袭加速！' : '一鼓作气！'}`));
      ui.effects.appendChild(banner); coopFx.schedule(() => banner.remove(), 1800);
      replay(ui.arena, 'bt-screen-shake-heavy');
      ctx.audio.play('chargeReady');
    }, at);
  };
  // 倒地：该侧失去答题权，只剩队友继续。
  const coopPlayerDown = (player: PlayerId): void => {
    if (!isSolo && coop && obs.firstDownElapsedMs === null) {
      obs.firstDownElapsedMs = coop.summary().durationMs;
    }
    const view = ui.players[player];
    view.panel.classList.add('bt-coop-down');
    clearClock(view);
    view.prompt.textContent = '倒地了';
    view.prompt.className = 'bt-prompt bt-prompt-ready';
    battleStage.down(player);
    lock(player, true);
    const partnerDown = coop ? coop.state.players[player === 'p1' ? 'p2' : 'p1'].phase === 'down' : false;
    feedback(player, isSolo || dragon || partnerDown ? '倒地了' : '倒地 · 队友继续', 'timeout');
  };
  const donePlayer = (player: PlayerId): void => {
    const view = ui.players[player];
    view.panel.classList.add('bt-coop-done');
    clearClock(view);
    view.prompt.textContent = '已完成';
    view.prompt.className = 'bt-prompt bt-prompt-ready';
    lock(player, true);
  };
  const finishCoop = (e: Extract<CoopEvent, { type: 'end' }>): void => {
    if (coopEnded) return;
    coopEnded = true; koStarted = true;
    stopListening(); ctx.audio.stopBgm(); lock('p1', true); lock('p2', true);
    saveMastery(null, true);
    syncCoopHud();
    const cleared = e.outcome === 'cleared';
    const reducedMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // 最后一次命中（弹道抵达 + 完整受击姿态）播完后再让恶魔退场。
    const now = performance.now();
    const poseMs = coopLastHitBig ? COOP_POSE_COMBO_MS : COOP_POSE_NORMAL_MS;
    const wait = Math.max(
      300,
      coopLastImpactAt > 0 ? coopLastImpactAt - now + poseMs + 20 : 0,
    );
    // 确保数字最终落到引擎值（正常情况已由最后一次 hit 写入）。
    later(() => setCoopCount(e.hitsLanded), wait);
    if (cleared) {
      later(() => {
        if (ui.coopDemon) {
          ui.coopDemon.classList.add('bt-coop-demon-defeated');
          const light = ui.coopDemon.querySelector('.bt-coop-demon-light') as HTMLElement | null;
          if (light) {
            for (let i = 0; i < 18; i += 1) {
              const speck = h('i');
              speck.style.left = `${8 + ((i * 37) % 84)}%`;
              speck.style.top = `${30 + ((i * 23) % 40)}%`;
              speck.style.animationDelay = `${(i % 6) * 70}ms`;
              light.appendChild(speck);
            }
          }
        }
        ctx.audio.play('victory');
        activePlayers.forEach(p => battleStage.win(p));
        // 减弱动态效果时不播放淡出动画：先让静态坐倒姿态停留一会儿，再在横幅出现前收起。
        if (reducedMotion) later(() => ui.coopDemon?.classList.add('bt-coop-demon-gone'), 650);
      }, wait);
      later(() => ui.overlay.appendChild(h('div', { class: 'bt-coop-end' },
        h('div', { class: 'display bt-coop-end-clear' }, chest ? '打开宝箱！' : dragon ? '点亮核心！' : '击败' + boss + '！'),
        h('p', { class: 'cn-strong' }, isSolo
          ? `命中 ${e.hitsLanded} / ${e.targetHits}${e.smashStrikes > 0 ? ` · 重击 ${e.smashStrikes} 次` : ''}`
          : `命中 ${e.hitsLanded} / ${e.targetHits} · 合击 ${e.comboStrikes} 次${e.smashStrikes > 0 ? ` · 重击 ${e.smashStrikes} 次` : ''}`),
      )), wait + 850);
      later(() => {
        flushPlaytime();
        if (coop) complete(coop.summary());
      }, wait + 2400);
    } else {
      later(() => { if (ui.coopDemon) ui.coopDemon.classList.add('bt-coop-demon-leave'); }, wait);
      if (reducedMotion) later(() => ui.coopDemon?.classList.add('bt-coop-demon-gone'), wait + 650);
      later(() => ui.overlay.appendChild(h('div', { class: 'bt-coop-end' },
        h('div', { class: 'display bt-coop-end-title' }, chest ? '宝箱没打开' : dragon ? '挑战未完成' : boss + '赢了'),
        h('p', { class: 'cn-strong' }, chest ? `题数用完 · 还差 ${e.remaining} 击` : dragon ? `还差 ${e.remaining} 击 · 再试一次！` : isSolo ? `还差 ${e.remaining} 击 · 再试一次！` : `还差 ${e.remaining} 击 · 双方倒地 · 合击 ${e.comboStrikes} 次`),
      )), wait + 700);
      later(() => {
        flushPlaytime();
        if (coop) complete(coop.summary());
      }, wait + 2200);
    }
  };
  // 每侧独立切换姿态。中断只影响立绘，不撤回已经发出的攻击。
  const normalHitMs = STAGE_HIT_MS;
  const heavyHitMs = STAGE_HEAVY_HIT_MS;
  const reactToHit = (player: PlayerId, heavy: boolean, color: string): void => {
    if (star && koStarted) return;
    battleStage.hit(player, heavy, color);
  };
  const impact = (player: PlayerId, amount: number, tier: HitTier, hpAfter: number, order: number, isSuper: boolean, element: ElementKind): void => {
    if (star && koStarted) return;
    hp(player, hpAfter, true, order);
    const from = player === 'p1' ? 'p2' : 'p1';
    const color = signatureColor(signatures[from]);
    reactToHit(player, isSuper, color);
    ui.battleFx.burstImpact(player, color, chars[from].glow, isSuper || tier === 3, element);
    hitParticles(battleStage.anchor(player), color, isSuper || tier === 3, element);
    if (!isSuper && simpleFx()) {
      const spark = h('div', { class: `bt-impact bt-impact-${player} bt-impact-tier-${tier}` }, impactBurstSvg(element));
      ui.effects.appendChild(spark); later(() => spark.remove(), 520);
    }
    const number = h('div', { class: `bt-damage bt-damage-${player} bt-tier-${tier}${isSuper ? ' bt-super-damage' : ''}` }, `-${amount}`);
    if (isSuper) number.style.setProperty('--signature-color', color);
    placeCombatFx('side-' + player, number); later(() => number.remove(), 1050);
    replay(ui.arena, isSuper || tier === 3 ? 'bt-screen-shake-heavy' : 'bt-screen-shake');
    ctx.audio.play(isSuper ? 'superHit' : tier === 3 ? 'hit3' : tier === 2 ? 'hit2' : 'hit1');
  };
  const attack = (from: PlayerId, to: PlayerId, amount: number, tier: HitTier, hpAfter: number): void => {
    const element = chars[from].element;
    // 被受击或蓄力打断的规则由舞台决定（星光对决中受击优先），这里只管发动作。
    battleStage.attack(from);
    projectile(from);
    if (hpAfter === 0) koDelay = 250 + normalHitMs;
    const order = ++hpOrder;
    later(() => impact(to, amount, tier, hpAfter, order, false, element), 250);
  };
  const guard = (player: PlayerId, left: number, hpAfter: number): void => {
    const fx = h('div', { class: `bt-guard-burst bt-guard-${player}` }, h('span', { class: 'display' }, star ? '护盾 · 剩 1 血' : 'GUARD!'));
    placeCombatFx('side-' + player, fx); hp(player, hpAfter, false); shieldCount(player, left, true); ctx.audio.play('guard'); later(() => fx.remove(), 850);
  };
  const heal = (player: PlayerId, amount: number, hpAfter: number): void => {
    const view = ui.players[player]; hp(player, hpAfter, false); replay(view.hpFill, 'bt-hp-heal');
    const fx = h('div', { class: `bt-heal bt-heal-${player}` }, `+${amount}`);
    for (let i = 0; i < 8; i += 1) fx.appendChild(h('i', { style: { left: `${12 + i * 11}%`, animationDelay: `${i * 45}ms` } }));
    placeCombatFx('side-' + player, fx); ctx.audio.play('heal'); later(() => fx.remove(), 1000);
  };
  const superMove = (from: PlayerId, to: PlayerId, amount: number, hpAfter: number, enhanced = false): void => {
    const c = chars[from];
    const order = ++hpOrder;
    const signature = signatures[from];
    const canvas = h('canvas', { class: `bt-signature bt-signature-${from}`, 'aria-hidden': 'true', dataset: { signature } });
    const cutin = h('div', { class: `bt-super-cutin bt-super-cutin-${from}` },
      h('img', { src: awakened(c.id) ?? c.portrait, alt: '' }),
      h('div', { class: 'bt-super-copy' },
        h('span', null, from.toUpperCase() + ' · ' + c.nameZh),
        h('strong', null, moveName(params, c)),
        enhanced ? h('em', { class: 'bt-super-tag' }, '绝地大招') : null));
    if (star) {
      cutin.dataset.hero = c.id;
      if (enhanced) cutin.classList.add('bt-comeback');
    }
    cutin.style.setProperty('--signature-color', signatureColor(signature));
    const halo = h('div', { class: 'lg-focus lg-focus-' + from, 'aria-hidden': 'true' });
    halo.style.setProperty('--beam', signatureColor(signature));
    ui.effects.appendChild(halo);
    later(() => halo.remove(), SUPER_HIT_MS);
    ui.effects.appendChild(canvas);
    ui.overlay.appendChild(cutin);
    ui.root.classList.add('bt-super-active');
    battleStage.cast(from, { durationMs: SUPER_HIT_MS });
    const paint = animateSignature(canvas, signature, star && (c.id === 'blaze' || c.id === 'frost'), c);
    painters.add(paint);
    ctx.audio.play('superStart');
    speakCharVoice(c.id, 'super', { muted: charVoiceOff(), rate: charVoiceRate(from) });
    superDuckCount += 1;
    syncSuperDuck();
    later(() => { superDuckCount = Math.max(0, superDuckCount - 1); syncSuperDuck(); }, SUPER_END_MS);
    if (hpAfter === 0) koDelay = SUPER_HIT_MS + heavyHitMs;
    later(() => {
      cutin.remove();
      if (!ui.overlay.querySelector('.bt-super-cutin')) ui.root.classList.remove('bt-super-active');
    }, 1020);
    later(() => {
      impact(to, amount, 3, hpAfter, order, true, c.element);
    }, SUPER_HIT_MS);
    later(() => { painters.delete(paint); canvas.remove(); }, SUPER_END_MS);
  };
  const ko = (winner: PlayerId, loser: PlayerId): void => {
    if (koStarted) return; koStarted = true; ctx.audio.stopBgm(); ctx.audio.play('ko'); lock('p1', true); lock('p2', true);
    saveMastery(winner, true);
    if (star) {
      // 终局可能早于另一侧的命中回调。保留引擎已结算的伤害，结束未播完的演出。
      painters.clear();
      ui.effects.textContent = '';
      ui.overlay.querySelectorAll('.bt-super-cutin').forEach(el => el.remove());
      ui.root.classList.remove('bt-super-active');
      ui.arena.classList.remove('bt-screen-shake', 'bt-screen-shake-heavy');
      PLAYERS.forEach(p => hp(p, engine.state.players[p].hp, false));
    }
    PLAYERS.forEach(p => {
      const view = ui.players[p];
      battleStage.clear(p);
      if (star) {
        battleStage.charged(p, false);
        view.superButton.disabled = true;
        view.superButton.classList.remove('bt-ready');
        resetBoostButton(p, false);
      }
    });
    battleStage.settle(winner, loser, star);
    if (star) {
      const banner = h('div', { class: 'bt-verdict cn-strong' },
        h('span', null, winner.toUpperCase() + ' · ' + chars[winner].nameZh),
        h('strong', null, '胜利！'));
      banner.style.setProperty('--winner', chars[winner].color);
      ui.overlay.appendChild(banner);
    } else ui.overlay.appendChild(h('div', { class: 'bt-ko display' }, 'K.O.'));
    later(() => {
      const summary = engine.summary();
      flushPlaytime(summary.durationMs);
      complete(summary);
    }, 2400);
  };
  // 决胜时刻：一次性提示，不挡题目、不暂停，播完自动移除。
  const showSudden = (multiplier: number): void => {
    ctx.audio.setBgmLayer('intense');
    const banner = h('div', { class: 'bt-sudden cn-strong' },
      h('strong', { class: 'bt-sudden-title' }, '决胜时刻！'),
      h('span', { class: 'bt-sudden-sub' }, multiplier === 2 ? '伤害翻倍 · 答错不回血' : `伤害 ×${multiplier} · 答错不回血`));
    ui.overlay.appendChild(banner);
    ctx.audio.play('fight');
    replay(banner, 'bt-sudden-in');
    later(() => banner.remove(), 2000);
    const rule = ui.root.querySelector('.bt-rule');
    if (engine && rule) {
      const cfg = engine.state.config;
      rule.textContent = `决胜时刻　·　连对伤害 ${cfg.damageLadder.join(' → ')}　·　答错不再回血`;
    }
  };
  const event = (e: BattleEvent | CoopEvent): void => {
    const recNow = performance.now();
    if (e.type === 'correct' || e.type === 'wrong' || e.type === 'timeout' || e.type === 'skip') {
      const answeredQ = playerQuestion(e.player);
      recorder.feed(e, recNow, buildAnswerCtx(e.player, answeredQ));
      if (answeredQ) recordMastery(e.player, answeredQ, e.type === 'correct');
    } else {
      recorder.feed(e, recNow);
    }
    if (listening() && (e.type === 'correct' || e.type === 'wrong' || e.type === 'timeout' || e.type === 'skip')) {
      const view = ui.players[e.player];
      const q = playerQuestion(e.player);
      if (q && q.mode !== 'choice') {
        speech.remove(q.id);
        view.panel.classList.remove('bt-reading');
        view.prompt.className = 'bt-prompt ' + questionSize(q);
        view.prompt.textContent = (q as Question).word.en;
        lock(e.player, true);
        if (view.speakButton) view.speakButton.disabled = true;
      }
    }
    switch (e.type) {
      case 'start': break;
      case 'question': question(e.player, e.question); break;
      case 'correct': obs.skipStreak[e.player] = 0; correct(e.player, e.chosen, e.combo, ('tier' in e ? e.tier : Math.min(e.combo, 3)) as HitTier); comboIntensity[e.player] = e.combo || 0; syncBgmIntensity(); break;
      case 'wrong': obs.skipStreak[e.player] = 0; wrong(e.player, e.chosen, e.answerIndex); comboIntensity[e.player] = 0; syncBgmIntensity(); break;
      case 'skip': skipFeedback(e.player, e.answerIndex); comboIntensity[e.player] = 0; syncBgmIntensity(); break;
      case 'timeout': obs.skipStreak[e.player] = 0; timeout(e.player, e.answerIndex); comboIntensity[e.player] = 0; syncBgmIntensity(); break;
      case 'attack': attack(e.from, e.to, e.damage, e.tier, e.hpAfter); break;
      case 'guard': obs.clutch[e.player] = true; guard(e.player, e.shieldsLeft, e.hpAfter); break;
      case 'heal': heal(e.player, e.amount, e.hpAfter); break;
      case 'charge': charge(e.player, e.charge, e.ready); if (e.ready && !autoSuper) ctx.audio.play('chargeReady'); break;
      case 'super':
        if (e.enhanced === true) obs.clutch[e.from] = true;
        actions[e.from].burst++;
        charge(e.from, engine.state.players[e.from].charge, false);
        superMove(e.from, e.to, e.damage, e.hpAfter, e.enhanced === true);
        break;
      case 'boost': boostState(e.player, e.questionsLeft, e.multiplier); break;
      case 'sudden': showSudden(e.multiplier); break;
      case 'talent': {
        const badge = ui.skills[e.player].status;
        badge.dataset.flash = e.label;
        badge.dataset.until = String(performance.now() + 850);
        replay(badge, 'bt-talent-pop');
        break;
      }
      case 'assist':
        actions[e.player].assist++;
        if (e.amount) heal(e.target, e.amount, e.hpAfter);
        feedback(e.player, '支援！拦住巨龙', 'timeout');
        coopAttack(e.player, 430);
        break;
      case 'stage':
        replay(ui.stageLabel, 'bt-talent-pop');
        ctx.audio.play('chargeReady');
        break;
      case 'sparkFx': {
        const pop = h('div', { class: `bt-spark-fx bt-spark-fx-${e.player}` }, e.label);
        placeCombatFx('side-' + e.player, pop);
        coopFx.schedule(() => pop.remove(), 1100);
        feedback(e.player, e.label, 'correct');
        ctx.audio.play('chargeReady');
        break;
      }
      case 'petSkill': {
        const pop = h('div', { class: `bt-spark-fx bt-pet-fx bt-spark-fx-${e.player}` }, '✨ ' + e.label);
        placeCombatFx('side-' + e.player, pop);
        coopFx.schedule(() => pop.remove(), 1150);
        feedback(e.player, e.label, 'correct');
        ctx.audio.play('select');
        break;
      }
      case 'smash': coopSmash(e); break;
      case 'hit': coopHit(e); break;
      case 'demonAttack': coopDemonStrike(e); break;
      case 'ambush': coopAmbush(e); break;
      case 'enrage': coopEnrage(e); break;
      case 'playerDown': coopPlayerDown(e.player); break;
      case 'done': donePlayer(e.player); break;
      case 'end': finishCoop(e); break;
      case 'pause': stopListening(); paused = true; ctx.audio.stopBgm(); coopFx.pause(); break;
      case 'resume': {
        paused = false;
        const pausedMs = coopFx.resume();
        if (pausedMs > 0) {
          if (coopNextImpactAt > 0) coopNextImpactAt += pausedMs;
          if (coopLastImpactAt > 0) coopLastImpactAt += pausedMs;
        }
        resumeListening(); ctx.audio.startBgm(); syncBgmIntensity(); break;
      }
      case 'ko': { stopListening(); const wait = koDelay; koDelay = 0; if (wait) later(() => ko(e.winner, e.loser), wait); else ko(e.winner, e.loser); break; }
    }
  };
  const events = (list: ReadonlyArray<BattleEvent | CoopEvent>): void => {
    const opening = list.some(item => item.type === 'start');
    if (opening) isOpeningBatch = true;
    try {
      list.forEach(event);
    } finally {
      if (opening) isOpeningBatch = false;
    }
    if (coop) syncCoopHud();
  };
  const answer = (player: PlayerId, index: number): void => {
    if (ui.players[player].locked || paused || koStarted || !fighting()) return;
    stopAutoRead(player);
    if (player === 'p2' && !p2AiControlled) {
      p2ManualInteracted = true;
      syncCoopAiTakeover();
    }
    if (star) ui.players[player].options[index].style.animationDelay = '0ms';
    lock(player, true); ctx.audio.play('select');
    events(coop ? coop.answer(player, index, performance.now()) : engine.answer(player, index, performance.now()));
  };
  const skipQuestion = (player: PlayerId): void => {
    if (player === 'p2' && p2AiControlled) return;
    const view = ui.players[player];
    if (view.locked || paused || !fighting()) return;
    if (playerCore(player).phase !== 'answering') return;
    stopAutoRead(player);
    if (player === 'p2') {
      p2ManualInteracted = true;
      syncCoopAiTakeover();
    }
    lock(player, true);
    obs.skips++;
    obs.skipStreak[player]++;
    if (obs.skipStreak[player] > obs.maxSkipStreak) obs.maxSkipStreak = obs.skipStreak[player];
    if (coop) {
      events(coop.skip(player, performance.now()));
      combo(player, 0);
      view.panel.classList.add('bt-feedback-hold');
      ctx.audio.play('select');
      return;
    }
    const state = engine.state.players[player];
    const before = state.hp;
    // 对战的跳题不产生 skip 事件，在调用引擎前补一次登记。
    const answered = playerQuestion(player);
    const skipNow = performance.now();
    if (answered) recordMastery(player, answered, false);
    recorder.recordSkip(player, skipNow, buildAnswerCtx(player, answered));
    mastery.participation[player].skips++;
    const result = engine.skip(player, skipNow);
    hp(player, state.hp);
    combo(player, state.combo);
    feedback(player, `已跳过 · −${before - state.hp}血`, 'wrong');
    view.panel.classList.add('bt-feedback-hold');
    ctx.audio.play('select');
    events(result);
  };
  PLAYERS.forEach(player => {
    unbinds.push(onTap(ui.players[player].skip, () => skipQuestion(player)));
  });
  const smash = (player: PlayerId): void => {
    if (paused || koStarted || !fighting() || !coop) return;
    if (player === 'p2' && !p2AiControlled) {
      p2ManualInteracted = true;
      syncCoopAiTakeover();
    }
    const list = coop.smash(player, performance.now());
    if (!list.length) return;
    events(list);
    ctx.audio.play('select');
  };
  const release = (player: PlayerId): void => {
    if (autoSuper || isCoop || paused || koStarted || engine.state.status !== 'fighting' || !engine.state.players[player].superReady) return;
    events(engine.releaseSuper(player, performance.now()));
  };
  const ward = (player: PlayerId): void => {
    if (autoSuper || isCoop || paused || koStarted) return;
    const list = engine.releaseGuard(player, performance.now());
    if (list.length) actions[player].ward++;
    events(list);
  };
  const releaseBoost = (player: PlayerId): void => {
    if (autoSuper || !canBoost() || paused || koStarted || engine.state.status !== 'fighting' || !engine.state.players[player].superReady) return;
    const list = engine.releaseBoost(player, performance.now());
    if (list.length) actions[player].boost++;
    events(list);
  };
  const initialPlaytime = getPlaytimeStatus();
  let lastPlaytimeText = '';
  const syncBattlePlaytime = (): void => {
    if (!initialPlaytime.enabled || initialPlaytime.unlockedToday) {
      ui.playtimeBadge.hidden = true;
      return;
    }
    const elapsedMs = coop ? coop.summary().durationMs : engine.summary().durationMs;
    const live = formatLiveRemaining(initialPlaytime, elapsedMs);
    const label = live.locked ? '护眼到点' : live.text;
    ui.playtimeBadge.hidden = false;
    ui.playtimeBadge.classList.toggle('is-warn', live.warn);
    ui.playtimeBadge.classList.toggle('is-locked', live.locked);
    if (lastPlaytimeText !== label) {
      lastPlaytimeText = label;
      ui.playtimeBadge.textContent = '';
      ui.playtimeBadge.appendChild(icon('clock', 22));
      ui.playtimeBadge.appendChild(document.createTextNode(label));
    }
  };
  syncBattlePlaytime();
  let playtimeFlushed = false;
  const flushPlaytime = (durationMs?: number): void => {
    if (playtimeFlushed) return;
    playtimeFlushed = true;
    const ms = durationMs !== undefined ? durationMs : (coop ? coop.summary().durationMs : engine.summary().durationMs);
    if (ms > 0) recordPlaytime(ms);
  };
  const onPageHide = (): void => flushPlaytime();
  window.addEventListener('pagehide', onPageHide);
  const clearModal = (): void => { const modal = ui.root.querySelector('.bt-pause-mask'); if (modal) modal.remove(); };
  const resume = (): void => { if (paused && !speechError) { clearModal(); events(resumeEngine(performance.now())); } };
  const pause = (): void => {
    if (!fighting() || paused || koStarted) return; events(pauseEngine(performance.now()));
    stopCharVoice(); // 暂停（护眼/休息锁）期间不播角色语音
    const goOn = h('button', { class: 'btn btn-primary', type: 'button' }, '继续');
    const again = h('button', { class: 'btn btn-ghost', type: 'button' }, '重新开始');
    const home = backButton(params.trial ? '返回试玩' : params.sparkRun ? '返回奇遇地图' : forestStage(params) ? '返回地图' : '回大厅');
    const help = guideButton(root, ctx, 'battle', {
      level: params.config.forest,
      topic: () => guideFor(dragon ? 'dragon' : isCoop ? 'coop' : 'duel', !!params.config.heroes, params.config.forest),
    });
    const mask = h('div', { class: 'modal-mask bt-pause-mask' }, h('div', { class: 'modal bt-pause-modal' }, h('div', { class: 'bt-pause-kicker display' }, '休息一下'), h('h2', null, isCoop ? '合作暂停' : '对战暂停'), fun.toggle(), h('div', { class: 'actions' }, goOn, help, again, home)));
    const leave = () => {
      flushPlaytime();
      if (params.sparkRun) ctx.go('spark-run');
      else if (forestStage(params)) ctx.go('forest', { level: params.config.forest });
      else ctx.go(params.trial ? 'trial' : 'home');
    };
    ui.root.appendChild(mask);
    unbinds.push(onTap(goOn, resume));
    unbinds.push(onTap(again, () => {
      flushPlaytime();
      const relaunch = () => ctx.go('battle', params);
      if (getPlaytimeStatus().locked) {
        clearModal();
        openRestLockModal(root, ctx, { onUnlocked: relaunch, restLabel: '好的，去休息', onRest: leave });
        return;
      }
      relaunch();
    }));
    unbinds.push(onTap(home, leave));
  };
  // 合作局允许 P2 交给 AI 当队友（单人打恶魔）；对战局沿用原陪练。
  const aiPlayer = aiEnabled && !isCoop ? createAiPlayer(params.ai!) : null;
  let coopAi = aiEnabled && isCoop ? createCoopAiPlayer(params.ai!) : null;
  // 合作关 P2 零操作 AI 托管兜底：18 秒后 P1 已答 ≥2 题且 P2 为 0 作答时弹出温和按钮
  const coopAiHelpBtn = isCoop && !isSolo && !aiEnabled
    ? (h('button', { class: 'bt-coop-ai-help cn-strong', type: 'button', hidden: true }, '让 AI 伙伴帮忙') as HTMLButtonElement)
    : null;
  if (coopAiHelpBtn) ui.root.appendChild(coopAiHelpBtn);
  const syncCoopAiTakeover = (): void => {
    if (!coopAiHelpBtn || !coop || takeoverJoinedNotice) return;
    const st = coop.state;
    const p2 = st.players.p2;
    const show = shouldOfferCoopAiTakeover({
      isCoop,
      isSolo,
      aiControlled: p2AiControlled,
      status: st.status,
      elapsedMs: coop.summary().durationMs,
      p1Answered: st.players.p1.answered,
      p2Answered: p2ManualInteracted ? 1 : p2.correct + p2.wrong,
      p2Phase: p2.phase,
    });
    if (coopAiHelpBtn.hidden === show) {
      coopAiHelpBtn.hidden = !show;
      if (show && !takeoverOffered && !params.trial) {
        takeoverOffered = true;
        track({ e: 'feature', name: 'coop_ai_takeover', act: 'show', pid: metricPid });
      }
    }
  };
  if (coopAiHelpBtn) {
    unbinds.push(onTap(coopAiHelpBtn, () => {
      if (!coop || p2AiControlled || paused || koStarted || !fighting()) return;
      p2AiControlled = true;
      coopAi = createCoopAiPlayer('normal');
      takeoverJoinedNotice = true;
      if (!params.trial) {
        track({ e: 'feature', name: 'coop_ai_takeover', act: 'activate', pid: metricPid });
      }
      ui.players.p2.panel.classList.add('bt-panel-ai');
      const badge = ui.players.p2.panel.querySelector('.bt-panel-badge');
      if (badge) badge.textContent = 'AI';
      ui.players.p2.superButton.classList.add('bt-passive');
      if (listening() && coop.state.players.p2.phase === 'listening' && coop.state.players.p2.question) {
        ui.players.p2.prompt.textContent = 'AI 作答中';
        openHeard('p2', coop.state.players.p2.question as Question);
      }
      coopAiHelpBtn.disabled = true;
      coopAiHelpBtn.classList.add('is-joined');
      coopAiHelpBtn.textContent = 'AI 伙伴已加入！';
      ctx.audio.play('chargeReady');
      syncCoopHud();
      later(() => {
        coopAiHelpBtn.hidden = true;
      }, 2000);
    }));
  }

  const speakWord = (p: PlayerId): void => {
    const spk = ui.players[p].speakButton;
    if (!spk || spk.disabled || spk.classList.contains('bt-hidden')) return;
    const q = playerQuestion(p);
    if (!q || paused) return;
    if (q.mode === 'choice') {
      if (speakChinese(q.prompt, ctx.settings.muted)) autoReadOwner = p;
      return;
    }
    if (listening()) {
      if (fighting() && playerCore(p).phase === 'answering') queueWord(p, q as Question, true);
      return;
    }
    if (q.mode === 'en2zh' || q.mode === 'pic2en') speakEnglish((q as Question).word.en, ctx.settings.muted);
  };
  const triggerFusion = (p: PlayerId): void => {
    const hand = hands.find((item) => item.side === p);
    if (hand) hand.trigger();
  };

  PLAYERS.forEach((p) => {
    if (!(aiEnabled && p === 'p2')) {
      ui.players[p].options.forEach((b, i) => unbinds.push(onTap(b, () => {
        if (p === 'p2' && p2AiControlled) return;
        answer(p, i);
      })));
      unbinds.push(onTap(ui.players[p].superButton, () => {
        if (p === 'p2' && p2AiControlled) return;
        if (isCoop) smash(p); else release(p);
      }));
      if (params.config.heroes) unbinds.push(onTap(ui.skills[p].guardButton, () => {
        if (p === 'p2' && p2AiControlled) return;
        ward(p);
      }));
      const boostBtn = ui.players[p].boostButton;
      if (boostBtn) unbinds.push(onTap(boostBtn, () => {
        if (p === 'p2' && p2AiControlled) return;
        releaseBoost(p);
      }));
    }
    const spk = ui.players[p].speakButton;
    if (spk) unbinds.push(onTap(spk, () => speakWord(p)));
    const eye = ui.players[p].eyeButton;
    if (eye) unbinds.push(onTap(eye, () => useSparkEye(p)));
  });
  unbinds.push(onTap(ui.pauseButton, pause));
  const keydown = (e: KeyboardEvent): void => {
    if (paused && root.querySelector('.gd-mask')) return;
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape' || e.key === 'Escape') {
      e.preventDefault();
      if (paused) resume(); else pause();
      return;
    }
    if (paused) return;
    const hit = resolveShortcut({ code: e.code, key: e.key }, !p2AiControlled && !isSolo, shortcutCfg);
    if (!hit) return;
    e.preventDefault();
    if (hit.action === 'answer') answer(hit.player, hit.index);
    else if (hit.action === 'super') { if (isCoop) smash(hit.player); else release(hit.player); }
    else if (hit.action === 'ward') ward(hit.player);
    else if (hit.action === 'boost') releaseBoost(hit.player);
    else if (hit.action === 'speak') speakWord(hit.player);
    else if (hit.action === 'fusion') triggerFusion(hit.player);
    else if (hit.action === 'skip') skipQuestion(hit.player);
  };
  window.addEventListener('keydown', keydown);
  const updateTimer = (now: number): void => {
    if (paused) return;
    if (coop && coop.state.ambushAt) {
      const active = coop.state.status === 'fighting';
      const seconds = Math.ceil((coop.state.ambushAt - now) / 1000);
      const label = active ? `${boss} ${seconds} 秒后偷袭` : ui.modeLabel;
      if (ui.modeBadge.textContent !== label) {
        ui.modeBadge.textContent = label;
        ui.modeBadge.classList.toggle('bt-charging', active);
        ui.modeBadge.classList.toggle('bt-imminent', active && seconds <= 2);
      }
    }
    PLAYERS.forEach((p) => {
      if (params.config.heroes && !isCoop) {
        const state = engine.state.players[p];
        const t = state.talent!;
        const badge = ui.skills[p].status;
        const guarding = t.barrier > 0 && t.until > now;
        const label = Number(badge.dataset.until) > now ? badge.dataset.flash!
          : guarding ? '护罩 ' + t.barrier + ' · ' + Math.ceil((t.until - now) / 1000) + ' 秒'
          : state.boostLeft ? '攻击变强 · 剩 ' + state.boostLeft + ' 题'
          : t.ice ? '冰罩 ' + t.ice
          : t.reserve ? '多存能量 ' + t.reserve
          : t.counter ? '下次攻击 +120'
          : trait(chars[p].id);
        if (badge.textContent !== label) badge.textContent = label;
        battleStage.warded(p, guarding || t.ice > 0);
      }
      const baseLimit = getTimeLimit(params.config, p);
      if (baseLimit === 0) return;
      const state = playerCore(p); const view = ui.players[p]; if (!state.question || state.phase !== 'answering') return;
      const limit = getTimeLimit(params.config, p, state.question);
      const total = limit * 1000; const remain = Math.max(0, total - (now - state.questionStartedAt)); const secs = Math.max(0, Math.ceil(remain / 1000));
      view.timerSeconds.textContent = String(secs); view.timerFill.style.width = `${Math.max(0, Math.min(100, remain / total * 100))}%`;
      view.timer.classList.toggle('bt-danger', remain <= 3000);
      if (remain <= 3000 && secs > 0 && secs !== view.lastTick) { view.lastTick = secs; replay(view.timerSeconds, 'bt-tick'); ctx.audio.play('tick'); }
    });
  };
  const frame = (now: number): void => {
    if (disposed) return;
    events(updateEngine(now));
    if (coopAi && coop && !paused && !koStarted) {
      const act = coopAi.step(coop.state, now);
      if (act) {
        if (act.type === 'smash') smash('p2');
        else answer('p2', act.index);
      }
    } else if (aiPlayer && !paused && !koStarted) {
      const act = aiPlayer.step(engine.state, now);
      if (act) {
        if (act.type === 'super') release('p2');
        else if (act.type === 'guard') ward('p2');
        else if (act.type === 'boost') releaseBoost('p2');
        else answer('p2', act.index);
      }
    }
    syncCoopAiTakeover();
    ui.battleFx.paint(now);
    painters.forEach(paint => paint(now));
    recorder.sampleHp(now, playerCore('p1').hp, playerCore('p2').hp);
    updateTimer(now);
    syncBattlePlaytime();
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  const countdown = h('div', { class: 'bt-countdown display' }); ui.overlay.appendChild(countdown); ui.root.classList.add('bt-opening');
  const fightText = isCoop
    ? isSolo
      ? (chest ? '挑战星光宝箱！' : dragon ? '挑战云海巨龙！' : '击败' + boss + '！')
      : (chest ? '一起开宝箱！' : dragon ? '唤醒云海巨龙！' : '一起击败' + boss + '！')
    : 'FIGHT!';
  const showCount = (text: string, sound: 'countdown' | 'fight'): void => { countdown.textContent = text; countdown.className = `bt-countdown display${text === fightText ? ' bt-fight' : ''}`; replay(countdown, 'bt-count-pop'); ctx.audio.play(sound); };
  later(() => showCount('3', 'countdown'), 1200); later(() => showCount('2', 'countdown'), 1900); later(() => showCount('1', 'countdown'), 2600); later(() => showCount(fightText, 'fight'), 3300);
  // O04 开场报名词：P1 0ms / P2 700ms 错开，任一按键或触控立即全停，宁可不听见也不挡第一题
  if (!charVoiceOff()) {
    preloadCharVoice(activePlayers.map(p => chars[p].id), ['name', 'call', 'super', 'end']);
    for (const p of activePlayers) {
      later(() => speakCharVoice(chars[p].id, 'call', { muted: charVoiceOff(), rate: charVoiceRate(p) }), p === 'p1' ? 0 : 700);
    }
    const stopIntroVoice = (): void => stopCharVoice();
    window.addEventListener('keydown', stopIntroVoice, { once: true });
    window.addEventListener('pointerdown', stopIntroVoice, { once: true });
    unbinds.push(() => {
      window.removeEventListener('keydown', stopIntroVoice);
      window.removeEventListener('pointerdown', stopIntroVoice);
    });
    later(() => {
      window.removeEventListener('keydown', stopIntroVoice);
      window.removeEventListener('pointerdown', stopIntroVoice);
    }, 3000);
  }
  later(() => {
    countdown.remove(); ui.root.classList.remove('bt-opening');
    ctx.audio.setBgmLayer(isCoop ? 'boss' : 'normal', world?.melody);
    ctx.audio.startBgm(isCoop ? 'boss' : 'battle');
    comboIntensity.p1 = 0; comboIntensity.p2 = 0;
    syncBgmIntensity();
    events(coop ? coop.start(performance.now()) : engine.start(performance.now()));
    if (!params.trial) track({ e: 'first-q', pid: metricPid });
  }, 3900);

  const auto = !params.trial && !isCoop && /(^|&)demo=auto(?:&|$)/.test(location.hash.split('?')[1] || '');
  if (auto) {
    let turn = 0;
    const step = (): void => {
      if (disposed || koStarted) return;
      if (!paused && engine.state.status === 'fighting') PLAYERS.forEach((p) => {
        const state = engine.state.players[p];
        if (state.phase === 'answering' && state.question && !ui.players[p].locked) {
          const index = p === 'p2' && turn % 4 === 2 ? (state.question.answerIndex + 1) % 4 : state.question.answerIndex; answer(p, index);
        }
      });
      turn += 1; later(step, 140);
    };
    later(step, 4050);
  }
  // 宣传片用（从 #home?demo=show 进来）：模拟两个真人的节奏——1.3～2.9 秒答一题，基础正确率约 78%，
  // 血量落后 300 以上的一方手感变好、领先 500 以上的一方容易失误，让比分咬住；大招攒满自动释放
  const show = !params.trial && !isCoop && /(^|&)demo=show(?:&|$)/.test(location.hash.split('?')[1] || '');
  if (show) {
    const seedMatch = /(?:^|&)seed=(\d+)/.exec(location.hash.split('?')[1] || '');
    const rnd = mulberry32(seedMatch ? Number(seedMatch[1]) : 20261202);
    const span: Record<PlayerId, [number, number]> = { p1: [1300, 2800], p2: [1350, 2900] };
    const hitRate = (p: PlayerId): number => {
      const gap = engine.state.players[p === 'p1' ? 'p2' : 'p1'].hp - engine.state.players[p].hp;
      return 0.78 + (gap > 300 ? 0.14 : 0) - (gap < -500 ? 0.18 : 0);
    };
    const plan: Record<PlayerId, { qid: number; at: number }> = { p1: { qid: -1, at: 0 }, p2: { qid: -1, at: 0 } };
    const tick = (): void => {
      if (disposed || koStarted) return;
      const now = performance.now();
      if (!paused && engine.state.status === 'fighting') PLAYERS.forEach((p) => {
        const st = engine.state.players[p];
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
  if (coop) {
    hp('p1', coop.state.players.p1.hp, false);
    hp('p2', coop.state.players.p2.hp, false);
    syncCoopHud();
  } else {
    hp('p1', engine.state.players.p1.hp, false); hp('p2', engine.state.players.p2.hp, false);
    charge('p1', engine.state.players.p1.charge, engine.state.players.p1.superReady); charge('p2', engine.state.players.p2.charge, engine.state.players.p2.superReady);
  }
  return () => {
    window.removeEventListener('pagehide', onPageHide);
    flushPlaytime();
    let quitLog: ReturnType<MatchRecorder['flush']> | null = null;
    if (!recorder.isFlushed && recorder.hasStarted) {
      try {
        const quitSummary = coop ? coop.summary() : (engine ? engine.summary() : null);
        if (quitSummary) {
          const qWinner: 0 | 1 | null = 'winner' in quitSummary
            ? (quitSummary.winner === 'p1' ? 0 : quitSummary.winner === 'p2' ? 1 : null)
            : null;
          quitLog = recorder.flush(quitSummary, {
            reason: 'quit',
            winner: qWinner,
            actions: {
              p1: { burst: actions.p1.burst, boost: actions.p1.boost, ward: actions.p1.ward, assist: actions.p1.assist },
              p2: { burst: actions.p2.burst, boost: actions.p2.boost, ward: actions.p2.ward, assist: actions.p2.assist },
            },
          });
        }
      } catch {
        // 记录失败不影响退出流程
      }
    }
    if (!metricEnded && !params.trial) {
      const quitSummary = coop ? coop.summary() : (engine ? engine.summary() : null);
      const ms = quitSummary ? quitSummary.durationMs : 0;
      const quitAnswered: [number, number] = quitSummary
        ? [quitSummary.players.p1.answered, quitSummary.players.p2.answered]
        : [0, 0];
      track({
        e: 'end', mode: metricMode, ms, done: false, acc: [0, 0], answered: quitAnswered, missed: 0,
        reason: 'quit', winner: null,
        heroes: [params.chars.p1, params.chars.p2],
        dur: quitLog ? quitLog.cfg.duration : undefined,
        sec: quitLog ? quitLog.cfg.secPerQ : params.config.timePerQuestion,
        ai: params.ai ?? null,
        sudden: recorder.enteredSudden,
        ...(takeoverJoinedNotice ? { aiTakeover: true } : {}),
        pid: metricPid,
      });
    }
    saveMastery(null, false);
    disposed = true; ui.stopAmbient(); ui.battleFx.dispose(); battleStage.dispose(); coopFx.dispose(); stopListening(); stopSpeaking(); stopCharVoice(); cancelAnimationFrame(raf); timers.forEach((id) => window.clearTimeout(id)); timers.clear();
    unbinds.forEach((fn) => fn()); window.removeEventListener('keydown', keydown);
    superDuckCount = 0; comboIntensity.p1 = 0; comboIntensity.p2 = 0;
    syncSuperDuck(); ctx.audio.setBgmIntensity(0); ctx.audio.setBgmLayer('normal'); ctx.audio.stopBgm();
  };
};
