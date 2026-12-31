import { gloryResult } from '../common/guardian-book';
import type { AppContext } from '../../app';
import { profileKey } from '../../core/progression/collection';
import type { BattleParams } from '../../core/types';
import {
  DUP_SPARKS_WHEN_FULL,
  SHARDS_PER_SYNTH,
  claimDailyTask,
  claimStreakReward,
  getUnlockProfile,
  openChest,
  type UnlockSettlement,
} from '../../core/progression/unlocks';
import { ACHIEVEMENTS, PETS, STICKER_GROUPS, STICKERS, STREAK_MILESTONES, TITLES, UNLOCK_THEMES, type StickerDef } from '../../data/unlock-catalog';
import { h, onTap } from '../common/dom';
import { backButton } from '../common/back-button';
import { chestSvg } from '../common/pet-art';

const RARITY_LABEL: Record<StickerDef['rarity'], string> = {
  common: '普通',
  rare: '稀有',
  foil: '闪卡',
};

const RARITY_CHEER: Record<StickerDef['rarity'], string> = {
  common: '✦ 拆出贴纸！',
  rare: '✨ 哇！稀有贴纸！',
  foil: '🌟 哇塞！传说闪卡！',
};

export const CHEST_KNOCKS_REQUIRED = 3;
const CHEST_BURST_MS = 680;
const CHEST_BURST_LOWFX_MS = 220;
const CHEST_COOLDOWN_MS = 900;
const CHEST_COOLDOWN_LOWFX_MS = 450;

const KNOCK_TIPS = [
  '拍一拍宝箱，敲 3 下拆盲盒！',
  '咔哒！箱子在晃，再敲 2 下！',
  '透出光芒啦！最后 1 下，准备揭晓！',
] as const;

const KNOCK_BTNS = [
  '敲一下宝箱！',
  '再敲一下！（2/3）',
  '最后一下，打开它！',
] as const;

function isReducedFx(): boolean {
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('low-fx')) return true;
  if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
  return false;
}

/** 顶部金色解锁/成就庆祝横幅 */
export function showUnlockBanner(root: HTMLElement, text: string): void {
  root.querySelectorAll('.ul-banner').forEach((el) => el.remove());
  const banner = h('div', { class: 'ul-banner cn-strong', role: 'status' }, '✦ ' + text);
  root.appendChild(banner);
  window.setTimeout(() => {
    banner.classList.add('is-out');
    window.setTimeout(() => banner.remove(), 350);
  }, 2800);
}

interface RevealedChestCard {
  sticker: StickerDef;
  isDup: boolean;
  groupBonus?: string;
  fromSynth?: boolean;
  dupSparks?: number;
}

/** 星火宝箱开箱弹窗（三敲拆盲盒仪式 + 稀有度光柱揭晓 + 欣赏冷却防连点跳过） */
export function openChestModal(
  root: HTMLElement,
  ctx: AppContext,
  key: string,
  onUpdate?: () => void,
): () => void {
  const old = root.querySelector('.ul-chest-mask');
  if (old && old.parentNode) old.parentNode.removeChild(old);

  const mask = h('div', { class: 'modal-mask ul-chest-mask', role: 'dialog', 'aria-modal': 'true', 'aria-label': '星火宝箱' });
  const modal = h('div', { class: 'modal ul-chest-modal' });

  let phase: 'ready' | 'burst' | 'revealed' = 'ready';
  let knocks = 0; // 0, 1, 2
  let freshDrop = true;
  let lastCard: RevealedChestCard | null = null;
  let cooldown = false;
  let burstTimer = 0;
  let cooldownTimer = 0;

  const clearTimers = () => {
    if (burstTimer) { window.clearTimeout(burstTimer); burstTimer = 0; }
    if (cooldownTimer) { window.clearTimeout(cooldownTimer); cooldownTimer = 0; }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (phase !== 'burst') {
        e.preventDefault();
        ctx.audio.play('tap');
        close();
      }
      return;
    }
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (phase === 'ready') handleKnock();
      else if (phase === 'revealed' && !cooldown) handleNextChest();
    }
  };

  const close = () => {
    clearTimers();
    window.removeEventListener('keydown', onKeyDown);
    if (mask.parentNode) mask.parentNode.removeChild(mask);
  };

  const handleKnock = () => {
    if (phase !== 'ready') return;
    const prof = getUnlockProfile(key);
    if (prof.chests <= 0) return;
    freshDrop = false;
    knocks += 1;
    if (knocks < CHEST_KNOCKS_REQUIRED) {
      ctx.audio.play(knocks === 1 ? 'hit1' : 'hit2');
      render();
      return;
    }
    // 第 3 下敲开：正式抽取并播放稀有度爆裂光柱仪式（未敲满 3 下退出不会误扣宝箱）
    const res = openChest(key);
    if (!res.ok || !res.sticker) {
      knocks = 0;
      render();
      return;
    }
    lastCard = res.autoSynth
      ? { sticker: res.autoSynth.sticker, isDup: false, groupBonus: res.autoSynth.groupBonus, fromSynth: true }
      : { sticker: res.sticker, isDup: Boolean(res.isDuplicate), groupBonus: res.groupBonus, dupSparks: res.dupSparks };
    if (onUpdate) onUpdate();
    phase = 'burst';
    ctx.audio.play('chargeReady');
    render();
    const lowFx = isReducedFx();
    burstTimer = window.setTimeout(() => {
      burstTimer = 0;
      phase = 'revealed';
      cooldown = true;
      const isHighlight = Boolean(lastCard && (lastCard.sticker.rarity === 'foil' || lastCard.fromSynth || lastCard.groupBonus));
      ctx.audio.play(isHighlight ? 'victory' : lastCard?.sticker.rarity === 'rare' ? 'heal' : 'correct');
      render();
      cooldownTimer = window.setTimeout(() => {
        cooldownTimer = 0;
        cooldown = false;
        render();
      }, lowFx ? CHEST_COOLDOWN_LOWFX_MS : CHEST_COOLDOWN_MS);
    }, lowFx ? CHEST_BURST_LOWFX_MS : CHEST_BURST_MS);
  };

  const handleNextChest = () => {
    if (phase !== 'revealed' || cooldown) return;
    const prof = getUnlockProfile(key);
    if (prof.chests <= 0) return;
    ctx.audio.play('tap');
    lastCard = null;
    knocks = 0;
    freshDrop = true;
    phase = 'ready';
    render();
  };

  const makeSparkParticles = (count: number) => {
    const wrap = h('div', { class: 'ul-chest-sparks', 'aria-hidden': 'true' });
    for (let i = 0; i < count; i++) {
      const angle = Math.round((360 / count) * i + (i % 2 ? 12 : -8));
      const dist = 120 + (i % 3) * 42;
      wrap.appendChild(h('i', {
        class: 'ul-spark-dot ul-spark-' + (i % 4),
        style: { transform: `rotate(${angle}deg) translateY(-${dist}px)` },
      }));
    }
    return wrap;
  };

  const render = () => {
    modal.innerHTML = '';
    const prof = getUnlockProfile(key);
    const full = prof.stickers.length >= STICKERS.length;
    const header = h(
      'div',
      { class: 'ul-head-row' },
      h('h2', { class: 'cn-strong' }, '星火宝箱'),
      h('span', { class: 'ul-pill' }, `待开宝箱：${prof.chests} ｜ 贴纸册：${prof.stickers.length}/${STICKERS.length}`),
    );

    const stage = h('div', { class: 'ul-chest-stage' });
    if (phase === 'burst' && lastCard) {
      const rarity = lastCard.fromSynth ? 'foil' : lastCard.sticker.rarity;
      const burstBox = h(
        'div',
        { class: `ul-chest-burst is-${rarity}` },
        h('div', { class: 'ul-chest-rays', 'aria-hidden': 'true' }),
        makeSparkParticles(12),
        h('div', { class: 'ul-chest-burst-icon' }, chestSvg(188, 3)),
        h('div', { class: 'ul-chest-burst-text cn-strong' }, lastCard.fromSynth ? '✨ 奇迹进化！新贴纸诞生！' : RARITY_CHEER[lastCard.sticker.rarity]),
      );
      stage.appendChild(burstBox);
    } else if (phase === 'revealed' && lastCard) {
      const grp = STICKER_GROUPS[lastCard.sticker.group];
      const dupLeft = Math.max(1, SHARDS_PER_SYNTH - prof.shards);
      const highlightRarity = lastCard.fromSynth ? 'foil' : lastCard.sticker.rarity;
      const badgeText = lastCard.fromSynth
        ? '✨ 保底进化 · 新贴纸'
        : lastCard.sticker.rarity === 'foil'
          ? '🌟 传说闪卡'
          : lastCard.sticker.rarity === 'rare'
            ? '✨ 稀有贴纸'
            : `${grp.name} · ${RARITY_LABEL[lastCard.sticker.rarity]}`;
      const card = h(
        'div',
        { class: `ul-sticker-reveal is-${highlightRarity}` + (cooldown ? ' is-entering' : '') },
        h('div', { class: 'ul-sticker-shine', 'aria-hidden': 'true' }),
        h('div', { class: 'ul-sticker-tag cn-strong' }, badgeText + (lastCard.sticker.rarity !== 'common' || lastCard.fromSynth ? ` · ${grp.name}` : '')),
        h('div', { class: 'ul-sticker-emoji' }, lastCard.sticker.emoji),
        h('div', { class: 'ul-sticker-name cn-strong' }, lastCard.sticker.name),
        h('p', { class: 'ul-sticker-fact' }, lastCard.sticker.fact),
        h(
          'div',
          { class: 'ul-sticker-note' },
          lastCard.fromSynth
            ? lastCard.groupBonus
              ? `重复贴纸自动变成新贴纸！还集齐了「${STICKER_GROUPS[lastCard.groupBonus as keyof typeof STICKER_GROUPS].name}」+60 星火！`
              : '重复贴纸集满 3 张，自动变成新贴纸！'
            : lastCard.dupSparks
              ? `贴纸册已集齐！重复贴纸自动变成 +${lastCard.dupSparks} 星火！`
              : lastCard.isDup
                ? `这张已经有啦 · 再抽到 ${dupLeft} 次重复，就自动变新贴纸！`
                : lastCard.groupBonus
                  ? `新贴纸入手！集齐「${STICKER_GROUPS[lastCard.groupBonus as keyof typeof STICKER_GROUPS].name}」额外 +60 星火！`
                  : '新贴纸已收进星火贴纸册！',
        ),
      );
      stage.appendChild(card);
    } else {
      const hasChest = prof.chests > 0;
      const chestStage: 0 | 1 | 2 = knocks === 2 ? 2 : knocks === 1 ? 1 : 0;
      const stars = h('div', { class: 'ul-knock-stars', 'aria-hidden': 'true' });
      for (let i = 0; i < CHEST_KNOCKS_REQUIRED; i++) {
        stars.appendChild(h('span', { class: 'ul-knock-star' + (i < knocks ? ' is-lit' : '') }, i < knocks ? '★' : '☆'));
      }
      const boxBtn = h(
        'button',
        {
          type: 'button',
          class: 'ul-chest-tap'
            + (hasChest ? ' is-ready' : '')
            + (freshDrop && hasChest ? ' is-drop' : '')
            + (knocks > 0 ? ` is-knock-${knocks}` : ''),
          ...(hasChest ? { 'aria-label': KNOCK_BTNS[knocks] } : { disabled: 'true' }),
        },
        h('div', { class: 'ul-chest-halo', 'aria-hidden': 'true' }),
        chestSvg(184, chestStage),
      );
      onTap(boxBtn, handleKnock);
      const box = h(
        'div',
        { class: 'ul-chest-box' + (hasChest ? ' is-ready' : '') },
        hasChest ? stars : null,
        boxBtn,
        h('div', { class: 'ul-chest-tip cn-strong' }, hasChest ? KNOCK_TIPS[knocks] : '每答对 10 题或完成每日任务都能获得星火宝箱！'),
      );
      stage.appendChild(box);
    }
    // 保底进度只作展示：三格圆点，攒满自动变新卡，不需要孩子操作。
    const dots = '●'.repeat(Math.min(prof.shards, SHARDS_PER_SYNTH)) + '○'.repeat(Math.max(0, SHARDS_PER_SYNTH - prof.shards));
    stage.appendChild(h(
      'div',
      { class: 'ul-chest-tip ul-chest-pity', role: 'status' },
      full ? `贴纸册已集齐！重复贴纸自动变 +${DUP_SPARKS_WHEN_FULL} 星火` : `重复满 3 张变新贴纸（${prof.shards}/${SHARDS_PER_SYNTH}） ${dots}`,
    ));

    let primaryLabel = '还没有宝箱哦';
    let primaryDisabled = true;
    let primaryHandler = () => {};
    if (phase === 'burst') {
      primaryLabel = '惊喜揭晓中…';
      primaryDisabled = true;
    } else if (phase === 'revealed') {
      if (cooldown) {
        primaryLabel = '看看抽到了什么！';
        primaryDisabled = true;
      } else if (prof.chests > 0) {
        primaryLabel = `拆下一个宝箱（剩 ${prof.chests} 个）`;
        primaryDisabled = false;
        primaryHandler = handleNextChest;
      } else {
        primaryLabel = '宝箱都拆完啦';
        primaryDisabled = true;
      }
    } else if (prof.chests > 0) {
      primaryLabel = knocks === 0 ? `${KNOCK_BTNS[0]}（剩 ${prof.chests} 个）` : KNOCK_BTNS[knocks];
      primaryDisabled = false;
      primaryHandler = handleKnock;
    }

    const openBtn = h(
      'button',
      { class: 'btn btn-primary ul-act-btn', type: 'button', ...(primaryDisabled ? { disabled: 'true' } : {}) },
      primaryLabel,
    );
    onTap(openBtn, primaryHandler);

    const closeBtn = backButton('返回', () => {
      if (phase === 'burst') return;
      ctx.audio.play('tap');
      close();
    }, 'ul-act-btn');
    if (phase === 'burst') (closeBtn as HTMLButtonElement).disabled = true;

    modal.appendChild(header);
    modal.appendChild(stage);
    modal.appendChild(h('div', { class: 'ul-foot-row' }, openBtn, closeBtn));
  };

  window.addEventListener('keydown', onKeyDown);
  render();
  mask.appendChild(modal);
  root.appendChild(mask);
  return close;
}

export interface WeeklyChestRevealResult {
  ok: boolean;
  sticker?: StickerDef;
  groupBonus?: string;
  sparksGained: number;
  allFull?: boolean;
}

/** 周 4 枚奇遇印章「传说大宝箱」三敲拆盲盒仪式（第 3 下才真正领奖，中途退出不扣资格） */
export function openWeeklyLegendaryChestModal(
  root: HTMLElement,
  ctx: AppContext,
  onClaim: () => WeeklyChestRevealResult | null,
  onDone?: () => void,
): () => void {
  const old = root.querySelector('.ul-chest-mask');
  if (old && old.parentNode) old.parentNode.removeChild(old);

  const mask = h('div', { class: 'modal-mask ul-chest-mask', role: 'dialog', 'aria-modal': 'true', 'aria-label': '每周传说大宝箱' });
  const modal = h('div', { class: 'modal ul-chest-modal' });

  let phase: 'ready' | 'burst' | 'revealed' = 'ready';
  let knocks = 0;
  let freshDrop = true;
  let reward: WeeklyChestRevealResult | null = null;
  let cooldown = false;
  let burstTimer = 0;
  let cooldownTimer = 0;

  const clearTimers = () => {
    if (burstTimer) { window.clearTimeout(burstTimer); burstTimer = 0; }
    if (cooldownTimer) { window.clearTimeout(cooldownTimer); cooldownTimer = 0; }
  };

  const close = () => {
    clearTimers();
    window.removeEventListener('keydown', onKeyDown);
    if (mask.parentNode) mask.parentNode.removeChild(mask);
    if (reward && onDone) onDone();
  };

  const handleKnock = () => {
    if (phase !== 'ready') return;
    freshDrop = false;
    knocks += 1;
    if (knocks < CHEST_KNOCKS_REQUIRED) {
      ctx.audio.play(knocks === 1 ? 'hit1' : 'hit2');
      render();
      return;
    }
    const res = onClaim();
    if (!res || !res.ok) {
      close();
      return;
    }
    reward = res;
    phase = 'burst';
    ctx.audio.play('chargeReady');
    render();
    const lowFx = isReducedFx();
    burstTimer = window.setTimeout(() => {
      burstTimer = 0;
      phase = 'revealed';
      cooldown = true;
      ctx.audio.play('victory');
      render();
      cooldownTimer = window.setTimeout(() => {
        cooldownTimer = 0;
        cooldown = false;
        render();
      }, lowFx ? CHEST_COOLDOWN_LOWFX_MS : CHEST_COOLDOWN_MS);
    }, lowFx ? CHEST_BURST_LOWFX_MS : CHEST_BURST_MS);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (phase !== 'burst') {
        e.preventDefault();
        ctx.audio.play('tap');
        close();
      }
      return;
    }
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (phase === 'ready') handleKnock();
      else if (phase === 'revealed' && !cooldown) {
        ctx.audio.play('tap');
        close();
      }
    }
  };

  const makeSparkParticles = (count: number) => {
    const wrap = h('div', { class: 'ul-chest-sparks', 'aria-hidden': 'true' });
    for (let i = 0; i < count; i++) {
      const angle = Math.round((360 / count) * i + (i % 2 ? 12 : -8));
      const dist = 120 + (i % 3) * 42;
      wrap.appendChild(h('i', {
        class: 'ul-spark-dot ul-spark-' + (i % 4),
        style: { transform: `rotate(${angle}deg) translateY(-${dist}px)` },
      }));
    }
    return wrap;
  };

  const render = () => {
    modal.innerHTML = '';
    const header = h(
      'div',
      { class: 'ul-head-row' },
      h('h2', { class: 'cn-strong' }, '每周传说大宝箱'),
      h('span', { class: 'ul-pill' }, '本周集满 4 枚印章 · 一定开出还没集到的新贴纸'),
    );

    const stage = h('div', { class: 'ul-chest-stage' });
    if (phase === 'burst') {
      stage.appendChild(h(
        'div',
        { class: 'ul-chest-burst is-foil' },
        h('div', { class: 'ul-chest-rays', 'aria-hidden': 'true' }),
        makeSparkParticles(14),
        h('div', { class: 'ul-chest-burst-icon' }, chestSvg(188, 3)),
        h('div', { class: 'ul-chest-burst-text cn-strong' }, '🌟 哇塞！每周传说大宝箱爆开啦！'),
      ));
    } else if (phase === 'revealed' && reward) {
      if (reward.sticker) {
        const grp = STICKER_GROUPS[reward.sticker.group];
        const rarity = reward.sticker.rarity === 'common' ? 'rare' : reward.sticker.rarity;
        const badgeText = reward.sticker.rarity === 'foil' ? '🌟 传说闪卡' : reward.sticker.rarity === 'rare' ? '✨ 稀有贴纸' : '✨ 新贴纸';
        stage.appendChild(h(
          'div',
          { class: `ul-sticker-reveal is-${rarity}` + (cooldown ? ' is-entering' : '') },
          h('div', { class: 'ul-sticker-shine', 'aria-hidden': 'true' }),
          h('div', { class: 'ul-sticker-tag cn-strong' }, `${badgeText} · ${grp.name}`),
          h('div', { class: 'ul-sticker-emoji' }, reward.sticker.emoji),
          h('div', { class: 'ul-sticker-name cn-strong' }, reward.sticker.name),
          h('p', { class: 'ul-sticker-fact' }, reward.sticker.fact),
          h('div', { class: 'ul-sticker-note' }, `同时收获 +${reward.sparksGained} 星火！${reward.groupBonus ? '（含系列集齐奖！）' : '已收进星火贴纸册！'}`),
        ));
      } else {
        stage.appendChild(h(
          'div',
          { class: 'ul-sticker-reveal is-foil' + (cooldown ? ' is-entering' : '') },
          h('div', { class: 'ul-sticker-shine', 'aria-hidden': 'true' }),
          h('div', { class: 'ul-sticker-tag cn-strong' }, '🌟 星火贴纸册满收藏'),
          h('div', { class: 'ul-sticker-emoji' }, '👑'),
          h('div', { class: 'ul-sticker-name cn-strong' }, `+${reward.sparksGained} 星火！`),
          h('p', { class: 'ul-sticker-fact' }, '全部贴纸都已集齐，传说大宝箱为你化作满满星火！'),
        ));
      }
    } else {
      const chestStage: 0 | 1 | 2 = knocks === 2 ? 2 : knocks === 1 ? 1 : 0;
      const stars = h('div', { class: 'ul-knock-stars', 'aria-hidden': 'true' });
      for (let i = 0; i < CHEST_KNOCKS_REQUIRED; i++) {
        stars.appendChild(h('span', { class: 'ul-knock-star' + (i < knocks ? ' is-lit' : '') }, i < knocks ? '★' : '☆'));
      }
      const boxBtn = h(
        'button',
        {
          type: 'button',
          class: 'ul-chest-tap is-ready'
            + (freshDrop ? ' is-drop' : '')
            + (knocks > 0 ? ` is-knock-${knocks}` : ''),
          'aria-label': KNOCK_BTNS[knocks],
        },
        h('div', { class: 'ul-chest-halo', 'aria-hidden': 'true' }),
        chestSvg(188, chestStage),
      );
      onTap(boxBtn, handleKnock);
      stage.appendChild(h(
        'div',
        { class: 'ul-chest-box is-ready' },
        stars,
        boxBtn,
        h('div', { class: 'ul-chest-tip cn-strong' }, KNOCK_TIPS[knocks]),
      ));
    }

    const primaryBtn = h(
      'button',
      {
        class: 'btn btn-primary ul-act-btn',
        type: 'button',
        ...(phase === 'burst' || (phase === 'revealed' && cooldown) ? { disabled: 'true' } : {}),
      },
      phase === 'burst' ? '传说光芒绽放中…' : phase === 'revealed' ? (cooldown ? '欣赏新贴纸！' : '收进贴纸册！') : KNOCK_BTNS[knocks],
    );
    onTap(primaryBtn, () => {
      if (phase === 'ready') handleKnock();
      else if (phase === 'revealed' && !cooldown) {
        ctx.audio.play('tap');
        close();
      }
    });

    const closeBtn = backButton(phase === 'revealed' ? '完成' : '稍后再敲', () => {
      if (phase === 'burst') return;
      ctx.audio.play('tap');
      close();
    }, 'ul-act-btn');
    if (phase === 'burst') (closeBtn as HTMLButtonElement).disabled = true;

    modal.appendChild(header);
    modal.appendChild(stage);
    modal.appendChild(h('div', { class: 'ul-foot-row' }, primaryBtn, closeBtn));
  };

  window.addEventListener('keydown', onKeyDown);
  render();
  mask.appendChild(modal);
  root.appendChild(mask);
  return close;
}

/** 每日 3 任务 + 7 日连续打卡阶梯 + 宝箱快捷弹窗 */
export function openDailyQuestModal(
  root: HTMLElement,
  ctx: AppContext,
  key: string,
  onUpdate?: () => void,
): () => void {
  const old = root.querySelector('.ul-quest-mask');
  if (old && old.parentNode) old.parentNode.removeChild(old);

  const mask = h('div', { class: 'modal-mask ul-quest-mask', role: 'dialog', 'aria-modal': 'true', 'aria-label': '每日任务与打卡' });
  const modal = h('div', { class: 'modal ul-quest-modal' });
  const close = () => {
    if (mask.parentNode) mask.parentNode.removeChild(mask);
  };

  const render = () => {
    modal.innerHTML = '';
    const prof = getUnlockProfile(key);
    const head = h(
      'div',
      { class: 'ul-head-row' },
      h('h2', { class: 'cn-strong' }, '每日任务与星火宝箱'),
      h('span', { class: 'ul-pill' }, `✦ 星火 ${prof.sparks} ｜ 连续打卡 ${prof.streakDays} 天 ｜ 宝箱 ${prof.chests}`),
    );

    const taskSec = h('div', { class: 'ul-sec' }, h('h3', { class: 'cn-strong' }, '今天的 3 个小任务（全领完再送 1 个星火宝箱！）'));
    const taskList = h('div', { class: 'ul-task-list' });
    for (let i = 0; i < prof.daily.tasks.length; i++) {
      const t = prof.daily.tasks[i];
      const done = t.progress >= t.goal;
      const btn = h(
        'button',
        {
          class: done && !t.claimed ? 'btn btn-primary ul-claim-btn' : 'btn btn-ghost ul-claim-btn',
          type: 'button',
          ...(done && !t.claimed ? {} : { disabled: 'true' }),
        },
        t.claimed ? '已领取' : done ? '领 +15 星火' : `${t.progress}/${t.goal}`,
      );
      onTap(btn, () => {
        if (!done || t.claimed) return;
        ctx.audio.play('correct');
        const r = claimDailyTask(key, t.id);
        if (r.ok) {
          if (r.bonusChest) showUnlockBanner(root, '今天的任务全完成啦！送你 1 个星火宝箱！');
          if (onUpdate) onUpdate();
          render();
        }
      });
      taskList.appendChild(
        h(
          'div',
          { class: 'ul-task-row' + (t.claimed ? ' is-done' : '') },
          h('div', { class: 'ul-task-name cn-strong' }, t.label),
          btn,
        ),
      );
    }
    taskSec.appendChild(taskList);

    const streakSec = h('div', { class: 'ul-sec' }, h('h3', { class: 'cn-strong' }, `连续打卡奖励（已连续 ${prof.streakDays} 天）`));
    const streakRow = h('div', { class: 'ul-streak-row' });
    for (let i = 0; i < STREAK_MILESTONES.length; i++) {
      const m = STREAK_MILESTONES[i];
      const claimed = prof.streakClaimed.includes(m.day);
      const ready = prof.streakDays >= m.day && !claimed;
      const b = h(
        'button',
        {
          class: ready ? 'btn btn-primary ul-streak-btn' : 'btn btn-ghost ul-streak-btn',
          type: 'button',
          ...(ready ? {} : { disabled: 'true' }),
        },
        h('strong', null, m.label),
        h('small', null, claimed ? '已领取' : ready ? '点我领取' : `还差 ${m.day - prof.streakDays} 天`),
      );
      onTap(b, () => {
        if (!ready) return;
        ctx.audio.play('victory');
        if (claimStreakReward(key, m.day)) {
          showUnlockBanner(root, `领取连续 ${m.day} 天奖励成功！`);
          if (onUpdate) onUpdate();
          render();
        }
      });
      streakRow.appendChild(b);
    }
    streakSec.appendChild(streakRow);

    const chestBtn = h(
      'button',
      { class: 'btn btn-primary ul-act-btn', type: 'button' },
      prof.chests > 0 ? `去开星火宝箱（${prof.chests}）` : '查看星火宝箱',
    );
    onTap(chestBtn, () => {
      ctx.audio.play('tap');
      close();
      openChestModal(root, ctx, key, onUpdate);
    });

    const closeBtn = backButton('回大厅', () => {
      ctx.audio.play('tap');
      close();
    }, 'ul-act-btn');

    modal.appendChild(head);
    modal.appendChild(taskSec);
    modal.appendChild(streakSec);
    modal.appendChild(h('div', { class: 'ul-foot-row' }, chestBtn, closeBtn));
  };

  render();
  mask.appendChild(modal);
  root.appendChild(mask);
  return close;
}

/** 结算页渲染星火收获条、新解锁庆祝横幅与「开启星火宝箱」大按钮 */
export function renderResultUnlocks(
  root: HTMLElement,
  ctx: AppContext,
  battle: BattleParams,
  unlocks?: UnlockSettlement,
  rewardContainer?: HTMLElement | null,
): void {
  if (!unlocks) return;
  const p1Gain = unlocks.players.p1;
  const p1Key = profileKey(battle, 'p1');
  const prof = getUnlockProfile(p1Key);
  if (!p1Gain && !unlocks.players.p2 && prof.chests <= 0) return;

  const chips: string[] = [];
  if (p1Gain && p1Gain.sparksGained > 0) chips.push(`✦ +${p1Gain.sparksGained} 星火`);
  if (p1Gain && p1Gain.newPets.length) {
    const names = p1Gain.newPets.map((id) => PETS.find((p) => p.id === id)?.name || id);
    chips.push(`新星灵：${names.join('、')}`);
  }
  if (p1Gain && p1Gain.newAchievements.length) {
    const names = p1Gain.newAchievements.map((id) => ACHIEVEMENTS.find((a) => a.id === id)?.name || id);
    chips.push(`新成就：${names.slice(0, 2).join('、')}`);
  }
  if (p1Gain && p1Gain.newTitles.length) {
    const names = p1Gain.newTitles.map((id) => TITLES.find((t) => t.id === id)?.name || id);
    chips.push(`新头衔：${names[0]}`);
  }
  if (p1Gain && p1Gain.newThemes.length) {
    const names = p1Gain.newThemes.map((id) => UNLOCK_THEMES.find((t) => t.id === id)?.name || id);
    chips.push(`新主题：${names[0]}`);
  }

  if (p1Gain && (p1Gain.newPets.length || p1Gain.newAchievements.length) && !root.querySelector('.sc-result-band')) {
    // V09：结算页的收获条已汇总同样内容，庆祝横幅只在其他页面弹出
    showUnlockBanner(root, chips.slice(1).join(' · ') || chips[0]);
  }

  const band = rewardContainer !== undefined ? rewardContainer : root.querySelector('.sc-result-band');
  const foot = root.querySelector('.sc-result-foot');
  if (!band && !foot) return;

  const bar = h('div', { class: 'ul-result-bar' });
  if (chips.length) {
    bar.appendChild(h('div', { class: 'ul-result-chips cn-strong' }, chips.join(' ｜ ')));
  }
  const chestBtn = h(
    'button',
    // V09：结算底栏只保留「再来一局／再挑战」为唯一填充主键，宝箱改金色描边
    { class: 'btn ul-result-chest', type: 'button', ...(prof.chests > 0 ? {} : { hidden: 'true' }) },
    chestSvg(42),
    h('span', null, `开启星火宝箱（${prof.chests}）`),
  );
  const syncChest = () => {
    const latest = getUnlockProfile(p1Key);
    chestBtn.hidden = latest.chests <= 0;
    const sp = chestBtn.querySelector('span');
    if (sp) sp.textContent = `开启星火宝箱（${latest.chests}）`;
  };
  onTap(chestBtn, () => {
    ctx.audio.play('tap');
    openChestModal(root, ctx, p1Key, syncChest);
  });
  bar.appendChild(chestBtn);
  if (band) band.appendChild(bar);
  else if (foot && foot.parentNode) foot.parentNode.insertBefore(bar, foot);
  gloryResult(root, ctx, battle, unlocks);
}
