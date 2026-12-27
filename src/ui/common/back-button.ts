import { h, onTap } from './dom';
import { icon } from './icons';

/** 统一返回图标徽章（圆形左箭头，1～3 米视距下无需读字即可辨识） */
export function backIcon(size = 30): HTMLSpanElement {
  return h('span', { class: 'wa-back-icon', 'aria-hidden': 'true' }, icon('arrowLeft', size));
}

/** 为既有返回按钮套用统一高识别样式与圆形左箭头徽章（保留原类名与监听） */
export function decorateBackButton(btn: HTMLButtonElement, iconSize = 30): HTMLButtonElement {
  btn.classList.add('wa-back-btn');
  if (!btn.querySelector('.wa-back-icon')) {
    btn.insertBefore(backIcon(iconSize), btn.firstChild);
  }
  return btn;
}

/** 创建全站统一高识别「返回」按钮（支持触摸优先 onTap，textContent 严格等于 label） */
export function backButton(
  label: string,
  onClick?: (ev: Event) => void,
  extraClass = '',
  attrs?: Record<string, string | boolean | undefined>,
): HTMLButtonElement {
  const cls = ('btn wa-back-btn ' + extraClass).trim();
  const btn = h(
    'button',
    { type: 'button', class: cls, ...(attrs || {}) },
    backIcon(30),
    h('span', { class: 'wa-back-label' }, label),
  ) as HTMLButtonElement;
  if (onClick) onTap(btn, onClick);
  return btn;
}
