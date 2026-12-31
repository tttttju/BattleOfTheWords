import { POETS } from '../../poets/catalog';
import type { BattleEvent, CharacterId, PlayerState } from '../types';

export const HERO_TRAITS: Partial<Record<CharacterId, string>> = {
  blaze: '每 3 连对多打 65 伤害', frost: '每 3 连对得 80 冰罩',
  volt: '每 2 连对多加 1 格能量', titan: '首次受重击少掉 180 血',
  sprout: '每 2 连对回 55 血', nova: '能量满后可多存 2 格',
  tide: '每答对 3 题多打 55 伤害', breeze: '首次答错保留连对',
  dune: '挡住攻击后下次多打 120', ink: '每答对 4 题多打一半伤害',
  chime: '大招额外多打 50 伤害', luna: '血量不到一半多加 1 格能量',
};
// 瑞兽和深海奇兵沿用已验证的天赋规则，经典模式不创建天赋。
export const BEAST_TALENTS: Partial<Record<CharacterId, CharacterId>> = {
  pixiu: 'volt', qilin: 'frost', baize: 'ink', jiuwei: 'blaze',
  suanni: 'tide', xiezhi: 'xiezhi', diting: 'dune', yinglong: 'chime',
  otter: 'breeze', pearl: 'sprout', penguin: 'frost', crab: 'dune',
};
// 西游记、山海经与早期十六位传说守护者按角色定位映射到已验证的天赋，避免进阶局全部回退到同一被动。
export const EXTRA_TALENTS: Partial<Record<CharacterId, CharacterId>> = {
  ...POETS.reduce<Partial<Record<CharacterId, CharacterId>>>((map,p)=>{ map[p.id]=p.talent; return map; },{}),
  // 西游记（8）
  wukong: 'blaze', bajie: 'titan', wujing: 'frost', bailong: 'breeze',
  tieshan: 'sprout', bullking: 'dune', erlang: 'ink', nezha: 'volt',
  // 山海经（8）
  jingwei: 'tide', kui: 'volt', luwu: 'titan', bifang: 'blaze',
  dijiang: 'breeze', bo: 'xiezhi', huan: 'chime', luoyu: 'luna',
  // 萌趣伙伴（4）
  tuantuan: 'blaze', paopao: 'sprout', tangtang: 'chime', dou: 'breeze',
  // 超能战队（4）
  bao: 'titan', shark: 'tide', falcon: 'volt', zero: 'ink',
  // 幻兽骑士（4）
  dream: 'nova', fang: 'luna', stripe: 'blaze', jade: 'sprout',
  // 传说神兽（4）
  azure: 'volt', vermilion: 'luna', basalt: 'frost', emperor: 'chime',
};
const TALENT_MAP: Partial<Record<CharacterId, CharacterId>> = { ...BEAST_TALENTS, ...EXTRA_TALENTS };
export const PIERCE = 80;
export const trait = (hero: CharacterId) => {
  const resolved = TALENT_MAP[hero] ?? hero;
  return resolved === 'xiezhi' ? '打护罩多扣 ' + PIERCE + ' 点' : HERO_TRAITS[resolved] || '每答对 3 题多打 55 伤害';
};
export const GUARD_MS = 8000;
export const GUARD_HP = 420;

export function createTalent(hero: CharacterId) {
  return {
    hero: TALENT_MAP[hero] ?? (HERO_TRAITS[hero] ? hero : 'tide'), used: false, reserve: 0, previous: 0,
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
    trigger(p, events, '风行 · 连对保留');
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
      if (third && !t.ice) { t.ice = 80; trigger(p, events, '冰罩 +80'); }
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
        trigger(p, events, '多存能量 +' + t.reserve);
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
  if (damage) trigger(p, events, '多打 +' + damage);
  if (charge && !boosted && !p.superReady) trigger(p, events, '能量 +1');
  return { damage, charge };
}

// 守护先吸收，再结算冰盾或钢的减伤，最后由引擎判断普通攻击的保命盾。
export function absorb(p: PlayerState, incoming: number, now: number, events: BattleEvent[], attacker?: PlayerState) {
  const t = p.talent;
  if (!t) return incoming;
  if (attacker?.talent?.hero === 'xiezhi' && incoming > 0) {
    const barrier = now < t.until ? Math.min(t.barrier, PIERCE) : 0;
    const frost = Math.min(t.ice, PIERCE - barrier);
    t.barrier -= barrier;
    t.ice -= frost;
    if (barrier + frost) trigger(attacker, events, '破罩 ' + (barrier + frost));
  }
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
