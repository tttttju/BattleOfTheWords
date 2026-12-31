import { DAILY_GOAL, MASTERED_BOX } from '../src/core/learning/mastery';
import { COLOR_LEVELS, REWARDS, TROPHIES, XP_PER_LEVEL, MAX_LEVEL } from '../src/core/progression/collection';
import { beforeEach, describe, expect, it } from 'vitest';
import { guideFor, guideTopicsFor, guideUpdates, guideUpdatesFor, LESSONS, SCREEN_GUIDE, TOPICS, viewTopic } from '../src/core/guide/guide';
import { createClockPractice, createPractice, createStarPractice, createStoryPractice, STORY_PRACTICE_GOODS } from '../src/core/guide/guide-practice';
import { CAMP_LIMITS } from '../src/core/modes/forest-camp';
import { DEFAULT_CONFIG, SUBJECT_LABELS } from '../src/core/types';
import { PLAY_LABELS, QUESTION_LABELS } from '../src/core/battle/modes';
import { GUARD_HP, GUARD_MS, HERO_TRAITS } from '../src/core/battle/heroes';
import { COOP_AMBUSH_INTERVAL_MS, COOP_ENRAGED_INTERVAL_MS, COOP_RAGE_MAX, COOP_SMASH_HITS } from '../src/core/battle/coop';
import { FOREST, FOREST_ACCURACY } from '../src/core/modes/forest';
import { createDragon, DRAGON_STAGES } from '../src/core/battle/dragon';
import { readKey, removeKey, writeKey } from '../src/core/platform/kv';

const key = 'wordarena.guide.v1';
describe('新手指引同步', () => {
  beforeEach(() => removeKey(key));

  it('每篇都可从目录阅读，覆盖开局题型、学科与玩法', () => {
    for (const id of Object.values(SCREEN_GUIDE)) expect(TOPICS).toContain(id);
    for (const id of TOPICS) {
      expect(LESSONS[id].steps).toHaveLength(3);
      if (id !== 'duel' && id !== 'coop' && id !== 'daily' && id !== 'story' && id !== 'clock') expect(LESSONS[id].cards.length).toBeGreaterThan(0);
    }
    const setup = JSON.stringify(LESSONS.setup);
    expect(setup).toContain('认头像、看名字');
    expect(setup).toContain('点「更多角色」选小猫奶糖');
    expect(setup).toContain('朗读时音乐和音效会变轻');
    for (const name of [...Object.values(QUESTION_LABELS), ...Object.values(SUBJECT_LABELS), ...Object.values(PLAY_LABELS)]) {
      expect(setup).toContain(name);
    }
  });

  it('每日修炼跟随真实目标，指引纠正不写入正式档案', () => {
    expect(SCREEN_GUIDE.daily).toBe('daily');
    expect(LESSONS.daily.steps.join('')).toContain(DAILY_GOAL + ' 道不同');
    expect(LESSONS.daily.steps.join('')).toContain(MASTERED_BOX + ' 颗星火能量');
    const before = readKey('wordarena.mastery.v1');
    const { answer, q, item } = createStarPractice();
    expect(answer((q.answerIndex + 1) % 4)).toBe('dim');
    expect(answer(q.answerIndex)).toBe('warm');
    expect(answer(q.answerIndex)).toBe('warm');
    expect(item.r).toBe(1);
    expect(readKey('wordarena.mastery.v1')).toBe(before);
  });

  it('认识钟表指引与「认钟面三步」练习同步，练习不改正式档案', () => {
    expect(TOPICS).toContain('clock');
    const text = LESSONS.clock.steps.join('');
    expect(text).toContain('短而粗的是时针');
    expect(text).toContain('细而长的是分针');
    expect(text).toContain('8 时 30 分');
    expect(text).toContain('认识钟表');
    expect(text).toContain('一、二、三年级上册');
    expect(JSON.stringify(LESSONS.teacher)).toContain('认识钟表');
    const before = readKey('wordarena.mastery.v1');
    const game = createClockPractice();
    expect(game.state().step).toBe('short');
    expect(game.state().goal).toContain('短针');
    expect(game.pickShort('minute')).toBe(false);
    expect(game.pickShort('hour')).toBe(true);
    expect(game.state().step).toBe('long');
    expect(game.pickLong('hour')).toBe(false);
    expect(game.pickLong('minute')).toBe(true);
    expect(game.state().step).toBe('big-tick');
    expect(game.pickBigTick(1)).toBe(false);
    expect(game.pickBigTick(5)).toBe(true);
    expect(game.state().done).toBe(true);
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
    expect(text).toContain('深海奇兵');
    expect(text).toContain('涂色卡');
    expect(text).toContain(COLOR_LEVELS.join('、'));
    expect(text).toContain('小猫奶糖');
    expect(text).toContain(MAX_LEVEL + '级十二星盘');
    for (const r of REWARDS) expect(text).toContain(r.level + '级' + r.kind);
    expect(text).toContain('每答对 ' + XP_PER_LEVEL + ' 题升一级');
    expect(text).toContain(MAX_LEVEL + ' 级');
    expect(text).toContain(TROPHIES.length + ' 座奖杯');
    expect(text).toContain('徽章');
  });

  it('探索故事指引跟随关卡数值，覆盖入口、装货与分玩家存档', () => {
    expect(SCREEN_GUIDE.camp).toBe('story');
    const text = LESSONS.story.steps.join('');
    expect(text).toContain('星火远征');
    expect(text).toContain('探索故事');
    expect(text).toContain('去找营地');
    expect(text).toContain('继续探索');
    expect(text).toContain('重新开始');
    expect(text).toContain('营地回信');
    expect(text).toContain('想一想');
    expect(text).toContain('伴玩记录');
    expect(text).toContain('这里有什么');
    expect(text).toContain('护眼');
    expect(text).toContain(CAMP_LIMITS.boatSlots + ' 格');
    expect(text).toContain(CAMP_LIMITS.basketSlots + ' 格');
    expect(text).toContain('两篮同时出发');
    expect(text).toContain('试跑');
  });

  it('探索故事练习用 1 格和 2 格两个包独立演练七步', () => {
    expect(STORY_PRACTICE_GOODS.map((g) => g.slots)).toEqual([1, 2]);
    const game = createStoryPractice();
    expect(game.state()).toMatchObject({ step: 'mailbox', noteOpen: false, totalSlots: 0, canTrial: false });
    expect(game.openMailbox()).toBe(true);
    expect(game.openMailbox()).toBe(false);
    expect(game.state().step).toBe('reread');
    expect(game.rereadNote()).toBe(true);
    expect(game.state().step).toBe('signal');
    expect(game.matchSignal(3)).toBe(false);
    expect(game.swapBattery()).toBe(false);
    expect(game.matchSignal(2)).toBe(true);
    expect(game.state()).toMatchObject({ step: 'swap', reads: 1, lampLit: false });
    expect(game.swapBattery()).toBe(true);
    expect(game.state()).toMatchObject({ step: 'pack', lampLit: false });
    expect(game.packPart('battery')).toBe(false);
    expect(game.packPart('bulb')).toBe(true);
    expect(game.state()).toMatchObject({ step: 'load', lampLit: true });
    expect(game.selectGood('small')).toBe(true);
    expect(game.loadSelected()).toBe(true);
    expect(game.selectGood('big')).toBe(true);
    expect(game.loadSelected()).toBe(true);
    expect(game.state()).toMatchObject({ totalSlots: 3, recalled: false, canTrial: false });
    expect(game.trialRun().ok).toBe(false);
    expect(game.recallGood('big')).toBe(true);
    expect(game.state()).toMatchObject({ totalSlots: 1, recalled: true, canTrial: false });
    expect(game.state().goal).toContain('再把拿回的包装上');
    expect(game.selectGood('big')).toBe(true);
    expect(game.loadSelected()).toBe(true);
    const trial = game.trialRun();
    expect(trial.ok).toBe(true);
    expect(trial.message).toContain('1＋2＝3 格');
    expect(trial.message).toContain(CAMP_LIMITS.boatSlots + ' 格');
    expect(game.state().step).toBe('done');
    expect(game.recallGood('small')).toBe(false);
    expect(game.state().ticket).toBe(false);
    for (let i = 0; i < 3; i++) expect(game.practiceTicket()).toBe(true);
    expect(game.state().ticket).toBe(true);
    expect(game.practiceTicket()).toBe(false);
  });

  it('启动选人和切换入口写进开局指引', () => {
    expect(SCREEN_GUIDE.user).toBe('setup');
    const setup = LESSONS.setup.steps.join('');
    expect(setup).toContain('启动先选玩家');
    expect(setup).toContain('游客');
    expect(setup).toContain('切换');
    expect(setup).toContain('继续今日修炼');
    expect(LESSONS.review.steps.join('')).toContain('错题');
    expect(LESSONS.review.steps.join('')).toContain('同类题');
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

  it('孩子界面隐藏家长与工具篇目，家长及工具界面完整展示', () => {
    for (const screen of ['home', 'setup', 'battle', 'result', 'daily', 'forest', 'camp', 'user'] as const) {
      expect(guideTopicsFor(screen)).not.toContain('teacher');
    }
    for (const screen of ['parent', 'lists', 'packs', 'trial'] as const) {
      expect(guideTopicsFor(screen)).toContain('teacher');
    }
    viewTopic('duel');
    const data = JSON.parse(readKey(key)!);
    data.teacher = 'v0';
    data.setup = 'v0';
    writeKey(key, JSON.stringify(data));
    expect(guideUpdatesFor('home')).toEqual(['setup']);
    expect(guideUpdatesFor('parent')).toEqual(['setup', 'teacher']);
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
