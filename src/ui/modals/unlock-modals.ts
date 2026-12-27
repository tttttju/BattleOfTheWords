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
import { chestSvg } from '../common/pet-art';

const RARITY_LABEL: Record<StickerDef['rarity'], string> = {
  common: '普通',
  rare: '稀有',
  foil: '闪卡',
};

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

/** 星火宝箱开箱弹窗（支持连开；重复贴纸自动攒保底，满 3 自动变新卡，无需手动合成） */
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
  const close = () => {
    if (mask.parentNode) mask.parentNode.removeChild(mask);
  };

  let lastCard: { sticker: StickerDef; isDup: boolean; groupBonus?: string; fromSynth?: boolean; dupSparks?: number } | null = null;

  const render = () => {
    modal.innerHTML = '';
    const prof = getUnlockProfile(key);
    const full = prof.stickers.length >= STICKERS.length;
    const header = h(
      'div',
      { class: 'ul-head-row' },
      h('h2', { class: 'cn-strong' }, '星火宝箱'),
      h('span', { class: 'ul-pill' }, `待开宝箱：${prof.chests} ｜ 图鉴：${prof.stickers.length}/${STICKERS.length}`),
    );

    const stage = h('div', { class: 'ul-chest-stage' });
    if (lastCard) {
      const grp = STICKER_GROUPS[lastCard.sticker.group];
      const dupLeft = Math.max(1, SHARDS_PER_SYNTH - prof.shards);
      const card = h(
        'div',
        { class: `ul-sticker-reveal is-${lastCard.sticker.rarity}` },
        h('div', { class: 'ul-sticker-tag' }, `${grp.name} · ${RARITY_LABEL[lastCard.sticker.rarity]}`),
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
              ? `图鉴已集齐！重复贴纸自动变成 +${lastCard.dupSparks} 星火！`
              : lastCard.isDup
                ? `这张已经有啦 · 再抽到 ${dupLeft} 次重复，就自动变新贴纸！`
                : lastCard.groupBonus
                  ? `新贴纸入手！集齐「${STICKER_GROUPS[lastCard.groupBonus as keyof typeof STICKER_GROUPS].name}」额外 +60 星火！`
                  : '新贴纸收录进百兽星图鉴！',
        ),
      );
      stage.appendChild(card);
    } else {
      const box = h(
        'div',
        { class: 'ul-chest-box' + (prof.chests > 0 ? ' is-ready' : '') },
        chestSvg(140),
        h('div', { class: 'ul-chest-tip' }, prof.chests > 0 ? '点下方按钮，拆开惊喜贴纸！' : '每答对 10 题或完成每日任务都能获得星火宝箱！'),
      );
      stage.appendChild(box);
    }
    // 保底进度只作展示：三格圆点，攒满自动变新卡，不需要孩子操作。
    const dots = '●'.repeat(Math.min(prof.shards, SHARDS_PER_SYNTH)) + '○'.repeat(Math.max(0, SHARDS_PER_SYNTH - prof.shards));
    stage.appendChild(h(
      'div',
      { class: 'ul-chest-tip', role: 'status' },
      full ? `图鉴已集齐！重复贴纸自动变 +${DUP_SPARKS_WHEN_FULL} 星火` : `重复贴纸自动变新卡 ${dots}`,
    ));

    const openBtn = h(
      'button',
      { class: 'btn btn-primary ul-act-btn', type: 'button', ...(prof.chests > 0 ? {} : { disabled: 'true' }) },
      prof.chests > 0 ? `开启宝箱（余 ${prof.chests}）` : '暂无待开宝箱',
    );
    onTap(openBtn, () => {
      if (prof.chests <= 0) return;
      ctx.audio.play('victory');
      const res = openChest(key);
      if (res.ok && res.sticker) {
        lastCard = res.autoSynth
          ? { sticker: res.autoSynth.sticker, isDup: false, groupBonus: res.autoSynth.groupBonus, fromSynth: true }
          : { sticker: res.sticker, isDup: Boolean(res.isDuplicate), groupBonus: res.groupBonus, dupSparks: res.dupSparks };
        if (onUpdate) onUpdate();
        render();
      }
    });

    const closeBtn = h('button', { class: 'btn btn-ghost ul-act-btn', type: 'button' }, '返回');
    onTap(closeBtn, () => {
      ctx.audio.play('tap');
      close();
    });

    modal.appendChild(header);
    modal.appendChild(stage);
    modal.appendChild(h('div', { class: 'ul-foot-row' }, openBtn, closeBtn));
  };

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

    const taskSec = h('div', { class: 'ul-sec' }, h('h3', { class: 'cn-strong' }, '今日 3 项小任务（全领额外赠 1 个星火宝箱！）'));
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
          if (r.bonusChest) showUnlockBanner(root, '今日任务全达成！获赠 1 个星火宝箱！');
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

    const streakSec = h('div', { class: 'ul-sec' }, h('h3', { class: 'cn-strong' }, `连续打卡里程碑（已连打 ${prof.streakDays} 天）`));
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

    const closeBtn = h('button', { class: 'btn btn-ghost ul-act-btn', type: 'button' }, '返回大厅');
    onTap(closeBtn, () => {
      ctx.audio.play('tap');
      close();
    });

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
    chips.push(`新伙伴：${names.join('、')}`);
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
