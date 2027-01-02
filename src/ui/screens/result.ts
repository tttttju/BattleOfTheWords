import { activeTask, INPUT_BOX } from '../../core/battle/active-answer';
import { speak as speakCharVoice } from '../../audio/char-voice';
import { answerPad } from '../common/active-answer';
import { reviewGroups, type ReviewGroup } from '../../core/learning/review-groups';
import { resultPose } from '../common/awakening';
import { resultCollection } from './collection';
import { resultFeedback } from '../../core/battle/result-feedback';
import { appearanceLevel, type CollectionResult } from '../../core/progression/collection';
import { FOREST_ACCURACY, FOREST, forestResult } from '../../core/modes/forest';
import { isStarDuel } from '../battle/star-duel';
import { academyCrestSvg, icon } from '../common/icons';
import { renderResultUnlocks } from '../modals/unlock-modals';
import { track } from '../../core/analytics/metrics';
import { pidForName } from '../../core/analytics/install';
import { loadMastery } from '../../core/learning/mastery';
import { buildPostBattleVariants, recordVariantRepair } from '../../core/learning/variants';
import { nextTierTarget, shouldSuggestNextTier, type NextTierSignal } from '../../core/learning/tier';
import { buildNextPackBattleParams, collectMissPreviews, nextPackForResult, type NextPackRecommendation } from '../../core/learning/next-pack';
import { formatExplanationSnippet } from '../../core/battle/pacing';
import type { UnlockSettlement } from '../../core/progression/unlocks';
import { maybeAutoSnapshot } from '../../core/platform/snapshots';
import { openRestLockModal } from '../modals/playtime-modal';
import { formatPlaytime, getPlaytimeStatus } from '../../core/learning/playtime';
import { nextChallenge, winningStreak } from '../../core/battle/roster';
import { rosterButton, selectPlayer } from './roster';
import type { AppContext, MountFn } from '../../app';
import { canSpeak, speakEnglish, stopSpeaking } from '../../audio/speech';
import { characterFor } from '../../characters';
import { DEFAULT_CONFIG, type BattleParams, type ChoiceEntry, type CoopPlayerSummary, type CoopResultParams, type DuelResultParams, type PlayerId, type ResultParams, type Settings, type WordEntry } from '../../core/types';
import { pickPlayerBadge } from '../../core/battle/badges';
import { wordPic } from '../../data/word-pics';
import { createClockFace, createClockPrompt } from '../common/clock-face';
import { renderChoiceVisual } from '../common/choice-visual';
import { clockAriaLabel } from '../../core/questions/clock';
import { h, onTap } from '../common/dom';
import { backButton } from '../common/back-button';

const DEMO: ResultParams = {
  battle: {
    listId: 'demo',
    listName: '演示词表',
    words: [
      { en: 'always', zh: '总是' },
      { en: 'usually', zh: '通常' },
      { en: 'often', zh: '经常' },
      { en: 'sometimes', zh: '有时' },
    ],
    config: { ...DEFAULT_CONFIG },
    chars: { p1: 'blaze', p2: 'frost' },
    names: { p1: '小明', p2: '小红' },
  },
  summary: {
    winner: 'p2',
    durationMs: 98000,
    players: {
      p1: {
        correct: 8,
        wrong: 3,
        timeouts: 1,
        answered: 12,
        accuracy: 8 / 12,
        maxCombo: 4,
        damageDealt: 980,
        hpLeft: 0,
        missedWords: [
          { en: 'always', zh: '总是' },
          { en: 'hardly ever', zh: '几乎从不' },
          { en: 'hurt', zh: '伤害' },
          { en: 'look after', zh: '照顾；照看' },
        ],
      },
      p2: {
        correct: 11,
        wrong: 2,
        timeouts: 0,
        answered: 13,
        accuracy: 11 / 13,
        maxCombo: 6,
        damageDealt: 1500,
        hpLeft: 420,
        missedWords: [
          { en: 'seldom', zh: '很少' },
          { en: 'once', zh: '曾经；一次' },
        ],
      },
    },
  },
};

function playerLabel(id: PlayerId, battle: BattleParams): string {
  const n = (battle.names[id] || '').replace(/^\s+|\s+$/g, '');
  if (n) return n;
  return characterFor(battle.chars[id]).nameZh;
}


/** 结算进度条（评审 P1-2 抽取共用）：300ms 后 450ms 内到位；减少动态/低特效直接终态。返回取消函数。 */
function animateResultProgress(root: HTMLElement): () => void {
  const apply = () => {
    const fills = root.querySelectorAll('.sc-acc-fill, .sc-hp-fill');
    for (let i = 0; i < fills.length; i++) {
      const el = fills[i] as HTMLElement;
      if (el.dataset.targetWidth) el.style.width = el.dataset.targetWidth;
    }
  };
  const reduceMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion || root.classList.contains('low-fx') || document.documentElement.classList.contains('low-fx')) {
    apply();
    return () => undefined;
  }
  const timer = window.setTimeout(apply, 300);
  return () => window.clearTimeout(timer);
}

/** 溢出提示（截图返修）：触屏没有滚动条，内容还可下滑时加 is-overflow 显示提示，滚到底自动隐藏。返回取消函数。 */
function markOverflowHint(root: HTMLElement): () => void {
  const els = Array.from(root.querySelectorAll<HTMLElement>(
    '.sc-result-band, .sc-score-card .sc-miss:not(.sc-miss-row), .sc-score-card .sc-miss-grid',
  ));
  const update = () => {
    for (let i = 0; i < els.length; i++) {
      const el = els[i];
      const more = el.scrollHeight > el.clientHeight + 1 && el.scrollTop < el.scrollHeight - el.clientHeight - 1;
      el.classList.toggle('is-overflow', more);
    }
  };
  const onScroll = () => update();
  for (let i = 0; i < els.length; i++) els[i].addEventListener('scroll', onScroll, { passive: true });
  update();
  const late = window.setTimeout(update, 1200); // 立绘/字体加载会改变高度，延迟再核对一次
  return () => {
    window.clearTimeout(late);
    for (let i = 0; i < els.length; i++) els[i].removeEventListener('scroll', onScroll);
  };
}

function pct(n: number): string {
  return Math.round(n * 100) + '%';
}

/** 错题/错词区：结算页与复习弹窗共用同一份清单。 */
function missList(missed: WordEntry[], missedChoices: ChoiceEntry[], muted: boolean, answered: number, correct: number): HTMLElement[] {
  const body: HTMLElement[] = [];
  if (!missed.length && !missedChoices.length) {
    // 质量收尾（评审 P0-3）：按真实作答数判断，零答题不再显示「全对」
    body.push(h('div', { class: 'sc-miss-empty' }, resultFeedback(answered, correct)));
    return body;
  }
  const shown = missed.slice(0, 12);
  const shownChoices = missedChoices.slice(0, 12);
  const extra = missed.length + missedChoices.length - shown.length - shownChoices.length;
  const list = h('div', { class: 'sc-miss-grid' });
  shownChoices.forEach(entry => {
    const clock = entry.clock && entry.clock.faces.length > 0 ? entry.clock : undefined;
    const pickFace = !clock && entry.clock?.optionFaces ? entry.clock.optionFaces[entry.answer] : undefined;
    const copy = entry.prompt + ' → ' + entry.answer;
    if (clock) {
      list.appendChild(h('div', { class: 'sc-miss-item sc-miss-choice sc-miss-clock-item' },
        h('div', { class: 'sc-miss-clock' }, createClockPrompt(clock)), h('span', null, copy)));
    } else if (pickFace) {
      list.appendChild(h('div', { class: 'sc-miss-item sc-miss-choice sc-miss-clock-item' },
        h('div', { class: 'sc-miss-clock' }, createClockFace(pickFace)), h('span', null, copy)));
    } else if (entry.visual) {
      const vis = renderChoiceVisual(entry.visual);
      vis.classList.add('vm-visual-compact');
      list.appendChild(h('div', { class: 'sc-miss-item sc-miss-choice sc-miss-clock-item' },
        h('div', { class: 'sc-miss-clock' }, vis), h('span', null, copy)));
    } else {
      list.appendChild(h('div', { class: 'sc-miss-item sc-miss-choice' }, copy));
    }
  });
  for (let i = 0; i < shown.length; i++) {
    (function (w) {
      const speakable = canSpeak(w.en);
      const item = h('div', { class: 'sc-miss-item' + (speakable ? ' sc-miss-speak' : ''), title: speakable ? '点击朗读英文' : undefined },
        speakable ? h('span', { class: 'sc-miss-spk', 'aria-hidden': 'true' }, icon('speaker',24)) : null,
        h('span', { class: 'sc-miss-en' }, w.en),
        h('span', { class: 'sc-miss-dash' }, ' — '),
        h('span', { class: 'sc-miss-zh' }, w.zh),
      );
      if (speakable) {
        onTap(item, () => {
          speakEnglish(w.en, muted);
        });
      }
      list.appendChild(item);
    })(shown[i]);
  }
  body.push(list);
  if (extra > 0) body.push(h('div', { class: 'sc-miss-more dim' }, '还有 ' + extra + (missedChoices.length ? ' 道题' : ' 个词')));
  return body;
}

/** 从本局错题分组里查回原四选一题的 explanation（不改 next-pack 公共结构）。 */
function findChoiceMissExplanation(
  groups: readonly ReviewGroup[],
  item: { kind: 'choice' | 'word'; prompt: string; answer: string; group: ReviewGroup },
): string {
  if (item.kind !== 'choice') return '';
  const search = (list: readonly ChoiceEntry[]): string => {
    for (let i = 0; i < list.length; i++) {
      const entry = list[i];
      if (entry.prompt === item.prompt && entry.answer === item.answer) {
        return (entry.explanation || '').trim();
      }
    }
    return '';
  };
  const direct = search(item.group.missedChoices);
  if (direct) return direct;
  for (let i = 0; i < groups.length; i++) {
    const found = search(groups[i].missedChoices);
    if (found) return found;
  }
  return '';
}

/** 结算页错题直览条：最多 3 张预览卡（题干/词条 + 正确答案 + 可选一行精简解析）+ 紧邻「错题再练」按钮，0 错题不渲染。 */
function renderMissPreviewStrip(
  root: HTMLElement,
  ctx: AppContext,
  battle: BattleParams,
  groups: ReviewGroup[],
  reviewLabel: string,
): HTMLElement | null {
  const isChoice = Boolean(battle.choicePack);
  const preview = collectMissPreviews(groups, isChoice, 3);
  if (!preview.total) return null;

  const unit = isChoice ? '题' : '词';
  const countText = preview.total > preview.items.length
    ? '前 ' + preview.items.length + ' / 共 ' + preview.total + ' ' + unit
    : '共 ' + preview.total + ' ' + unit + ' · 点卡再练';

  const cards = h('div', { class: 'sc-miss-preview-cards' });
  for (let i = 0; i < preview.items.length; i++) {
    const item = preview.items[i];
    const clock = item.clock && item.clock.faces.length > 0 ? item.clock : undefined;
    const pickFace = !clock && item.clock?.optionFaces ? item.clock.optionFaces[item.answer] : undefined;
    const thumb = clock
      ? h('div', { class: 'sc-miss-preview-clock', 'aria-hidden': 'true' }, createClockPrompt(clock))
      : pickFace
        ? h('div', { class: 'sc-miss-preview-clock', 'aria-hidden': 'true' }, createClockFace(pickFace))
        : null;
    const rawExplanation = findChoiceMissExplanation(groups, item);
    const expSnippet = formatExplanationSnippet(rawExplanation, 28);
    const titleParts = [item.prompt + ' · 正确答案：' + item.answer];
    if (rawExplanation) titleParts.push('解析：' + rawExplanation);
    titleParts.push('（点击再练）');
    const card = h(
      'button',
      {
        class: 'sc-miss-preview-card' + (thumb ? ' has-clock' : '') + (expSnippet ? ' has-exp' : ''),
        type: 'button',
        title: titleParts.join(' '),
      },
      thumb,
      h('div', { class: 'sc-miss-preview-body' },
        h('div', { class: 'sc-miss-preview-prompt' }, item.prompt),
        h('div', { class: 'sc-miss-preview-ans' },
          h('span', { class: 'sc-miss-preview-ans-tag' }, '答'),
          h('span', { class: 'sc-miss-preview-ans-val' }, item.answer),
        ),
        expSnippet ? h('div', { class: 'sc-miss-preview-exp' }, expSnippet) : null,
      ),
    );
    onTap(card, () => {
      const pid = pidForName((battle.names?.p1 || '').trim());
      track({ e: 'feature', name: 'wrong_preview', act: 'click', pid });
      const targetGroups = groups.length > 1 && item.group.side !== null ? [item.group] : groups;
      startReview(root, ctx, battle, targetGroups, reviewLabel, card);
    });
    cards.appendChild(card);
  }

  const reviewBtn = h(
    'button',
    { class: 'btn sc-miss-preview-btn', type: 'button' },
    reviewLabel,
  );
  onTap(reviewBtn, () => {
    startReview(root, ctx, battle, groups, reviewLabel, reviewBtn);
  });

  return h(
    'section',
    { class: 'panel sc-miss-preview', 'aria-label': isChoice ? '本局错题直览' : '本局错词直览' },
    h('div', { class: 'sc-miss-preview-head' },
      h('div', { class: 'sc-miss-preview-title cn-strong' }, isChoice ? '本局错题' : '本局错词'),
      h('div', { class: 'sc-miss-preview-sub' }, countText),
    ),
    cards,
    reviewBtn,
  );
}

/** 高正确率内置四选一题包温和推荐条：一点直达新题包开局，遵守护眼锁检查。 */
function renderNextPackBar(
  root: HTMLElement,
  ctx: AppContext,
  battle: BattleParams,
  rec: NextPackRecommendation | null,
  syncRestBanner: () => void,
  isCoop: boolean,
): HTMLElement | null {
  if (!rec) return null;
  const metricPid = pidForName((battle.names?.p1 || '').trim());
  const launch = () => {
    const nextBattle = buildNextPackBattleParams(
      battle,
      rec,
      ctx.settings.choiceDifficulties?.[rec.subject] || 'intermediate',
    );
    const patch: Partial<Settings> = {
      subject: rec.subject,
      choicePackIds: { ...(ctx.settings.choicePackIds || {}), [rec.subject]: rec.packId },
    };
    if (nextBattle.choiceDifficulty) {
      patch.choiceDifficulties = {
        ...(ctx.settings.choiceDifficulties || {}),
        [rec.subject]: nextBattle.choiceDifficulty,
      };
    }
    ctx.updateSettings(patch);
    const nextParams = isCoop ? { ...nextBattle, playMode: 'coop' as const } : nextBattle;
    ctx.go('battle', { ...nextParams, launchSrc: 'next-pack' });
  };

  const btn = h(
    'button',
    { class: 'btn sc-next-pack-btn', type: 'button', title: '试试下一关：' + rec.name },
    icon('levelUp', 34),
    h('span', { class: 'sc-next-pack-name' }, '试试下一关：' + rec.name),
  );
  onTap(btn, () => {
    ctx.audio.play('tap');
    track({ e: 'after', act: 'next-pack', pid: metricPid });
    track({ e: 'feature', name: 'next_pack', act: 'launch', detail: rec.packId, pid: metricPid });
    if (getPlaytimeStatus().locked) {
      openRestLockModal(root, ctx, {
        onStatusChange: syncRestBanner,
        onUnlocked: () => {
          syncRestBanner();
          launch();
        },
        restLabel: '好的，回大厅',
        onRest: () => ctx.go('home'),
      });
      return;
    }
    launch();
  });

  return h(
    'div',
    { class: 'sc-next-pack-bar', role: 'region', 'aria-label': '进阶题包推荐' },
    h('span', { class: 'sc-next-pack-lead cn-strong' }, '这包很稳啦！'),
    btn,
  );
}

function progressLine(id: PlayerId, battle: BattleParams): HTMLElement | null {
  const progress = battle.progress ? battle.progress[id] : undefined;
  if (!progress || progress.answered === 0) return null;
  const unit = battle.choicePack ? '题' : '词';
  return h(
    'div',
    { class: 'sc-progress-line' },
    '新学 ' + progress.fresh + ' ' + unit + ' · 复习 ' + progress.review + ' ' + unit,
  );
}

function scoreCard(id: PlayerId, data: DuelResultParams, isWinner: boolean, isDraw: boolean, muted: boolean): HTMLElement {
  const battle = data.battle;
  const sum = data.summary.players[id];
  const ch = characterFor(battle.chars[id], appearanceLevel(battle, id));
  const pose = isDraw ? ch.idle : isWinner ? ch.win : ch.portrait;
  const badge = pickPlayerBadge(sum, isWinner, isDraw, battle.config.maxHp || 0);
  const name = playerLabel(id, battle);
  const missed = sum.missedWords || [];
  const missedChoices = sum.missedChoices || [];

  const img = h('img', { src: pose, alt: ch.nameZh, draggable: 'false', class: 'sc-score-img' });
  img.style.filter = 'drop-shadow(0 0 18px ' + ch.glow + ')';

  const accPct = Math.round(sum.accuracy * 100);
  const accFill = h('div', { class: 'sc-acc-fill' });
  accFill.dataset.targetWidth = accPct + '%';
  accFill.style.background = ch.color;

  const hpMax = battle.config.maxHp || 1;
  const hpPct = Math.round((sum.hpLeft / hpMax) * 100);
  const hpFill = h('div', { class: 'sc-hp-fill' });
  hpFill.dataset.targetWidth = hpPct + '%';
  hpFill.style.background = ch.color;

  const missBody = missList(missed, missedChoices, muted, sum.answered, sum.correct);

  const card = h('div', { class: 'panel sc-score-card sc-score-' + id + (isWinner && !isDraw ? ' sc-score-win' : '') + (!isDraw && !isWinner ? ' sc-score-lose' : '') },
    isWinner && !isDraw ? h('div', { class: 'sc-win-badge cn-strong' }, academyCrestSvg(34), '胜出') : null, // V07：胜者徽章沿用星与弧
    h('div', { class: 'sc-score-top' },
      resultPose(battle, id, isWinner, img, h('span', { class: 'sc-cheer' }, badge.title)),
      h('div', { class: 'sc-score-meta' },
        h('div', { class: 'sc-score-who' },
          h('span', { class: 'sc-score-zh cn-strong' }, ch.nameZh),
          h('span', { class: 'sc-score-en display' }, ch.nameEn),
        ),
        h('div', { class: 'sc-score-name' }, (battle.names[id] || '').trim() ? name : id.toUpperCase()),
        h('div', { class: 'sc-badge-cheer' }, badge.cheer),
        h('div', { class: 'sc-acc-num display' }, pct(sum.accuracy)),
        h('div', { class: 'sc-acc-bar' }, accFill),
        h('div', { class: 'sc-score-stats' },
          h('div', { class: 'sc-stat' }, h('span', { class: 'sc-stat-k' }, '答对'), h('span', { class: 'sc-stat-v' }, sum.correct + ' / ' + sum.answered)),
          h('div', { class: 'sc-stat' }, h('span', { class: 'sc-stat-k' }, '最高连对'), h('span', { class: 'sc-stat-v' }, String(sum.maxCombo))),
          h('div', { class: 'sc-stat sc-stat-sub' }, h('span', { class: 'sc-stat-k' }, '伤害'), h('span', { class: 'sc-stat-v' }, String(sum.damageDealt))),
          h('div', { class: 'sc-stat sc-stat-sub' }, h('span', { class: 'sc-stat-k' }, '剩余血量'), h('span', { class: 'sc-stat-v' }, String(sum.hpLeft))),
        ),
        progressLine(id, battle),
        h('div', { class: 'sc-hp-bar' }, hpFill),
      ),
    ),
    // 质量收尾（截图返修）：有错题时标题与清单横排，516px 卡内整行可见不再被卡底截断；零答题保持竖排
    h('div', { class: 'sc-miss' + (missBody.length && !missBody[0].classList.contains('sc-miss-empty') ? ' sc-miss-row' : '') },
      h('div', { class: 'sc-miss-title' }, battle.choicePack ? '要再练的题' : '要再练的词'),
      missBody,
    ),
  );
  card.style.setProperty('--card-accent', ch.color);
  card.style.setProperty('--card-glow', ch.glow);
  return card;
}

/** 合作局个人卡：答对/连击/能量结余/剩余血量，无胜负徽章与血条。 */
function coopScoreCard(id: PlayerId, data: CoopResultParams, sum: CoopPlayerSummary): HTMLElement {
  const battle = data.battle;
  const ch = characterFor(battle.chars[id], appearanceLevel(battle, id));
  const img = h('img', { src: ch.idle, alt: ch.nameZh, draggable: 'false', class: 'sc-score-img' });
  img.style.filter = 'drop-shadow(0 0 18px ' + ch.glow + ')';

  const accPct = Math.round(sum.accuracy * 100);
  const accFill = h('div', { class: 'sc-acc-fill' });
  accFill.dataset.targetWidth = accPct + '%';
  accFill.style.background = ch.color;

  const card = h('div', { class: 'panel sc-score-card sc-score-' + id + ' sc-score-coop' },
    h('div', { class: 'sc-score-top' },
      resultPose(battle, id, data.coop.outcome === 'cleared', img),
      h('div', { class: 'sc-score-meta' },
        h('div', { class: 'sc-score-who' },
          h('span', { class: 'sc-score-zh cn-strong' }, ch.nameZh),
          h('span', { class: 'sc-score-en display' }, ch.nameEn),
        ),
        h('div', { class: 'sc-score-name' }, (battle.names[id] || '').trim() ? playerLabel(id, battle) : id.toUpperCase()),
        h('div', { class: 'sc-acc-num display' }, pct(sum.accuracy)),
        h('div', { class: 'sc-acc-bar' }, accFill),
        h('div', { class: 'sc-score-stats' },
          h('div', { class: 'sc-stat' }, h('span', { class: 'sc-stat-k' }, '答对'), h('span', { class: 'sc-stat-v' }, sum.correct + ' / ' + sum.answered)),
          h('div', { class: 'sc-stat' }, h('span', { class: 'sc-stat-k' }, '最高连对'), h('span', { class: 'sc-stat-v' }, String(sum.maxCombo))),
          h('div', { class: 'sc-stat' }, h('span', { class: 'sc-stat-k' }, '答错'), h('span', { class: 'sc-stat-v' }, String(sum.wrong))),
          h('div', { class: 'sc-stat sc-stat-sub' }, h('span', { class: 'sc-stat-k' }, '剩余血量'), h('span', { class: 'sc-stat-v' + (sum.down ? ' sc-stat-down' : '') }, sum.down ? '倒下' : `${sum.hpLeft} / ${sum.maxHp}`)),
        ),
        progressLine(id, battle),
      ),
    ),
    h('div', { class: 'sc-miss' },
      h('div', { class: 'sc-miss-title' }, battle.choicePack ? '要再练的题' : '要再练的词'),
      missList(sum.missedWords || [], sum.missedChoices || [], false, sum.answered, sum.correct),
    ),
  );
  card.style.setProperty('--card-accent', ch.color);
  card.style.setProperty('--card-glow', ch.glow);
  return card;
}

function startReview(root: HTMLElement, ctx: AppContext, battle: BattleParams, groups: ReviewGroup[], label: string, trigger: HTMLElement) {
  const title = (g: ReviewGroup) => g.side
    ? g.side.toUpperCase() + ' ' + (g.owner || (battle.trial ? '试玩' : '游客'))
    : '一起练共同错题';
  const start = (group: ReviewGroup) => {
    track({ e: 'after', act: 'review', pid: group.owner === null ? undefined : pidForName(group.owner) });
    openReviewDialog(root, ctx, { ...group, label: title(group), battle }, trigger);
  };
  if (groups.length === 1) return start(groups[0]);
  const panel = h('section', { class: 'sc-review panel', role: 'dialog', 'aria-label': label },
    h('h2', null, '轮到谁练？'), h('p', null, '各练各的错题，一起练不记入个人记录。'));
  const mask = h('div', { class: 'sc-review-mask' }, panel);
  for (const group of groups) {
    const count = battle.choicePack ? group.missedChoices.length : group.missed.length;
    const btn = h('button', { class: 'btn', type: 'button' }, title(group) + ' · 练 ' + Math.min(count, 2) + ' 题');
    onTap(btn, () => { mask.remove(); start(group); });
    panel.appendChild(btn);
  }
  const close = backButton('返回成绩页');
  onTap(close, () => { mask.remove(); trigger.focus(); });
  panel.appendChild(close);
  root.appendChild(mask);
}

/** 战后错因变式修复弹窗（N07）：按错因给 1～2 道非原题变式，同题背答案不计为修复，通过后记入档案供 7 天后复验。 */
function openReviewDialog(
  root: HTMLElement,
  ctx: { audio: { play(name: string): void }; settings: { muted: boolean } },
  opts: ReviewGroup & { label: string; battle: BattleParams },
  returnFocus: HTMLElement,
): void {
  const isChoice = Boolean(opts.battle.choicePack);
  const store = loadMastery();
  const owner = opts.owner;
  const variants = buildPostBattleVariants({
    profile: owner === null ? undefined : store.players[owner],
    battle: opts.battle,
    missedWords: opts.missed,
    missedChoices: opts.missedChoices,
    seed: Date.now() & 0xffff,
    maxCount: 2,
  });
  const total = variants.length;
  if (!total) return;
  ctx.audio.play('tap');
  const dialog = h('section', { class: 'sc-review panel', role: 'dialog', 'aria-label': opts.label });
  const mask = h('div', { class: 'sc-review-mask' }, dialog);
  const close = backButton('返回成绩页');
  onTap(close, () => { stopSpeaking(); ctx.audio.play('tap'); mask.remove(); returnFocus.focus(); });
  let index = 0;
  let correct = 0;
  let repairedCount = 0;
  let assistedCount = 0;
  const render = () => {
    dialog.textContent = '';
    if (index === total) {
      dialog.appendChild(h('h2', null, '练习完成 · 答对 ' + correct + ' / ' + total));
      dialog.appendChild(h('p', null, '自己答对 ' + repairedCount + ' 题 · 借助提示 ' + assistedCount + ' 题'));
      dialog.appendChild(
        h(
          'p',
          { class: 'sc-review-explanation' },
          owner === null ? '练习完成，大家都更熟练啦！' : repairedCount > 0
            ? `太棒了！自己攻克了 ${repairedCount} 道难题，过几天再练记得更牢！`
            : '练完啦！下次试试不看提示自己答对哦！',
        ),
      );
    } else {
      const item = variants[index];
      const q = item.question;
      const box = owner === null ? 0 : store.players[owner]?.items[item.originalKey]?.b || 0;
      const task = activeTask(q, Math.max(INPUT_BOX + 1, box), opts.battle.choicePack?.subject === 'math');
      const causeBanner = h(
        'div',
        { class: 'sc-review-cause' },
        h('span', { class: 'sc-review-cause-tag' }, '小提示：' + item.cause.tag),
        h('span', { class: 'sc-review-cause-note' }, task && q.mode !== 'choice' ? '看中文拼出英文' : item.variantNote),
      );
      let assisted = owner === null;
      const hint = h('button', { class: 'btn btn-ghost', type: 'button' }, '去掉两错');
      const feedback = h('p', { 'aria-live': 'polite' });
      const explanation = item.explanation
        ? h('p', { class: 'sc-review-explanation', hidden: true }, item.explanation)
        : null;
      const clockMeta = q.mode === 'choice' ? q.entry.clock : undefined;
      const optionFaces = clockMeta?.optionFaces;
      const hasOptionFaces = Boolean(optionFaces && Object.keys(optionFaces).length === 4);
      const choices = h('div', { class: hasOptionFaces ? 'sc-review-options sc-review-options-clock' : 'sc-review-options' });
      const next = h('button', { class: 'btn btn-primary', disabled: true }, index + 1 === total ? '看结果' : '下一题');
      onTap(next, () => { if (!next.disabled) { stopSpeaking(); ctx.audio.play('tap'); index++; render(); } });
      const word = q.mode === 'choice' ? '' : (q as { word: WordEntry }).word.en;
      const speakBtn = word && canSpeak(word)
        ? h('button', { class: 'btn btn-ghost btn-sm sc-review-speak', type: 'button' }, icon('speaker'), '朗读英文')
        : null;
      if (speakBtn) {
        onTap(speakBtn, () => {
          if ((task || q.mode === 'zh2en') && !ctx.settings.muted && next.disabled) {
            assisted = true;
            feedback.textContent = '听过发音啦，这题记为提示练习';
          }
          speakEnglish(word, ctx.settings.muted);
        });
      }
      const help = h('div', { class: 'sc-review-help' }, hint, speakBtn);
      const pad = task && answerPad(task, value => {
        if (!next.disabled) return;
        settle(value === task.answer, task.answer);
      });
      if (pad) {
        hint.textContent = '换成选择题';
        choices.hidden = true;
        dialog.classList.add('sc-review-input');
      }
      let reduced = false;
      onTap(hint, () => {
        if (!next.disabled) return;
        assisted = true;
        if (pad?.isConnected) {
          pad.remove();
          dialog.classList.remove('sc-review-input');
          choices.hidden = false;
          promptNode.textContent = q.prompt;
          hint.textContent = '去掉两错';
          feedback.textContent = '换成选择题啦，先熟悉一下';
          return;
        }
        if (!reduced) {
          reduced = true;
          const keep = (q.answerIndex + 1 + Math.floor(Math.random() * (q.options.length - 1))) % q.options.length;
          choices.querySelectorAll('button').forEach((btn, i) => {
            if (i !== q.answerIndex && i !== keep) btn.disabled = true;
          });
          hint.textContent = '看答案';
          feedback.textContent = '去掉两个错答案 · 选选看吧';
          return;
        }
        assistedCount++;
        choices.children[q.answerIndex].classList.add('sc-review-correct');
        feedback.textContent = '答案是 ' + q.options[q.answerIndex] + '，记住它哦';
        finish();
      });
      function settle(matched: boolean, expected: string) {
        if (assisted) assistedCount++;
        ctx.audio.play(matched ? 'correct' : 'wrong');
        if (matched) {
          correct++;
          const rep = owner === null ? { repaired: false } : recordVariantRepair(store, owner, item.originalKey, item.cause.tag, item.isVariant, assisted ? 'assisted' : true);
          if (rep.repaired) repairedCount++;
          feedback.textContent = rep.repaired ? '太棒了！这道难题拿下啦！'
            : assisted ? '答对啦！下次试试自己独立拿下！' : '答对啦！继续加油！';
        } else {
          feedback.textContent = '正确答案：' + expected + ' · ' + item.cause.tip;
        }
        finish();
      }
      function finish() {
        dialog.classList.remove('sc-review-input');
        help.hidden = true;
        if (explanation) explanation.hidden = false;
        choices.querySelectorAll('button').forEach(btn => { btn.disabled = true; });
        next.disabled = false;
      }
      q.options.forEach((option, choice) => {
        const optFace = hasOptionFaces ? optionFaces![option] : undefined;
        const button = optFace
          ? h('button', { class: 'btn btn-ghost sc-review-clock-opt', 'aria-label': clockAriaLabel(optFace) }, createClockFace(optFace))
          : h('button', { class: 'btn btn-ghost' }, option);
        onTap(button, () => {
          if (!next.disabled || button.disabled) return;
          const matched = choice === q.answerIndex;
          choices.children[q.answerIndex].classList.add('sc-review-correct');
          if (!matched) button.classList.add('sc-review-wrong');
          settle(matched, q.options[q.answerIndex]);
        });
        choices.appendChild(button);
      });
      const picSrc = q.mode === 'pic2en' ? wordPic((q as { word: WordEntry }).word.en) : null;
      const visualSpec = q.mode === 'choice' ? q.entry.visual : undefined;
      const hasClock = Boolean(clockMeta && clockMeta.faces.length > 0);
      const hasVisual = !hasClock && !hasOptionFaces && Boolean(visualSpec);
      const promptNode = picSrc
        ? h('div', { class: 'sc-review-pic-wrap' }, h('img', { class: 'sc-review-pic', src: picSrc, alt: '', draggable: 'false' }))
        : hasClock
          ? h('div', { class: 'sc-review-prompt' },
            h('div', { class: 'sc-review-clock' }, createClockPrompt(clockMeta!)),
            h('h2', null, q.prompt))
          : hasVisual
            ? h('div', { class: 'sc-review-prompt' },
              h('div', { class: 'sc-review-clock' }, renderChoiceVisual(visualSpec!)),
              h('h2', null, q.prompt))
            : h('h2', null, task ? task.prompt : q.prompt);
      dialog.appendChild(
        h(
          'div',
          { class: (hasClock || hasVisual) ? 'sc-review-choice sc-review-choice-clock' : hasOptionFaces ? 'sc-review-choice sc-review-choice-clock-options' : (isChoice ? 'sc-review-choice' : undefined) },
          h('p', { class: 'sc-review-counter' }, opts.label + '（第 ' + (index + 1) + ' / ' + total + ' 题）'),
          causeBanner,
          promptNode,
          help,
          pad || null,
          choices,
          feedback,
          explanation,
          next,
        ),
      );
    }
    dialog.appendChild(close);
    dialog.querySelector<HTMLElement>('.answer-pad')?.focus();
  };
  render();
  root.appendChild(mask);
  dialog.querySelector<HTMLElement>('.answer-pad')?.focus();
}

export const mountResult: MountFn = (root, ctx, params) => {
  root.classList.add('bg-stripes', 'sc-result');
  const data: ResultParams & { collection?: CollectionResult } = params && (params.summary || (params as CoopResultParams).coop) && params.battle ? params : DEMO;
  void maybeAutoSnapshot();
  if ('coop' in data) {
    return mountCoopResult(root, ctx, data);
  }
  const winner = data.summary.winner;
  const isDraw = winner === null;
  const star = isStarDuel(data.battle);
  if (star && winner) {
    root.classList.add('sc-star-result');
    root.style.setProperty('--winner', characterFor(data.battle.chars[winner]).color);
  }

  ctx.audio.playStinger(isDraw ? 'lose' : 'win');
  // O04 结算收尾：号角起音后 320ms 进胜者 end 槽，短句不抢奖励带
  let voiceTimer:number|undefined;
  if (!isDraw && winner) {
    voiceTimer=window.setTimeout(() => {
      speakCharVoice(data.battle.chars[winner], 'end', { muted: ctx.settings.muted || ctx.settings.charVoice === false });
    }, 320);
  }
  const bgmTimer = window.setTimeout(() => { ctx.audio.startBgm('lobby'); }, 1600);

  const headline = isDraw
    ? h('div', { class: 'sc-result-big cn-strong sc-result-draw' }, '平局')
    : star
      ? h('div', { class: 'sc-result-big cn-strong sc-result-victory' }, icon('crown', 84), '胜利！')
      : h('div', { class: 'sc-result-big cn-strong sc-result-victory' }, '胜利！');
  const sub = isDraw
    ? '势均力敌，再来一局！'
    : playerLabel(winner, data.battle) + (data.battle.defender ? ' · 已连赢 ' + winningStreak(data.battle, winner) + ' 场' : ' 获胜！');

  const startDefend = () => {
    if (!winner) return;
    selectPlayer(root, '选择下一位挑战者', data.battle.names[winner].trim(), name => {
      const next = nextChallenge(data.battle, winner, name);
      ctx.updateSettings({ names: next.names });
      ctx.go('battle', next);
    });
  };
  const defend = winner && rosterButton('换人接着挑战', () => {
    if (getPlaytimeStatus().locked) {
      openRestLockModal(root, ctx, {
        onStatusChange: syncRestBanner,
        onUnlocked: () => {
          syncRestBanner();
          startDefend();
        },
        restLabel: '好的，回大厅',
        onRest: () => ctx.go('home'),
      });
      return;
    }
    startDefend();
  });
  const restBanner = h('div', { class: 'sc-result-rest-pill' });
  const syncRestBanner = () => updateRestBanner(restBanner);
  syncRestBanner();
  const again = h('button', { class: 'btn btn-primary sc-result-again', type: 'button' }, '再来一局');
  const isChoice = Boolean(data.battle.choicePack);
  const setup = h(
    'button',
    { class: 'btn sc-result-setup', type: 'button' },
    icon('userPick', 36),
    '换英雄 · 换题',
  );
  const home = backButton('回大厅');
  const groups = reviewGroups(data.battle, data.summary.players);
  const reviewLabel = isChoice ? '错题再练' : '错词再练';
  const metricPid = pidForName((data.battle.names?.p1 || '').trim());
  onTap(again, () => {
    ctx.audio.play('tap');
    track({ e: 'after', act: 'rematch', pid: metricPid });
    if (getPlaytimeStatus().locked) {
      openRestLockModal(root, ctx, {
        onStatusChange: syncRestBanner,
        onUnlocked: () => {
          syncRestBanner();
          ctx.go('battle', { ...data.battle, defender: undefined, launchSrc: 'rematch' });
        },
        restLabel: '好的，回大厅',
        onRest: () => ctx.go('home'),
      });
      return;
    }
    ctx.go('battle', { ...data.battle, defender: undefined, launchSrc: 'rematch' });
  });
  onTap(setup, () => {
    ctx.audio.play('tap');
    track({ e: 'after', act: 'setup', pid: metricPid });
    ctx.go('setup');
  });
  onTap(home, () => {
    ctx.audio.play('tap');
    track({ e: 'after', act: 'home', pid: metricPid });
    ctx.go('home');
  });

  const celebrateWin = !isDraw && !(data.battle.ai != null && winner === 'p2'); // V09：失败无胜利彩带
  if (celebrateWin) {
    root.appendChild(h('div', { class: 'sc-win-burst' }));
    const winColor = characterFor(data.battle.chars[winner]).color;
    const confetti = h('div', { class: 'sc-confetti', 'aria-hidden': 'true' });
    const palette = ['#ffe38f', '#f4b952', winColor, '#ffffff', '#ff8c6b'];
    for (let i = 0; i < 18; i++) {
      const piece = h('i', { class: 'sc-confetti-p' });
      piece.style.left = (4 + ((i * 19) % 92)) + '%';
      piece.style.background = palette[i % palette.length];
      piece.style.animationDelay = ((i * 0.23) % 2.4).toFixed(2) + 's';
      piece.style.animationDuration = (3.4 + (i % 4) * 0.65).toFixed(2) + 's';
      confetti.appendChild(piece);
    }
    root.appendChild(confetti);
  }
  root.appendChild(
    h('div', { class: 'sc-result-head' },
      headline,
      h('div', { class: 'sc-result-sub cn-strong' }, sub),
      restBanner,
    ),
  );
  root.appendChild(
    h('div', { class: 'sc-result-cols' },
      scoreCard('p1', data, winner === 'p1', isDraw, ctx.settings.muted),
      scoreCard('p2', data, winner === 'p2', isDraw, ctx.settings.muted),
    ),
  );
  const missPreview = renderMissPreviewStrip(root, ctx, data.battle, groups, reviewLabel);
  if (missPreview) {
    root.classList.add('sc-result-has-preview');
    root.appendChild(missPreview);
  }
  const humanSides: PlayerId[] = data.battle.ai ? ['p1'] : ['p1', 'p2'];
  const nextPackRec = nextPackForResult({
    completed: celebrateWin,
    pack: data.battle.choicePack,
    humanStats: humanSides.map(side => ({
      answered: data.summary.players[side].answered,
      accuracy: data.summary.players[side].accuracy,
    })),
    isTrial: Boolean(data.battle.trial),
    isForest: data.battle.config.forest !== undefined,
  });
  const nextPackBar = renderNextPackBar(root, ctx, data.battle, nextPackRec, syncRestBanner, false);
  const nextTier = nextPackBar ? null : nextTierButton(ctx, data.battle, duelNextTierSignals(data));
  root.appendChild(
    h('div', { class: 'sc-result-foot' }, nextTier, defend, again, setup, home),
  );
  const rewardBand = h('div', { class: 'sc-result-band' }); // V09：724–918 奖励带（评审 P1-4：显式传递）
  if (nextPackBar) rewardBand.appendChild(nextPackBar);
  root.appendChild(rewardBand)

  resultCollection(root, ctx, data.battle, data.collection);
  renderScoringBreakdown(root, data.battle, data.unlocks, rewardBand);
  renderResultUnlocks(root, ctx, data.battle, data.unlocks, rewardBand);
  const stopFills = animateResultProgress(root);
  const stopOverflowHint = markOverflowHint(root); // 截图返修：奖励带/错题清单可下滑时给出提示

  return () => {
    window.clearTimeout(voiceTimer);
    window.clearTimeout(bgmTimer);
    stopFills();
    stopOverflowHint();
    stopSpeaking();
  };
};


/** 本局积分明细：新题与复习 / 熟题热身 / 熟题已满级 / 跃级突破。 */
function renderScoringBreakdown(root: HTMLElement, battle: BattleParams, unlocks?: UnlockSettlement, rewardContainer?: HTMLElement | null): void {
  if (!unlocks) return;
  const sides: PlayerId[] = (['p1', 'p2'] as PlayerId[]).filter(side => unlocks.players[side]?.glory?.breakdown);
  if (!sides.length) return;
  const panel = h('div', { class: 'panel sc-score-break' });
  let showTip = false;
  for (let i = 0; i < sides.length; i++) {
    const side = sides[i];
    const breakdown = unlocks.players[side]!.glory!.breakdown!;
    if (breakdown.repeatRatio >= 0.5 || breakdown.decayed) showTip = true;
    const chips: HTMLElement[] = [];
    chips.push(h('span', { class: 'sc-break-chip' }, '新题与复习 +' + breakdown.newPoints + ' 荣耀分'));
    if (breakdown.masteredRepeats > 0 && breakdown.practicePoints === 0) {
      chips.push(h('span', { class: 'sc-break-chip is-dim' }, '这些题已全会啦（不重复加分）'));
    } else {
      chips.push(h('span', { class: 'sc-break-chip' }, '熟题巩固 +' + breakdown.practicePoints + ' 荣耀分'));
    }
    if (breakdown.breakthrough > 0) {
      chips.push(h('span', { class: 'sc-break-chip is-gold' }, '高难度突破 +' + breakdown.breakthrough + ' 荣耀分'));
    }
    panel.appendChild(
      h('div', { class: 'sc-break-row' },
        h('strong', { class: 'sc-break-name cn-strong' }, playerLabel(side, battle)),
        h('div', { class: 'sc-break-chips' }, chips),
      ),
    );
  }
  if (showTip) {
    panel.appendChild(h('div', { class: 'sc-break-tip cn-strong' }, '这组题都学会啦！去下一级拿更多荣耀分和星火吧'));
  }
  const band = rewardContainer !== undefined ? rewardContainer : root.querySelector('.sc-result-band');
  if (band) band.appendChild(panel);
  else {
    const foot = root.querySelector('.sc-result-foot');
    if (foot && foot.parentNode) foot.parentNode.insertBefore(panel, foot);
  }
}

function updateRestBanner(restBanner: HTMLElement): void {
  const st = getPlaytimeStatus();
  const show = st.enabled && !st.unlockedToday;
  restBanner.hidden = !show;
  restBanner.classList.toggle('is-warn', !st.locked && st.lowRemaining);
  restBanner.classList.toggle('is-ok', !st.locked && !st.lowRemaining);
  if (!show) return;
  restBanner.textContent = '';
  restBanner.appendChild(icon('clock', 24));
  if (st.locked) {
    restBanner.appendChild(document.createTextNode('今天已经玩够 ' + formatPlaytime(st.usedMs) + ' 啦，让眼睛休息一下吧'));
  } else if (st.lowRemaining) {
    restBanner.appendChild(document.createTextNode('今天护眼时间还剩 ' + formatPlaytime(st.remainingMs) + '，注意休息哦'));
  } else {
    restBanner.appendChild(document.createTextNode('今天护眼时间还剩 ' + formatPlaytime(st.remainingMs)));
  }
}

function duelNextTierSignals(data: DuelResultParams): NextTierSignal[] {
  const sides: PlayerId[] = data.battle.ai ? ['p1'] : ['p1', 'p2'];
  return sides.map(side => {
    const b = data.unlocks?.players[side]?.glory?.breakdown;
    const p = data.summary.players[side];
    return {
      repeatRatio: b?.repeatRatio,
      decayed: b?.decayed,
      graduated: b?.graduated,
      answered: p.answered,
      accuracy: p.accuracy,
    };
  });
}

function coopNextTierSignals(data: CoopResultParams): NextTierSignal[] {
  const solo = Boolean(data.battle.config.solo);
  const sides: PlayerId[] = solo || data.battle.ai ? ['p1'] : ['p1', 'p2'];
  const cleared = data.coop.outcome === 'cleared';
  return sides.map(side => {
    const b = data.unlocks?.players[side]?.glory?.breakdown;
    const p = data.coop.players[side];
    return {
      repeatRatio: b?.repeatRatio,
      decayed: b?.decayed,
      graduated: b?.graduated,
      answered: cleared ? p.answered : 0,
      accuracy: cleared ? p.accuracy : 0,
    };
  });
}

function nextTierButton(ctx: AppContext, battle: BattleParams, signals: readonly NextTierSignal[]): HTMLButtonElement | null {
  if (!shouldSuggestNextTier(signals)) return null;
  const target = nextTierTarget(battle);
  if (!target) return null;
  const btn = h(
    'button',
    { class: 'btn sc-next-tier', type: 'button', title: '挑战下一级 · ' + target.name },
    icon('levelUp', 34),
    h('span', { class: 'sc-next-tier-text' }, '下一级 · ' + target.name),
  ) as HTMLButtonElement;
  onTap(btn, () => {
    ctx.audio.play('tap');
    track({ e: 'after', act: 'next', pid: pidForName((battle.names?.p1 || '').trim()) });
    const patch: Partial<Settings> = { subject: target.subject };
    if (target.subject === 'english') {
      if (target.listId) patch.lastListId = target.listId;
      patch.selectedListIds = undefined;
    } else if (target.packId) {
      patch.choicePackIds = { ...(ctx.settings.choicePackIds || {}), [target.subject]: target.packId };
      if (target.difficulty) {
        patch.choiceDifficulties = { ...(ctx.settings.choiceDifficulties || {}), [target.subject]: target.difficulty };
      }
    }
    ctx.updateSettings(patch);
    ctx.go('setup');
  });
  return btn;
}

/** 合作局结算：团队结果、错题复习与再挑战。不计入个人对战胜率与擂主连胜。 */
function mountCoopResult(root: HTMLElement, ctx: AppContext, data: CoopResultParams & { collection?: CollectionResult }): () => void {
  const coop = data.coop;
  const solo = Boolean(data.battle.config.solo);
  const cleared = coop.outcome === 'cleared';
  const level = data.battle.config.forest;
  const award = level === undefined ? null : forestResult(level, coop, solo);
  const next = level !== undefined && award?.stars[0] && level + 1 < FOREST.length ? level + 1 : undefined;
  const isChoice = Boolean(data.battle.choicePack);
  if (solo) root.classList.add('fr-solo');

  ctx.audio.playStinger(cleared ? 'win' : 'lose');
  const bgmTimer = window.setTimeout(() => { ctx.audio.startBgm('lobby'); }, 1600);

  const headline = cleared
    ? h('div', { class: 'sc-result-big cn-strong sc-result-victory' },
        h('span', { class: 'sc-coop-stars', 'aria-hidden': 'true' }, icon('sparkle', 44), icon('sparkle', 44)), // V07：合作用双星
        coop.dragon ? '点亮巨龙核心！' : '击败恶魔！')
    : h('div', { class: 'sc-result-big cn-strong sc-result-draw' }, coop.dragon ? '巨龙挑战未完成' : '恶魔赢了');
  const remaining = Math.max(0, coop.targetHits - coop.hitsLanded);
  const smash = coop.smashStrikes > 0 ? ` · 重击 ${coop.smashStrikes} 次` : '';
  const ambush = coop.ambushes > 0 ? ` · 被偷袭 ${coop.ambushes} 次` : '';
  const sub = coop.dragon
    ? solo
      ? (cleared ? '成功唤醒巨龙！' : (coop.players.p1.down ? '倒下了' : '题数不够啦') + ' · 还差 ' + remaining + ' 下')
        + ' · 剩 ' + coop.dragon.left + ' 题'
      : (cleared ? '双星合击成功' : (coop.players.p1.down || coop.players.p2.down ? '队友倒下了' : '题数不够啦') + ' · 还差 ' + remaining + ' 下')
        + ' · 支援 ' + coop.dragon.assists + ' 次 · 剩 ' + coop.dragon.left + ' 题'
    : solo
    ? cleared
      ? `打中 ${coop.hitsLanded} / ${coop.targetHits}${smash}${ambush} · 单人通关！`
      : `还差 ${remaining} 下 · 倒下了${smash}${ambush}`
    : cleared
    ? `打中 ${coop.hitsLanded} / ${coop.targetHits} · 联手 ${coop.comboStrikes} 次${smash}${ambush} · 一起通关！`
    : `还差 ${remaining} 下 · 双方倒下 · 联手 ${coop.comboStrikes} 次${smash}${ambush}`;

  if (award) {
    root.classList.add('fr-result');
    headline.textContent = award.stage.name + (cleared ? ' · 通关！' : ' · 再加油');
  }
  const restBanner = h('div', { class: 'sc-result-rest-pill' });
  const syncRestBanner = () => updateRestBanner(restBanner);
  syncRestBanner();

  const groups = reviewGroups(data.battle, coop.players);
  const reviewLabel = isChoice ? '错题再练' : '错词再练';
  const metricPid = pidForName((data.battle.names?.p1 || '').trim());

  const again = h('button', { class: 'btn btn-primary sc-result-again', type: 'button' }, '再来一局');
  const setup = h(
    'button',
    { class: 'btn sc-result-setup', type: 'button' },
    next !== undefined ? icon('levelUp', 36) : icon('userPick', 36),
    next !== undefined ? '准备下一关' : '换英雄 · 换题',
  );
  const home = backButton(award ? '返回地图' : '回大厅');
  const relaunch = () => {
    ctx.go('battle', { ...data.battle, defender: undefined, playMode: 'coop' }); // 重开沿用角色、题包和时限，重置本局进度
  };
  onTap(again, () => {
    ctx.audio.play('tap');
    track({ e: 'after', act: 'rematch', pid: metricPid });
    if (getPlaytimeStatus().locked) {
      openRestLockModal(root, ctx, {
        onStatusChange: syncRestBanner,
        onUnlocked: () => {
          syncRestBanner();
          relaunch();
        },
        restLabel: '好的，回大厅',
        onRest: () => ctx.go('home'),
      });
      return;
    }
    relaunch();
  });
  onTap(setup, () => {
    ctx.audio.play('tap');
    track({ e: 'after', act: next !== undefined ? 'next' : 'setup', pid: metricPid });
    ctx.go('setup', { level: next ?? level, solo });
  });
  onTap(home, () => {
    ctx.audio.play('tap');
    track({ e: 'after', act: 'home', pid: metricPid });
    if (award) ctx.go('forest', { level: next ?? level, solo });
    else ctx.go('home');
  });

  root.appendChild(h('div', { class: 'sc-win-burst' }));
  if (cleared) {
    const palette = ['#ffe38f', '#f4b952', '#8fffb0', '#ffffff', '#ff8c6b'];
    const confetti = h('div', { class: 'sc-confetti', 'aria-hidden': 'true' });
    for (let i = 0; i < 18; i++) {
      const piece = h('i', { class: 'sc-confetti-p' });
      piece.style.left = (4 + ((i * 19) % 92)) + '%';
      piece.style.background = palette[i % palette.length];
      piece.style.animationDelay = ((i * 0.23) % 2.4).toFixed(2) + 's';
      piece.style.animationDuration = (3.4 + (i % 4) * 0.65).toFixed(2) + 's';
      confetti.appendChild(piece);
    }
    root.appendChild(confetti);
  }
  root.appendChild(
    h('div', { class: 'sc-result-head' },
      headline,
      h('div', { class: 'sc-result-sub cn-strong' }, award && !cleared && award.stage.kind === 'chest'
        ? '题数用完 · 还差 ' + remaining + ' 下' : sub),
      award ? h('div', { class: 'fr-award cn-strong' },
        [award.stage.world && cleared ? '获得' + award.stage.world.prize : '通关', '正确率达到 ' + FOREST_ACCURACY + '%（' + award.correct + '/' + award.answered + '）', award.stage.challenge].map((label,i) =>
          h('span', { class: award.stars[i] ? 'earned' : '' }, (award.stars[i] ? '★ ' : '☆ ') + label)),
        award.saved ? null : '未选个人记录，本次过关不保存') : null,
      restBanner,
    ),
  );
  root.appendChild(
    h('div', { class: 'sc-result-cols' },
      coopScoreCard('p1', data, coop.players.p1),
      solo ? null : coopScoreCard('p2', data, coop.players.p2),
    ),
  );
  const missPreview = renderMissPreviewStrip(root, ctx, data.battle, groups, reviewLabel);
  if (missPreview) {
    root.classList.add('sc-result-has-preview');
    root.appendChild(missPreview);
  }
  const humanSides: PlayerId[] = solo || data.battle.ai ? ['p1'] : ['p1', 'p2'];
  const nextPackRec = nextPackForResult({
    completed: cleared,
    pack: data.battle.choicePack,
    humanStats: humanSides.map(side => ({
      answered: coop.players[side].answered,
      accuracy: coop.players[side].accuracy,
    })),
    isTrial: Boolean(data.battle.trial),
    isForest: data.battle.config.forest !== undefined,
  });
  const nextPackBar = renderNextPackBar(root, ctx, data.battle, nextPackRec, syncRestBanner, true);
  const nextTier = nextPackBar ? null : nextTierButton(ctx, data.battle, coopNextTierSignals(data));
  root.appendChild(
    h('div', { class: 'sc-result-foot' }, nextTier, again, setup, home),
  );

  const rewardBand = h('div', { class: 'sc-result-band' }); // V09：724–918 奖励带（评审 P1-4：显式传递）
  if (nextPackBar) rewardBand.appendChild(nextPackBar);
  root.appendChild(rewardBand)
  resultCollection(root, ctx, data.battle, data.collection);
  renderScoringBreakdown(root, data.battle, data.unlocks, rewardBand);
  renderResultUnlocks(root, ctx, data.battle, data.unlocks, rewardBand);
  const stopFills = animateResultProgress(root);
  const stopOverflowHint = markOverflowHint(root); // 截图返修：奖励带/错题清单可下滑时给出提示

  return () => {
    window.clearTimeout(bgmTimer);
    stopFills();
    stopOverflowHint();
    stopSpeaking();
  };
}
