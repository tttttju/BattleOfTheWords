import { DAILY_GOAL, MASTERED_BOX } from '../src/core/mastery';
import { REWARDS, TROPHIES, XP_PER_LEVEL, MAX_LEVEL } from '../src/core/collection';
import { beforeEach, describe, expect, it } from 'vitest';
import { guideFor, guideUpdates, LESSONS, SCREEN_GUIDE, TOPICS, viewTopic } from '../src/core/guide';
import { createPractice, createStarPractice } from '../src/core/guide-practice';
import { DEFAULT_CONFIG, SUBJECT_LABELS } from '../src/core/types';
import { PLAY_LABELS, QUESTION_LABELS } from '../src/core/modes';
import { GUARD_HP, GUARD_MS, HERO_TRAITS } from '../src/core/heroes';
import { COOP_AMBUSH_INTERVAL_MS, COOP_ENRAGED_INTERVAL_MS, COOP_RAGE_MAX, COOP_SMASH_HITS } from '../src/core/coop';
import { FOREST, FOREST_ACCURACY } from '../src/core/forest';
import { createDragon, DRAGON_STAGES } from '../src/core/dragon';
import { readKey, removeKey, writeKey } from '../src/core/kv';

const key = 'wordarena.guide.v1';
describe('新手指引同步', () => {
  beforeEach(() => removeKey(key));

  it('每篇都可从目录阅读，覆盖开局题型、学科与玩法', () => {
    for (const id of Object.values(SCREEN_GUIDE)) expect(TOPICS).toContain(id);
    for (const id of TOPICS) {
      expect(LESSONS[id].steps).toHaveLength(3);
      if (id !== 'duel' && id !== 'coop' && id !== 'daily') expect(LESSONS[id].cards.length).toBeGreaterThan(0);
    }
    const setup = JSON.stringify(LESSONS.setup);
    for (const name of [...Object.values(QUESTION_LABELS), ...Object.values(SUBJECT_LABELS), ...Object.values(PLAY_LABELS)]) {
      expect(setup).toContain(name);
    }
  });

  it('每日修炼跟随真实目标，指引纠正不写入正式档案', () => {
    expect(SCREEN_GUIDE.daily).toBe('daily');
    expect(LESSONS.daily.steps.join('')).toContain(DAILY_GOAL + ' 道不同');
    expect(LESSONS.daily.steps.join('')).toContain(MASTERED_BOX + ' 档');
    const before = readKey('wordarena.mastery.v1');
    const { answer, q, item } = createStarPractice();
    expect(answer((q.answerIndex + 1) % 4)).toBe('dim');
    expect(answer(q.answerIndex)).toBe('warm');
    expect(answer(q.answerIndex)).toBe('warm');
    expect(item.r).toBe(1);
    expect(readKey('wordarena.mastery.v1')).toBe(before);
  });

  it('英雄天赋、技能与合作数值跟随实际规则', () => {
    const advanced = LESSONS.advanced;
    expect(advanced.cards.map(c => c.text)).toEqual(Object.values(HERO_TRAITS));
    const skills = advanced.steps.join('');
    expect(skills).toContain(GUARD_MS / 1000 + ' 秒');
    expect(skills).toContain(GUARD_HP + ' 点');
    expect(skills).toContain(DEFAULT_CONFIG.boostMultiplier + ' 倍');
    const coop = LESSONS.coop.steps.join('');
    for (const ms of [COOP_AMBUSH_INTERVAL_MS, COOP_ENRAGED_INTERVAL_MS]) expect(coop).toContain(ms / 1000 + ' 秒');
    expect(coop).toContain(COOP_RAGE_MAX + ' 题');
    expect(coop).toContain(COOP_SMASH_HITS + ' 击');
  });

  it('收藏室指引覆盖成长、奖励和奖杯数量', () => {
    const text = JSON.stringify(LESSONS.collection);
    for (const r of REWARDS) expect(text).toContain(r.level + '级' + r.kind);
    expect(text).toContain(XP_PER_LEVEL + ' 点升一级');
    expect(text).toContain(MAX_LEVEL + ' 级');
    expect(text).toContain(TROPHIES.length + ' 座奖杯');
    expect(text).toContain('徽章');
  });

  it('启动选人和切换入口写进开局指引', () => {
    expect(SCREEN_GUIDE.user).toBe('setup');
    const setup = LESSONS.setup.steps.join('');
    expect(setup).toContain('启动先选玩家');
    expect(setup).toContain('游客');
    expect(setup).toContain('切换');
    expect(setup).toContain('继续今日修炼');
    expect(LESSONS.review.steps.join('')).toContain('错因');
    expect(LESSONS.review.steps.join('')).toContain('变式');
    expect(LESSONS.teacher.steps.join('')).toContain('已经稳固');
    expect(LESSONS.teacher.steps.join('')).toContain('明天做什么');
  });

  it('每一关和每个巨龙阶段都有攻略', () => {
    expect(LESSONS.forest.cards.length).toBe(FOREST.length);
    FOREST.forEach((stage,i) => {
      const card = LESSONS.forest.cards[i];
      expect(card.name).toContain(stage.name);
      expect(card.text).toContain(stage.goal);
      expect(card.text).toContain(stage.challenge);
      expect(card.text).toContain(stage.solo.goal);
      expect(card.text).toContain(stage.solo.challenge);
    });
    expect(LESSONS.forest.steps.join('')).toContain('单人闯关');
    expect(LESSONS.forest.steps.join('')).toContain(FOREST_ACCURACY + '%');
    expect(LESSONS.dragon.cards.map(c => c.name)).toEqual(DRAGON_STAGES);
    for (const mode of ['short','long'] as const) expect(LESSONS.dragon.steps[0]).toContain(createDragon(mode).left + ' 题');
  });

  it('开局和暂停都能根据当前模式定位，第一关有效，首领优先看巨龙', () => {
    expect(guideFor('duel',false)).toBe('duel');
    expect(guideFor('duel',true)).toBe('advanced');
    expect(guideFor('coop',false)).toBe('coop');
    expect(guideFor('coop',false,0)).toBe('forest');
    expect(guideFor('dragon',false,4)).toBe('dragon');
  });

  it('首次不报更新，已更新和新增篇目逐个消除，坏档可恢复', () => {
    expect(guideUpdates()).toEqual([]);
    viewTopic('duel');
    const data = JSON.parse(readKey(key)!);
    data.setup = 'v0';
    delete data.dragon;
    writeKey(key, JSON.stringify(data));
    expect(guideUpdates()).toEqual(['setup','dragon']);
    viewTopic('setup');
    viewTopic('duel');
    expect(guideUpdates()).toEqual(['dragon']);
    viewTopic('dragon');
    expect(guideUpdates()).toEqual([]);
    writeKey(key,'{');
    viewTopic('teacher');
    expect(guideUpdates()).toEqual([]);
  });
});

describe('独立互动练习', () => {
  it('错选可重试，旧题不能重复攒气，攒满自动放大招且只出一次', () => {
    const game = createPractice('duel');
    expect(game.state().done).toBe(false);
    for (let i=0; i<DEFAULT_CONFIG.superCharge; i++) {
      const q = game.state().question!;
      game.answer(q.id,(q.answerIndex + 1) % 4);
      expect(game.state()).toMatchObject({ progress:i, hint:true, question:q, done:false });
      game.answer(q.id,q.answerIndex);
      game.answer(q.id,q.answerIndex);
      expect(game.state().progress).toBe(i + 1);
    }
    expect(game.state()).toMatchObject({ done:true, question:null, damage:DEFAULT_CONFIG.superDamage, progress:DEFAULT_CONFIG.superCharge });
    expect(createPractice('duel').state().progress).toBe(0);
  });
  it('双方各答一题触发合击', () => {
    const game = createPractice('coop');
    for (const side of ['p1','p2']) {
      expect(game.state().side).toBe(side);
      const q = game.state().question!;
      game.answer(q.id,q.answerIndex);
    }
    expect(game.state()).toMatchObject({ done:true, progress:3, question:null });
  });
});
