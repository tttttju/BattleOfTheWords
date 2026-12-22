import { h } from './dom';
import { tierMultiplierLabel, type QuestionTier } from '../../core/learning/tier';

export function tierBadge(tier: QuestionTier, extraClass = ''): HTMLElement | null {
  const label = tierMultiplierLabel(tier);
  if (!label) return null;
  return h('span', { class: 'sc-tier-badge' + (extraClass ? ' ' + extraClass : '') }, label);
}

export function gradBadge(graduated: boolean): HTMLElement | null {
  if (!graduated) return null;
  return h('span', { class: 'sc-grad-badge' }, '已精通');
}
