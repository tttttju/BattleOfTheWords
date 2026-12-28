import { paintPixiu } from '../../common/pixiu';
import type { CharacterDef } from '../../../characters';
import { heroGrowthKind, isCelStyleHero } from '../../../core/progression/hero-growth';
import { tangSuit } from '../../../core/progression/tang-growth';
import type { PlayerId } from '../../../core/types';
import { h } from '../../common/dom';
import { decorateHero } from '../../common/appearance';
import { applyHeadAnchor, BATTLE_BOX_ASPECT } from '../../common/head-anchor';
import { prepareAura, showAura } from '../../common/awakening';
import { STAGE_HEAVY_HIT_MS, STAGE_HIT_MS, type ActorSetup, type EnergyAnchor, type StageRenderer, type StageSide } from './types';

/** 延迟执行器：战斗内用可暂停的合作演出队列，普通对局用页面定时器。 */
export type StageSchedule = (fn: () => void, ms: number) => void;

export interface SpriteStageOptions {
  chars: Record<PlayerId, CharacterDef>;
  star: boolean;
  schedule: StageSchedule;
}

interface SpriteActor {
  actor: HTMLElement;
  inner: HTMLElement;
  attackToken: number;
  castToken: number;
  hitToken: number;
}

function replay(el: HTMLElement, className: string): void {
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
}

function makeActor(player: PlayerId, char: CharacterDef): SpriteActor {
  const idle = h('img', { class: 'bt-character-image bt-idle-image', src: char.idle, alt: '' });
  const attack = h('img', { class: 'bt-character-image bt-attack-image', src: char.attack, alt: '' });
  const hit = h('img', { class: 'bt-character-image bt-hit-image', src: char.hit, alt: '' });
  const win = h('img', { class: 'bt-character-image bt-win-image', src: char.win, alt: '' });
  const burst = h('div', { class: 'bt-hit-burst', 'aria-hidden': 'true' });
  for (let i = 0; i < 8; i++) {
    burst.appendChild(h('i', { style: { transform: `rotate(${i * 45 - 12}deg)` } }));
  }
  const actor = h('div', { class: `bt-actor bt-${player}` },
    h('div', { class: 'bt-actor-inner' }, h('div', { class: 'bt-actor-aura' }), idle, attack, hit, win), burst);
  return { actor, inner: actor.firstElementChild as HTMLElement, attackToken: 0, castToken: 0, hitToken: 0 };
}

/**
 * 精灵舞台：现有 DOM + WebP 姿态图。把原来散落在 battle.ts 的角色 class 切换集中到这里，
 * 对外只暴露语义动作，DOM 结构与样式类保持原样。
 */
export class SpriteStage implements StageRenderer {
  readonly kind = 'sprite' as const;
  private readonly actors: Record<PlayerId, SpriteActor>;
  private readonly star: boolean;
  private readonly schedule: StageSchedule;
  private readonly decorated: Record<PlayerId, boolean> = { p1: false, p2: false };
  private readonly wardedState: Record<PlayerId, boolean> = { p1: false, p2: false };

  constructor(opts: SpriteStageOptions) {
    this.star = opts.star;
    this.schedule = opts.schedule;
    this.actors = { p1: makeActor('p1', opts.chars.p1), p2: makeActor('p2', opts.chars.p2) };
  }

  mount(arena: HTMLElement, before?: Node | null): void {
    const ref = before && before.parentNode === arena ? before : null;
    arena.insertBefore(this.actors.p1.actor, ref);
    arena.insertBefore(this.actors.p2.actor, ref);
  }

  setup(side: StageSide, setup: ActorSetup): void {
    const a = this.actors[side];
    if (this.decorated[side]) return;
    this.decorated[side] = true;
    applyHeadAnchor(a.actor, setup.heroId, BATTLE_BOX_ASPECT, setup.char.tangCat ? tangSuit(setup.lookLevel) : undefined);
    decorateHero(a.actor, setup.lookLevel, undefined, setup.char.tangCat);
    prepareAura(a.actor, setup.auraColor, setup.profile);
    if (setup.armor) {
      a.inner.classList.add('lg-equipped');
      a.inner.appendChild(h('img', { class: 'lg-armor', src: setup.armor, alt: '' }));
    }
    if (setup.heroId === 'pixiu') {
      a.actor.classList.add('pixiu');
      a.inner.querySelectorAll('img').forEach(img => paintPixiu(img, setup.lookLevel));
    }
    if (setup.costume) {
      a.inner.classList.add('ft-dressed');
      a.inner.appendChild(setup.costume);
      if (setup.costume.classList.contains('ft-suit-headwear')) a.actor.classList.add('ft-headwear-on');
    }
    if (setup.fxColor) a.actor.style.setProperty('--fx-color', setup.fxColor);
    a.actor.dataset.growth = heroGrowthKind(setup.heroId, setup.char.tangCat);
    if (isCelStyleHero(setup.heroId)) a.actor.dataset.artStyle = 'cel';
    if (setup.star) a.actor.dataset.hero = setup.heroId;
  }

  anchor(side: StageSide): HTMLElement {
    return this.actors[side].actor;
  }

  energyAnchor(side: StageSide): EnergyAnchor {
    const el = this.actors[side].actor;
    return {
      x: el.offsetLeft + el.offsetWidth / 2,
      y: el.offsetTop + el.offsetHeight,
      spark: getComputedStyle(el).getPropertyValue('--spark'),
    };
  }

  streak(side: StageSide, value: number): void {
    const actor = this.actors[side].actor;
    showAura(actor, value);
    const pet = actor.querySelector<HTMLElement>('.ul-bt-pet');
    if (pet) {
      pet.classList.remove('sp-hop', 'sp-nod');
      replay(pet, value ? 'sp-hop' : 'sp-nod');
    }
  }

  charged(side: StageSide, ready: boolean): void {
    if (!this.star) return;
    this.actors[side].actor.classList.toggle('bt-charged', ready);
  }

  warded(side: StageSide, on: boolean): void {
    if (this.wardedState[side] === on) return;
    this.wardedState[side] = on;
    this.actors[side].actor.classList.toggle('bt-warded', on);
  }

  attack(side: StageSide, opts?: { durationMs?: number }): boolean {
    const a = this.actors[side];
    if (this.star && a.actor.matches('.bt-hit, .bt-super-hit, .bt-casting')) return false;
    const token = ++a.attackToken;
    replay(a.actor, 'bt-attacking');
    this.schedule(() => {
      if (a.attackToken === token) a.actor.classList.remove('bt-attacking');
    }, opts && opts.durationMs !== undefined ? opts.durationMs : 430);
    return true;
  }

  cast(side: StageSide, opts?: { durationMs?: number }): void {
    const a = this.actors[side];
    if (this.star) a.actor.classList.remove('bt-attacking', 'bt-hit', 'bt-super-hit');
    a.actor.classList.add('bt-casting');
    const token = ++a.castToken;
    this.schedule(() => {
      if (a.castToken === token) a.actor.classList.remove('bt-casting');
    }, opts && opts.durationMs !== undefined ? opts.durationMs : 0);
  }

  hit(side: StageSide, heavy: boolean, color: string): boolean {
    const a = this.actors[side];
    if (!heavy && a.actor.classList.contains('bt-super-hit')) return false;
    if (this.star) a.actor.classList.remove('bt-attacking', 'bt-casting');
    const token = ++a.hitToken;
    a.actor.classList.remove('bt-hit', 'bt-super-hit');
    a.actor.style.setProperty('--hit-color', color);
    replay(a.actor, heavy ? 'bt-super-hit' : 'bt-hit');
    this.schedule(() => {
      if (a.hitToken === token) a.actor.classList.remove('bt-hit', 'bt-super-hit');
    }, heavy ? STAGE_HEAVY_HIT_MS : STAGE_HIT_MS);
    return true;
  }

  clear(side: StageSide): void {
    const a = this.actors[side];
    a.attackToken++;
    a.castToken++;
    a.hitToken++;
    a.actor.classList.remove('bt-attacking', 'bt-hit', 'bt-super-hit', 'bt-casting');
  }

  win(side: StageSide): void {
    this.actors[side].actor.classList.add('bt-winner');
  }

  down(side: StageSide): void {
    const a = this.actors[side];
    a.actor.classList.add('bt-loser');
    a.inner.style.animation = 'none';
    a.inner.style.transition = 'transform .5s cubic-bezier(.45,.05,.8,.45), filter .5s ease, opacity .5s ease';
    a.inner.style.transform = 'translateY(74px) rotate(-58deg)';
    a.inner.style.filter = 'brightness(.45)';
    a.inner.style.opacity = '.55';
  }

  settle(winner: StageSide, loser: StageSide, star: boolean): void {
    const w = this.actors[winner];
    const l = this.actors[loser];
    w.actor.classList.add('bt-winner');
    l.actor.classList.add('bt-loser');
    this.schedule(() => {
      w.actor.classList.add('bt-ko-pose');
      l.actor.classList.add('bt-ko-pose');
      if (star) return;
      w.inner.style.transition = 'transform .6s ease-out, filter .6s ease-out';
      w.inner.style.animation = 'none';
      w.inner.style.transform = 'translateY(-8px) scale(1.035)';
      w.inner.style.filter = 'brightness(1.35)';
      l.inner.style.transition = 'transform .6s cubic-bezier(.45,.05,.8,.45), filter .6s ease, opacity .6s ease';
      l.inner.style.animation = 'none';
      l.inner.style.transform = 'translateY(92px) rotate(-70deg)';
      l.inner.style.filter = 'brightness(.45)';
      l.inner.style.opacity = '.48';
    }, 20);
  }

  dispose(): void {
    this.actors.p1.actor.remove();
    this.actors.p2.actor.remove();
  }
}