import { awakening } from '../../core/awakening';
import { profileKey } from '../../core/collection';
import type { BattleParams, PlayerId } from '../../core/types';
import { getUnlockProfile, type UnlockProfile } from '../../core/unlocks';
import { h } from './dom';
import { petSvg } from './pet-art';

export function companion(profile: UnlockProfile, size: number) {
  const pet = profile.equipped.pet;
  if (pet) return petSvg(pet, size, profile.counters.totalCorrect);
  if (!profile.pets.length) return h('i', { class: 'sp-egg' });
  return null;
}

export function prepareAura(actor: HTMLElement, color: string, profile?: UnlockProfile) {
  actor.style.setProperty('--sp-color', color);
  const aura = h('div', { class: 'sp-aura', 'aria-hidden': 'true' },
    h('i', { class: 'sp-ring' }), h('i', { class: 'sp-wings' }),
    h('div', { class: 'sp-guardian' }, petSvg(profile?.equipped.pet ?? 'star-dragon', 300)));
  // 战斗姿势切换依赖第一个子节点仍是英雄。
  actor.appendChild(aura);
  const pet = profile && companion(profile, 94);
  if (pet) actor.appendChild(h('div', { class: 'ul-bt-pet', 'aria-hidden': 'true' }, pet));
}

export function showAura(actor: HTMLElement, streak: number) {
  const state = awakening(streak);
  for (const part of ['ring', 'glow', 'wings', 'guardian'] as const) {
    actor.classList.toggle('sp-' + part + '-on', state[part]);
  }
}

export function resultPose(battle: BattleParams, id: PlayerId, win: boolean, img: HTMLElement, badge?: HTMLElement) {
  const human = !battle.trial && !(id === 'p2' && battle.ai);
  const pet = human && companion(getUnlockProfile(profileKey(battle, id)), 94);
  return h('div', { class: 'sc-score-pose' + (win ? ' sp-victory' : '') },
    win && h('div', { class: 'sp-fireworks', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
    img, pet && h('div', { class: 'sp-friend', 'aria-hidden': 'true' }, pet), badge);
}
