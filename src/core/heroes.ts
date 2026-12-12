import type { BattleEvent, CharacterId, PlayerState } from './types';

export const HERO_TRAITS: Partial<Record<CharacterId, string>> = {
  blaze: '每三连击加 65 伤害', frost: '每三连击获 80 冰盾',
  volt: '每两连击多攒 1 珠', titan: '首次受伤满 220 减 180',
  sprout: '每两连击回 55 血', nova: '满气后可多存 2 珠',
  tide: '每答对三题加 55 伤害', breeze: '首次失误保留连击',
  dune: '挡住攻击后下次加 120', ink: '每答对四题追加半招',
  chime: '大招额外造成 50 伤害', luna: '半血及以下多攒 1 珠',
};
export const trait = (hero: CharacterId) => HERO_TRAITS[hero] || '每答对三题加 55 伤害';
export const GUARD_MS = 8000;
export const GUARD_HP = 420;

export function createTalent(hero: CharacterId) {
  return {
    hero: HERO_TRAITS[hero] ? hero : 'tide', used: false, reserve: 0, previous: 0,
    barrier: 0, until: 0, ice: 0, counter: false,
  };
}
export type Talent = ReturnType<typeof createTalent>;

function trigger(p: PlayerState, events: BattleEvent[], label: string) {
  events.push({ type: 'talent', player: p.id, label });
}

export function loseCombo(p: PlayerState, events: BattleEvent[]) {
  const t = p.talent;
  if (t && t.hero === 'breeze' && !t.used && p.combo > 0) {
    t.used = true;
    trigger(p, events, '风行 · 连击保留');
  } else p.combo = 0;
}

export function strikeBonus(p: PlayerState, base: number, boosted: boolean, events: BattleEvent[]) {
  const t = p.talent;
  let damage = 0;
  let charge = 0;
  if (!t) return { damage, charge };
  const third = p.combo % 3 === 0;
  const second = p.combo % 2 === 0;
  switch (t.hero) {
    case 'blaze': if (third) damage = 65; break;
    case 'frost':
      if (third && !t.ice) { t.ice = 80; trigger(p, events, '冰盾 +80'); }
      break;
    case 'volt': if (second) charge = 1; break;
    case 'sprout':
      if (second && p.hp < p.maxHp) {
        const amount = Math.min(55, p.maxHp - p.hp);
        p.hp += amount;
        events.push({ type: 'heal', player: p.id, amount, hpAfter: p.hp });
      }
      break;
    case 'nova':
      if (!boosted && p.superReady && t.reserve < 2) {
        t.reserve++;
        trigger(p, events, '星珠 +' + t.reserve);
      }
      break;
    case 'tide': if (p.correct % 3 === 0) damage = 55; break;
    case 'dune': if (t.counter) { damage = 120; t.counter = false; } break;
    case 'ink':
      if (p.correct % 4 === 0) damage = Math.floor(t.previous / 2);
      t.previous = base;
      break;
    case 'luna': if (p.hp * 2 <= p.maxHp) charge = 1; break;
  }
  if (damage) trigger(p, events, '追击 +' + damage);
  if (charge && !boosted && !p.superReady) trigger(p, events, '充能 +1');
  return { damage, charge };
}

// 守护先吸收，再结算冰盾或钢的减伤，最后由引擎判断普通攻击的保命盾。
export function absorb(p: PlayerState, incoming: number, now: number, events: BattleEvent[]) {
  const t = p.talent;
  if (!t) return incoming;
  const block = now < t.until ? Math.min(t.barrier, incoming) : 0;
  t.barrier -= block;
  const ice = Math.min(t.ice, incoming - block);
  t.ice -= ice;
  let damage = incoming - block - ice;
  if (t.hero === 'titan' && !t.used && damage >= 220) {
    t.used = true;
    damage -= 180;
  }
  if (damage < incoming) {
    if (t.hero === 'dune') t.counter = true;
    trigger(p, events, '挡下 ' + (incoming - damage));
  }
  return damage;
}
