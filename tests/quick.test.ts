import { beforeEach, describe, expect, it } from 'vitest';
import { AI_PROFILES } from '../src/core/battle/ai';
import { lastGame, rememberGame, syncLastGame } from '../src/core/battle/last-game';
import { MASTERY_KEY, dayKey, defaultMasteryStore, ensureProfile, saveMastery } from '../src/core/learning/mastery';
import { removeKey } from '../src/core/platform/kv';
import { quickBattle, quickBattlePreview, quickForestBattle } from '../src/core/battle/quick';
import { deleteChoicePack, parseSettings, saveChoicePack } from '../src/core/platform/storage';
import { CHINESE_STUDY_GRADES } from '../src/data/chinese-grade-packs';
import { ENGLISH_GRADE_LISTS } from '../src/data/english-grades';
import { MATH_STUDY_GRADES } from '../src/data/math-grade-packs';
import { SCIENCE_PACK } from '../src/data/science';
import { choicePacksForSubject } from '../src/data/choice-packs';

describe('快速开局 quickBattle（F02 / A3）', () => {
  const base = parseSettings(null);
  beforeEach(() => {
    removeKey(MASTERY_KEY);
  });

  it('无上次配置时默认英语一年级、焰对霜、短局不限时', () => {
    const solo = quickBattle(base, 1, null);
    expect(solo.quick).toBe(true);
    expect(solo.playMode).toBe('duel');
    expect(solo.listId).toBe(ENGLISH_GRADE_LISTS[0].id);
    expect(solo.chars).toEqual({ p1: 'blaze', p2: 'frost' });
    expect(solo.config.maxHp).toBe(3000);
    expect(solo.config.timePerQuestion).toBe(0);
    expect(solo.ai).toBe('normal');
    expect(solo.names.p2).toBe(AI_PROFILES.normal.label);
    expect(solo.fairPlay).toBe(false);

    const duo = quickBattle(base, 2, null);
    expect(duo.ai).toBeNull();
    expect(duo.quick).toBe(true);
  });

  it('有上次配置时沿用学科、题包与角色，按人数切换 AI', () => {
    const mathPack = choicePacksForSubject('math')[0];
    const saved = {
      ...base,
      subject: 'math' as const,
      choicePackIds: { ...base.choicePackIds, math: mathPack.id },
      chars: { p1: 'volt' as const, p2: 'luna' as const },
      names: { p1: '小明', p2: '妈妈' },
      fairPlay: true,
    };
    const duo = quickBattle(base, 2, saved);
    expect(duo.choicePack?.id).toBe(mathPack.id);
    expect(duo.chars).toEqual({ p1: 'volt', p2: 'luna' });
    expect(duo.names).toEqual({ p1: '小明', p2: '妈妈' });
    expect(duo.ai).toBeNull();
    expect(duo.fairPlay).toBe(true);

    const solo = quickBattle(base, 1, saved);
    expect(solo.choicePack?.id).toBe(mathPack.id);
    expect(solo.ai).toBe('normal');
    expect(solo.names.p2).toBe(AI_PROFILES.normal.label);
    expect(solo.fairPlay).toBe(false);
  });

  it('上次配置题库失效时自动回退到默认一年级词表不报错', () => {
    const broken = {
      ...base,
      subject: 'english' as const,
      lastListId: 'non-existent-list-id',
      selectedListIds: ['non-existent-list-id'],
    };
    const res = quickBattle(base, 1, broken);
    expect(res.listId).toBe(ENGLISH_GRADE_LISTS[0].id);
    expect(res.words.length).toBeGreaterThanOrEqual(4);
  });

  it('A3 单人一键开局按当前玩家近 7 天正确率自适应匹配 AI（样本不足回退中档）', () => {
    const now = new Date(2026, 11, 20, 12, 0, 0).getTime();
    const today = dayKey(now);
    const seedAgg = (name: string, answered: number, right: number) => {
      const store = defaultMasteryStore();
      const prof = ensureProfile(store, name, now);
      prof.agg = { [today]: [answered, right, 0] };
      saveMastery(store);
    };
    const savedFor = (name: string) => ({ ...base, names: { p1: name, p2: '' } });

    // 样本不足（<6 题）→ 回退 normal
    seedAgg('乐乐', 5, 1);
    expect(quickBattle(base, 1, savedFor('乐乐'), now).ai).toBe('normal');

    // 低正确率（<72%）→ 降为 easy（AI 萌新）
    seedAgg('乐乐', 10, 6);
    const easyBattle = quickBattle(base, 1, savedFor('乐乐'), now);
    expect(easyBattle.ai).toBe('easy');
    expect(easyBattle.names.p2).toBe(AI_PROFILES.easy.label);

    // 舒适区（72%～88%）→ 保持 normal
    seedAgg('乐乐', 10, 8);
    expect(quickBattle(base, 1, savedFor('乐乐'), now).ai).toBe('normal');

    // 高正确率（>88%）→ 升为 hard（AI 学霸）
    seedAgg('乐乐', 10, 10);
    const hardBattle = quickBattle(base, 1, savedFor('乐乐'), now);
    expect(hardBattle.ai).toBe('hard');
    expect(hardBattle.names.p2).toBe(AI_PROFILES.hard.label);
  });

  it('星火远征一键出发按合作规则生成双人/单人参数，沿用已选学科题包', () => {
    const mathPack = choicePacksForSubject('math')[0];
    const saved = {
      ...base,
      subject: 'math' as const,
      choicePackIds: { ...base.choicePackIds, math: mathPack.id },
      chars: { p1: 'blaze' as const, p2: 'frost' as const },
      names: { p1: '小明', p2: '小红' },
      config: { ...base.config, timePerQuestion: 10 },
      ai: 'easy' as const,
    };
    const duo = quickForestBattle(saved, 0, false);
    expect(duo.playMode).toBe('coop');
    expect(duo.config.forest).toBe(0);
    expect(duo.config.timePerQuestion).toBe(0);
    expect(duo.config.solo).toBeUndefined();
    expect(duo.ai).toBe('easy');
    expect(duo.quick).toBeUndefined();
    expect(duo.choicePack?.id).toBe(mathPack.id);

    const solo = quickForestBattle(saved, 0, true);
    expect(solo.playMode).toBe('coop');
    expect(solo.config.forest).toBe(0);
    expect(solo.config.timePerQuestion).toBe(0);
    expect(solo.config.solo).toBe(true);
    expect(solo.ai).toBeNull();
    expect(solo.choicePack?.id).toBe(mathPack.id);
  });

  it('syncLastGame 将大厅换人和收藏室换将同步到上次开局快照', () => {
    removeKey('wordarena.last-game.v1');
    // 无快照时安静跳过
    syncLastGame({ names: { p1: '甲', p2: '乙' } });
    expect(lastGame()).toBeNull();

    const saved = {
      ...base,
      subject: 'english' as const,
      lastListId: ENGLISH_GRADE_LISTS[0].id,
      names: { p1: '小明', p2: '' },
      chars: { p1: 'blaze' as const, p2: 'frost' as const },
    };
    rememberGame(saved);
    syncLastGame({ names: { p1: '小明', p2: '爸爸' }, chars: { p1: 'volt', p2: 'frost' } });
    const updated = lastGame();
    expect(updated?.names).toEqual({ p1: '小明', p2: '爸爸' });
    expect(updated?.chars).toEqual({ p1: 'volt', p2: 'frost' });
    const quick = quickBattle(base, 2);
    expect(quick.names.p2).toBe('爸爸');
    expect(quick.chars.p1).toBe('volt');
  });

  it('quickBattlePreview 动态生成学科与题包副标题，并与 quickBattle 解析一致', () => {
    // 无上次记录 -> 默认英语一年级
    const defSolo = quickBattlePreview(base, 1, null);
    const defDuo = quickBattlePreview(base, 2, null);
    expect(defSolo.title).toBe('英语 · 一年级');
    expect(defSolo.subtitle).toBe('AI · 英语 一年级');
    expect(defDuo.subtitle).toBe('双人 · 英语 一年级');

    // 数学专项：一年级上册 · 10以内加法 -> 数学 · 10以内加法
    const mathTopic = MATH_STUDY_GRADES[0].terms[0].topics[0].pack;
    const mathSaved = {
      ...base,
      subject: 'math' as const,
      choicePackIds: { ...base.choicePackIds, math: mathTopic.id },
    };
    const mathPreview = quickBattlePreview(base, 1, mathSaved);
    expect(mathPreview.subject).toBe('math');
    expect(mathPreview.title).toBe('数学 · 10以内加法');
    expect(mathPreview.subtitle).toBe('AI · 数学 10以内加法');
    expect(quickBattle(base, 1, mathSaved).choicePack?.id).toBe(mathTopic.id);

    // 语文专项：一年级上册 · 辨认声母 -> 语文 · 辨认声母
    const zhTopic = CHINESE_STUDY_GRADES[0].terms[0].topics[0].pack;
    const zhSaved = {
      ...base,
      subject: 'chinese' as const,
      choicePackIds: { ...base.choicePackIds, chinese: zhTopic.id },
    };
    const zhPreview = quickBattlePreview(base, 2, zhSaved);
    expect(zhPreview.subject).toBe('chinese');
    expect(zhPreview.title).toBe('语文 · 辨认声母');
    expect(zhPreview.subtitle).toBe('双人 · 语文 辨认声母');
    expect(quickBattle(base, 2, zhSaved).choicePack?.id).toBe(zhTopic.id);

    // 科学：物态变化
    const sciSaved = {
      ...base,
      subject: 'science' as const,
      choicePackIds: { ...base.choicePackIds, science: SCIENCE_PACK.id },
    };
    expect(quickBattlePreview(base, 1, sciSaved).title).toBe('科学 · 物态变化');

    // 超长自建题包名称会被截断为简洁单行，不溢出按钮宽度
    saveChoicePack({
      id: 'custom-long-math',
      subject: 'math',
      name: '小学数学期末综合冲刺复习超长题库',
      grade: '小学',
      builtin: false,
      questions: [
        { id: 'q1', difficulty: 'basic', prompt: '1+1=?', answer: '2', distractors: ['1', '3', '4'] },
      ],
    });
    const longSaved = {
      ...base,
      subject: 'math' as const,
      choicePackIds: { ...base.choicePackIds, math: 'custom-long-math' },
    };
    const longPreview = quickBattlePreview(base, 2, longSaved);
    expect(longPreview.packLabel.endsWith('…')).toBe(true);
    expect(longPreview.packLabel.length).toBeLessThanOrEqual(8);
    expect(longPreview.subtitle.startsWith('双人 · 数学 ')).toBe(true);
    deleteChoicePack('custom-long-math');

    // 失效英语词表与 quickBattle 同步回退一年级
    const broken = {
      ...base,
      subject: 'english' as const,
      lastListId: 'non-existent-list-id',
      selectedListIds: ['non-existent-list-id'],
    };
    expect(quickBattlePreview(base, 1, broken).title).toBe('英语 · 一年级');
  });
});
