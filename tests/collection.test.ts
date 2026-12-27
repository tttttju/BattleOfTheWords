import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { createBattle } from '../src/core/battle/engine';
import { createCoopBattle } from '../src/core/battle/coop';
import { DEFAULT_CONFIG, type BattleParams, type BattleSummary } from '../src/core/types';
import { mulberry32 } from '../src/core/rng';
import { loadMastery, MASTERY_KEY } from '../src/core/learning/mastery';
import { readKey, removeKey, writeKey } from '../src/core/platform/kv';
import {
  appearanceLevel, collectionSettlement, favoriteHeroFor, levelOf, MAX_LEVEL, profileKey, profileKeys, REWARDS,
  setOriginal, shelfFor, XP_PER_LEVEL,
} from '../src/core/progression/collection';

const key = 'wordarena.collection.v1';
function battle(): BattleParams {
  return {
    chars: {p1:'blaze',p2:'frost'}, names:{p1:'小云',p2:'小光'}, listId:'test', listName:'动物',
    words: ['cat','fish','dog','bird'].map((en,i) => ({ en, zh:String(i) })),
    config:{ ...DEFAULT_CONFIG, feedbackMs:0, timePerQuestion:0 },
  };
}
function summary(a:number,b:number): BattleSummary {
  const player = (correct:number) => ({ correct, answered:correct, wrong:0, timeouts:0, accuracy:correct ? 1 : 0,
    maxCombo:correct, damageDealt:0, hpLeft:100, missedWords:[] });
  return { durationMs:100, winner:'p1', players:{p1:player(a), p2:player(b)} };
}

describe('收藏室与英雄成长', () => {
  beforeEach(() => { removeKey(key); removeKey(MASTERY_KEY); });
  it('旧学习档案不丢失，不从旧局摘要推测英雄', () => {
    const raw = JSON.stringify({ v:1,players:{小云:{ items:{},days:['2026-12-12'], updatedAt:10 }},sessions:[],calib:[] });
    writeKey(MASTERY_KEY,raw);
    const p = battle();
    expect(appearanceLevel(p,'p1')).toBe(1);
    collectionSettlement(p)(summary(3,1));
    expect(readKey(MASTERY_KEY)).toBe(raw);
    expect(loadMastery().players['小云'].days).toEqual(['2026-12-12']);
    expect(shelfFor('n:小云').heroes.blaze?.xp).toBe(3);
  });
  it('具名玩家同英雄各自记分，换边跟人，换英雄另算，输方也能升级', () => {
    const p = battle();
    p.chars.p2='blaze';
    collectionSettlement(p)(summary(1,10));
    p.names={p1:' 小光 ',p2:'小云'};
    expect(appearanceLevel(p,'p1')).toBe(3);
    expect(appearanceLevel(p,'p2')).toBe(1);
    p.chars.p1='volt';
    collectionSettlement(p)(summary(5,2));
    expect(shelfFor('n:小光').heroes).toMatchObject({blaze:{xp:10},volt:{xp:5}});
    expect(shelfFor('n:小云').heroes.blaze?.xp).toBe(3);
  });
  it('匿名座位、同名与特殊名字不会合并或覆盖对象属性', () => {
    const p = battle();
    p.names={p1:'',p2:''};
    collectionSettlement(p)(summary(2,5));
    expect(profileKeys()).toEqual(['p1','p2']);
    p.names={p1:'__proto__',p2:'__proto__'};
    expect(profileKey(p,'p1')).not.toBe(profileKey(p,'p2'));
    collectionSettlement(p)(summary(7,1));
    expect(shelfFor('n:__proto__').heroes.blaze?.xp).toBe(7);
    expect(shelfFor('p1').heroes.blaze?.xp).toBe(2);
  });
  it('按级解锁，跨级不漏发。回调幂等，再战累积，奖杯保留首次经历', () => {
    const p = battle();
    const award = collectionSettlement(p);
    const first = award(summary(10,1),1000);
    expect(award(summary(10,1),2000)).toBe(first);
    expect(first?.players.p1?.cups).toEqual(['start','chain','perfect']);
    expect(shelfFor('n:小云').heroes.blaze?.xp).toBe(10);
    const next = collectionSettlement(p)(summary(90,0),3000);
    expect(next?.players.p1?.unlocks.map(r => r.level)).toEqual([5,8,10,15,20]);
    expect(next?.players.p1?.cups).toEqual(['master']);
    expect(shelfFor('n:小云').trophies.start?.at).toBe(1000);
    expect(shelfFor('n:小云').badges).toMatchObject([{ title:'零失误大师', hero:'blaze', at:1000 }]);
    expect(shelfFor('n:小光').badges).toMatchObject([{ title:'勇敢挑战者', hero:'frost' }]);
    expect(levelOf(1000)).toBe(MAX_LEVEL);
    for (const r of REWARDS.slice(1)) {
      const xp=(r.level-1)*XP_PER_LEVEL;
      expect(levelOf(xp-1)).toBe(r.level-1);
      expect(levelOf(xp)).toBe(r.level);
    }
  });
  it('教师试玩、AI、零答对不发奖，中途退出不写档', () => {
    const p = battle();
    collectionSettlement(p);
    expect(readKey(key)).toBeNull();
    collectionSettlement({...p,trial:{started:1,step:0}})(summary(9,9));
    collectionSettlement({...p,ai:'hard'})(summary(0,9));
    expect(readKey(key)).toBeNull();
    collectionSettlement({...p,ai:'easy'})(summary(4,9));
    expect(profileKeys()).toEqual(['n:小云']);
  });
  it('巨龙合作通关按双方实际贡献发奖，失败不发通关奖杯', () => {
    const p = battle();
    p.config.dragon='short';
    const e = createCoopBattle(p.words,p.config,mulberry32(2));
    e.start(0);
    for (const side of ['p1','p2','p1','p2','p1','p2','p1','p2','p1','p2','p1','p2'] as const) {
      e.answer(side,e.state.players[side].question!.answerIndex,0);
      e.update(0);
    }
    const win = e.summary();
    expect(win.outcome).toBe('cleared');
    collectionSettlement(p)({...win,outcome:'defeated'});
    expect(shelfFor('n:小光').trophies.team).toBeUndefined();
    const reward = collectionSettlement(p)(win);
    expect(reward?.players.p1?.cups).toEqual(['team','dragon']);
    expect(reward?.players.p2?.cups).toEqual(['team','dragon']);
    expect(shelfFor('n:小光').heroes.frost?.xp).toBe(12);
    expect(shelfFor('n:小光').badges).toEqual([]);
  });
  it('使用典藏外观前后，同一随机种子的对战事件与结果逐项一致', () => {
    const p = battle();
    const initial = JSON.stringify(p);
    function simulate() {
      const e = createBattle(p.words,p.config,mulberry32(82));
      const events = e.start(0);
      for (let t=1;t<40 && e.state.status==='fighting';t++) {
        const side = t%3===0 ? 'p2' : 'p1';
        events.push(...e.answer(side,e.state.players[side].question!.answerIndex,t),...e.update(t),...e.releaseSuper(side,t));
      }
      return {events, summary:e.summary()};
    }
    const plain = simulate();
    collectionSettlement(p)(summary(95,95));
    expect(appearanceLevel(p,'p1')).toBe(20);
    expect(simulate()).toEqual(plain);
    setOriginal('n:小云','blaze',true);
    expect(appearanceLevel(p,'p1')).toBe(1);
    expect(appearanceLevel(p,'p2')).toBe(20);
    expect(simulate()).toEqual(plain);
    expect(JSON.stringify(p)).toBe(initial);
  });
  it('损坏存档回退到基础形象，坏记录不妨碍其他人', () => {
    writeKey(key,'{');
    expect(profileKeys()).toEqual([]);
    writeKey(key,'[{"key":"p1","heroes":{"blaze":{"xp":-1}}},{"key":"p2","heroes":{"frost":{"xp":10}}}]');
    expect(shelfFor('p1').heroes.blaze).toBeUndefined();
    expect(shelfFor('p2').heroes.frost?.xp).toBe(10);
  });
  it('通用等级外观不使用整图 hue-rotate 变色或文字气泡', () => {
    const collectionCss = readFileSync(resolve('src/styles/collection.css'), 'utf8');
    const appearanceSrc = readFileSync(resolve('src/ui/common/appearance.ts'), 'utf8');
    expect(collectionCss.length).toBeGreaterThan(100);
    expect(collectionCss).not.toContain('hue-rotate');
    expect(appearanceSrc).not.toContain('★ᴗ★');
    expect(appearanceSrc).toContain('look-fx-royal-crown');
    expect(appearanceSrc).toContain('scopedSvg');
  });

  it('favoriteHeroFor 返回玩家经验最高的内置英雄，无记录时稳定映射', () => {
    const a = favoriteHeroFor('乐乐');
    expect(favoriteHeroFor('乐乐')).toBe(a);
    expect(a.indexOf('pet-')).toBe(-1);

    writeKey(key, JSON.stringify([
      {
        key: 'n:乐乐',
        heroes: {
          'pet-p1': { xp: 99, original: false },
          blaze: { xp: 4, original: false },
          nova: { xp: 12, original: false },
        },
        badges: [],
        trophies: {},
      },
    ]));
    expect(favoriteHeroFor('乐乐')).toBe('nova');
  });

  it('收藏室图鉴、宝箱弹窗与英雄图鉴均具备可选态与高于收藏室的层级', () => {
    const baseCss = readFileSync(resolve('src/styles/base.css'), 'utf8');
    const collectionCss = readFileSync(resolve('src/styles/collection.css'), 'utf8');
    const unlocksUi = readFileSync(resolve('src/ui/common/collection-unlocks.ts'), 'utf8');
    const collectionUi = readFileSync(resolve('src/ui/screens/collection.ts'), 'utf8');

    const roomZ = Number(collectionCss.match(/\.cl-room\s*\{[^}]*z-index:\s*(\d+)/)?.[1] || 0);
    const bannerZ = Number(baseCss.match(/\.ul-banner\s*\{[^}]*z-index:\s*(\d+)/)?.[1] || 0);
    const chestZ = Number(baseCss.match(/\.ul-chest-mask[\s\S]*?z-index:\s*(\d+)/)?.[1] || 0);
    expect(roomZ).toBeGreaterThan(0);
    expect(bannerZ).toBeGreaterThan(roomZ);
    expect(chestZ).toBeGreaterThan(roomZ);

    expect(unlocksUi).toContain('ul-sticker-detail');
    expect(unlocksUi).toContain('is-selected');
    expect(collectionUi).toContain('openHeroBook');
  });
});
