import type { MountFn } from '../../app';
import { characterFor } from '../../characters';
import { h, onTap } from '../common/dom';
import { openHistoryModal } from '../common/history-modal';
import { openSoundModal } from '../common/sound-modal';

export const mountHome: MountFn = (root, ctx) => {
  root.classList.add('bg-stripes', 'sc-home');

  const p1 = characterFor(ctx.settings.chars.p1);
  const p2 = characterFor(ctx.settings.chars.p2);

  const muteBtn = h('button', { class: 'icon-btn', type: 'button', title: '静音' }, ctx.settings.muted ? '🔇' : '🔊');
  const fsBtn = h('button', { class: 'icon-btn', type: 'button', title: '全屏' }, '⛶');
  onTap(muteBtn, () => {
    const next = !ctx.settings.muted;
    if (next) ctx.audio.play('tap');
    ctx.updateSettings({ muted: next });
    if (!next) ctx.audio.play('tap');
    muteBtn.textContent = next ? '🔇' : '🔊';
  });
  onTap(fsBtn, () => {
    ctx.audio.play('tap');
    ctx.toggleFullscreen();
  });

  const themeName = () => ctx.settings.theme === 'academy' ? '阳光学院' : '星夜擂台';
  const themeBtn = h('button', { class: 'btn sc-theme', type: 'button', title: '切换场景' }, themeName());
  onTap(themeBtn, () => {
    ctx.audio.play('tap');
    ctx.updateSettings({ theme: ctx.settings.theme === 'academy' ? 'night' : 'academy' });
    themeBtn.textContent = themeName();
  });

  let closeSound: (() => void) | null = null;
  let closeHistory: (() => void) | null = null;
  const historyBtn = h('button', { class: 'btn sc-theme', type: 'button', title: '高频错词与战绩' }, '战绩');
  onTap(historyBtn, () => {
    ctx.audio.play('tap');
    closeHistory = openHistoryModal(root, ctx);
  });
  const soundBtn = h('button', { class: 'btn sc-theme', type: 'button', title: '音效设置' }, '音效');
  onTap(soundBtn, () => {
    ctx.audio.play('tap');
    closeSound = openSoundModal(root, ctx);
  });

  const startBtn = h('button', { class: 'btn btn-primary sc-home-start', type: 'button' }, '开始对战');
  const listsBtn = h('button', { class: 'btn btn-ghost sc-home-lists', type: 'button' }, '词表管理');
  onTap(startBtn, () => {
    ctx.audio.play('tap');
    ctx.go('setup');
  });
  onTap(listsBtn, () => {
    ctx.audio.play('tap');
    ctx.go('lists');
  });

  const p1Img = h('img', {
    class: 'sc-home-char-img',
    src: p1.idle,
    alt: p1.nameZh,
    draggable: 'false',
  });
  p1Img.style.filter = 'drop-shadow(0 10px 12px rgba(6,10,24,.4))';

  const p2Img = h('img', {
    class: 'sc-home-char-img',
    src: p2.idle,
    alt: p2.nameZh,
    draggable: 'false',
  });
  p2Img.style.filter = 'drop-shadow(0 10px 12px rgba(6,10,24,.4))';

  root.appendChild(
    h('div', { class: 'sc-home-tools' }, themeBtn, historyBtn, soundBtn, muteBtn, fsBtn),
  );
  root.appendChild(
    h('div', { class: 'sc-home-char sc-home-char-p1' }, p1Img),
  );
  root.appendChild(
    h('div', { class: 'sc-home-char sc-home-char-p2' }, p2Img),
  );
  root.appendChild(
    h('div', { class: 'sc-halo' }, h('div', { class: 'sc-halo-spin' }), h('div', { class: 'sc-halo-ring' })),
  );
  root.appendChild(
    h('div', { class: 'sc-home-center' },
      h('div', { class: 'sc-logo-zh' },
        h('span', { class: 'sc-logo-shadow' }, '单词擂台'),
        h('span', { class: 'sc-logo-fill' }, '单词擂台'),
      ),
      h('div', { class: 'sc-logo-en display' },
        h('span', { class: 'sc-slash' }, '/'),
        'WORD ARENA',
        h('span', { class: 'sc-slash' }, '/'),
      ),
      h('div', { class: 'sc-home-actions' }, startBtn, listsBtn),
    ),
  );
  root.appendChild(
    h('div', { class: 'sc-home-note' }, '两人同屏对战 · 离线可用 · 词表和角色保存在本机'),
  );

  return () => {
    if (closeSound) {
      closeSound();
      closeSound = null;
    }
    if (closeHistory) {
      closeHistory();
      closeHistory = null;
    }
  };
};
