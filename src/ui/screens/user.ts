import type { MountFn } from '../../app';
import { characterFor } from '../../characters';
import { favoriteHeroFor } from '../../core/progression/collection';
import { syncLastGame } from '../../core/battle/last-game';
import { rosterNames } from '../../core/battle/roster';
import { loadRoster, saveRoster } from '../../core/platform/storage';
import { GUEST_NAME, loadCurrentUser, saveCurrentUser, userLabel, userProfileName } from '../../core/platform/user';
import { h, onTap } from '../common/dom';
import { academyCrestSvg, icon } from '../common/icons';
import { portraitStyle } from '../common/portrait';

export const mountUser: MountFn = (root, ctx, params) => {
  root.classList.add('bg-stripes', 'sc-user');
  const switching = Boolean(params?.switching);
  const current = loadCurrentUser();

  const commit = (name: string, guest: boolean) => {
    const user = saveCurrentUser(name, guest);
    if (!user) return;
    if (!user.guest) {
      const roster = loadRoster();
      if (roster.indexOf(user.name) < 0) saveRoster(roster.concat(user.name).join('\n'));
    }
    ctx.audio.play('correct');
    const nextNames = { ...ctx.settings.names, p1: userProfileName(user) };
    ctx.updateSettings({ names: nextNames });
    syncLastGame({ names: nextNames });
    ctx.go('home');
  };

  if (switching) {
    const back = h('button', { class: 'btn btn-ghost sc-user-back', type: 'button' }, icon('arrowLeft', 32), '返回大厅');
    onTap(back, () => {
      ctx.audio.play('tap');
      ctx.go('home');
    });
    root.appendChild(back);
  }

  const roster = loadRoster();
  const grid = h('div', { class: 'sc-user-grid' });
  if (roster.length) {
    for (let i = 0; i < roster.length; i++) {
      const name = roster[i];
      const isCurrent = Boolean(current && !current.guest && current.name === name);
      const fav = characterFor(favoriteHeroFor(name));
      const avatar = h(
        'i',
        { class: 'sc-user-avatar', 'aria-hidden': 'true' },
        h('img', { src: fav.portrait, style: portraitStyle(fav.id), alt: '', draggable: 'false' }),
      );
      avatar.style.setProperty('--avatar-accent', fav.color);
      const btn = h(
        'button',
        { class: 'btn sc-user-name' + (isCurrent ? ' is-current' : ''), type: 'button' },
        avatar,
        name,
      );
      onTap(btn, () => {
        ctx.audio.play('tap');
        commit(name, false);
      });
      grid.appendChild(btn);
    }
  } else {
    // V07：空名单一行简短提示，用同一印记的简化版，输入框与游客入口保持在首屏
    grid.appendChild(
      h('div', { class: 'sc-user-empty' }, academyCrestSvg(28), h('span', null, '写下名字，或当游客直接开打。')),
    );
  }

  const input = h('input', {
    class: 'sc-name-input sc-user-input',
    maxlength: 8,
    placeholder: '输入新名字（最多 8 字）',
    'aria-label': '新玩家名字',
    autocomplete: 'off',
  }) as HTMLInputElement;
  const confirm = h('button', { class: 'btn btn-primary sc-user-confirm', type: 'button' }, '用这个名字') as HTMLButtonElement;
  const cleanName = () => rosterNames(input.value)[0] || '';
  const syncConfirm = () => {
    confirm.disabled = !cleanName();
  };
  input.addEventListener('input', syncConfirm);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && cleanName()) {
      e.preventDefault();
      ctx.audio.play('tap');
      commit(cleanName(), false);
    }
  });
  syncConfirm();
  onTap(confirm, () => {
    const name = cleanName();
    if (!name || confirm.disabled) return;
    ctx.audio.play('tap');
    commit(name, false);
  });

  const guestBtn = h(
    'button',
    { class: 'btn sc-user-guest' + (current && current.guest ? ' is-current' : ''), type: 'button' },
    icon('guestUser', 38),
    GUEST_NAME,
  );
  onTap(guestBtn, () => {
    ctx.audio.play('tap');
    commit('', true);
  });

  const collapseNew = roster.length >= 2;
  const newRow = h('div', { class: 'sc-user-new', hidden: collapseNew }, input, confirm);
  const addToggle = collapseNew
    ? h('button', { class: 'btn btn-ghost sc-user-add-toggle', type: 'button' }, '＋ 新玩家')
    : null;
  if (addToggle) {
    onTap(addToggle, () => {
      ctx.audio.play('tap');
      addToggle.hidden = true;
      newRow.hidden = false;
      input.focus();
    });
  }

  const currentLine = current
    ? h('p', { class: 'sc-user-current' }, '当前玩家：' + userLabel(current))
    : null;

  const card = h(
    'section',
    { class: 'panel sc-user-card', role: 'dialog', 'aria-label': switching ? '切换玩家' : '选择玩家' },
    h(
      'div',
      { class: 'sc-user-head' },
      h('div', { class: 'sc-user-crest' }, academyCrestSvg(80)),
      h(
        'div',
        { class: 'sc-user-head-text' },
        h('h1', { class: 'cn-strong' }, switching ? '换一位玩家' : '今天谁上场？'),
        h('p', { class: 'sc-user-sub' }, switching
          ? '选好后，接下来的进度会记在新玩家名下。'
          : '先选一位玩家，才能开始游戏。可以选名单上的名字，也可以当游客。'),
        currentLine,
      ),
    ),
    h(
      'div',
      { class: 'sc-user-sec' },
      h('h2', { class: 'sc-user-sec-title cn-strong' }, '名单里的玩家'),
      grid,
    ),
    h(
      'div',
      { class: 'sc-user-sec' },
      h('h2', { class: 'sc-user-sec-title cn-strong' }, '用新名字开始'),
      addToggle,
      newRow,
    ),
    h(
      'div',
      { class: 'sc-user-guest-row' },
      guestBtn,
      h('p', { class: 'sc-user-tip' }, '游客不记名字，进度记在本机共用档案。'),
    ),
    h('p', { class: 'sc-user-note' }, '选好后会记住这位玩家，下次打开直接进大厅；在大厅右上角可以随时切换。'),
  );
  root.appendChild(card);
};
