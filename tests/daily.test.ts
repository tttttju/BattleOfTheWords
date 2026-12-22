import { describe, expect, it } from 'vitest';
import {
  applyAnswer, MASTERY_BOX_ACCURACY, DAILY_GOAL, dailyProgress, dayKey, defaultMasteryStore, ensureProfile, loadMastery,
  MASTERED_BOX, masteryStats, MasterySession, saveMastery, starState, startOfDay,
} from '../src/core/learning/mastery';
import { dailySource } from '../src/core/learning/daily';
import { parseSettings } from '../src/core/platform/storage';
import type { BattleQuestion } from '../src/core/types';
import { makeChoiceQuestion } from '../src/core/questions/choice-questions';
import { buildBattleSelectors } from '../src/ui/common/review';

const now = new Date(2026,11,13,21).getTime();
const tomorrow = new Date(2026,11,14).getTime();
function word(en = 'bridge'): BattleQuestion {
  return { id: 1, mode: 'en2zh', prompt: en, word: { en, zh: '桥' },
    options: ['桥','水','山','灯'], answerIndex: 0 };
}
const make = () => ensureProfile(defaultMasteryStore(), '小禾', now);

describe('每日修炼与知识星座', () => {
  it('纠错恢复星火，提前答对不改排程，间隔复习后才点亮', () => {
    const profile = make();
    const { item } = applyAnswer(profile, word(), false, now);
    expect(starState(item)).toBe('dim');
    expect(dailyProgress(profile,now).count).toBe(0);
    applyAnswer(profile, word(), true, now);
    expect(item.d).toBe(tomorrow);
    for (let box = 1; box < MASTERED_BOX; box++) {
      const due = item.d;
      for (let i = 0; i < 10; i++) applyAnswer(profile, word(), true, due-1);
      expect([item.b,item.d,starState(item)]).toEqual([box,due,'warm']);
      expect(masteryStats(profile,due-1).due).toBe(0);
      expect(masteryStats(profile,due).due).toBe(1);
      applyAnswer(profile, word(), true, due);
    }
    expect(starState(item)).toBe('lit');
    const at = item.d;
    applyAnswer(profile, word(), false, at);
    expect(starState(item)).toBe('dim');
    expect(item.b).toBe(MASTERED_BOX-2);
    applyAnswer(profile, word(), true, at);
    expect(starState(item)).toBe('warm');
    expect(masteryStats(profile,at).mastered).toBe(0);
  });

  it('正式局和修炼同题每天只算一次，共用名字不重复发章，跨日重新累计', () => {
    const store = defaultMasteryStore();
    const profile = ensureProfile(store, '', now);
    for (let i = 0; i < 6; i++) {
      const session = new MasterySession(store,{p1:'',p2:''},{p1:true,p2:true}, () => now);
      session.record('p1',word(),true,false);
      session.record('p2',word('Bridge'),true,false);
      session.save({fair:false,weak:null,winner:null});
    }
    expect(profile.items['w:bridge'].b).toBe(1);
    applyAnswer(profile,word(),false,now);
    applyAnswer(profile,word(),true,now);
    expect(dailyProgress(profile, now).count).toBe(1);
    for (let i=1;i<DAILY_GOAL+3;i++) applyAnswer(profile,word('w'+i),true,now);
    saveMastery(store);
    const loaded = loadMastery();
    const p = loaded.players[''];
    expect(dailyProgress(p,now)).toEqual({count: DAILY_GOAL, earned:true, total:1});
    expect(dailyProgress(p,tomorrow)).toEqual({count:0,earned:false,total:1});
    for (let i=1;i<=DAILY_GOAL;i++) applyAnswer(p,word('w'+i),true,tomorrow);
    expect(p.stamps).toEqual([dayKey(now), dayKey(tomorrow)]);
    expect(loaded.sessions).toHaveLength(6);
    expect(dailyProgress(loaded.players['小禾'],tomorrow).count).toBe(0);
  });

  it('浏览器无法持久化时仍保留内存中的已掌握星星', () => {
    const store = defaultMasteryStore();
    const profile = ensureProfile(store,'小禾',now);
    const { item } = applyAnswer(profile, word(), true, now);
    for (let box = 1; box < MASTERED_BOX; box++) applyAnswer(profile, word(), true, item.d);
    saveMastery(store);
    expect(profile.items['w:bridge']).toBe(item);
    expect(loadMastery().players['小禾'].items['w:bridge'].b).toBe(MASTERED_BOX);
  });

  it('跨午夜保存按答题时刻结算，同一局同一人只记首次', () => {
    const store = defaultMasteryStore();
    let clock = now;
    const session = new MasterySession(store,{p1:'甲',p2:''},{p1:true,p2:false},()=>clock);
    session.record('p1',word(),true,false);
    clock = tomorrow;
    session.record('p1',word(),false,true);
    session.save({fair:false,weak:null,winner:null});
    expect(store.players['甲'].items['w:bridge'].d).toBe(tomorrow);
    expect(dailyProgress(store.players['甲'],tomorrow).count).toBe(0);
  });

  it('从旧档案找回已删题源，失误优先，未到期不出题，达标后仍可清完到期题', () => {
    const source = dailySource(parseSettings(null));
    const profile = make();
    profile.items['w:bridge'] = {b:2,d:startOfDay(now),l:now,w:1,r:4,en:'bridge',zh:'桥',src:'deleted'};
    expect(starState(profile.items['w:bridge'])).toBe('dim');
    const first = source.next(profile,now)!;
    expect(first.prompt).toBe('bridge');
    expect(new Set(first.options).size).toBe(4);
    applyAnswer(profile,first,true,now);
    for (let i=1;i<DAILY_GOAL;i++) applyAnswer(profile, source.next(profile,now)!,true,now);
    expect(source.next(profile,now)).toBeUndefined();
    applyAnswer(profile,word('star'),false,now);
    expect(source.next(profile,now)?.prompt).toBe('star');
    expect(source.next(profile,tomorrow)?.prompt).toBe('star');
  });

  it('不同题包重号不串题，同题换编号不重复计数，选择器与修炼一致', () => {
    const store = defaultMasteryStore();
    const p = ensureProfile(store,'甲',now);
    const entry = {id:'q1',difficulty:'basic' as const,prompt:'1+2',answer:'3',distractors:['1','2','4'] as [string,string,string]};
    const other = {...entry, prompt:'2+1'};
    applyAnswer(p,makeChoiceQuestion(entry,1,Math.random),true,now);
    applyAnswer(p,makeChoiceQuestion({...entry,id:'q2'},2,Math.random),true,now);
    expect(dailyProgress(p,now).count).toBe(1);
    applyAnswer(p,makeChoiceQuestion(other,3,Math.random),false,now);
    saveMastery(store);
    const saved = loadMastery();
    expect(Object.keys(saved.players['甲'].items)).toHaveLength(2);
    const { selectors } = buildBattleSelectors(saved, {p1:'甲',p2:''}, [], false, [other]);
    expect(selectors.p1?.predict('c:q1')).toBe(MASTERY_BOX_ACCURACY[0]);
    const q = dailySource(parseSettings(null)).next(saved.players['甲'],now)!;
    expect(q.prompt).toBe(other.prompt);
    applyAnswer(saved.players['甲'],q,true,now);
    expect(dailyProgress(saved.players['甲'],now).count).toBe(2);
  });

  it.each(['english','math','chinese','science'] as const)('新档案按开局学科补题 %s', subject => {
    const source = dailySource({...parseSettings(null),subject});
    const p = make();
    for (let i=0;i<DAILY_GOAL;i++) {
      const q = source.next(p,now)!;
      expect(q.mode).toBe(subject === 'english' ? 'en2zh' : 'choice');
      expect(new Set(q.options).size).toBe(4);
      applyAnswer(p,q,true,now);
    }
    expect(dailyProgress(p,now).earned).toBe(true);
  });
});
