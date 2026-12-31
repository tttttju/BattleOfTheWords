import { inputState, type ActiveTask } from '../../core/battle/active-answer';
import { h, onTap } from './dom';

// 触屏切题时浏览器可能把焦点交回 body。只转发当前最上层练习的按键。
export function routeAnswerKey(e: KeyboardEvent) {
  if (e.target !== document.body || e.defaultPrevented) return;
  const pad = document.querySelector<HTMLElement>('.answer-pad');
  if (!pad) return;
  const dialogs = document.querySelectorAll('[role="dialog"]');
  if (dialogs.length && !dialogs[dialogs.length - 1].contains(pad)) return;
  pad.onkeydown?.(e);
}

export function answerPad(task: ActiveTask, submit: (value: string) => void) {
  const state = inputState(task);
  const label = { fill: '填上空缺', tiles: '按顺序拼词', number: '输入数字', spell: '拼出单词' }[task.kind];
  const value = h('strong', { 'aria-live': 'polite' });
  const pad = h('div', { class: 'answer-pad', tabIndex: -1 });
  const undo = h('button', { type: 'button', class: 'btn btn-ghost' }, '删除');
  const ok = h('button', { type: 'button', class: 'btn btn-primary' }, '确认');
  const keys = task.keys.split('').map((c, i) => {
    const key = h('button', { class: 'btn btn-ghost', type: 'button' }, c);
    onTap(key, e => { e.preventDefault(); state.push(i); refresh(); }, 0);
    return key;
  });
  function refresh() {
    value.textContent = state.value;
    ok.disabled = !state.ready;
    undo.disabled = state.value === task.mask;
    keys.forEach((k,i) => { k.disabled = !state.available(i); });
    pad.focus();
  }
  onTap(undo, e => { e.preventDefault(); state.undo(); refresh(); }, 0);
  onTap(ok, () => {
    if (!state.ready || !pad.isConnected) return;
    pad.remove();
    submit(state.value);
  });
  pad.onkeydown = e => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    const key = e.key.toLowerCase();
    const i = keys.findIndex((_, j) => task.keys[j] === key && state.available(j));
    if (i >= 0) keys[i].click();
    else if (key === 'backspace') undo.click();
    else if (key === 'enter' && (e.target === pad || e.target === document.body)) ok.click();
    else return;
    e.preventDefault();
  };
  pad.appendChild(h('div', { class: 'answer-line' }, label, value, undo, ok));
  for (const row of task.kind === 'spell' ? [keys.slice(0,10), keys.slice(10,19), keys.slice(19)] : [keys]) {
    pad.appendChild(h('div', { class: 'answer-line' }, row));
  }
  refresh();
  return pad;
}
