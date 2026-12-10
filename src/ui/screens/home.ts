import { icon, titleCrestSvg, type IconName } from '../common/icons';
import type { MountFn } from '../../app';
import { characterFor, type CharacterDef } from '../../characters';
import type { ThemeId } from '../../core/types';
import { h, onTap } from '../common/dom';
import { openHistoryModal } from '../common/history-modal';
import { openPlaytimeModal, openRestLockModal } from '../common/playtime-modal';
import { openSoundModal } from '../common/sound-modal';
import { buildReviewBattle, reviewStatus } from '../common/review';
import { formatRemainingBadge, getPlaytimeStatus } from '../../core/playtime';

const WORLDS: { id: ThemeId; label: string; symbol: IconName }[] = [
  { id: 'night', label: '星夜', symbol: 'moonStar' },
  { id: 'academy', label: '学院', symbol: 'sun' },
  { id: 'sunset', label: '黄昏', symbol: 'sunsetCloud' },
];

export const mountHome: MountFn = (root, ctx) => {
  root.classList.add('bg-stripes', 'sc-home');

  const p1 = characterFor(ctx.settings.chars.p1);
  const p2 = characterFor(ctx.settings.chars.p2);
  const timers: number[] = [];

  /* 左上角：三世界一眼直选分段胶囊 */
  const worldSwitch = h('div', { class: 'sc-world-switch', role: 'group', 'aria-label': '切换场景主题' });
  const worldBtns: { id: ThemeId; btn: HTMLButtonElement }[] = [];
  const syncWorlds = () => {
    const cur = ctx.settings.theme || 'night';
    for (let i = 0; i < worldBtns.length; i++) {
      const active = worldBtns[i].id === cur;
      worldBtns[i].btn.classList.toggle('on', active);
      worldBtns[i].btn.setAttribute('aria-pressed', String(active));
    }
  };
  for (let i = 0; i < WORLDS.length; i++) {
    const w = WORLDS[i];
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
  syncWorlds();

  /* 右上角：功能工具坞 */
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

  let closeSound: (() => void) | null = null;
  let closeHistory: (() => void) | null = null;
  let closePlaytime: (() => void) | null = null;
  const playtimeBtn = h('button', { class: 'btn sc-theme sc-pt-btn', type: 'button', title: '护眼游玩限时' });
  const syncPlaytimeBtn = () => {
    const st = getPlaytimeStatus();
    playtimeBtn.textContent = '';
    playtimeBtn.appendChild(icon('clock', 28));
    playtimeBtn.appendChild(document.createTextNode(formatRemainingBadge(st)));
    playtimeBtn.classList.toggle('is-active', st.enabled && !st.locked);
    playtimeBtn.classList.toggle('is-locked', st.locked);
  };
  syncPlaytimeBtn();
  onTap(playtimeBtn, () => {
    ctx.audio.play('tap');
    closePlaytime = openPlaytimeModal(root, ctx, syncPlaytimeBtn);
  });
  const historyBtn = h('button', { class: 'btn sc-theme', type: 'button', title: '高频错词与战绩' }, icon('trophy', 28), '战绩');
  onTap(historyBtn, () => {
    ctx.audio.play('tap');
    closeHistory = openHistoryModal(root, ctx);
  });
  const soundBtn = h('button', { class: 'btn sc-theme', type: 'button', title: '音效设置' }, icon('music', 28), '音效');
  onTap(soundBtn, () => {
    ctx.audio.play('tap');
    closeSound = openSoundModal(root, ctx);
  });

  const startBtn = h('button', { class: 'btn btn-primary sc-home-start', type: 'button' }, icon('swords', 42), '开始对战');
  const listsBtn = h('button', { class: 'btn btn-ghost sc-home-lists', type: 'button' }, icon('book', 34), '词表管理');
  onTap(startBtn, () => {
    ctx.audio.play('tap');
    if (getPlaytimeStatus().locked) {
      closePlaytime = openRestLockModal(root, ctx, {
        onUnlocked: () => {
          syncPlaytimeBtn();
          ctx.go('setup');
        },
      });
      return;
    }
    ctx.go('setup');
  });
  onTap(listsBtn, () => {
    ctx.audio.play('tap');
    ctx.go('lists');
  });

  const reviewInfo = reviewStatus(ctx.settings);
  const reviewBtn = h('button', { class: 'btn sc-home-review', type: 'button' }) as HTMLButtonElement;
  const syncReviewBtn = () => {
    if (reviewInfo.due.length >= 4) {
      reviewBtn.hidden = false;
      reviewBtn.disabled = false;
      reviewBtn.textContent = '今日复习 · ' + reviewInfo.due.length + ' 词';
    } else if (reviewInfo.done && reviewInfo.due.length === 0) {
      reviewBtn.hidden = false;
      reviewBtn.disabled = true;
      reviewBtn.textContent = '今日复习 · 完成';
    } else {
      reviewBtn.hidden = true;
    }
  };
  syncReviewBtn();
  onTap(reviewBtn, () => {
    if (reviewBtn.disabled || reviewInfo.due.length < 4) return;
    ctx.audio.play('tap');
    const launch = () => ctx.go('battle', buildReviewBattle(ctx.settings, reviewInfo.due));
    if (getPlaytimeStatus().locked) {
      closePlaytime = openRestLockModal(root, ctx, {
        onUnlocked: () => {
          syncPlaytimeBtn();
          launch();
        },
      });
      return;
    }
    launch();
  });

  /* 可互动角色展台（轻点触发动作与星花回应） */
  function makeShowcase(side: 'p1' | 'p2', ch: CharacterDef, cheerLine: string): HTMLElement {
    let busy = false;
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
      h('small', { class: 'display' }, ch.nameEn),
    );
    const box = h(
      'div',
      { class: 'sc-home-char sc-home-char-' + side, title: '点点 ' + ch.nameZh + ' 打个招呼' },
      h('div', { class: 'sc-home-pedestal' }),
      bubble,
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

  root.appendChild(worldSwitch);
  root.appendChild(h('div', { class: 'sc-home-tools' }, playtimeBtn, historyBtn, soundBtn, muteBtn, fsBtn));
  root.appendChild(makeShowcase('p1', p1, '准备出招！'));
  root.appendChild(makeShowcase('p2', p2, '来比一局！'));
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
        h('span', { class: 'sc-logo-shadow' }, '单词擂台'),
        h('span', { class: 'sc-logo-fill' }, '单词擂台'),
      ),
      h(
        'div',
        { class: 'sc-logo-en display' },
        h('span', { class: 'sc-slash' }, '✦'),
        'WORD ARENA',
        h('span', { class: 'sc-slash' }, '✦'),
      ),
      h('div', { class: 'sc-home-actions' }, startBtn, listsBtn),
      reviewBtn,
    ),
  );
  root.appendChild(
    h('div', { class: 'sc-home-note' }, '双人合作击败恶魔 · 单人 AI 陪练 · 离线可用 · 词表和角色保存在本机'),
  );

  return () => {
    for (let i = 0; i < timers.length; i++) window.clearTimeout(timers[i]);
    if (closeSound) {
      closeSound();
      closeSound = null;
    }
    if (closeHistory) {
      closeHistory();
      closeHistory = null;
    }
    if (closePlaytime) {
      closePlaytime();
      closePlaytime = null;
    }
  };
};
