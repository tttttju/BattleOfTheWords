import { describe, expect, it } from 'vitest';
import { autoSuperEnabled, createBattle } from '../src/core/battle/engine';
import { parseSettings } from '../src/core/platform/storage';
import { mulberry32 } from '../src/core/rng';
import { DEFAULT_CONFIG, type BattleConfig, type BattleEvent, type PlayerId, type WordEntry } from '../src/core/types';

const WORDS: WordEntry[] = ['cat', 'dog', 'bird', 'fish', 'horse', 'sheep', 'cow', 'pig', 'duck', 'frog']
  .map((en, i) => ({ en, zh: String(i) }));

function battle(patch: Partial<BattleConfig> = {}, seed = 1) {
  return createBattle(WORDS, {
    ...DEFAULT_CONFIG, maxHp: 5000, timePerQuestion: 0, feedbackMs: 0, shields: 0, ...patch,
  }, mulberry32(seed));
}

function correct(e: ReturnType<typeof battle>, player: PlayerId, now: number): BattleEvent[] {
  const q = e.state.players[player].question!;
  const ev = [...e.answer(player, q.answerIndex, now), ...e.update(now)];
  return ev;
}

describe('经典规则：大招自动释放', () => {
  it('默认需要答对 5 题才能触发，比旧版 3 题更严格', () => {
    expect(DEFAULT_CONFIG.superCharge).toBe(5);
    expect(DEFAULT_CONFIG.autoSuper).toBe(true);
    expect(autoSuperEnabled(DEFAULT_CONFIG)).toBe(true);
  });

  it('答对第 5 题后下一次 update 自动放大招，清零能量且只触发一次', () => {
    const e = battle();
    e.start(0);
    for (let i = 1; i <= 4; i += 1) {
      const ev = correct(e, 'p1', i);
      expect(ev.some(x => x.type === 'super')).toBe(false);
      expect(e.state.players.p1.superReady).toBe(false);
    }
    expect(e.state.players.p1.charge).toBe(4);
    // 前 4 题普攻：100 + 150 + 220 + 220
    expect(e.state.players.p2.hp).toBe(5000 - 690);

    const ev = correct(e, 'p1', 5);
    const charge = ev.find((x): x is Extract<BattleEvent, { type: 'charge' }> => x.type === 'charge' && x.player === 'p1');
    expect(charge).toMatchObject({ charge: 5, ready: true });
    const sup = ev.find((x): x is Extract<BattleEvent, { type: 'super' }> => x.type === 'super');
    expect(sup).toMatchObject({ from: 'p1', to: 'p2', damage: 300, enhanced: false });
    // 第 5 题普攻 220 + 自动大招 300
    expect(e.state.players.p2.hp).toBe(5000 - 690 - 220 - 300);
    expect(e.state.players.p1.charge).toBe(0);
    expect(e.state.players.p1.superReady).toBe(false);
    expect(e.state.players.p1.damageDealt).toBe(690 + 220 + 300);

    const next = e.update(6);
    expect(next.some(x => x.type === 'super')).toBe(false);
    expect(e.state.players.p2.hp).toBe(5000 - 690 - 220 - 300);
  });

  it('答错不会清空充能，仍按累计答对题数自动触发', () => {
    const e = battle();
    e.start(0);
    for (let i = 1; i <= 3; i += 1) {
      correct(e, 'p1', i);
      const q = e.state.players.p1.question!;
      e.answer('p1', (q.answerIndex + 1) % 4, i + 0.5);
      e.update(i + 0.5);
    }
    expect(e.state.players.p1.charge).toBe(3);
    expect(e.state.players.p1.superReady).toBe(false);
    const ev4 = correct(e, 'p1', 10);
    expect(ev4.some(x => x.type === 'super')).toBe(false);
    const ev5 = correct(e, 'p1', 11);
    expect(ev5.some(x => x.type === 'super')).toBe(true);
  });

  it('挨打攒满能量同样自动放大招反击', () => {
    const e = battle({ damageLadder: [0], superCharge: 5, victimChargeEvery: 2 });
    e.start(0);
    e.state.players.p1.charge = 4;
    e.state.players.p1.hitsTaken = 1;
    const ev = correct(e, 'p2', 1);
    expect(ev.find((x): x is Extract<BattleEvent, { type: 'charge' }> => x.type === 'charge' && x.player === 'p1'))
      .toMatchObject({ charge: 5, ready: true });
    expect(ev.find((x): x is Extract<BattleEvent, { type: 'super' }> => x.type === 'super'))
      .toMatchObject({ from: 'p1', to: 'p2', damage: 300 });
    expect(e.state.players.p1.charge).toBe(0);
    expect(e.state.players.p1.superReady).toBe(false);
    expect(e.state.players.p2.hp).toBe(4700);
    expect(e.state.players.p2.charge).toBe(1);
  });

  it('普攻已经打倒对手时，不会再补放自动大招', () => {
    const e = battle({ maxHp: 900 });
    e.start(0);
    let last: BattleEvent[] = [];
    for (let i = 1; i <= 5; i += 1) last = correct(e, 'p1', i);
    expect(e.state.status).toBe('ko');
    expect(e.state.winner).toBe('p1');
    expect(e.state.players.p2.hp).toBe(0);
    expect(last.some(x => x.type === 'super')).toBe(false);
    // 第 5 题普攻正好打空：900 - (100 + 150 + 220 + 220 + 220) = -10 → 0
    expect(e.state.players.p1.damageDealt).toBe(900);
  });

  it('红血时自动释放也享受一次 400 伤害增强', () => {
    const e = battle({ maxHp: 2000, redHpRatio: 0.25, redSuperDamage: 400 });
    e.start(0);
    e.state.players.p1.hp = 500;
    e.state.players.p1.charge = 4;
    const ev = correct(e, 'p1', 1);
    expect(ev.find((x): x is Extract<BattleEvent, { type: 'super' }> => x.type === 'super'))
      .toMatchObject({ damage: 400, enhanced: true });
    expect(e.state.players.p1.redSuperUsed).toBe(true);
  });

  it('进阶规则保留三选一手动释放，充能门槛同样是 5 题', () => {
    const e = createBattle(WORDS, {
      ...DEFAULT_CONFIG, maxHp: 5000, timePerQuestion: 0, feedbackMs: 0, shields: 0,
      heroes: { p1: 'blaze', p2: 'frost' },
    }, mulberry32(2));
    expect(autoSuperEnabled(e.state.config)).toBe(false);
    e.start(0);
    let last: BattleEvent[] = [];
    for (let i = 1; i <= 5; i += 1) last = correct(e, 'p1', i);
    expect(last.some(x => x.type === 'super')).toBe(false);
    expect(e.state.players.p1.superReady).toBe(true);
    const manual = e.releaseSuper('p1', 6);
    expect(manual.some(x => x.type === 'super')).toBe(true);
  });

  it('autoSuper 设为 false 时经典规则也能手动释放', () => {
    const e = battle({ autoSuper: false });
    expect(autoSuperEnabled(e.state.config)).toBe(false);
    e.start(0);
    for (let i = 1; i <= 5; i += 1) correct(e, 'p1', i);
    expect(e.state.players.p1.superReady).toBe(true);
    expect(e.state.players.p1.charge).toBe(5);
    expect(e.releaseSuper('p1', 6).some(x => x.type === 'super')).toBe(true);
  });

  it('旧存档里的 3 题门槛不会覆盖新版规则', () => {
    const loaded = parseSettings(JSON.stringify({ config: { superCharge: 3, autoSuper: false } }));
    expect(loaded.config.superCharge).toBe(5);
    expect(loaded.config.autoSuper).toBe(true);
  });
});
