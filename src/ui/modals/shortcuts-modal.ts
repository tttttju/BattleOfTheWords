import type { AppContext } from '../../app';
import {
  DEFAULT_SHORTCUTS,
  getSlotCode,
  isBindableCode,
  isDefaultShortcuts,
  keyLabel,
  keyToCode,
  normalizeShortcuts,
  slotName,
  updateShortcutBinding,
  type ShortcutAction,
  type ShortcutConfig,
  type ShortcutSlot,
} from '../../core/platform/shortcuts';
import { h, onTap } from '../common/dom';

const ACTION_ROWS: ReadonlyArray<{ kind: ShortcutAction; label: string }> = [
  { kind: 'super', label: '大招 / 重击' },
  { kind: 'boost', label: '强化' },
  { kind: 'ward', label: '守护' },
  { kind: 'speak', label: '朗读 / 重听' },
  { kind: 'fusion', label: '击掌' },
  { kind: 'skip', label: '跳过' },
];

const DEFAULT_HINT = '点一下键位再按新键就能修改按键（Esc 取消）。对战按 Esc 暂停；单人或挑战 AI 时也能用数字 1–4 答题。';

function sameSlot(a: ShortcutSlot | null, b: ShortcutSlot): boolean {
  if (!a || a.player !== b.player || a.kind !== b.kind) return false;
  if (a.kind === 'answer' && b.kind === 'answer') return a.index === b.index;
  return true;
}

/** 家长中心「对战快捷键」弹窗：自定义双人 20 个物理键位，自动防重互换，支持一键恢复默认。 */
export function openShortcutsModal(root: HTMLElement, ctx: AppContext): () => void {
  const old = root.querySelector('.sc-keys-mask');
  if (old && old.parentNode) old.parentNode.removeChild(old);

  let current: ShortcutConfig = normalizeShortcuts(ctx.settings.shortcuts);
  let recording: ShortcutSlot | null = null;
  let statusText = DEFAULT_HINT;
  let statusKind: 'idle' | 'listen' | 'ok' | 'err' = 'idle';

  const statusLine = h('div', { class: 'sc-keys-status', role: 'status', 'aria-live': 'polite' }, statusText);
  const cols = h('div', { class: 'sc-keys-cols' });
  const resetBtn = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, '恢复默认') as HTMLButtonElement;
  const closeBtn = h('button', { class: 'btn btn-primary btn-sm', type: 'button' }, '完成') as HTMLButtonElement;
  const mask = h('div', { class: 'modal-mask sc-keys-mask', role: 'dialog', 'aria-label': '对战快捷键' });

  const save = (next: ShortcutConfig) => {
    current = next;
    ctx.updateSettings({ shortcuts: isDefaultShortcuts(next) ? undefined : next });
  };

  const render = () => {
    statusLine.textContent = statusText;
    statusLine.className = 'sc-keys-status is-' + statusKind;
    resetBtn.disabled = isDefaultShortcuts(current);
    cols.innerHTML = '';

    for (const player of ['p1', 'p2'] as const) {
      const answerGrid = h('div', { class: 'sc-keys-grid' });
      for (let i = 0; i < 4; i++) {
        const slot: ShortcutSlot = { player, kind: 'answer', index: i as 0 | 1 | 2 | 3 };
        answerGrid.appendChild(makeSlotBtn(slot, `选项 ${i + 1}`));
      }
      const actionGrid = h('div', { class: 'sc-keys-grid' });
      for (let i = 0; i < ACTION_ROWS.length; i++) {
        const item = ACTION_ROWS[i];
        const slot: ShortcutSlot = { player, kind: item.kind };
        actionGrid.appendChild(makeSlotBtn(slot, item.label));
      }
      cols.appendChild(h(
        'section',
        { class: 'sc-keys-col sc-keys-' + player },
        h('div', { class: 'sc-keys-col-head' },
          h('span', { class: 'sc-keys-badge display' }, player.toUpperCase()),
          h('strong', { class: 'cn-strong' }, player === 'p1' ? '左边玩家' : '右边玩家')),
        h('div', { class: 'sc-keys-sub dim' }, '四选一答题'),
        answerGrid,
        h('div', { class: 'sc-keys-sub dim' }, '技能与操作'),
        actionGrid,
      ));
    }
  };

  const makeSlotBtn = (slot: ShortcutSlot, label: string): HTMLButtonElement => {
    const active = sameSlot(recording, slot);
    const code = getSlotCode(current, slot);
    const btn = h(
      'button',
      { class: 'sc-key-btn' + (active ? ' is-recording' : ''), type: 'button' },
      h('span', { class: 'sc-key-name' }, label),
      h('kbd', { class: 'sc-key-cap display' }, active ? '请按键…' : keyLabel(code)),
    ) as HTMLButtonElement;
    onTap(btn, () => {
      ctx.audio.play('tap');
      if (active) {
        recording = null;
        statusText = DEFAULT_HINT;
        statusKind = 'idle';
      } else {
        recording = slot;
        statusText = `正在设置「${slotName(slot)}」——请按下新键（Esc 取消）`;
        statusKind = 'listen';
      }
      render();
    });
    return btn;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!recording) {
      if (e.code === 'Escape' || e.key === 'Escape') {
        e.preventDefault();
        close();
      }
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (e.code === 'Escape' || e.key === 'Escape') {
      recording = null;
      statusText = DEFAULT_HINT;
      statusKind = 'idle';
      render();
      return;
    }
    const candidate = isBindableCode(e.code) ? e.code : (keyToCode(e.key) || e.code);
    const res = updateShortcutBinding(current, recording, candidate);
    if (!res.ok) {
      ctx.audio.play('wrong');
      statusText = `${res.reason}（正在设置「${slotName(recording)}」）`;
      statusKind = 'err';
      render();
      return;
    }
    const targetName = slotName(recording);
    const cap = keyLabel(candidate);
    save(res.config);
    recording = null;
    ctx.audio.play('tap');
    statusText = res.swapped
      ? `已将「${targetName}」设为 ${cap}，并与「${slotName(res.swapped)}」互换`
      : `已将「${targetName}」设为 ${cap}`;
    statusKind = 'ok';
    render();
  };

  const close = () => {
    window.removeEventListener('keydown', onKeyDown, true);
    if (mask.parentNode) mask.parentNode.removeChild(mask);
  };

  onTap(resetBtn, () => {
    if (resetBtn.disabled) return;
    ctx.audio.play('tap');
    recording = null;
    save(normalizeShortcuts(DEFAULT_SHORTCUTS));
    statusText = '已恢复默认快捷键';
    statusKind = 'ok';
    render();
  });

  onTap(closeBtn, () => {
    ctx.audio.play('tap');
    close();
  });

  mask.appendChild(h(
    'div',
    { class: 'panel sc-keys-modal' },
    h('div', { class: 'sc-keys-head' },
      h('div', { class: 'sc-keys-title cn-strong' }, '对战快捷键'),
      h('div', { class: 'sc-keys-head-actions' }, resetBtn, closeBtn)),
    statusLine,
    cols,
  ));

  root.appendChild(mask);
  window.addEventListener('keydown', onKeyDown, true);
  render();
  return close;
}
