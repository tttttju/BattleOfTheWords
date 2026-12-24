import { awakening } from '../../core/battle/awakening';
import { profileKey } from '../../core/progression/collection';
import type { BattleParams, PlayerId } from '../../core/types';
import { getUnlockProfile, type UnlockProfile } from '../../core/progression/unlocks';
import { h } from './dom';
import { petSvg } from './pet-art';

let auraSeq = 0;

function wingsSvg(scope: string): string {
  return `<svg viewBox="0 0 560 320" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="${scope}-w" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fffef0" stop-opacity=".96"/>
        <stop offset="36%" stop-color="currentColor" stop-opacity=".86"/>
        <stop offset="100%" stop-color="currentColor" stop-opacity=".22"/>
      </linearGradient>
      <linearGradient id="${scope}-i" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#ffffff" stop-opacity=".92"/>
        <stop offset="65%" stop-color="#fff4c4" stop-opacity=".55"/>
        <stop offset="100%" stop-color="currentColor" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <g>
      <path d="M244 218 C176 196 102 128 24 38 C70 52 122 86 164 124 C104 94 56 88 22 104 C76 130 128 154 176 172 C122 162 82 168 54 186 C106 202 158 214 212 224 C166 232 132 246 112 266 C168 268 214 256 248 242 Z" fill="url(#${scope}-w)"/>
      <path d="M236 218 C184 196 124 146 72 84 C118 110 162 146 198 178 C154 166 118 170 96 184 C144 198 188 214 234 230 Z" fill="url(#${scope}-i)"/>
      <circle cx="88" cy="72" r="4" fill="#fff8d6" opacity=".88"/>
      <circle cx="136" cy="248" r="3" fill="#fff5c4" opacity=".76"/>
    </g>
    <g transform="translate(560 0) scale(-1 1)">
      <path d="M244 218 C176 196 102 128 24 38 C70 52 122 86 164 124 C104 94 56 88 22 104 C76 130 128 154 176 172 C122 162 82 168 54 186 C106 202 158 214 212 224 C166 232 132 246 112 266 C168 268 214 256 248 242 Z" fill="url(#${scope}-w)"/>
      <path d="M236 218 C184 196 124 146 72 84 C118 110 162 146 198 178 C154 166 118 170 96 184 C144 198 188 214 234 230 Z" fill="url(#${scope}-i)"/>
      <circle cx="88" cy="72" r="4" fill="#fff8d6" opacity=".88"/>
      <circle cx="136" cy="248" r="3" fill="#fff5c4" opacity=".76"/>
    </g>
  </svg>`;
}

function ringSvg(scope: string): string {
  return `<svg viewBox="0 0 420 120" fill="none" aria-hidden="true">
    <defs>
      <radialGradient id="${scope}-r" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="currentColor" stop-opacity=".35"/>
        <stop offset="72%" stop-color="currentColor" stop-opacity=".14"/>
        <stop offset="100%" stop-color="currentColor" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <ellipse cx="210" cy="60" rx="196" ry="48" fill="url(#${scope}-r)"/>
    <ellipse cx="210" cy="60" rx="186" ry="42" stroke="#fff6c7" stroke-width="3.5" opacity=".92"/>
    <ellipse cx="210" cy="60" rx="166" ry="34" stroke="currentColor" stroke-width="2" stroke-dasharray="14 10" opacity=".82"/>
    <circle cx="24" cy="60" r="4.5" fill="#fff9db"/>
    <circle cx="396" cy="60" r="4.5" fill="#fff9db"/>
  </svg>`;
}

function eggSvg(scope: string): string {
  // 鎏金星盘守护星灯（替代旧版霓虹塑料蛋，与皮克斯毛毡角色和星夜观星台保持同一器物工艺）
  return `<svg viewBox="0 0 88 104" fill="none" aria-hidden="true">
    <defs>
      <radialGradient id="${scope}-halo" cx="50%" cy="54%" r="48%">
        <stop offset="0%" stop-color="#ffe8a3" stop-opacity=".56"/>
        <stop offset="58%" stop-color="#f2b857" stop-opacity=".18"/>
        <stop offset="100%" stop-color="#f2b857" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${scope}-orb" cx="38%" cy="32%" r="68%">
        <stop offset="0%" stop-color="#3c548c" stop-opacity=".92"/>
        <stop offset="56%" stop-color="#17244d" stop-opacity=".95"/>
        <stop offset="100%" stop-color="#0b1128" stop-opacity=".98"/>
      </radialGradient>
      <linearGradient id="${scope}-gold" x1="12%" y1="6%" x2="88%" y2="94%">
        <stop offset="0%" stop-color="#fff4cc"/>
        <stop offset="50%" stop-color="#e7ba64"/>
        <stop offset="100%" stop-color="#9e6422"/>
      </linearGradient>
    </defs>
    <circle cx="44" cy="56" r="40" fill="url(#${scope}-halo)"/>
    <circle cx="44" cy="14" r="6" stroke="url(#${scope}-gold)" stroke-width="3"/>
    <path d="M36 22 Q44 16 52 22 L50 28 H38 Z" fill="url(#${scope}-gold)"/>
    <ellipse cx="44" cy="56" rx="34" ry="13" transform="rotate(-24 44 56)" stroke="url(#${scope}-gold)" stroke-width="2.4" opacity=".82"/>
    <circle cx="44" cy="56" r="24" fill="url(#${scope}-orb)" stroke="url(#${scope}-gold)" stroke-width="3"/>
    <circle cx="44" cy="56" r="19" stroke="#ffe7a8" stroke-width="1" stroke-dasharray="4 4" opacity=".46"/>
    <path d="M44 38 L47.2 51.8 L60 56 L47.2 60.2 L44 74 L40.8 60.2 L28 56 L40.8 51.8 Z" fill="#fff4c4"/>
    <path d="M44 45 L46 53.6 L54 56 L46 58.4 L44 67 L42 58.4 L34 56 L42 53.6 Z" fill="#ffffff"/>
    <ellipse cx="35" cy="45" rx="4.5" ry="7.5" transform="rotate(-24 35 45)" fill="#ffffff" opacity=".32"/>
    <path d="M38 80 H50 L44 90 Z" fill="url(#${scope}-gold)"/>
    <circle cx="68" cy="40" r="2.2" fill="#fff2c4" opacity=".9"/>
    <circle cx="20" cy="68" r="1.8" fill="#ffe194" opacity=".78"/>
  </svg>`;
}

export function companion(profile: UnlockProfile, size: number) {
  const pet = profile.equipped.pet;
  if (pet) return petSvg(pet, size, profile.counters.totalCorrect);
  if (!profile.pets.length) return h('i', { class: 'sp-egg', html: eggSvg('eg' + (++auraSeq)) });
  return null;
}

export function prepareAura(actor: HTMLElement, color: string, profile?: UnlockProfile) {
  actor.style.setProperty('--sp-color', color);
  const scope = 'au' + (++auraSeq);
  const aura = h('div', { class: 'sp-aura', 'aria-hidden': 'true' },
    h('i', { class: 'sp-ring', html: ringSvg(scope) }),
    h('i', { class: 'sp-wings', html: wingsSvg(scope) }),
    h('div', { class: 'sp-guardian' }, petSvg(profile?.equipped.pet ?? 'star-dragon', 240, profile?.counters.totalCorrect ?? 60)));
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
