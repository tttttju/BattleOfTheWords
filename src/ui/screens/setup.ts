import { series, seriesPage } from '../common/hero-series';
import { portraitStyle } from '../common/portrait';
import { stopAll } from '../../audio/char-voice';
import { paintPixiu, pixiuLevel } from '../common/pixiu';
import { appearanceLevel, profileKey } from '../../core/progression/collection';
import { BOOK_ORDER as GUARDIANS, progress, available } from '../../core/progression/guardians';
import { FEAT_ADV_RULES, FEAT_COOP, FEAT_ROSTER_EXTRA } from '../../core/platform/features';
import { getUnlockProfile } from '../../core/progression/unlocks';
import { heroBook } from '../common/guardian-book';
import { guideFor } from '../../core/guide/guide';
import { guideButton } from '../common/guide';
import { PLAY_LABELS, QUESTION_LABELS } from '../../core/battle/modes';
import { expedition, FOREST, stageView, unlocked } from '../../core/modes/forest';
import { rememberGame } from '../../core/battle/last-game';
import { icon } from '../common/icons';
import { openPlaytimeModal, openRestLockModal } from '../modals/playtime-modal';
import { formatRemainingBadge, getPlaytimeStatus } from '../../core/learning/playtime';
import { wordClip } from '../../audio/word-clips';
import { localEnglishVoice, readLocalWord, readSystemWord } from '../../audio/listening';
import type { MountFn } from '../../app';
import { pickExtraCharacter } from './character-picker';
import { loadCustomCharacter } from '../../core/progression/custom-character';
import { CHARACTERS, CHARACTER_GROUPS, characterFor, type CharacterGroup } from '../../characters';
import { drawPair } from '../../core/battle/roster';
import { rosterButton, selectPlayer } from './roster';
import { AI_PROFILES, adaptiveAiFromProfile } from '../../core/battle/ai';
import { CHOICE_PACKS, choicePackById, choicePackFor, choicePacksForSubject, isBuiltinChoicePack, studyForPack, studyGradesFor } from '../../data/choice-packs';
import { ENGLISH_STUDY_GRADES, englishStudyForList } from '../../data/english-grades';
import { ENGLISH_CHOICE_PACKS, type EnglishChoicePack } from '../../data/english-phonics';
import { openPlacementModal } from '../modals/placement-modal';
import type { StudyGrade, WordGrade } from '../../data/study-catalog';
import { englishSelection, selectedPack } from '../../core/questions/study';
import { loadRoster } from '../../core/platform/storage';
import { loadMastery } from '../../core/learning/mastery';
import { choicePackKeys, packGraduated, tierForChoicePackDifficulty, tierForWordList, wordListKeys } from '../../core/learning/tier';
import { gradBadge, tierBadge } from '../common/tier-badges';
import { DEFAULT_CONFIG, CHOICE_DIFFICULTY_LABELS, CHOICE_SUBJECTS, COOP_MAX_HP, HP_PRESETS, SUBJECT_LABELS } from '../../core/types';
import type {
  AiDifficulty,
  BattleParams,
  CharacterId,
  BuiltinCharacterId,
  ChoiceDifficulty,
  ChoicePack,
  ChoiceSubject,
  CustomCharacterId,
  PlayMode,
  PlayerId,
  QuestionMode,
  Settings,
  Subject,
  WordList,
} from '../../core/types';
import {
  CAMBRIDGE_LEVELS,
  cambridgeLevelById,
  cambridgeLevelToWordList,
  type CambridgeLevelId,
} from '../../data/cambridge';
import { mergeWordLists, validateForBattle } from '../../core/questions/wordlist';
import {
  COOP_AMBUSH_INTERVAL_MS, COOP_ENRAGED_INTERVAL_MS, COOP_RAGE_MAX, COOP_SMASH_HITS,
  COOP_TARGET_HITS_DEFAULT,
  COOP_TARGET_HITS_MAX,
  COOP_TARGET_HITS_MIN,
  normalizeCoopTargetHits,
} from '../../core/battle/coop';
import { countWordPics, filterWordsWithPics } from '../../data/word-pics';
import { h, onTap } from '../common/dom';
import { backButton } from '../common/back-button';

import { trait } from '../../core/battle/heroes';
import { createDragon } from '../../core/battle/dragon';

type GradeFilter = 'all' | 'grade' | '小学' | 'cambridge' | 'special' | '初中' | '高中' | 'mine';

const MODE_ITEMS = (Object.keys(QUESTION_LABELS) as (keyof typeof QUESTION_LABELS)[]).map(value => ({ value, label: QUESTION_LABELS[value] }));

const SUBJECTS: Subject[] = ['english', ...CHOICE_SUBJECTS];
const DIFFICULTIES: ChoiceDifficulty[] = ['basic', 'intermediate', 'challenge'];

const PLAY_MODE_ITEMS = (Object.keys(PLAY_LABELS) as (keyof typeof PLAY_LABELS)[]).map(value => ({ value, label: PLAY_LABELS[value] }));

const HP_ITEMS: { value: number; label: string }[] = HP_PRESETS.map(p => ({ value: p.hp, label: `${p.name} · ${p.minutes} 分钟` }));

/** 档位对应的决胜时刻（秒）；血量不在预设里时按标准档。 */
function suddenDeathFor(hp: number): number {
  const preset = HP_PRESETS.find(p => p.hp === hp) ?? HP_PRESETS[1];
  return preset.suddenDeathSec;
}

/** 合作局击数预设：常用档位一键跳，精确调整交给步进器。 */
const COOP_TARGET_PRESETS = [9, 18, 30, 50];

const TIME_ITEMS: { value: number; label: string }[] = [
  { value: 5, label: '5 秒' },
  { value: 8, label: '8 秒' },
  { value: 10, label: '10 秒' },
  { value: 15, label: '15 秒' },
  { value: 0, label: '不限时' },
];

const FILTER_ITEMS: { value: GradeFilter; label: string }[] = [
  { value: 'grade', label: '同步年级' },
  { value: '小学', label: '小学主题' },
  { value: 'special', label: '拼读与句选' },
  { value: 'cambridge', label: '剑桥分级' },
  { value: 'mine', label: '我的词表' },
  { value: 'all', label: '全部' },
];

const CAMBRIDGE_KID_TAGS: Record<CambridgeLevelId, string> = {
  starters: '★ 启蒙',
  movers: '★★ 起步',
  flyers: '★★★ 进阶',
  ket: '★★★★ 提升',
  pet: '★★★★★ 挑战',
};

function matchFilter(list: WordList, filter: GradeFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'mine') return !list.builtin;
  if (filter === '小学') return list.grade === '小学' && list.listGroup !== 'advanced';
  return list.grade === filter;
}

export const mountSetup: MountFn = (root, ctx, request) => {
  ctx.audio.startBgm('lobby');
  const level = unlocked(request?.level) ? Number(request.level) : undefined;
  const stage = level === undefined ? undefined : FOREST[level];
  let solo = Boolean(stage && request?.solo);
  const settings: Settings = request?.replay ?? ctx.settings;
  let replay = Boolean(request?.replay);
  root.classList.add('bg-stripes', 'sc-setup');
  if (stage) root.classList.add('fr-prep');
  if (solo) root.classList.add('fr-solo');

  const { lists, byId, selected: initialLists } = englishSelection(settings);
  const savedIds = settings.selectedListIds;
  let multi = savedIds !== undefined;
  let selected = initialLists;
  let currentBadgeItems: Record<string, { b?: number } | undefined> = {};

  let filter: GradeFilter = 'all';
  let cambridgeLevel: CambridgeLevelId = 'starters';
  let cambridgeNewOnly = false;
  let englishGrade: WordGrade = ENGLISH_STUDY_GRADES[0];
  let englishTermIndex = 0; // 0 上册 / 1 下册 / -1 全年
  if (selected.length && selected[0].id.indexOf('builtin-english-grade-') === 0) {
    filter = 'grade';
    const study = englishStudyForList(selected[0].id);
    if (study) {
      englishGrade = study.grade;
      englishTermIndex = study.term ? study.grade.terms.indexOf(study.term) : -1;
    }
  }
  if (selected.length && selected[0].id.indexOf('builtin-cambridge-') === 0) {
    filter = 'cambridge';
    const rawId = selected[0].id;
    cambridgeNewOnly = rawId.slice(-4) === ':new';
    const parts = rawId.replace(/:new$/, '').split('-');
    if (cambridgeLevelById(parts[2])) cambridgeLevel = parts[2] as CambridgeLevelId;
  }

  let mode: QuestionMode = settings.config.mode;
  let subject: Subject = settings.subject || 'english';
  let choiceDifficulties = { ...settings.choiceDifficulties };
  let choicePackIds = { ...settings.choicePackIds };
  const lastStudyGrade: Partial<Record<ChoiceSubject, StudyGrade>> = {};
  const lastStudyOtherId: Partial<Record<ChoiceSubject, string>> = {};
  let maxHp = settings.config.maxHp;
  if (!HP_ITEMS.some((it) => it.value === maxHp)) maxHp = DEFAULT_CONFIG.maxHp; // 旧版存的血量档位，落到「标准」
  let timePerQuestion = settings.config.timePerQuestion;
  const savedSplit = settings.config.timePerQuestionByPlayer;
  let splitTime = Boolean(
    savedSplit && (typeof savedSplit.p1 === 'number' || typeof savedSplit.p2 === 'number'),
  );
  let p1Time = savedSplit && typeof savedSplit.p1 === 'number' ? savedSplit.p1 : 15;
  let p2Time = savedSplit && typeof savedSplit.p2 === 'number' ? savedSplit.p2 : 5;
  let p1Char: CharacterId = settings.chars.p1;
  let p2Char: CharacterId = settings.chars.p2;
  const requestedMode = request?.mode ?? (request?.coop ? 'coop' : undefined);
  const wantsCoop = FEAT_COOP && (requestedMode === 'coop' || requestedMode === 'dragon');
  let playMode: PlayMode = FEAT_COOP && (stage || wantsCoop || (!requestedMode && settings.playMode === 'coop')) ? 'coop' : 'duel';
  let fairPlay = settings.fairPlay !== false;
  let dragon = FEAT_COOP && (stage ? stage.kind === 'dragon' : requestedMode ? requestedMode === 'dragon' : playMode === 'coop' && Boolean(settings.dragonMode));
  let dragonLength = settings.dragonMode ?? 'short';
  const junior = () => subject === 'english'
    ? selected.some(list => /^builtin-english-grade-[12](?:-|$)/.test(list.id))
    : /-grade-[12]$/.test(studyForPack(currentPack(subject).id)?.grade.pack.id || '');
  const advanced = () => FEAT_ADV_RULES && playMode === 'duel' && advancedRules && !junior();
  let advancedRules = FEAT_ADV_RULES && settings.advancedRules === true;
  let coopTargetHits = normalizeCoopTargetHits(settings.coopTargetHits ?? COOP_TARGET_HITS_DEFAULT);
  let savedDuelTime: number | null = null; // 切去合作时记住对战的时限偏好
  if ((stage || wantsCoop) && settings.playMode !== 'coop') {
    savedDuelTime = timePerQuestion;
    timePerQuestion = 0;
  }
  let aiMode: AiDifficulty | null = settings.ai || null;
  let nameP1 = settings.names.p1 || '';
  let nameP2 = settings.names.p2 || '';

  let toastTimer = 0;

  const buildBattleConfig = () => {
    const next = {
      ...settings.config,
      mode: mode,
      maxHp: maxHp,
      suddenDeathSec: suddenDeathFor(maxHp),
      suddenMultiplier: DEFAULT_CONFIG.suddenMultiplier,
      timePerQuestion: timePerQuestion,
      // 进阶规则关闭时把强化倍率关掉（≤1 即不生效），其余新规则常开。
      boostMultiplier: advanced() ? DEFAULT_CONFIG.boostMultiplier : 1,
      boostQuestions: advanced() ? DEFAULT_CONFIG.boostQuestions : 0,
    };
    if (splitTime) {
      next.timePerQuestionByPlayer = { p1: p1Time, p2: p2Time };
    } else {
      delete next.timePerQuestionByPlayer;
    }
    return next;
  };

  const matchupP1Img = h('img', { class: 'sc-vs-avatar', alt: '', draggable: 'false' }) as HTMLImageElement;
  const matchupP2Img = h('img', { class: 'sc-vs-avatar', alt: '', draggable: 'false' }) as HTMLImageElement;
  const matchupP1Name = h('strong', { class: 'sc-vs-name cn-strong' });
  const matchupP2Name = h('strong', { class: 'sc-vs-name cn-strong' });
  const matchupP1Sub = h('span', { class: 'sc-vs-sub' });
  const matchupP2Sub = h('span', { class: 'sc-vs-sub' });
  const matchupP1Card = h(
    'div',
    { class: 'sc-vs-side sc-vs-p1 is-pickable', role: 'button', tabIndex: 0, title: '点击切换 P1 玩家' },
    h('div', { class: 'sc-vs-frame' }, matchupP1Img),
    h('div', { class: 'sc-vs-meta' }, h('span', { class: 'sc-vs-tag display' }, 'P1'), matchupP1Name, matchupP1Sub),
  );
  const matchupP2Card = h(
    'div',
    { class: 'sc-vs-side sc-vs-p2', role: 'button', tabIndex: 0 },
    h('div', { class: 'sc-vs-meta' }, h('span', { class: 'sc-vs-tag display' }, 'P2'), matchupP2Name, matchupP2Sub),
    h('div', { class: 'sc-vs-frame' }, matchupP2Img),
  );
  const matchupMid = h('div', { class: 'sc-vs-mid display' }, 'VS');
  const matchupStrip = h(
    'div',
    { class: 'sc-matchup' },
    matchupP1Card,
    matchupMid,
    matchupP2Card,
  );
  const traits = h('div', { class: 'sc-talents' });
  const syncMatchup = (pulseSide?: PlayerId) => {
    const seats = { names: { p1: nameP1, p2: nameP2 }, ai: aiMode, chars: { p1: p1Char, p2: p2Char } };
    const c1 = characterFor(p1Char, appearanceLevel(seats, 'p1'));
    const c2 = characterFor(p2Char, appearanceLevel(seats, 'p2'));
    traits.hidden = !advanced() && !dragon;
    traits.textContent = dragon
      ? solo
        ? (p1Char === 'chime' ? '音 · 破盾后回 150 血' : '按顺序完成 4 步：亮星 → 破盾 → 蓄力 → 终极一击')
        : (p1Char === 'chime' || p2Char === 'chime' ? '音 · 合力破盾后全队回 150 血' : '支援答对回 120 血 · 每两次支援回 240 血')
      : c1.nameZh + ' · ' + trait(c1.id) + '　｜　' + c2.nameZh + ' · ' + trait(c2.id);
    matchupMid.hidden = solo;
    matchupP2Card.hidden = solo;
    matchupP1Img.src = c1.portrait;
    Object.assign(matchupP1Img.style, portraitStyle(c1.id));
    matchupP2Img.src = c2.portrait;
    Object.assign(matchupP2Img.style, portraitStyle(c2.id));
    if (c1.id === 'pixiu') paintPixiu(matchupP1Img, pixiuLevel(profileKey(seats,'p1')));
    if (c2.id === 'pixiu' && !aiMode) paintPixiu(matchupP2Img, pixiuLevel(profileKey(seats,'p2')));
    matchupP1Card.style.setProperty('--vs-accent', c1.color);
    matchupP2Card.style.setProperty('--vs-accent', c2.color);
    matchupP1Name.textContent = nameP1.trim() || c1.nameZh;
    matchupP1Sub.textContent = (nameP1.trim() ? c1.nameZh : '游客') + ' · 点换人';
    const p2Label = aiMode ? AI_PROFILES[aiMode].label : nameP2.trim() || c2.nameZh;
    matchupP2Name.textContent = p2Label;
    const p2Pickable = !aiMode && !solo;
    matchupP2Card.classList.toggle('is-pickable', p2Pickable);
    matchupP2Card.title = p2Pickable ? '点击切换 P2 玩家' : '';
    matchupP2Sub.textContent = aiMode
      ? c2.nameZh + (playMode === 'coop' ? ' · AI 队友' : ' · AI 对手')
      : (nameP2.trim() ? c2.nameZh : '游客') + (p2Pickable ? ' · 点换人' : '');
    matchupP2Card.querySelector('.sc-vs-tag')!.textContent = aiMode ? 'AI' : 'P2';
    if (pulseSide) {
      const target = pulseSide === 'p1' ? matchupP1Card : matchupP2Card;
      target.classList.remove('is-pop');
      void target.offsetWidth;
      target.classList.add('is-pop');
    }
  };

  let rulesExpanded = false;
  let syncRulesSummary: (() => void) | undefined;
  const persist = () => {
    if (replay) return;
    ctx.updateSettings({
      subject,
      choiceDifficulties: Object.keys(choiceDifficulties).length ? choiceDifficulties : undefined,
      choicePackIds: Object.keys(choicePackIds).length ? choicePackIds : undefined,
      playMode: stage ? settings.playMode : playMode,
      fairPlay,
      advancedRules,
      dragonMode: stage ? settings.dragonMode : dragon ? dragonLength : undefined,
      coopTargetHits,
      lastListId: selected.length ? selected[0].id : null,
      selectedListIds: multi ? selected.map(list => list.id) : undefined,
      ai: aiMode,
      chars: { p1: p1Char, p2: p2Char },
      names: { p1: nameP1, p2: nameP2 },
      config: stage ? { ...settings.config, mode } : buildBattleConfig(),
    });
    syncMatchup();
    if (syncRulesSummary) syncRulesSummary();
  };
  persist();

  const showToast = (msg: string) => {
    const old = root.querySelector('.toast');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    const t = h('div', { class: 'toast' }, msg);
    root.appendChild(t);
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      if (t.parentNode) t.parentNode.removeChild(t);
      toastTimer = 0;
    }, 2400);
  };

  const tap = () => ctx.audio.play('tap');

  const grid = h('div', { class: 'sc-list-grid' });

  const subjects = h('div', { class: 'sc-subjects', role: 'group', 'aria-label': '选择学科' });
  let selectedEnglishChoicePack: EnglishChoicePack | null = null;
  const subjectButtons = SUBJECTS.map(value => {
    const button = h('button', { class: 'chip', type: 'button' }, SUBJECT_LABELS[value]);
    onTap(button, () => {
      tap();
      subject = value;
      stopPreview?.();
      persist();
      renderGrid();
    });
    subjects.appendChild(button);
    return { value, button };
  });
  const placementBtn = h('button', { class: 'btn btn-ghost sc-placement-btn', type: 'button', title: '30 秒 5 题测出最适合的年级与难度' }, '测一测适合哪一关');
  onTap(placementBtn, () => {
    tap();
    openPlacementModal({
      subject,
      root,
      muted: ctx.settings.muted,
      onApply: (res) => {
        subject = res.subject;
        aiMode = res.recommendedAi;
        if (res.subject === 'english') {
          const special = ENGLISH_CHOICE_PACKS.find((p) => p.id === res.recommendedPackId);
          if (special) {
            selectedEnglishChoicePack = special;
            filter = 'special';
          } else {
            selectedEnglishChoicePack = null;
            const targetList = byId.get(res.recommendedPackId) || ENGLISH_STUDY_GRADES[Math.max(0, Math.min(ENGLISH_STUDY_GRADES.length - 1, res.recommendedGrade - 1))]?.list;
            if (targetList) {
              selected = [targetList];
              multi = false;
              const matchedGrade = ENGLISH_STUDY_GRADES.find((g) => g.list.id === targetList.id);
              if (matchedGrade) {
                englishGrade = matchedGrade;
                englishTermIndex = -1;
                filter = 'grade';
              }
            }
          }
          for (let j = 0; j < FILTER_ITEMS.length; j++) {
            filterChips[j].className = 'chip' + (FILTER_ITEMS[j].value === filter ? ' on' : '');
          }
        } else {
          choicePackIds = { ...choicePackIds, [res.subject]: res.recommendedPackId };
          choiceDifficulties = { ...choiceDifficulties, [res.subject]: res.recommendedDifficulty };
        }
        syncAiUi();
        persist();
        renderGrid();
        showToast(`已为你配好：${res.recommendedPackName}（${AI_PROFILES[res.recommendedAi].label}）`);
      },
    });
  });

  const packChooser = h('div', { class: 'sc-chip-row sc-pack-chooser', role: 'group', 'aria-label': '选择题包' });
  const studyGradeButtons = h('div', { class: 'sc-study-grades', role: 'group', 'aria-label': '选择年级' });
  const studyTermButtons = h('div', { class: 'sc-study-terms', role: 'group', 'aria-label': '选择册别' });
  const studyTopicButtons = h('div', { class: 'sc-study-topics', role: 'group', 'aria-label': '选择知识点' });
  const studyPicker = h('div', { class: 'sc-study-picker' }, studyGradeButtons, studyTermButtons, studyTopicButtons);
  const customHint = h('div', { class: 'sc-pack-custom-hint' });
  const packTitle = h('div', { class: 'sc-pack-heading cn-strong' });
  const packLevels = h('div', { role: 'group', 'aria-label': '选择题目难度' }, packTitle, customHint);
  const levelButtons = DIFFICULTIES.map(value => {
    const skill = h('span', { class: 'sc-pack-level-skill' });
    const count = h('span', { class: 'sc-pack-level-count' });
    const tierEl = h('span', { class: 'sc-tier-badge', hidden: 'true' }, '');
    const button = h('button', { class: 'sc-list-card sc-pack-level', type: 'button' },
      h('span', { class: 'sc-pack-level-name cn-strong' }, CHOICE_DIFFICULTY_LABELS[value]),
      tierEl, skill, count,
    );
    onTap(button, () => {
      if (subject === 'english') return;
      tap();
      choiceDifficulties = { ...choiceDifficulties, [subject]: value };
      renderPackLevels();
      persist();
    });
    packLevels.appendChild(button);
    return { value, button, skill, count, tierEl };
  });
  function currentPack(packSubject: ChoiceSubject): ChoicePack {
    return selectedPack(packSubject, choicePackIds[packSubject]);
  }
  function choosePack(pack: ChoicePack): void {
    tap();
    choicePackIds = { ...choicePackIds, [pack.subject]: pack.id };
    persist();
    renderPackChooser();
    renderPackLevels();
    syncFairUi();
  }
  function studyPick(label: string, selected: boolean, select: () => void, count?: number): HTMLButtonElement {
    const button = h('button', { class: 'chip sc-study-pick' + (selected ? ' on' : ''), type: 'button', 'aria-pressed': String(selected) },
      h('span', null, label), count === undefined ? null : h('small', null, `${count} 题`));
    onTap(button, select);
    button.addEventListener('click', event => { if (event.detail === 0) select(); });
    return button;
  }
  function renderStudyPicker(current: ChoicePack, grades: readonly StudyGrade[]): void {
    const study = studyForPack(current.id);
    const packSubject = current.subject;
    if (study) lastStudyGrade[packSubject] = study.grade;
    else lastStudyOtherId[packSubject] = current.id;
    const gradeToShow = lastStudyGrade[packSubject] ?? grades[0];
    studyGradeButtons.innerHTML = '';
    studyTermButtons.innerHTML = '';
    studyTopicButtons.innerHTML = '';
    for (const grade of grades) {
      studyGradeButtons.appendChild(studyPick(grade.pack.name, study?.grade === grade, () => {
        if (study?.grade !== grade) choosePack(grade.terms[0].pack);
      }));
    }
    for (const term of gradeToShow.terms) {
      studyTermButtons.appendChild(studyPick(term.name, study?.term === term, () => choosePack(term.pack)));
    }
    studyTermButtons.appendChild(studyPick('全年', Boolean(study && !study.term), () => choosePack(gradeToShow.pack)));
    studyTermButtons.appendChild(studyPick('专题与自建', !study, () => {
      const saved = lastStudyOtherId[packSubject];
      const other = saved ? choicePackById(saved) : null;
      choosePack(other?.subject === packSubject ? other : CHOICE_PACKS[packSubject].pack);
    }));
    const term = study?.term;
    studyTopicButtons.hidden = !term;
    if (!term) return;
    studyTopicButtons.appendChild(studyPick('整册综合', !study.topic, () => choosePack(term.pack), term.pack.questions.length));
    for (const topic of term.topics) {
      studyTopicButtons.appendChild(studyPick(topic.name, study.topic === topic, () => choosePack(topic.pack), topic.pack.questions.length));
    }
  }
  function renderPackChooser(): void {
    if (subject === 'english') return;
    const packSubject: ChoiceSubject = subject;
    const current = currentPack(packSubject);
    const grades = studyGradesFor(packSubject);
    const scrollTop = packChooser.scrollTop;
    packChooser.innerHTML = '';
    packChooser.classList.toggle('sc-study-pack-chooser', grades.length > 0);
    if (grades.length) {
      renderStudyPicker(current, grades);
      packChooser.hidden = Boolean(studyForPack(current.id));
      if (packChooser.hidden) return;
      for (const pack of choicePacksForSubject(packSubject)) {
        if (!studyForPack(pack.id)) {
          const desc = [pack.gradeRange, pack.unit].filter(Boolean).join(' · ');
          const btn = h(
            'button',
            { class: 'chip sc-study-pick' + (pack.id === current.id ? ' on' : ''), type: 'button', 'aria-pressed': String(pack.id === current.id) },
            h('span', null, pack.name),
            h('small', null, pack.gradeRange || `${pack.questions.length} 题`),
          );
          onTap(btn, () => choosePack(pack));
          btn.addEventListener('click', event => { if (event.detail === 0) choosePack(pack); });
          if (desc) btn.title = `${pack.name} · ${desc}（${pack.questions.length} 题）`;
          packChooser.appendChild(btn);
        }
      }
      packChooser.scrollTop = scrollTop;
      return;
    }
    packChooser.hidden = false;
    for (const pack of choicePacksForSubject(packSubject)) {
      const chip = h('button', { class: 'chip' + (pack.id === current.id ? ' on' : ''), type: 'button' }, pack.name);
      onTap(chip, () => choosePack(pack));
      packChooser.appendChild(chip);
    }
  }
  function renderPackLevels(): void {
    if (subject === 'english') return;
    const packSubject: ChoiceSubject = subject;
    const pack = currentPack(packSubject);
    const study = studyForPack(pack.id);
    packLevels.classList.toggle('sc-study-levels', studyGradesFor(packSubject).length > 0);
    packLevels.classList.toggle('sc-study-specialty', packSubject === 'chinese' && !study);
    packLevels.hidden = Boolean(study?.term) || pack.packGroup === 'stage';
    if (packLevels.hidden) return;
    const builtin = isBuiltinChoicePack(pack);
    const difficulty = choiceDifficulties[packSubject] || 'intermediate';
    const graduated = packGraduated(currentBadgeItems, choicePackKeys(pack));
    packTitle.textContent = pack.name + (study ? '全年' : builtin ? '' : ' · 自建');
    const titleGrad = gradBadge(graduated);
    if (titleGrad) packTitle.appendChild(titleGrad);
    customHint.hidden = builtin;
    customHint.textContent = builtin ? '' : '共 ' + pack.questions.length + ' 题 · 双倍荣耀分 · 直接开战';
    const gradeSkills: Record<ChoiceDifficulty, string> = { basic: '基础练习', intermediate: '熟练提升', challenge: '综合挑战' };
    levelButtons.forEach(({ value, button, skill, count, tierEl }) => {
      button.hidden = !builtin;
      const active = value === difficulty;
      button.classList.toggle('on', active);
      button.setAttribute('aria-pressed', String(active));
      const tier = tierForChoicePackDifficulty(pack, value);
      tierEl.hidden = tier <= 1;
      tierEl.textContent = (tier === 2 ? '双倍' : tier + ' 倍') + '荣耀分';
      skill.textContent = study ? gradeSkills[value] : CHOICE_PACKS[packSubject].skills[value];
      count.textContent = pack.questions.filter(entry => entry.difficulty === value).length + ' 题';
    });
  }

  const multiBtn = h('button', { class: 'btn btn-ghost sc-multi-btn', type: 'button' });
  const summary = h('div', { class: 'sc-selection-summary', 'aria-live': 'polite' });
  const cambridgeBar = h('div', { class: 'sc-cambridge-bar' });
  const title = h('div', { class: 'sc-setup-h1 cn-strong' });
  const heading = h('div', { class: 'panel-title' });
  let words = selected.length ? selected[0].words : [];
  const renderCambridgeBar = () => {
    const level = cambridgeLevelById(cambridgeLevel) || CAMBRIDGE_LEVELS[0];
    const allCount = cambridgeLevelToWordList(level, false).words.length;
    const newCount = cambridgeLevelToWordList(level, true).words.length;
    const hasReview = allCount > newCount;
    cambridgeBar.innerHTML = '';

    const lvRow = h('div', { class: 'sc-cambridge-levels', role: 'tablist', 'aria-label': '剑桥英语等级' });
    for (let i = 0; i < CAMBRIDGE_LEVELS.length; i++) {
      (function (lv) {
        const on = lv.id === level.id;
        const btn = h(
          'button',
          { class: 'sc-cambridge-lv' + (on ? ' on' : ''), type: 'button', role: 'tab', 'aria-selected': String(on) },
          h('strong', { class: 'display' }, lv.name),
          h('small', null, CAMBRIDGE_KID_TAGS[lv.id]),
        );
        onTap(btn, () => {
          if (cambridgeLevel === lv.id) return;
          tap();
          cambridgeLevel = lv.id;
          renderGrid();
        });
        lvRow.appendChild(btn);
      })(CAMBRIDGE_LEVELS[i]);
    }

    const newToggle = h(
      'button',
      {
        class: 'sc-time-toggle sc-cambridge-new' + (cambridgeNewOnly && hasReview ? ' on' : ''),
        type: 'button',
        disabled: !hasReview,
      },
      hasReview ? (cambridgeNewOnly ? '只练新词：开' : '只练本级新词') : '本册均为新词',
    );
    if (hasReview) {
      onTap(newToggle, () => {
        tap();
        cambridgeNewOnly = !cambridgeNewOnly;
        // 同步切换已选中的剑桥卡片版本
        selected = selected.map((item) => {
          if (item.id.indexOf('builtin-cambridge-') !== 0) return item;
          const baseId = item.id.replace(/:new$/, '');
          const nextId = cambridgeNewOnly ? baseId + ':new' : baseId;
          return byId.get(nextId) || item;
        });
        persist();
        renderGrid();
      });
    }

    cambridgeBar.appendChild(lvRow);
    cambridgeBar.appendChild(
      h('div', { class: 'sc-cambridge-meta' },
        h('span', { class: 'sc-cambridge-goal' }, `${level.name}（${CAMBRIDGE_KID_TAGS[level.id]}）：${level.goal}`),
        newToggle,
      ),
    );
  };
  const picBadge = (listWords: WordList['words']) => {
    if (mode !== 'pic2en') return null;
    const n = countWordPics(listWords);
    return h('span', { class: 'sc-pic-badge' + (n >= 4 ? ' is-ready' : ' is-low') }, `有图 ${n}/${listWords.length}`);
  };
  const appendListCard = (list: WordList, spanFull: boolean, subTag: string, subText: string) => {
    const on = selected.some((item) => item.id === list.id);
    const tier = tierForWordList(list);
    const graduated = packGraduated(currentBadgeItems, wordListKeys(list));
    const card = h('div', { class: 'sc-list-card' + (spanFull ? ' sc-cambridge-full' : '') + (on ? ' on' : '') },
      h('div', { class: 'sc-list-name cn-strong' }, list.name),
      (tier > 1 || graduated) ? h('div', { class: 'sc-list-badge-row' }, tierBadge(tier), gradBadge(graduated)) : null,
      h('div', { class: 'sc-list-meta' },
        h('span', { class: 'sc-tag' }, subTag),
        h('span', { class: 'sc-list-unit' }, subText),
        picBadge(list.words),
        h('span', { class: 'sc-list-count' }, list.words.length + ' 词'),
      ),
    );
    onTap(card, () => {
      tap();
      if (!multi) selected = [list];
      else if (on) selected = selected.filter((item) => item.id !== list.id);
      else selected.push(list);
      persist();
      renderGrid();
    });
    grid.appendChild(card);
  };
  const englishBar = h('div', { class: 'sc-cambridge-bar sc-english-bar' });
  const renderEnglishBar = () => {
    englishBar.innerHTML = '';
    const lvRow = h('div', { class: 'sc-cambridge-levels', role: 'tablist', 'aria-label': '英语年级' });
    for (let i = 0; i < ENGLISH_STUDY_GRADES.length; i++) {
      (function (grade: WordGrade) {
        const on = grade === englishGrade;
        const total = grade.terms[0].list.words.length + grade.terms[1].list.words.length;
        const btn = h('button', { class: 'sc-cambridge-lv' + (on ? ' on' : ''), type: 'button', role: 'tab', 'aria-selected': String(on) },
          h('strong', { class: 'cn-strong' }, grade.list.name),
          h('small', null, total + ' 词'),
        );
        onTap(btn, () => {
          if (grade === englishGrade) return;
          tap();
          englishGrade = grade;
          renderGrid();
        });
        lvRow.appendChild(btn);
      })(ENGLISH_STUDY_GRADES[i]);
    }
    const termRow = h('div', { class: 'sc-chip-row sc-english-terms' });
    const termItems = [{ idx: 0, label: '上册' }, { idx: 1, label: '下册' }, { idx: -1, label: '全年' }];
    for (let i = 0; i < termItems.length; i++) {
      (function (item) {
        const chip = h('button', { class: 'sc-time-toggle' + (englishTermIndex === item.idx ? ' on' : ''), type: 'button' }, item.label);
        onTap(chip, () => {
          if (englishTermIndex === item.idx) return;
          tap();
          englishTermIndex = item.idx;
          renderGrid();
        });
        termRow.appendChild(chip);
      })(termItems[i]);
    }
    englishBar.appendChild(lvRow);
    englishBar.appendChild(termRow);
    englishBar.appendChild(h('div', { class: 'sc-cambridge-meta' },
      h('span', { class: 'sc-cambridge-goal' }, englishGrade.list.name + '：' + englishGrade.list.unit),
    ));
  };
  const renderGrid = () => {
    currentBadgeItems = loadMastery().players[(nameP1 || '').trim()]?.items || {};
    const usesPack = subject !== 'english';
    const isEnglishSpecial = !usesPack && filter === 'special';
    const isCambridge = !usesPack && filter === 'cambridge';
    const isEnglishGrade = !usesPack && filter === 'grade';
    if (!isEnglishSpecial) selectedEnglishChoicePack = null;
    else if (!selectedEnglishChoicePack) selectedEnglishChoicePack = ENGLISH_CHOICE_PACKS[0];
    subjectButtons.forEach(({ value, button }) => {
      const active = subject === value;
      button.classList.toggle('on', active);
      button.setAttribute('aria-pressed', String(active));
    });
    heading.hidden = usesPack;
    heading.textContent = 'WORD LIST';
    title.textContent = usesPack ? SUBJECT_LABELS[subject] + '题包' : '选词表';
    filterRow.hidden = grid.hidden = usesPack;
    multiBtn.hidden = usesPack || isEnglishSpecial;
    modeSection.hidden = usesPack || isEnglishSpecial;
    cambridgeBar.hidden = !isCambridge;
    englishBar.hidden = !isEnglishGrade;
    studyPicker.hidden = subject === 'english' || !studyGradesFor(subject).length;
    packChooser.hidden = !usesPack;
    packLevels.hidden = !usesPack;
    words = multi
      ? mergeWordLists(selected)
      : selected.length
        ? selected[0].words.map(word => ({
            en: word.en,
            zh: word.zh,
            ...(word.src ? { src: word.src } : { src: selected[0].id }),
          }))
        : [];
    syncPreview();
    syncPicCoverage();
    syncFairUi();
    syncMatchup();
    multiBtn.textContent = multi ? '退出多选' : '多选词表';
    multiBtn.setAttribute('aria-pressed', String(multi));
    summary.hidden = usesPack || isEnglishSpecial || !multi;
    summary.textContent = '已选 ' + selected.length + ' 份 · 合并共 ' + words.length + ' 词' +
      (mode === 'pic2en' ? ' · 有图 ' + countWordPics(words) + ' 词' : '');
    grid.innerHTML = '';
    if (usesPack) {
      renderPackChooser();
      renderPackLevels();
      return;
    }
    if (isEnglishSpecial) {
      for (const ep of ENGLISH_CHOICE_PACKS) {
        const on = selectedEnglishChoicePack?.id === ep.id;
        const card = h('div', { class: 'sc-list-card sc-cambridge-full' + (on ? ' on' : '') },
          h('div', { class: 'sc-list-name cn-strong' }, ep.name),
          h('div', { class: 'sc-list-meta' },
            h('span', { class: 'sc-tag' }, ep.gradeRange || '小学'),
            h('span', { class: 'sc-list-unit' }, ep.unit || '英语四选一专项'),
            h('span', { class: 'sc-list-count' }, ep.questions.length + ' 题'),
          ),
        );
        onTap(card, () => {
          tap();
          selectedEnglishChoicePack = ep;
          renderGrid();
        });
        grid.appendChild(card);
      }
      return;
    }
    if (isEnglishGrade) {
      renderEnglishBar();
      const wholeYear = englishTermIndex < 0;
      const term = wholeYear ? null : englishGrade.terms[englishTermIndex as 0 | 1];
      const fullList = term ? term.list : englishGrade.list;
      appendListCard(
        fullList,
        true,
        wholeYear ? '全年' : term!.name,
        wholeYear ? '上下册合计 · 全年综合' : `${term!.topics.length} 个主题 · 整册综合`,
      );
      if (term) {
        for (let i = 0; i < term.topics.length; i++) {
          const tp = term.topics[i];
          appendListCard(tp.list, false, englishGrade.list.name + term.name, tp.name + ' 主题');
        }
      }
      return;
    }
    if (isCambridge) {
      renderCambridgeBar();
      const level = cambridgeLevelById(cambridgeLevel) || CAMBRIDGE_LEVELS[0];
      const allCount = cambridgeLevelToWordList(level, false).words.length;
      const newCount = cambridgeLevelToWordList(level, true).words.length;
      const effectiveNewOnly = cambridgeNewOnly && allCount > newCount;
      const fullId = `builtin-cambridge-${level.id}-all` + (effectiveNewOnly ? ':new' : '');
      const fullList = byId.get(fullId)!;
      appendListCard(
        fullList,
        true,
        level.cefr,
        effectiveNewOnly ? `本册全部 ${level.topics.length} 个主题 · 只练本级新词` : `本册全部 ${level.topics.length} 个主题综合对战`,
      );
      for (let i = 0; i < level.topics.length; i++) {
        const tp = level.topics[i];
        const tid = tp.id + (effectiveNewOnly ? ':new' : '');
        const tList = byId.get(tid)!;
        const tpNew = tp.words.filter((w) => w.isNew).length;
        const unitDesc = effectiveNewOnly
          ? '本级新词'
          : tpNew < tp.words.length
            ? `含 ${tpNew} 新词`
            : '主题精选';
        appendListCard(tList, false, level.name, unitDesc);
      }
      return;
    }
    if (!lists.length) {
      grid.appendChild(
        h('div', { class: 'sc-empty' },
          h('div', { class: 'sc-empty-msg cn-strong' }, '还没有词表'),
          h('div', { class: 'sc-empty-sub dim' }, '请让家长在「家长中心 → 词表管理」中添加词表'),
        ),
      );
      return;
    }
    const shown: WordList[] = [];
    const advancedLists: WordList[] = [];
    for (let i = 0; i < lists.length; i++) {
      if (!matchFilter(lists[i], filter)) continue;
      if (lists[i].listGroup === 'advanced' || lists[i].grade === '拓展') advancedLists.push(lists[i]);
      else shown.push(lists[i]);
    }
    if (!shown.length && !advancedLists.length) {
      grid.appendChild(h('div', { class: 'sc-empty-msg' }, '这个分类还没有词表'));
      return;
    }
    const renderWordCard = (list: WordList) => {
      const on = selected.indexOf(list) >= 0;
      const tier = tierForWordList(list);
      const graduated = packGraduated(currentBadgeItems, wordListKeys(list));
      const card = h('div', { class: 'sc-list-card' + (on ? ' on' : '') },
        h('div', { class: 'sc-list-name cn-strong' }, list.name),
        (tier > 1 || graduated) ? h('div', { class: 'sc-list-badge-row' }, tierBadge(tier), gradBadge(graduated)) : null,
        h('div', { class: 'sc-list-meta' },
          h('span', { class: 'sc-tag' }, list.grade),
          list.unit ? h('span', { class: 'sc-list-unit' }, list.unit) : null,
          picBadge(list.words),
          h('span', { class: 'sc-list-count' }, list.words.length + ' 词'),
        ),
      );
      onTap(card, () => {
        tap();
        if (!multi) selected = [list];
        else if (on) selected = selected.filter(item => item !== list);
        else selected.push(list);
        persist();
        renderGrid();
      });
      grid.appendChild(card);
    };
    for (let i = 0; i < shown.length; i++) renderWordCard(shown[i]);
    if (advancedLists.length) {
      grid.appendChild(h('div', { class: 'sc-list-divider cn-strong' }, '高阶拓展（适合高年级与课外提升）'));
      for (let i = 0; i < advancedLists.length; i++) renderWordCard(advancedLists[i]);
    }
  };

  const filterRow = h('div', { class: 'sc-chip-row' });
  const filterChips: HTMLElement[] = [];
  for (let i = 0; i < FILTER_ITEMS.length; i++) {
    (function (item) {
      const chip = h('div', { class: 'chip' + (filter === item.value ? ' on' : '') }, item.label);
      onTap(chip, () => {
        tap();
        filter = item.value;
        for (let j = 0; j < FILTER_ITEMS.length; j++) {
          filterChips[j].className = 'chip' + (FILTER_ITEMS[j].value === filter ? ' on' : '');
        }
        renderGrid();
      });
      filterChips.push(chip);
      filterRow.appendChild(chip);
    })(FILTER_ITEMS[i]);
  }

  onTap(multiBtn, () => {
    tap();
    multi = !multi;
    if (!multi) selected = (selected.length ? selected : lists).slice(0, 1);
    persist();
    renderGrid();
  });

  const left = h('div', { class: 'panel sc-setup-left' },
    h('div', { class: 'sc-setup-head' },
      heading, title,
      placementBtn,
      multiBtn,
    ),
    subjects,
    filterRow,
    cambridgeBar,
    englishBar,
    summary,
    studyPicker,
    packChooser,
    packLevels,
    grid,
  );

  function chipRow<T extends string | number>(
    items: { value: T; label: string }[],
    get: () => T,
    set: (v: T) => void,
  ): HTMLElement {
    const row = h('div', { class: 'sc-chip-row' });
    const nodes: HTMLElement[] = [];
    for (let i = 0; i < items.length; i++) {
      (function (item) {
        const chip = h('div', { class: 'chip' + (get() === item.value ? ' on' : '') }, item.label);
        onTap(chip, () => {
          tap();
          set(item.value);
          persist();
          for (let j = 0; j < items.length; j++) {
            nodes[j].className = 'chip' + (items[j].value === get() ? ' on' : '');
          }
        });
        nodes.push(chip);
        row.appendChild(chip);
      })(items[i]);
    }
    return row;
  }

  const savedGroup = [p1Char, p2Char].map(id => CHARACTER_GROUPS.find(group =>
    group.id !== 'fantasy' && group.ids.indexOf(id as BuiltinCharacterId) >= 0)).find(Boolean);
  let activeGroup: CharacterGroup['id'] = savedGroup ? savedGroup.id : 'fantasy';
  const groupBtns: { id: CharacterGroup['id']; btn: HTMLButtonElement }[] = [];

  function charPicker(player: PlayerId, get: () => CharacterId, set: (id: CharacterId) => void) {
    const row = h('div', { class: 'sc-char-row' });
    const slotId: CustomCharacterId = player === 'p1' ? 'pet-p1' : 'pet-p2';
    const customBtn = h('button', {
      class: 'sc-time-toggle sc-custom-btn', type: 'button', 'aria-label': `${player.toUpperCase()} 自定义角色`,
      hidden: !FEAT_ROSTER_EXTRA,
    });
    const render = (target?: number) => {
      const group = CHARACTER_GROUPS.find(g => g.id === activeGroup) || CHARACTER_GROUPS[0];
      row.className = 'sc-char-row sc-char-row-' + group.id;
      row.innerHTML = '';
      if (group.id === 'guardians') {
        const key = profileKey({ names: { p1: nameP1, p2: nameP2 }, ai: aiMode }, player);
        const score = getUnlockProfile(key).glory.total;
        const info = progress(score);
        const page = seriesPage(series.length, target ?? series.findIndex(team => team.some(g => g.id === get())));
        row.appendChild(h('strong', null, info.rank, ' · ', score, ' 荣耀分　', info.hint,
          page.pages > 1 ? '　' + (page.page + 1) + '/' + page.pages : ''));
        function turn(label: string, index: number) {
          const b = h('button', { type: 'button', class: 'gg-btn', 'aria-label': label + '页系列' }, label, h('br'), '页');
          onTap(b, () => {
            stopAll();
            render(index);
            row.querySelector<HTMLButtonElement>('.gg-series')!.focus();
          });
          row.appendChild(b);
        }
        if (page.pages > 1) turn('上', page.previous);
        for (const group of series.slice(page.start, page.end)) {
          const hero = group.find(g => g.id === get()) ?? group[0];
          const b = h('button', { type: 'button', class: 'gg-btn gg-series' + (hero.id === get() ? ' gg-on' : '') },
            h('img', { src: CHARACTERS[hero.id].portrait, style: portraitStyle(hero.id), alt: '', class: !available(hero.id,score) ? 'gg-shadow' : '' }),
            hero.series.slice(0,2), h('br'), hero.series.slice(2));
          if (hero.id === 'pixiu') paintPixiu(b.querySelector('img')!,pixiuLevel(key));
          onTap(b, () => {
            stopAll();
            heroBook(root, ctx, key, GUARDIANS.indexOf(hero), id => {
              set(id);
              persist();
              render();
            });
          });
          row.appendChild(b);
        }
        if (page.pages > 1) turn('下', page.next);
      } else for (let i = 0; i < group.ids.length; i++) {
        (function (id: BuiltinCharacterId) {
          const ch = CHARACTERS[id];
          const active = get() === id;
          const img = h('img', { src: ch.portrait, style: portraitStyle(ch.id), alt: ch.nameZh, draggable: 'false' });
          const card = h('button', { class: 'sc-char-card' + (active ? ' on' : ''), type: 'button', 'aria-pressed': String(active) },
            h('div', { class: 'sc-char-bust' }, img),
            h('div', { class: 'sc-char-label' },
              h('span', { class: 'sc-char-zh cn-strong' }, ch.nameZh),
              h('span', { class: 'sc-char-en display' }, ch.nameEn),
            ),
          );
          card.style.setProperty('--card-accent', ch.color);
          onTap(card, () => {
            tap();
            set(id);
            persist();
            render();
          });
          row.appendChild(card);
        })(group.ids[i]);
      }
      const custom = loadCustomCharacter(slotId);
      const customOn = !!custom && get() === slotId;
      customBtn.classList.toggle('on', customOn);
      customBtn.setAttribute('aria-pressed', String(customOn));
      customBtn.textContent = customOn && custom ? `${player.toUpperCase()}\n${custom.name}` : `${player.toUpperCase()}\n更多角色`;
    };
    onTap(customBtn, () => {
      tap();
      pickExtraCharacter(root, slotId, get() === slotId, () => {
        set(slotId);
        persist();
        render();
      });
    });
    render();
    return { row, customBtn, render };
  }

  const timeBody = h('div', { class: 'sc-time-body' });
  const splitToggle = h(
    'button',
    { class: 'sc-time-toggle' + (splitTime ? ' on' : ''), type: 'button' },
    splitTime ? '亲子时间差：开' : '亲子时间差',
  );
  const fairToggle = h(
    'button',
    { class: 'sc-time-toggle sc-fair-toggle' + (fairPlay ? ' on' : ''), type: 'button' },
    fairPlay ? '平衡难度：开' : '平衡难度：关',
  ) as HTMLButtonElement;
  const fairHint = h('div', { class: 'sc-fair-hint' }, '点上方头像选名字后生效');
  const advancedToggle = h(
    'button',
    { class: 'sc-time-toggle sc-fair-toggle sc-advanced' + (advancedRules ? ' on' : ''), type: 'button' },
    advancedRules ? '英雄技能：开' : '英雄技能：关',
  ) as HTMLButtonElement;
  const syncFairUi = () => {
    const hide = Boolean(aiMode);
    fairToggle.hidden = hide || playMode === 'coop';
    fairHint.hidden = hide || playMode === 'coop' || !!(nameP1.trim() || nameP2.trim());
    fairToggle.className = 'sc-time-toggle sc-fair-toggle' + (fairPlay ? ' on' : '');
    fairToggle.textContent = fairPlay ? '平衡难度：开' : '平衡难度：关';
    advancedToggle.disabled = junior();
    advancedToggle.hidden = !FEAT_ADV_RULES || playMode === 'coop';
    advancedToggle.className = 'sc-time-toggle sc-fair-toggle sc-advanced' + (advanced() ? ' on' : '');
    advancedToggle.textContent = junior() ? '一二年级基础' : advancedRules ? '英雄技能：开' : '英雄技能：关';
    if (syncRulesSummary) syncRulesSummary();
  };
  onTap(fairToggle, () => {
    tap();
    fairPlay = !fairPlay;
    syncFairUi();
    persist();
  });
  onTap(advancedToggle, () => {
    tap();
    if (junior()) return;
    advancedRules = !advancedRules;
    syncFairUi();
    persist();
  });
  syncFairUi();
  const rulesRow = h('div', { class: 'sc-sec sc-rules-row' });
  const renderTime = () => {
    timeBody.innerHTML = '';
    const canSplit = !solo;
    splitToggle.hidden = !canSplit;
    splitToggle.className = 'sc-time-toggle' + (splitTime ? ' on' : '');
    splitToggle.textContent = splitTime ? '亲子时间差：开' : '亲子时间差';
    rulesRow.classList.toggle('is-split', canSplit && splitTime);
    if (!canSplit || !splitTime) {
      timeBody.appendChild(chipRow(TIME_ITEMS, () => timePerQuestion, (v) => { timePerQuestion = v; }));
      return;
    }
    const row1 = chipRow(TIME_ITEMS, () => p1Time, (v) => { p1Time = v; });
    row1.classList.add('sc-chip-row-compact');
    const row2 = chipRow(TIME_ITEMS, () => p2Time, (v) => { p2Time = v; });
    row2.classList.add('sc-chip-row-compact');
    timeBody.appendChild(
      h('div', { class: 'sc-time-split' },
        h('div', { class: 'sc-time-subrow' }, h('span', { class: 'sc-time-tag sc-p1 display' }, 'P1'), row1),
        h('div', { class: 'sc-time-subrow' }, h('span', { class: 'sc-time-tag sc-p2 display' }, 'P2'), row2),
      ),
    );
  };
  onTap(splitToggle, () => {
    tap();
    splitTime = !splitTime;
    persist();
    renderTime();
    if (syncRulesSummary) syncRulesSummary();
  });
  renderTime();

  const AI_ITEMS: { value: AiDifficulty | null; label: string }[] = [
    { value: null, label: '双人' },
    { value: 'easy', label: 'AI 新手' },
    { value: 'normal', label: 'AI 标准' },
    { value: 'hard', label: 'AI 学霸' },
  ];
  const aiSwitch = h('div', { class: 'sc-ai-switch' });
  const syncAiUi = () => {
    aiSwitch.innerHTML = '';
    const recAi = aiMode ? adaptiveAiFromProfile(loadMastery().players[(nameP1 || '').trim()]) : null;
    for (let i = 0; i < AI_ITEMS.length; i++) {
      (function (item) {
        const isRec = item.value !== null && item.value === recAi;
        const recBadge = isRec
          ? h(
              'span',
              {
                class: 'sc-ai-rec',
                style: {
                  position: 'absolute',
                  top: '-11px',
                  right: '-6px',
                  padding: '2px 8px',
                  borderRadius: '999px',
                  background: 'linear-gradient(135deg, #ffd24d, #f59e2d)',
                  color: '#241604',
                  fontSize: '20px',
                  fontWeight: '800',
                  lineHeight: '1.2',
                  pointerEvents: 'none',
                  boxShadow: '0 2px 6px rgba(0, 0, 0, 0.35)',
                  whiteSpace: 'nowrap',
                },
              },
              '推荐',
            )
          : null;
        const btn = h(
          'button',
          {
            class: 'sc-time-toggle sc-ai-btn' + (aiMode === item.value ? ' on' : ''),
            type: 'button',
            title: isRec ? item.label + '（根据近 7 天正确率推荐）' : item.label,
            style: isRec ? { position: 'relative', overflow: 'visible' } : undefined,
          },
          item.label.replace('AI ', 'AI\n'),
          recBadge,
        );
        onTap(btn, () => {
          tap();
          aiMode = item.value;
          syncGroups();
          persist();
          syncAiUi();
        });
        aiSwitch.appendChild(btn);
      })(AI_ITEMS[i]);
    }
    syncFairUi();
  };
  syncAiUi();

  // —— 玩法：双人对战 / 双人合作（联手击败恶魔） ——
  const switchPlayMode = (choice: PlayMode | 'dragon') => {
    dragon = choice === 'dragon';
    const v = choice === 'duel' ? 'duel' : 'coop';
    if (playMode === v) { syncPlayModeUi(); return; }
    if (v === 'coop') {
      savedDuelTime = timePerQuestion;
      if (timePerQuestion !== 0) timePerQuestion = 0; // 合作默认不限时
    } else if (savedDuelTime !== null) {
      timePerQuestion = savedDuelTime;
    }
    playMode = v;
    persist();
    syncPlayModeUi();
  };
  const playModeRow = h('div', { class: 'sc-sec sc-sec-playmode', hidden: !FEAT_COOP && !stage },
    h('div', { class: 'sc-sec-title cn-strong' }, '玩法'),
    stage
      ? h('div', { class: 'fr-setup-row' },
          h('div', { class: 'fr-setup cn-strong' }, '星火远征 · ' + stage.name),
          chipRow<'coop' | 'solo'>(
            [{ value: 'coop', label: '双人' }, { value: 'solo', label: '单人' }],
            () => (solo ? 'solo' : 'coop'),
            (v) => {
              solo = v === 'solo';
              syncPlayModeUi();
            },
          ),
        )
      : chipRow(PLAY_MODE_ITEMS, () => dragon ? 'dragon' : playMode, switchPlayMode),
  );
  const syncPlayModeUi = () => {
    root.classList.toggle('fr-solo', solo);
    const view = level !== undefined ? stageView(level, solo) : undefined;
    hpCol.hidden = playMode === 'coop';
    coopInfo.hidden = !!stage || playMode !== 'coop' || dragon;
    dragonInfo.hidden = !!stage || !dragon;
    coopHint.textContent = view ? view.goal + '　★ ' + view.challenge : dragon
      ? '四步战胜巨龙：各答对 1 题亮星、2 题破盾 → 合力蓄力 → 各答对 1 题合击！有人没血倒下就得重来。'
      : `一起击败恶魔！各答对一题自动联手，连对 ${COOP_RAGE_MAX} 题点亮重击。`;
    coopHint.hidden = playMode !== 'coop';
    matchupMid.textContent = playMode === 'coop' ? '联手' : 'VS';
    syncAiUi();
    renderTime();
    syncMatchup();
    if (syncRulesSummary) syncRulesSummary();
  };

  localEnglishVoice(); // 提前触发系统语音列表加载，试听及开战时重新读取。
  let stopPreview: (() => void) | undefined;
  const preview = h('button', { type: 'button', class: 'sc-time-toggle', hidden: mode !== 'listen' }, '试听');
  const compare = h('button', { type: 'button', class: 'sc-time-toggle' }, '试听设备朗读');
  const syncPreview = () => {
    const hasClip = !!words.length && !!wordClip(words[0].en);
    preview.hidden = mode !== 'listen';
    preview.textContent = hasClip ? '试听发音' : '试听';
    compare.hidden = mode !== 'listen' || !hasClip;
  };
  const voiceHint = () => ctx.settings.muted ? '请先在大厅开启声音' : '部分单词暂无录音，这台设备也没找到英语朗读，请先换文字题';
  const ready = () => !ctx.settings.muted && (words.every(w => !!wordClip(w.en)) || !!localEnglishVoice());
  const previewWord = (system: boolean) => {
    stopPreview?.();
    const word = words[0]?.en;
    if (!word) { showToast('请先选词表'); return; }
    if (ctx.settings.muted) { showToast(voiceHint()); return; }
    if ((system || !wordClip(word)) && !localEnglishVoice()) { showToast('这台设备暂时没有英语朗读语音，请先选其他题型'); return; }
    showToast(word);
    stopPreview = (system ? readSystemWord : readLocalWord)(word, ok => { if (!ok) showToast('播放失败，请检查设备声音'); });
  };
  onTap(preview, () => previewWord(false));
  onTap(compare, () => previewWord(true));

  const picCoverageNote = h('div', { class: 'sc-pic-coverage-note', hidden: true });
  const modeRow = chipRow(MODE_ITEMS, () => mode, (v) => {
    mode = v;
    stopPreview?.();
    syncPreview();
    syncPicCoverage();
    renderGrid();
    if (v === 'listen' && !ready()) showToast(voiceHint());
    if (v === 'pic2en' && countWordPics(words) < 6) {
      showToast(`当前词表仅含图 ${countWordPics(words)}/${words.length} 词，建议切回「英译中 / 听音选义」或选一二年级词表`);
    }
  });
  const picModeChip = modeRow.children[MODE_ITEMS.findIndex((item) => item.value === 'pic2en')] as HTMLElement | undefined;
  const syncPicCoverage = () => {
    const picCount = countWordPics(words);
    const lowPics = words.length > 0 && picCount < 6;
    if (picModeChip) {
      picModeChip.classList.toggle('is-muted', lowPics);
      picModeChip.title = words.length ? `当前词表含图 ${picCount}/${words.length} 词` : '';
    }
    picCoverageNote.hidden = mode !== 'pic2en' || !words.length;
    if (!picCoverageNote.hidden) {
      picCoverageNote.classList.toggle('is-low', lowPics);
      picCoverageNote.textContent = lowPics
        ? `含图 ${picCount}/${words.length} 词（不足 6 词，建议切回「英译中 / 听音选义」或选一二年级词表）`
        : `含图 ${picCount}/${words.length} 词 · 可直接看图开战`;
    }
  };

  const modeSection = h('div', { class: 'sc-sec sc-sec-mode' },
      h('div', { class: 'sc-sec-title cn-strong' }, '题型'),
      modeRow,
      picCoverageNote,
      h('div', { class: 'sc-mode-tools' }, preview, compare),
  );
  const hpCol = h('div', { class: 'sc-rule-col sc-rule-hp' },
    h('div', { class: 'sc-sec-title cn-strong' }, '对局长度'),
    chipRow(HP_ITEMS, () => maxHp, (v) => { maxHp = v; }),
  );
  rulesRow.appendChild(hpCol);
  const coopTargetNum = h('strong', { class: 'sc-coop-target-num display' }, String(coopTargetHits));
  const presets: HTMLButtonElement[] = [];
  const coopMinus = h('button', { class: 'sc-coop-step', type: 'button', 'aria-label': '减少 1 下' }, '−') as HTMLButtonElement;
  const coopPlus = h('button', { class: 'sc-coop-step', type: 'button', 'aria-label': '增加 1 下' }, '＋') as HTMLButtonElement;
  const syncCoopTarget = () => {
    coopTargetNum.textContent = String(coopTargetHits);
    coopMinus.disabled = coopTargetHits <= COOP_TARGET_HITS_MIN;
    coopPlus.disabled = coopTargetHits >= COOP_TARGET_HITS_MAX;
    presets.forEach((btn, i) => btn.classList.toggle('on', COOP_TARGET_PRESETS[i] === coopTargetHits));
    if (syncRulesSummary) syncRulesSummary();
  };
  const stepCoopTarget = (delta: number) => {
    const next = Math.max(COOP_TARGET_HITS_MIN, Math.min(COOP_TARGET_HITS_MAX, coopTargetHits + delta));
    if (next === coopTargetHits) return;
    tap();
    coopTargetHits = next;
    syncCoopTarget();
    persist();
  };
  onTap(coopMinus, () => stepCoopTarget(-1));
  onTap(coopPlus, () => stepCoopTarget(1));
  syncCoopTarget();
  const coopInfo = h('div', { class: 'sc-rule-col sc-rule-coop' },
    h('div', { class: 'sc-sec-title cn-strong' }, '合作规则'),
    h('div', { class: 'sc-coop-target' },
      h('div', { class: 'sc-coop-target-copy' },
        h('span', { class: 'sc-coop-target-label cn-strong' }, '打倒恶魔需要几下'),
        h('span', { class: 'sc-coop-target-range' }, `${COOP_TARGET_HITS_MIN}～${COOP_TARGET_HITS_MAX} 下`),
      ),
      h('div', { class: 'sc-coop-stepper' }, coopMinus, coopTargetNum, coopPlus),
    ),
    h('div', { class: 'sc-coop-preset-row' },
      ...COOP_TARGET_PRESETS.map(value => {
        const btn = h('button', {
          class: 'sc-time-toggle sc-coop-preset' + (coopTargetHits === value ? ' on' : ''),
          type: 'button',
        }, `${value} 下`) as HTMLButtonElement;
        onTap(btn, () => {
          if (coopTargetHits === value) return;
          tap();
          coopTargetHits = value;
          syncCoopTarget();
          persist();
        });
        presets.push(btn);
        return btn;
      }),
    ),
    h('div', { class: 'sc-coop-info' },
      '答对打 1 下 · 两人都答对再多打 1 下',
      h('br'),
      `连对 ${COOP_RAGE_MAX} 题攒满能量，点重击一次打 ${COOP_SMASH_HITS} 下`,
      h('br'),
      `答错会被反击 · 每 ${COOP_AMBUSH_INTERVAL_MS / 1000} 秒偷袭，血量减半后每 ${COOP_ENRAGED_INTERVAL_MS / 1000} 秒 · 重击可打断`,
      h('br'),
      '没血就会倒下，两人都倒下就输了'),
  );
  rulesRow.appendChild(coopInfo);
  const dragonDetail = h('div', { class: 'sc-dragon-detail' });
  function showDragon(mode: 'short' | 'long') {
    dragonLength = mode;
    const d = createDragon(mode);
    dragonDetail.textContent = '全队最多答 ' + d.left + ' 题（蓄力需答对 ' + d.goals[2] + ' 题）。点支援答对可回血、拦住巨龙，不占总题数。';
    if (syncRulesSummary) syncRulesSummary();
  }
  showDragon(dragonLength);
  const dragonInfo = h('div', { class: 'sc-rule-col sc-dragon' },
    h('div', { class: 'sc-sec-title cn-strong' }, '云海巨龙'),
    chipRow<'short' | 'long'>([{ value: 'short', label: '短局' }, { value: 'long', label: '长局' }],
      () => dragonLength, showDragon), dragonDetail);
  rulesRow.appendChild(dragonInfo);
  const coopHint = h('div', { class: 'sc-coop-hint cn-strong' }, `一起击败恶魔！各答对一题自动联手，连对 ${COOP_RAGE_MAX} 题点亮重击。`);
  rulesRow.appendChild(
    h('div', { class: 'sc-rule-col sc-rule-time' },
      h('div', { class: 'sc-sec-head' },
        h('div', { class: 'sc-sec-title cn-strong' }, '每题时间'),
        splitToggle,
      ),
      timeBody,
      h('div', { class: 'sc-rule-toggles' }, fairToggle, advancedToggle),
      fairHint,
    ),
  );
  const p1Picker = charPicker('p1', () => p1Char, (id) => { p1Char = id; syncMatchup('p1'); });
  const p2Picker = charPicker('p2', () => p2Char, (id) => { p2Char = id; syncMatchup('p2'); });
  const groupSwitch = h('div', { class: 'sc-group-switch', role: 'tablist', 'aria-label': '角色分组' });
  const syncGroups = () => {
    for (let i = 0; i < groupBtns.length; i++) {
      const on = groupBtns[i].id === activeGroup;
      groupBtns[i].btn.classList.toggle('on', on);
      groupBtns[i].btn.setAttribute('aria-selected', String(on));
    }
    p1Picker.render();
    p2Picker.render();
  };
  for (let i = 0; i < CHARACTER_GROUPS.length; i++) {
    (function (g) {
      const btn = h(
        'button',
        { class: 'sc-time-toggle sc-group-btn' + (activeGroup === g.id ? ' on' : ''), type: 'button', role: 'tab', 'aria-selected': String(activeGroup === g.id) },
        g.label,
      ) as HTMLButtonElement;
      onTap(btn, () => {
        if (activeGroup === g.id) return;
        tap();
        activeGroup = g.id;
        syncGroups();
      });
      groupBtns.push({ id: g.id, btn });
      groupSwitch.appendChild(btn);
    })(CHARACTER_GROUPS[i]);
  }
  const rulesSummaryText = h('span', { class: 'sc-rules-summary cn-strong' });
  const rulesArrow = h('span', { class: 'sc-rules-arrow' }, '展开 ▾');
  const rulesToggle = h(
    'button',
    { class: 'btn btn-ghost sc-rules-toggle', type: 'button', 'aria-expanded': 'false' },
    rulesSummaryText,
    rulesArrow,
  ) as HTMLButtonElement;
  const rulesPanel = h('div', { class: 'sc-rules-panel', hidden: true }, rulesRow, coopHint);
  syncRulesSummary = () => {
    const timeSummary = !solo && splitTime
      ? `P1 ${p1Time ? p1Time + ' 秒' : '不限时'} / P2 ${p2Time ? p2Time + ' 秒' : '不限时'}`
      : timePerQuestion === 0 ? '不限时' : `每题 ${timePerQuestion} 秒`;
    let summary: string;
    if (dragon) {
      summary = `巨龙${dragonLength === 'long' ? '长局' : '短局'} · ${timeSummary}`;
    } else if (playMode === 'coop') {
      summary = `目标 ${coopTargetHits} 下 · ${timeSummary}`;
    } else {
      const hpPreset = HP_PRESETS.find(p => p.hp === maxHp) ?? HP_PRESETS[1];
      summary = `${hpPreset.name} · ${timeSummary}${advanced() ? ' · 英雄技能' : ''}${!aiMode && fairPlay ? ' · 平衡难度' : ''}`;
    }
    rulesSummaryText.textContent = '规则调整：' + summary;
    rulesArrow.textContent = rulesExpanded ? '收起 ▴' : '展开 ▾';
  };
  onTap(rulesToggle, () => {
    tap();
    rulesExpanded = !rulesExpanded;
    rulesPanel.hidden = !rulesExpanded;
    rulesToggle.classList.toggle('is-open', rulesExpanded);
    rulesToggle.setAttribute('aria-expanded', String(rulesExpanded));
    syncRulesSummary!();
  });
  syncRulesSummary();

  const right = h('div', { class: 'panel sc-setup-right' },
    playModeRow,
    matchupStrip,
    modeSection,
    rulesToggle,
    rulesPanel,
    h('div', { class: 'sc-sec sc-hero-pick' },
      h('div', { class: 'sc-hero-summary' }, traits),
      h('div', { class: 'sc-sec-head' },
        h('div', { class: 'sc-char-head-left' },
          h('div', { class: 'sc-sec-title cn-strong' }, '选角色'),
          groupSwitch,
        ),
        h('div', { class: 'sc-char-tools' }, p1Picker.customBtn, h('span', { class: 'fr-p2-only' }, p2Picker.customBtn, aiSwitch)),
      ),
      h('div', { class: 'sc-player-choice' },
        h('div', { class: 'sc-player-lab sc-p1' }, 'P1'),
        p1Picker.row,
      ),
      h('div', { class: 'sc-player-choice fr-p2-only' },
        h('div', { class: 'sc-player-lab sc-p2' }, 'P2'),
        p2Picker.row,
      ),
    ),
  );

  const setName = (side: PlayerId, name: string) => {
    if (side === 'p1') nameP1 = name;
    else nameP2 = name;
    syncGroups();
    persist();
    syncAiUi();
  };
  onTap(matchupP1Card, () => {
    tap();
    selectPlayer(root, '选择 P1 玩家', nameP2.trim(), name => setName('p1', name));
  });
  onTap(matchupP2Card, () => {
    if (aiMode || solo) return;
    tap();
    selectPlayer(root, '选择 P2 玩家', nameP1.trim(), name => setName('p2', name));
  });
  const draw = rosterButton('随机抽 2 人', () => {
    const pair = drawPair(loadRoster());
    if (!pair.length) { showToast('请先点上方玩家名片，在「编辑名单」里至少添加 2 个人'); return; }
    setName('p1', pair[0]);
    setName('p2', pair[1]);
  });
  let closePlaytime: (() => void) | null = null;
  const playtimeBtn = h('button', { class: 'btn btn-ghost sc-pt-btn', type: 'button', title: '护眼游玩限时' });
  const syncPlaytimeBtn = () => {
    const st = getPlaytimeStatus();
    playtimeBtn.textContent = '';
    playtimeBtn.appendChild(icon('clock', 28));
    playtimeBtn.appendChild(document.createTextNode(formatRemainingBadge(st)));
    playtimeBtn.classList.toggle('is-active', st.enabled && !st.locked && !st.lowRemaining);
    playtimeBtn.classList.toggle('is-warn', st.lowRemaining);
    playtimeBtn.classList.toggle('is-locked', st.locked);
  };
  syncPlaytimeBtn();
  onTap(playtimeBtn, () => {
    tap();
    closePlaytime = openPlaytimeModal(root, ctx, syncPlaytimeBtn);
  });

  const help = guideButton(root, ctx, 'setup', {
    level, topic: () => !stage && playMode === 'duel' && !advanced() ? 'setup'
      : guideFor(dragon ? 'dragon' : playMode, advanced(), level),
  });
  const backBtn = backButton('返回');
  const fightBtn = h('button', { class: 'btn btn-primary sc-fight-btn', type: 'button' }, '开战！');
  onTap(backBtn, () => {
    tap();
    if (stage) ctx.go('forest', { level, solo });
    else ctx.go('home');
  });
  const launchFight = () => {
    const names = { p1: nameP1, p2: nameP2 };
    for (const side of ['p1','p2'] as const) {
      if (side === 'p2' && solo) continue;
      const key = profileKey({ names, ai: aiMode }, side);
      if (!available(side === 'p1' ? p1Char : p2Char, getUnlockProfile(key).glory.total)) {
        showToast(side.toUpperCase() + ' 的英雄还没解锁，请重新选英雄');
        right.scrollTop = (right.querySelector('.sc-hero-pick') as HTMLElement).offsetTop - 10;
        return;
      }
    }
    if (nameP1.trim() && !aiMode && !solo && nameP1.trim() === nameP2.trim()) {
      showToast('两人名字一样，右边会单独记分，换个不同名字更好区分！');
    }
    let choiceDifficulty: ChoiceDifficulty | undefined;
    let choicePack: BattleParams['choicePack'];
    if (subject === 'english' && selectedEnglishChoicePack) {
      choicePack = selectedEnglishChoicePack;
    } else if (subject !== 'english') {
      const packSubject: ChoiceSubject = subject;
      const pack = currentPack(packSubject);
      if (!pack || !pack.questions.length) { showToast('这个题包还没有题目'); return; }
      if (isBuiltinChoicePack(pack) && pack.packGroup !== 'stage' && !studyForPack(pack.id)?.term) {
        choiceDifficulty = choiceDifficulties[packSubject] || 'intermediate';
        choicePack = choicePackFor(packSubject, choiceDifficulty, pack.id);
      } else {
        choicePack = pack;
      }
      choicePackIds = { ...choicePackIds, [packSubject]: pack.id };
      if (choicePack && !choicePack.questions.length) { showToast('这个难度还没有题目'); return; }
    }
    let battleWords = words;
    if (!choicePack) {
      if (!selected.length) { showToast('请先选一份词表'); return; }
      if (mode === 'listen' && !ready()) { showToast(voiceHint()); return; }
      if (mode === 'pic2en') {
        const picWords = filterWordsWithPics(words);
        const picReason = validateForBattle(picWords);
        if (picReason) {
          showToast('这份词表带图片的词不到 4 个，可先选「小学主题 → 动物」或「剑桥分级 → Starters · 动物」');
          return;
        }
        battleWords = picWords;
      } else {
        const reason = validateForBattle(words);
        if (reason) { showToast(reason); return; }
      }
    }
    const config = buildBattleConfig();
    persist();
    const battleNames: Record<PlayerId, string> = {
      p1: nameP1,
      p2: aiMode ? AI_PROFILES[aiMode].label : nameP2,
    };
    const fairEnabled = playMode === 'duel' && !aiMode && fairPlay;
    const params: BattleParams = {
      listId: choicePack?.id ?? (selected.length === 1 ? selected[0].id : 'merged:' + JSON.stringify(selected.map(list => list.id))),
      listName: choicePack?.name ?? (selected.length === 1 ? selected[0].name : selected[0].name + '等 ' + selected.length + ' 份词表'),
      words: choicePack ? [] : battleWords,
      choicePack,
      choiceDifficulty,
      config: {
        ...config,
        // 合作局与巨龙固定 2000 血：恶魔反击和巨龙伤害都按这个血量设计，决胜时刻不适用。
        ...(playMode === 'coop' ? { maxHp: COOP_MAX_HP, suddenDeathSec: 0 } : {}),
        ...(advanced() ? { heroes: { p1: p1Char, p2: p2Char } } : {}),
        ...(dragon ? { dragon: dragonLength, dragonHarmony: p1Char === 'chime' || p2Char === 'chime' } : {}),
      },
      chars: { p1: p1Char, p2: p2Char },
      names: battleNames,
      ai: aiMode,
      playMode,
      coopTargetHits: playMode === 'coop' ? coopTargetHits : undefined,
      fairPlay: fairEnabled,
    };
    if (level !== undefined) { ctx.go('battle', expedition(params, level, solo)); return; }
    if (!replay) rememberGame(ctx.settings);
    ctx.go('battle', params);
  };
  const start = () => {
    if (getPlaytimeStatus().locked) {
      closePlaytime = openRestLockModal(root, ctx, {
        onStatusChange: syncPlaytimeBtn,
        onUnlocked: () => {
          syncPlaytimeBtn();
          launchFight();
        },
        restLabel: '好的，回大厅',
        onRest: () => ctx.go('home'),
      });
      return;
    }
    launchFight();
  };
  onTap(fightBtn, () => { tap(); start(); });

  draw.classList.add('fr-p2-only');
  draw.insertBefore(icon('dice'), draw.firstChild);
  fightBtn.insertBefore(icon('swords'), fightBtn.firstChild);
  syncPlayModeUi();
  renderGrid();

  root.appendChild(left);
  root.appendChild(right);
  root.appendChild(
    h('div', { class: 'sc-setup-foot' }, backBtn, help, h('div', { class: 'sc-player-tools' }, draw, playtimeBtn), fightBtn),
  );

  let timer = 0;
  if (replay) {
    // 等挂载完成再切屏，避免覆盖战斗界面的卸载函数。
    timer = window.setTimeout(() => {
      const missing = subject === 'english'
        ? (savedIds ?? [settings.lastListId]).some(id => !id || !byId.has(id))
        : currentPack(subject).id !== settings.choicePackIds?.[subject];
      const lostHero = characterFor(p1Char).id !== p1Char || characterFor(p2Char).id !== p2Char;
      if (lostHero) showToast('上次用的自定义角色找不到了，请重新选一个');
      else if (missing) showToast('上次用的词表或题包找不到了，请重新选择');
      else start();
      replay = false;
    }, 0);
  }
  return () => {
    window.clearTimeout(timer);
    stopPreview?.();
    if (closePlaytime) {
      closePlaytime();
      closePlaytime = null;
    }
    if (toastTimer) window.clearTimeout(toastTimer);
  };
};
