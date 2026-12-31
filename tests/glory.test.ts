import { beforeEach, expect, it } from 'vitest';
import { characterFor, CHARACTER_IDS, FREE_IDS } from '../src/characters';
import { applyBackup, buildBackup } from '../src/core/platform/backup';
import { profileKey } from '../src/core/progression/collection';
import { awardGlory, readGlory, POINTS } from '../src/core/progression/glory';
import { available, classroom, guardian, GUARDIANS, progress } from '../src/core/progression/guardians';
import { LESSONS } from '../src/core/guide/guide';
import { createPractice } from '../src/core/guide/guide-practice';
import { readKey, removeKey, writeKey } from '../src/core/platform/kv';
import { defaultMasteryStore, ensureProfile, applyAnswer, MasterySession } from '../src/core/learning/mastery';
import { DEFAULT_CONFIG, type BattleParams, type BattleSummary, type CoopSummary } from '../src/core/types';
import { getUnlockProfile, recordDailyStampUnlock, settleUnlocks, UNLOCKS_KEY } from '../src/core/progression/unlocks';
import { awakened } from '../src/ui/common/legend';

const battle: BattleParams = {
  listId: 'a', listName: '动物', words: [], config: DEFAULT_CONFIG,
  names: { p1: '小明', p2: '小红' }, chars: { p1: 'blaze', p2: 'frost' },
};
const player = { correct: 12, wrong: 0, timeouts: 0, answered: 12, maxCombo: 5, hpLeft: 500,
  accuracy: 1, damageDealt: 3000, missedWords: [] };
const duel: BattleSummary = { players: { p1: player, p2: player }, winner: 'p1', durationMs: 60000 };
beforeEach(() => { removeKey(UNLOCKS_KEY); classroom.open = false; });

it('四组共 64 位，守护者六张图齐全，门槛逐个生效', () => {
  expect(new Set(CHARACTER_IDS).size).toBe(64);
  expect(FREE_IDS).toHaveLength(28);
  for (const id of FREE_IDS) expect(available(id,0)).toBe(true);
  const art: (string | undefined)[] = [];
  for (const { id,score } of GUARDIANS) {
    expect(available(id,score-1)).toBe(false);
    expect(available(id,score)).toBe(true);
    const c = characterFor(id);
    art.push(c.idle,c.win,c.hit,c.attack,c.portrait,awakened(id));
  }
  expect(art.every(Boolean)).toBe(true);
  expect(new Set(art).size).toBe(216);
  expect(progress(6000).hint).toContain('宇宙至尊');
  expect(progress(10000).goal).toBeUndefined();
});

it('308 → 370（含首次 T2 跃级突破 +20），换边跟随姓名，同名按右座区分', () => {
  const state = readGlory({ v:1, total:308 });
  expect(awardGlory(state,battle,duel,'p1')?.total).toBe(370);
  expect(progress(350)).toMatchObject({ owned:9, rank:'白银骑士', next:{ name:'鲨闪',score:400 } });
  const gains = settleUnlocks(battle,duel);
  expect(gains.players.p1?.glory?.total).toBe(62);
  expect(gains.players.p2?.glory?.total).toBe(57);
  const swap = { ...battle, names: { p1:'小红', p2:'小明' } };
  expect(getUnlockProfile(profileKey(swap,'p2')).glory.total).toBe(62);
  expect(profileKey({names:{p1:'红',p2:'红'}},'p2')).toBe('p2');
});

it('旧档按答对和完赛补分，跨多档，不受星火余额和重复恢复影响', () => {
  writeKey(UNLOCKS_KEY, JSON.stringify({ v:1, profiles: { 'n:小明': { sparks:1024, counters:{ totalCorrect:7,games:1 } } } }));
  expect(getUnlockProfile('n:小明').glory.total).toBe(19);
  const gain = settleUnlocks(battle,duel).players.p1?.glory;
  expect(gain?.heroes.map(h=>h.id)).toEqual(['tuantuan','paopao']);
  const backup = buildBackup();
  removeKey(UNLOCKS_KEY);
  applyBackup(backup);
  applyBackup(backup);
  expect(getUnlockProfile('n:小明').glory.total).toBe(81);
});

it('课堂临时体验、教师试玩、AI、空局和纯跳过不解锁', () => {
  classroom.open = true;
  expect(available('emperor',0)).toBe(true);
  classroom.open = false;
  expect(available('emperor',0)).toBe(false);
  expect(settleUnlocks({...battle,trial:{started:1,step:0}},duel).players).toEqual({});
  expect(settleUnlocks({...battle,ai:'normal'},duel).players.p2).toBeUndefined();
  const empty = { ...player, correct:0, wrong:0, answered:0 };
  const players = { p1:empty, p2:{...empty,wrong:2,answered:2} };
  const state = readGlory();
  awardGlory(state,battle,{...duel,players},'p1');
  awardGlory(state,battle,{...duel,players},'p2',{ skips:2, reviewed:0 });
  expect(state.total).toBe(0);
});

it('每人独立首通，分次补齐三星，重复击败巨龙仅给本局奖励', () => {
  const p = { ...player, down:false, maxHp:2000, energyLeft:0 };
  const team: CoopSummary = { players:{p1:p,p2:p}, outcome:'cleared', targetHits:6, hitsLanded:6,
    comboStrikes:0, smashStrikes:0, ambushes:0, durationMs:60000, dragon:{assists:0,left:0,stage:3} };
  const stage = { ...battle, config:{...battle.config,forest:0} };
  const a = readGlory(), b = readGlory();
  expect(awardGlory(a,stage,team,'p1')?.total).toBe(42+15+20+20);
  team.comboStrikes=2;
  team.players.p1 = {...p,answered:30};
  expect(awardGlory(a,stage,team,'p1')?.items).toContain('三星通关 +30');
  expect(awardGlory(a,stage,team,'p1')?.items).not.toContain('三星通关 +30');
  expect(awardGlory(b,stage,team,'p2')?.items).toContain('首次通关 +20');
});

it('修炼按本人每天一次，复习到期错题去重，图鉴练习不写荣耀', () => {
  recordDailyStampUnlock('n:小红');
  recordDailyStampUnlock('n:小红');
  expect(getUnlockProfile('n:小红').glory.total).toBe(POINTS.daily);
  expect(getUnlockProfile('p1').glory.total).toBe(0);
  const before = readKey(UNLOCKS_KEY);
  const practice = createPractice('duel');
  const first = practice.state().question!;
  for(let i=0;i<DEFAULT_CONFIG.superCharge;i++){
    const q=practice.state().question!;
    practice.answer(q.id,q.answerIndex);
  }
  expect(practice.state().done).toBe(true);
  expect(readKey(UNLOCKS_KEY)).toBe(before);
  const store=defaultMasteryStore();
  applyAnswer(ensureProfile(store,'小明'),first,false,Date.now());
  const session=new MasterySession(store,battle.names,{p1:true,p2:true});
  session.record('p1',first,true,true);
  session.record('p1',first,true,true);
  session.save({fair:false,weak:null,winner:null});
  expect(session.participation.p1.reviewed).toBe(1);
  expect(JSON.stringify(LESSONS.collection)).toContain(guardian('tuantuan')!.score+' 分召唤团团');
});

it('每日修炼纠错和星章同次跨过解锁线，星章当天只发一次', () => {
  const now = Date.now();
  const key = 'n:小明';
  recordDailyStampUnlock(key, now, false, true);
  const reward = recordDailyStampUnlock(key, now, true, true);
  expect(reward.gained).toBe(POINTS.daily + POINTS.review);
  expect(reward.hero?.id).toBe('tuantuan');
  expect(recordDailyStampUnlock(key, now).gained).toBe(0);
  expect(getUnlockProfile(key).glory.total).toBe(21);
});

it('瑞兽积分顺序与图鉴分组独立，瑞兽需要解锁，家长可临时开放', () => {
  expect(progress(0).owned).toBe(0);
  const beasts = GUARDIANS.filter(g => g.series.startsWith('上古瑞兽'));
  expect(beasts).toHaveLength(8);
  for (const hero of beasts) expect(available(hero.id, 0)).toBe(false);
  classroom.open = true;
  for (const hero of beasts) expect(available(hero.id, 0)).toBe(true);
  expect(progress(0).owned).toBe(0);
  classroom.open = false;
  for (const hero of beasts) expect(available(hero.id, 0)).toBe(false);
  expect(available('pixiu', 100)).toBe(true);
  expect(progress(280).next?.id).toBe('qilin');
  expect(progress(5000).next?.id).toBe('sushi');
  expect(progress(5200).next?.id).toBe('yinglong');
});
