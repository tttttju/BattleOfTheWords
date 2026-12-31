import type { MountFn } from '../../app';
import { characterFor, type CharacterDef } from '../../characters';
import { needsBackupReminder } from '../../core/platform/backup';
import { profileKey } from '../../core/progression/collection';
import { readKey } from '../../core/platform/kv';
import { syncLastGame } from '../../core/battle/last-game';
import { REVIEW_MIN } from '../../core/battle/modes';
import { formatRemainingBadge, getPlaytimeStatus } from '../../core/learning/playtime';
import { track } from '../../core/analytics/metrics';
import { quickBattle, quickBattlePreview } from '../../core/battle/quick';
import { buildTodayPlan, resolveTodayPlanLaunch } from '../../core/learning/today-plan';
import {
  getUnlockProfile,
  pendingUnlockBadgeCount,
  recordUnlockLogin,
} from '../../core/progression/unlocks';
import type { ThemeId } from '../../core/types';
import { FEAT_ADV_RULES, FEAT_CAMP, FEAT_COLLECTION, FEAT_COOP, FEAT_EXPEDITION } from '../../core/platform/features';
import { loadCurrentUser, userLabel } from '../../core/platform/user';
import { loadSparkRun } from '../../core/modes/spark-run';
import { PETS, TITLES, UNLOCK_THEMES } from '../../data/unlock-catalog';
import { h, onTap } from '../common/dom';
import { mountAmbientCanvas } from '../common/ambient-canvas';
import { guideButton } from '../common/guide';
import { openHistoryModal } from '../modals/history-modal';
import { icon, titleCrestSvg, type IconName } from '../common/icons';
import { petSvg } from '../common/pet-art';
import { openParentGateModal, openPlaytimeModal, openRestLockModal } from '../modals/playtime-modal';
import { buildChoiceReviewBattle, buildReviewBattle, subjectReviewStatus } from '../common/review';
import { openDailyQuestModal, showUnlockBanner } from '../modals/unlock-modals';
import { openCollection } from './collection';
import { selectPlayer } from './roster';

const WORLDS: { id: ThemeId; label: string; symbol: IconName }[] = [
  { id: 'night', label: '星夜', symbol: 'moonStar' },
  { id: 'academy', label: '学院', symbol: 'sun' },
  { id: 'sunset', label: '黄昏', symbol: 'sunsetCloud' },
];

const MOTION_KEY = 'wordarena.lobby-still';

export const mountHome: MountFn = (root, ctx) => {
  ctx.audio.startBgm('lobby');
  root.classList.add('bg-stripes', 'sc-home');
  root.classList.toggle('is-still', readKey(MOTION_KEY) === '1');

  const p1 = characterFor(ctx.settings.chars.p1);
  const p2 = characterFor(ctx.settings.chars.p2);
  const p1Key = profileKey(ctx.settings, 'p1');
  const p2Key = profileKey(ctx.settings, 'p2');
  const loginInfo = recordUnlockLogin(p1Key);
  const p1Unlock = getUnlockProfile(p1Key);
  const p2Unlock = getUnlockProfile(p2Key);
  const currentUser = userLabel(loadCurrentUser());
  const timers: number[] = [];
  let closeModal: (() => void) | null = null;

  /* 左上角：基础三世界（≤3 直接横排；解锁限定主题后收起为单按钮 + 主题浮层，避免遮挡工具坞） */
  const worldSwitch = h('div', { class: 'sc-world-switch', role: 'group', 'aria-label': '切换场景主题' });
  const worldBtns: { id: ThemeId; btn: HTMLButtonElement; check?: SVGSVGElement }[] = [];
  const availableWorlds: { id: ThemeId; label: string; fullName: string; symbol: IconName }[] = WORLDS.map(w => ({
    id: w.id,
    label: w.label,
    fullName: w.label,
    symbol: w.symbol,
  }));
  const unlockThemeIcons: Record<string, IconName> = {
    aurora: 'snowflake',
    abyss: 'wave',
    scroll: 'scroll',
    cosmos: 'planet',
  };
  for (let i = 0; i < UNLOCK_THEMES.length; i++) {
    const ut = UNLOCK_THEMES[i];
    if (p1Unlock.themes.includes(ut.id)) {
      availableWorlds.push({
        id: ut.id,
        label: ut.name.slice(0, 2),
        fullName: ut.name,
        symbol: unlockThemeIcons[ut.id] || 'sparkle',
      });
    }
  }
  const useWorldPopover = availableWorlds.length > 3;
  let worldTrigger: HTMLButtonElement | null = null;
  let worldBackdrop: HTMLElement | null = null;
  let worldPopover: HTMLElement | null = null;
  let onWorldKey: ((e: KeyboardEvent) => void) | null = null;

  const findWorld = (id: ThemeId) => {
    for (let i = 0; i < availableWorlds.length; i++) {
      if (availableWorlds[i].id === id) return availableWorlds[i];
    }
    return availableWorlds[0];
  };

  const closeWorldPopover = (restoreFocus = false) => {
    if (!worldPopover || worldPopover.hidden) return;
    worldPopover.hidden = true;
    if (worldBackdrop) worldBackdrop.hidden = true;
    if (worldTrigger) {
      worldTrigger.setAttribute('aria-expanded', 'false');
      if (restoreFocus) worldTrigger.focus();
    }
  };

  const openWorldPopover = () => {
    if (!worldPopover || !worldBackdrop || !worldTrigger) return;
    worldPopover.hidden = false;
    worldBackdrop.hidden = false;
    worldTrigger.setAttribute('aria-expanded', 'true');
  };

  const syncWorlds = () => {
    const cur = ctx.settings.theme || 'night';
    for (let i = 0; i < worldBtns.length; i++) {
      const entry = worldBtns[i];
      const active = entry.id === cur;
      entry.btn.classList.toggle('on', active);
      entry.btn.setAttribute('aria-pressed', String(active));
      if (entry.check) {
        entry.check.style.display = active ? '' : 'none';
      }
    }
    if (worldTrigger) {
      const activeWorld = findWorld(cur);
      worldTrigger.textContent = '';
      worldTrigger.appendChild(icon(activeWorld.symbol, 28));
      worldTrigger.appendChild(h('span', null, activeWorld.label));
      worldTrigger.appendChild(h('small', { class: 'sc-world-more' }, '换主题 ▾'));
      worldTrigger.title = '当前主题：' + activeWorld.fullName + '（点按切换）';
    }
  };

  if (!useWorldPopover) {
    for (let i = 0; i < availableWorlds.length; i++) {
      const w = availableWorlds[i];
      const btn = h(
        'button',
        { class: 'sc-world-btn', type: 'button', title: '切换到' + w.label + '主题' },
        icon(w.symbol, 26),
        h('span', null, w.label),
      ) as HTMLButtonElement;
      onTap(btn, () => {
        if ((ctx.settings.theme || 'night') === w.id) return;
        ctx.audio.play('tap');
        ctx.updateSettings({ theme: w.id });
        syncWorlds();
      });
      worldBtns.push({ id: w.id, btn });
      worldSwitch.appendChild(btn);
    }
  } else {
    worldSwitch.classList.add('has-more');
    worldTrigger = h(
      'button',
      {
        class: 'sc-world-btn on sc-world-trigger',
        type: 'button',
        'aria-haspopup': 'true',
        'aria-expanded': 'false',
      },
    ) as HTMLButtonElement;
    worldSwitch.appendChild(worldTrigger);

    worldBackdrop = h('div', { class: 'sc-world-backdrop', hidden: true });
    const grid = h('div', { class: 'sc-world-pop-grid' });
    for (let i = 0; i < availableWorlds.length; i++) {
      const w = availableWorlds[i];
      const checkIcon = icon('check', 26);
      checkIcon.setAttribute('class', 'ui-icon sc-world-opt-check');
      const opt = h(
        'button',
        { class: 'sc-world-btn sc-world-opt', type: 'button', title: '切换到' + w.fullName + '主题' },
        icon(w.symbol, 30),
        h('span', null, w.fullName),
        checkIcon,
      ) as HTMLButtonElement;
      onTap(opt, () => {
        ctx.audio.play('tap');
        if ((ctx.settings.theme || 'night') !== w.id) {
          ctx.updateSettings({ theme: w.id });
          syncWorlds();
        }
        closeWorldPopover(true);
      });
      worldBtns.push({ id: w.id, btn: opt, check: checkIcon });
      grid.appendChild(opt);
    }
    worldPopover = h(
      'div',
      {
        class: 'sc-world-popover',
        role: 'dialog',
        'aria-label': '选择场景主题',
        hidden: true,
      },
      h(
        'div',
        { class: 'sc-world-pop-head' },
        h('span', { class: 'sc-world-pop-title' }, '场景主题'),
        h('span', { class: 'sc-world-pop-count' }, '已解锁 ' + availableWorlds.length + ' 套'),
      ),
      grid,
    );

    onTap(worldTrigger, () => {
      ctx.audio.play('tap');
      if (worldPopover && worldPopover.hidden) openWorldPopover();
      else closeWorldPopover(false);
    });
    onTap(worldBackdrop, () => {
      ctx.audio.play('tap');
      closeWorldPopover(false);
    });
    onWorldKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && worldPopover && !worldPopover.hidden) {
        e.preventDefault();
        closeWorldPopover(true);
      }
    };
    document.addEventListener('keydown', onWorldKey);
  }
  syncWorlds();

  /* 右上角：静音、全屏、家长中心（算术锁） */
  const muteBtn = h(
    'button',
    { class: 'icon-btn sc-tool-icon', type: 'button', title: ctx.settings.muted ? '开启声音' : '静音' },
    icon(ctx.settings.muted ? 'volumeOff' : 'volumeOn', 30),
  );
  const fsBtn = h('button', { class: 'icon-btn sc-tool-icon', type: 'button', title: '全屏' }, icon('fullscreen', 28));
  onTap(muteBtn, () => {
    const next = !ctx.settings.muted;
    if (next) ctx.audio.play('tap');
    ctx.updateSettings({ muted: next });
    if (!next) ctx.audio.play('tap');
    muteBtn.textContent = '';
    muteBtn.appendChild(icon(next ? 'volumeOff' : 'volumeOn', 30));
    muteBtn.title = next ? '开启声音' : '静音';
  });
  onTap(fsBtn, () => {
    ctx.audio.play('tap');
    ctx.toggleFullscreen();
  });

  const openParent = () => {
    ctx.audio.play('tap');
    track({ e: 'entry', btn: 'parent' });
    closeModal = openParentGateModal(
      root,
      ctx,
      '家长验证',
      '算对这题就能进入家长中心（换题库、看进度、备份记录）',
      () => ctx.go('parent'),
    );
  };
  const remindDot = needsBackupReminder() ? h('i', { class: 'sc-parent-dot', 'aria-label': '建议备份进度' }) : null;
  const parentBtn = h(
    'button',
    { class: 'btn sc-theme sc-parent-entry', type: 'button', title: '家长中心' },
    icon('parentLock', 28),
    '家长',
    remindDot,
  );
  onTap(parentBtn, openParent);

  const userBtn = h(
    'button',
    { class: 'btn sc-theme sc-user-entry', type: 'button', title: '切换玩家' },
    icon('userPick', 28),
    h('span', { class: 'sc-user-entry-name' }, currentUser),
    h('small', { class: 'sc-user-entry-switch' }, '切换'),
  );
  onTap(userBtn, () => {
    ctx.audio.play('tap');
    track({ e: 'entry', btn: 'user' });
    ctx.go('user', { switching: true });
  });

  const questBadge = h('i', { class: 'ul-badge-num', hidden: 'true' }, '');
  const syncQuestBadge = () => {
    const cnt = pendingUnlockBadgeCount(p1Key);
    questBadge.textContent = cnt > 9 ? '9+' : String(cnt);
    questBadge.hidden = cnt <= 0;
  };
  syncQuestBadge();
  const questBtn = h(
    'button',
    { class: 'btn sc-theme ul-quest-entry', type: 'button', title: '每日任务与星火宝箱' },
    icon('chest', 28),
    '宝箱',
    questBadge,
  );
  onTap(questBtn, () => {
    ctx.audio.play('tap');
    track({ e: 'entry', btn: 'quest' });
    closeModal = openDailyQuestModal(root, ctx, p1Key, syncQuestBadge);
  });

  const playtimeBtn = h(
    'button',
    { class: 'btn sc-theme sc-pt-btn sc-home-pt', type: 'button', title: '护眼游玩限时' },
  );
  const syncPlaytime = () => {
    const st = getPlaytimeStatus();
    playtimeBtn.textContent = '';
    playtimeBtn.appendChild(icon('clock', 28));
    playtimeBtn.appendChild(document.createTextNode(formatRemainingBadge(st)));
    playtimeBtn.classList.toggle('is-active', st.enabled && !st.locked && !st.lowRemaining);
    playtimeBtn.classList.toggle('is-warn', st.lowRemaining);
    playtimeBtn.classList.toggle('is-locked', st.locked);
  };
  syncPlaytime();
  onTap(playtimeBtn, () => {
    ctx.audio.play('tap');
    closeModal = openPlaytimeModal(root, ctx, syncPlaytime);
  });

  /* 统一护眼限时检查 */
  const guarded = (launch: () => void) => {
    if (getPlaytimeStatus().locked) {
      closeModal = openRestLockModal(root, ctx, {
        onStatusChange: syncPlaytime,
        onUnlocked: () => {
          syncPlaytime();
          launch();
        },
      });
      return;
    }
    launch();
  };

  /* 首页唯一推荐主行动：继续今日修炼（复用既有复习 / 每日修炼 / 实战模式） */
  const todayPlan = buildTodayPlan(ctx.settings);
  const todayBtn = h(
    'button',
    {
      class: 'btn sc-home-today' + (todayPlan.stage === 'done' ? ' is-done' : ''),
      type: 'button',
      'data-stage': todayPlan.stage,
    },
    icon('dailyFlame', 40),
    h(
      'span',
      { class: 'sc-home-today-copy' },
      h('strong', { class: 'sc-home-today-title cn-strong' }, todayPlan.title),
      h('small', { class: 'sc-home-today-sub' }, todayPlan.subtitle),
    ),
    h(
      'span',
      { class: 'sc-home-today-tag' },
      todayPlan.stage === 'done' ? icon('check', 30) : icon('sparkle', 30), // V07：推荐/达标用统一笔画的图形标记
      todayPlan.stage === 'done' ? '已达标' : '推荐',
    ),
  );
  onTap(todayBtn, () => {
    ctx.audio.play('tap');
    track({ e: 'entry', btn: 'today-plan' });
    const launch = resolveTodayPlanLaunch(todayPlan, ctx.settings);
    if (launch.kind === 'daily') {
      daily();
    } else if (launch.kind === 'review') {
      guarded(() => ctx.go('battle', { ...buildReviewBattle(ctx.settings, launch.dueWords), launchSrc: 'today-plan' }));
    } else if (launch.kind === 'choice-review') {
      guarded(() => ctx.go('battle', { ...buildChoiceReviewBattle(ctx.settings, launch.subject, launch.dueChoices), launchSrc: 'today-plan' }));
    } else {
      guarded(() => ctx.go('battle', { ...launch.params, launchSrc: 'today-plan' }));
    }
  });

  /* 孩子主操作：一个人打 / 两个人打（直接进战斗） */
  const soloPreview = quickBattlePreview(ctx.settings, 1);
  const duoPreview = quickBattlePreview(ctx.settings, 2);
  const soloBtn = h(
    'button',
    { class: 'btn btn-primary sc-home-quick sc-home-solo', type: 'button', title: `挑战 AI 对手 · ${soloPreview.title}` },
    icon('soloDuel', 46),
    h('span', { class: 'sc-home-quick-title' }, '一个人打'),
    h('small', { class: 'sc-home-quick-sub' }, soloPreview.subtitle),
  );
  const duoBtn = h(
    'button',
    { class: 'btn btn-primary sc-home-quick sc-home-duo', type: 'button', title: `亲子同屏对战 · ${duoPreview.title}` },
    icon('swords', 46),
    h('span', { class: 'sc-home-quick-title' }, '两个人打'),
    h('small', { class: 'sc-home-quick-sub' }, duoPreview.subtitle),
  );
  onTap(soloBtn, () => {
    ctx.audio.play('tap');
    track({ e: 'entry', btn: 'solo' });
    guarded(() => ctx.go('battle', { ...quickBattle(ctx.settings, 1), launchSrc: 'solo' }));
  });
  onTap(duoBtn, () => {
    ctx.audio.play('tap');
    track({ e: 'entry', btn: 'duo' });
    guarded(() => ctx.go('battle', { ...quickBattle(ctx.settings, 2), launchSrc: 'duo' }));
  });

  /* 第二行入口：选题·选角色 / 今日复习 / 星火奇遇 / 每日修炼 / 星火远征 / 双人合作 / 收藏室 */
  const reviewInfo = subjectReviewStatus(ctx.settings);
  const reviewCount = reviewInfo.due.length;
  const reviewBtn = h('button', { class: 'btn sc-home-sub-btn sc-home-review', type: 'button' }) as HTMLButtonElement;
  if (reviewCount >= REVIEW_MIN) {
    reviewBtn.hidden = false;
    reviewBtn.disabled = false;
    reviewBtn.appendChild(icon('reviewLoop', 30));
    reviewBtn.appendChild(document.createTextNode('今日复习 · ' + reviewCount));
  } else if (reviewInfo.done && reviewCount === 0) {
    reviewBtn.hidden = false;
    reviewBtn.disabled = true;
    reviewBtn.appendChild(icon('check', 30));
    reviewBtn.appendChild(document.createTextNode('今日复习 · 完成'));
  } else {
    reviewBtn.hidden = true;
  }
  onTap(reviewBtn, () => {
    if (reviewBtn.disabled || reviewCount < REVIEW_MIN) return;
    ctx.audio.play('tap');
    track({ e: 'entry', btn: 'review' });
    if (reviewInfo.kind === 'choice') {
      guarded(() => ctx.go('battle', { ...buildChoiceReviewBattle(ctx.settings, reviewInfo.subject, reviewInfo.due), launchSrc: 'review' }));
    } else {
      guarded(() => ctx.go('battle', { ...buildReviewBattle(ctx.settings, reviewInfo.due), launchSrc: 'review' }));
    }
  });

  const daily = () => ctx.go('daily');
  const dailyBtn = h('button', { class: 'btn sc-home-sub-btn dy-open', type: 'button' }, icon('dailyFlame', 30), '每日修炼');
  onTap(dailyBtn, () => {
    ctx.audio.play('tap');
    track({ e: 'entry', btn: 'daily' });
    daily();
  });

  const forestBtn = h('button', { class: 'btn sc-home-sub-btn fr-open', type: 'button', title: '12 关地图集星与探索故事' }, icon('compass', 30), '星火远征');
  onTap(forestBtn, () => {
    ctx.audio.play('tap');
    track({ e: 'entry', btn: 'forest' });
    ctx.go('forest');
  });

  const activeSparkRun = loadSparkRun(p1Key);
  const sparkRunBtn = h(
    'button',
    { class: 'btn sc-home-sub-btn sr-open', type: 'button', title: activeSparkRun ? `继续第 ${activeSparkRun.stage} 关星火奇遇` : '5 分钟 3 关祝福大冒险' },
    icon('sparkle', 30),
    activeSparkRun ? `星火奇遇·第${activeSparkRun.stage}关` : '星火奇遇',
  );
  onTap(sparkRunBtn, () => {
    ctx.audio.play('tap');
    track({ e: 'entry', btn: 'spark-run' });
    ctx.go('spark-run');
  });

  const setup = (mode?: 'duel' | 'coop' | 'dragon') => {
    ctx.audio.play('tap');
    guarded(() => ctx.go('setup', { mode }));
  };
  const coopBtn = h('button', { class: 'btn sc-home-sub-btn', type: 'button' }, icon('coopHands', 30), '双人合作');
  onTap(coopBtn, () => { track({ e: 'entry', btn: 'coop' }); setup('coop'); });
  const duelSetupBtn = h('button', { class: 'btn sc-home-sub-btn', type: 'button' }, icon('sliders', 30), '选题·选角色');
  onTap(duelSetupBtn, () => { track({ e: 'entry', btn: 'duel-setup' }); setup('duel'); });

  const collection = () => openCollection(root, ctx, ctx.settings, 'p1', () => ctx.go('home'));
  const roomBtn = h('button', { class: 'btn sc-home-sub-btn', type: 'button' }, icon('trophy', 30), '收藏室');
  onTap(roomBtn, () => {
    ctx.audio.play('tap');
    track({ e: 'entry', btn: 'collection' });
    collection();
  });

  /* 可互动角色展台 */
  function makeShowcase(side: 'p1' | 'p2', ch: CharacterDef, cheerLine: string): HTMLElement {
    let busy = false;
    const ul = side === 'p1' ? p1Unlock : p2Unlock;
    const petId = ul.equipped.pet;
    const titleName = ul.equipped.title ? TITLES.find(t => t.id === ul.equipped.title)?.name : undefined;
    const img = h('img', {
      class: 'sc-home-char-img',
      src: ch.idle,
      alt: ch.nameZh,
      draggable: 'false',
    }) as HTMLImageElement;
    const bubble = h('div', { class: 'sc-home-cheer' }, cheerLine);
    const badge = h(
      'div',
      { class: 'sc-home-badge' },
      h('span', { class: 'sc-home-dot' }),
      h('strong', null, ch.nameZh),
      titleName ? h('em', { class: 'ul-home-title' }, titleName) : h('small', { class: 'display' }, ch.nameEn),
    );
    const pickBtn = h('button', { class: 'btn sc-theme sc-home-pick', type: 'button', title: side === 'p1' ? '切换 P1 玩家' : '选择 P2 玩家' });
    const syncPick = () => {
      const n = ((side === 'p1' ? ctx.settings.names.p1 : ctx.settings.names.p2) || '').trim();
      pickBtn.textContent = '';
      pickBtn.appendChild(icon('userPick', 28));
      const label = side === 'p1' ? (n || currentUser) : (n || '选伙伴');
      pickBtn.appendChild(h('span', { class: 'sc-home-pick-text' }, (side === 'p1' ? 'P1 · ' : 'P2 · ') + label));
    };
    syncPick();
    onTap(pickBtn, (e) => {
      e.stopPropagation();
      ctx.audio.play('tap');
      if (side === 'p1') {
        track({ e: 'entry', btn: 'user' });
        ctx.go('user', { switching: true });
        return;
      }
      selectPlayer(root, '选择 P2 玩家（双人同玩）', (ctx.settings.names.p1 || '').trim(), chosen => {
        const nextNames = { ...ctx.settings.names, p2: chosen };
        ctx.updateSettings({ names: nextNames });
        syncLastGame({ names: nextNames });
        syncPick();
      });
    });
    const petNode = petId ? h('div', { class: 'ul-home-pet' }, petSvg(petId, 78)) : null;
    const box = h(
      'div',
      { class: 'sc-home-char sc-home-char-' + side, title: '点点 ' + ch.nameZh + ' 打个招呼' },
      pickBtn,
      h('div', { class: 'sc-home-pedestal' }),
      bubble,
      petNode,
      img,
      badge,
    );
    box.style.setProperty('--char-accent', ch.color);
    box.style.setProperty('--char-glow', ch.glow);

    onTap(box, () => {
      if (busy) return;
      busy = true;
      ctx.audio.play('correct');
      img.src = side === 'p1' ? ch.attack : ch.win;
      box.classList.add('is-emote');
      const id = window.setTimeout(() => {
        img.src = ch.idle;
        box.classList.remove('is-emote');
        busy = false;
      }, 650);
      timers.push(id);
    });
    return box;
  }

  const sky = h('div', { class: 'sc-sky', 'aria-hidden': 'true' });
  const stopAmbient = mountAmbientCanvas(sky, {
    width: 1920,
    height: 1080,
    count: 46,
    leftColor: p1.glow,
    rightColor: p2.glow,
    mode: 'lobby',
  });
  root.appendChild(sky);
  root.appendChild(worldSwitch);
  if (worldBackdrop && worldPopover) {
    root.appendChild(worldBackdrop);
    root.appendChild(worldPopover);
  }
  root.appendChild(
    guideButton(root, ctx, 'home', {
      actions: {
        duel: { label: '直接开打', run: () => guarded(() => ctx.go('battle', quickBattle(ctx.settings, 2))) },
        setup: { label: '去选题', run: () => setup() },
        ...(FEAT_ADV_RULES ? { advanced: { label: '去设规则', run: () => setup('duel') } } : {}),
        ...(FEAT_COOP ? {
          coop: { label: '去合作', run: () => setup('coop') },
          dragon: { label: '挑战巨龙', run: () => setup('dragon') },
        } : {}),
        ...(FEAT_EXPEDITION ? { forest: { label: '去远征', run: () => ctx.go('forest') } } : {}),
        'spark-run': { label: '去奇遇', run: () => ctx.go('spark-run') },
        ...(FEAT_CAMP && FEAT_EXPEDITION ? { story: { label: '去探索', run: () => guarded(() => ctx.go('forest', { story: true })) } } : {}),
        daily: { label: '去修炼', run: daily },
        clock: { label: '去选题', run: () => setup('duel') },
        ...(FEAT_COLLECTION ? { collection: { label: '去收藏室', run: collection } } : {}),
        teacher: { label: '家长中心', run: openParent },
        review: { label: '看战绩', run: () => { closeModal = openHistoryModal(root, ctx); } },
      },
    }),
  );
  root.appendChild(h('div', { class: 'sc-home-tools' }, userBtn, FEAT_COLLECTION ? questBtn : null, playtimeBtn, muteBtn, fsBtn, parentBtn));
  if (loginInfo.gain.newPets.length) {
    const pn = PETS.find(p => p.id === loginInfo.gain.newPets[0])?.name || '新星灵';
    showUnlockBanner(root, `连续打卡解锁新星灵：${pn}！`);
  }
  root.appendChild(makeShowcase('p1', p1, '准备出招！'));
  const p2Cheer = ctx.settings.playMode === 'coop' ? '一起去闯关！' : ctx.settings.ai ? '随时陪你练！' : '来比一局！';
  root.appendChild(makeShowcase('p2', p2, p2Cheer));
  root.appendChild(
    h(
      'div',
      { class: 'sc-halo' },
      h('div', { class: 'sc-halo-spin' }),
      h('div', { class: 'sc-halo-ring' }),
      h('div', { class: 'sc-halo-inner' }),
    ),
  );
  root.appendChild(
    h(
      'div',
      { class: 'sc-home-center' },
      titleCrestSvg(),
      h(
        'div',
        { class: 'sc-logo-zh' },
        h('span', { class: 'sc-logo-shadow' }, '星火学院'),
        h('span', { class: 'sc-logo-fill' }, '星火学院'),
      ),
      h(
        'div',
        { class: 'sc-logo-en display' },
        h('span', { class: 'sc-slash' }, '✦'),
        'SPARK ACADEMY',
        h('span', { class: 'sc-slash' }, '✦'),
      ),
      h(
        'div',
        { class: 'sc-home-actions' },
        todayBtn,
        h('div', { class: 'sc-home-quick-row' }, soloBtn, duoBtn),
        h(
          'div',
          { class: 'sc-home-sub-row' + (!reviewBtn.hidden ? ' is-wide' : '') },
          duelSetupBtn,
          reviewBtn,
          sparkRunBtn,
          dailyBtn,
          FEAT_EXPEDITION ? forestBtn : null,
          FEAT_COOP ? coopBtn : null,
          FEAT_COLLECTION ? roomBtn : null,
        ),
      ),
    ),
  );
  root.appendChild(h('div', { class: 'sc-home-note' }, '一点开打 · 亲子同屏 · 无网也能玩'));

  return () => {
    stopAmbient();
    if (onWorldKey) {
      document.removeEventListener('keydown', onWorldKey);
      onWorldKey = null;
    }
    closeWorldPopover(false);
    for (let i = 0; i < timers.length; i++) window.clearTimeout(timers[i]);
    if (closeModal) {
      closeModal();
      closeModal = null;
    }
  };
};
